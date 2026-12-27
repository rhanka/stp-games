import { hex, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { approach, type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import { Pen } from '../../gl3d/loft';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import {
  type CarState,
  LEVEL_GUIDE_LENGTH,
  QUAY_HALF_D,
  QUAY_HALF_W,
  type StageDef,
  type VehicleId,
  VEHICLES,
} from './rules';
import { PALETTE } from './view2d';

const PITCH = (52 * Math.PI) / 180;
const DEG = Math.PI / 180;

const STAGE_BOUNDS = { min: [-10, -0.6, -8] as const, max: [10, 3.2, 8] as const };

/** Cool moonlit evening harbour light so granite & inks keep their slate hue without turning pink. */
const HARBOUR_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.5, 0.78, -0.38], color: [2.35, 2.24, 2.02], soft: 0.1 },
  sky: [0.46, 0.54, 0.66],
  bounce: [0.36, 0.34, 0.31],
  exposure: 0.94,
  vignette: 0.16,
  backdrop: {
    top: [0.22, 0.36, 0.52],
    middle: [0.48, 0.6, 0.72],
    bottom: [0.32, 0.42, 0.52],
    horizon: 0.34,
  },
};

const HARBOUR_NIGHT: Mood = {
  ...EVENING,
  key: { direction: [-0.46, 0.78, -0.42], color: [1.3, 1.46, 1.72], soft: 0.09 },
  pool: undefined,
  sky: [0.24, 0.31, 0.46],
  bounce: [0.16, 0.21, 0.28],
  rim: { direction: [0.62, 0.36, -0.68], color: [0.82, 1.12, 1.65] },
  window: { direction: [0.15, 0.72, -0.68], outer: 0.94, inner: 0.985, color: [1.2, 1.45, 2.1] },
  exposure: 1.08,
  saturation: 1.04,
  vignette: 0.28,
  backdrop: {
    top: [0.025, 0.04, 0.075],
    middle: [0.058, 0.09, 0.145],
    bottom: [0.035, 0.052, 0.085],
    horizon: 0.34,
  },
};

const DAY_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: HARBOUR_DAY,
  background: PALETTE.waterDay,
};

const NIGHT_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: HARBOUR_NIGHT,
  background: PALETTE.waterNight,
  lamps: [
    { at: [-6.8, 2.5, -4.6], color: [1.65, 1.15, 0.52], reach: 6.0 },
    { at: [6.8, 2.5, -4.6], color: [1.65, 1.15, 0.52], reach: 6.0 },
  ],
};

const TRIM_DARK = hex(0x232a32);
const HUB_STEEL = hex(0xb8c0c8);
const LAMP_POST = hex(0x1f252c);
const LAMP_GLOW_DAY = hex(0xffe6a6);
const LAMP_GLOW_NIGHT = hex(0xffc966);
const HALO_HEAD = withAlpha(PALETTE.headLight, 0.42);
const HALO_LAMP = withAlpha(LAMP_GLOW_NIGHT, 0.45);
const GUIDE_BRASS = withAlpha(PALETTE.brass, 0.85);
const BERTH_LINE = PALETTE.chalk;
const BERTH_LOCK = PALETTE.emerald;
const STEEL_TRIM = hex(0x3a434e);

interface CarMeshes {
  body: Mesh;
  glass: Mesh;
  trim: Mesh;
}

/** Multi-station sculpted fastback coupé built once per vehicle via shared `Pen` lofting. */
function buildCarMeshes(vehicleId: VehicleId): CarMeshes {
  const s = VEHICLES[vehicleId];
  const r = -s.rearOverhang;
  const f = s.wheelbase + s.frontOverhang;
  const len = f - r;
  const hw = s.halfWidth;
  const t = (u: number) => r + len * u;

  const p = new Pen<'body' | 'glass' | 'trim'>();

  // Fastback lower & shoulder hull: 7 cross-section stations from rear bumper to front nose.
  const bodyStations: readonly (readonly [x: number, w: number, low: number, top: number])[] = [
    [t(0.0), hw * 0.86, 0.28, 0.72],
    [t(0.08), hw * 0.96, 0.24, 0.88],
    [t(0.28), hw * 1.0, 0.22, 0.92],
    [t(0.55), hw * 1.0, 0.22, 0.9],
    [t(0.78), hw * 0.98, 0.22, 0.83],
    [t(0.94), hw * 0.91, 0.24, 0.68],
    [t(1.0), hw * 0.78, 0.28, 0.56],
  ];
  p.use('body').loft(
    ...bodyStations.map(([x, w, low, top]) => {
      const h = top - low;
      return [
        [x, low, -w * 0.82],
        [x, low, w * 0.82],
        [x, low + h * 0.28, w],
        [x, low + h * 0.74, w * 0.96],
        [x, top, w * 0.72],
        [x, top, -w * 0.72],
        [x, low + h * 0.74, -w * 0.96],
        [x, low + h * 0.28, -w],
      ];
    }),
  );

  // Sculpted fastback cabin greenhouse (body roof cap + tinted wrap-around glass)
  const roofStations: readonly (readonly [x: number, w: number, low: number, top: number])[] = [
    [t(0.14), hw * 0.72, 0.86, 0.98],
    [t(0.28), hw * 0.76, 0.88, 1.24],
    [t(0.52), hw * 0.75, 0.88, 1.29],
    [t(0.72), hw * 0.72, 0.83, 0.96],
  ];
  p.use('glass').loft(
    ...roofStations.map(([x, w, low, top]) => [
      [x, low, -w],
      [x, low, w],
      [x, top, w * 0.82],
      [x, top, -w * 0.82],
    ]),
  );

  // Painted roof panel over glass
  p.use('body').loft(
    [
      [t(0.27), 1.22, -hw * 0.62],
      [t(0.27), 1.22, hw * 0.62],
      [t(0.27), 1.33, hw * 0.56],
      [t(0.27), 1.33, -hw * 0.56],
    ],
    [
      [t(0.54), 1.26, -hw * 0.62],
      [t(0.54), 1.26, hw * 0.62],
      [t(0.54), 1.35, hw * 0.56],
      [t(0.54), 1.35, -hw * 0.56],
    ],
  );

  // Subtle ducktail rear lip & front splitter / rocker trim
  p.use('trim').loft(
    [
      [t(0.02), 0.2, -hw * 0.88],
      [t(0.02), 0.2, hw * 0.88],
      [t(0.02), 0.3, hw * 0.9],
      [t(0.02), 0.3, -hw * 0.9],
    ],
    [
      [t(0.99), 0.19, -hw * 0.82],
      [t(0.99), 0.19, hw * 0.82],
      [t(0.99), 0.28, hw * 0.84],
      [t(0.99), 0.28, -hw * 0.84],
    ],
  );

  const built = new Map<string, Mesh>();
  for (const [role, mesh] of p.meshes()) built.set(role, mesh);
  return {
    body: built.get('body')!,
    glass: built.get('glass')!,
    trim: built.get('trim')!,
  };
}

let cachedMeshes: Record<VehicleId, CarMeshes> | null = null;
function meshesOf(id: VehicleId): CarMeshes {
  if (!cachedMeshes) {
    cachedMeshes = {
      epingle: buildCarMeshes('epingle'),
      grande: buildCarMeshes('grande'),
      bourrasque: buildCarMeshes('bourrasque'),
    };
  }
  return cachedMeshes[id];
}

function drawStaticQuay(r: Renderer3D, stage: StageDef, dark: boolean): void {
  // Deep harbour water plane
  r.material('water');
  r.box(0, -0.36, 0, 80, 0.2, 80, dark ? PALETTE.waterNight : PALETTE.waterDay, 0);

  // Granite quay coping slab & cobble apron with bevelled joint stripes
  r.material('stone', 1);
  r.box(0, -0.14, 0, (QUAY_HALF_W + 0.55) * 2, 0.32, (QUAY_HALF_D + 0.55) * 2, dark ? PALETTE.copingNight : PALETTE.copingDay, 0.05);
  r.box(0, -0.02, 0, QUAY_HALF_W * 2, 0.06, QUAY_HALF_D * 2, dark ? PALETTE.quayNight : PALETTE.quayDay, 0.02);

  // Alternating recessed stone paving bands for crisp material depth
  for (let ix = -3; ix <= 3; ix += 2) {
    r.material('stone', ix + 7);
    r.box(ix * 2, 0.004, 0, 1.94, 0.014, QUAY_HALF_D * 2 - 0.12, dark ? PALETTE.quayAltNight : PALETTE.quayAltDay, 0.01);
  }

  // Painted perimeter kerb stones
  for (const s of [-1, 1]) {
    r.material('stone', 2 + s);
    r.box(0, 0.14, s * (QUAY_HALF_D + 0.24), QUAY_HALF_W * 2 + 0.96, 0.26, 0.46, dark ? PALETTE.kerbNight : PALETTE.kerbDay, 0.04);
    r.box(s * (QUAY_HALF_W + 0.24), 0.14, 0, 0.46, 0.26, QUAY_HALF_D * 2, dark ? PALETTE.kerbNight : PALETTE.kerbDay, 0.04);
  }

  // Corner harbour lamp posts
  for (const sx of [-1, 1]) {
    const lx = sx * (QUAY_HALF_W - 0.25);
    const lz = -(QUAY_HALF_D + 0.22);
    r.material('steel');
    r.cylinder(lx, 1.25, lz, 0.075, 2.3, LAMP_POST);
    r.cylinder(lx, 0.14, lz, 0.14, 0.22, LAMP_POST);
    r.box(lx, 2.45, lz, 0.28, 0.08, 0.28, LAMP_POST, 0.01);
    r.material('brass');
    r.cylinder(lx, 2.55, lz, 0.16, 0.12, PALETTE.brass);
    r.glow(dark ? 1.3 : 0.2);
    r.box(lx, 2.32, lz, 0.18, 0.22, 0.18, dark ? LAMP_GLOW_NIGHT : LAMP_GLOW_DAY, 0.02);
    r.glow(0);
  }

  // Stage obstacles (bollards, kerbs, parked cars) baked into the same static model
  for (let i = 0; i < stage.obstacles.length; i++) {
    const obs = stage.obstacles[i];
    if (obs.kind === 'bollard') {
      r.material('steel');
      r.cylinder(obs.x, 0.08, obs.z, obs.radius * 1.15, 0.14, PALETTE.iron);
      r.cylinder(obs.x, 0.36, obs.z, obs.radius * 0.72, 0.56, PALETTE.iron);
      r.material('brass');
      r.cylinder(obs.x, 0.66, obs.z, obs.radius * 0.9, 0.1, PALETTE.brass);
      r.sphere(obs.x, 0.72, obs.z, obs.radius * 0.76, PALETTE.brass);
    } else if (obs.kind === 'kerb') {
      r.push();
      r.translate(obs.cx, 0, obs.cz);
      r.rotateY(-obs.theta);
      r.material('stone', i + 11);
      r.box(0, 0.14, 0, obs.length, 0.26, obs.width, dark ? PALETTE.kerbNight : PALETTE.kerbDay, 0.04);
      r.box(0, 0.28, 0, obs.length - 0.14, 0.05, obs.width - 0.14, dark ? PALETTE.copingNight : PALETTE.copingDay, 0.02);
      r.pop();
    } else if (obs.kind === 'car') {
      const col = PALETTE.parked[obs.tint % PALETTE.parked.length];
      const roof = PALETTE.parkedRoof[obs.tint % PALETTE.parkedRoof.length];
      r.push();
      r.translate(obs.cx, 0, obs.cz);
      r.rotateY(-obs.theta);
      const sx = obs.length / 2;
      const sz = obs.width / 2;
      r.material('rubber');
      for (const wx of [-sx + 0.62, sx - 0.62]) {
        for (const wz of [-sz + 0.08, sz - 0.08]) {
          r.push();
          r.translate(wx, 0.31, wz);
          r.rotateX(Math.PI / 2);
          r.cylinder(0, 0, 0, 0.31, 0.22, PALETTE.tire);
          r.pop();
        }
      }
      r.material('enamel');
      r.box(0, 0.56, 0, obs.length, 0.62, obs.width, col, 0.08);
      r.material('glass');
      r.box(-0.08, 1.0, 0, obs.length * 0.52, 0.38, obs.width * 0.84, PALETTE.glass, 0.04);
      r.material('enamel');
      r.box(-0.14, 1.2, 0, obs.length * 0.34, 0.08, obs.width * 0.76, roof, 0.03);
      r.pop();
    }
  }
}

function drawPlayerCar(r: Renderer3D, stage: StageDef, car: CarState, time: number, dark: boolean): void {
  const spec = VEHICLES[stage.vehicle];
  const meshes = meshesOf(stage.vehicle);
  const braking = car.heldDrive === 0 && car.pulseTicks === 0 && Math.abs(car.v) > 0.05;
  const reversing = car.v < -0.05 || car.heldDrive < 0 || car.pulseDir < 0;
  const turning = Math.abs(car.delta) > 0.14 && Math.floor(time * 3) % 2 === 0;

  r.push();
  r.translate(car.x, 0, car.z);
  r.rotateY(-car.theta);
  r.shadow(spec.centerOffset, 0.016, 0, spec.halfLength * 2.15, spec.halfWidth * 2.18);

  // Subtle handbrake dip when settling into the berth
  const dip = car.parkTimer > 0 && !r.reducedMotion ? -0.025 * Math.sin(Math.min(1, car.parkTimer / 0.3) * Math.PI) : 0;
  r.translate(0, dip, 0);

  // Sculpted fastback body + tinted greenhouse + trim
  r.material('enamel');
  r.mesh(meshes.body, 0, 0, 0, PALETTE.vermilion);
  r.material('glass');
  r.mesh(meshes.glass, 0, 0, 0, PALETTE.glass);
  r.material('steel');
  r.mesh(meshes.trim, 0, 0, 0, STEEL_TRIM);

  // 4 articulated wheels (front wheels visibly turn with `delta` even when v === 0)
  const trackHalf = spec.halfWidth - 0.1;
  for (let axle = 0; axle < 2; axle++) {
    const ax = axle === 0 ? 0 : spec.wheelbase;
    const steer = axle === 0 ? 0 : -car.delta;
    for (let side = -1; side <= 1; side += 2) {
      r.push();
      r.translate(ax, 0.33, side * trackHalf);
      r.rotateY(steer);
      r.rotateX(Math.PI / 2);
      r.material('rubber');
      r.cylinder(0, 0, 0, 0.33, 0.24, PALETTE.tire);
      r.material('steel');
      r.cylinder(0, side * 0.11, 0, 0.19, 0.05, HUB_STEEL);
      r.pop();
    }
  }

  // Headlights, brake lamps, reverse lamps, indicators
  const frontX = spec.wheelbase + spec.frontOverhang - 0.04;
  const rearX = -spec.rearOverhang + 0.03;
  for (let side = -1; side <= 1; side += 2) {
    const lz = side * (spec.halfWidth - 0.26);
    r.material('enamel');
    r.glow(dark ? 1.45 : 0.45);
    r.box(frontX, 0.44, lz, 0.08, 0.12, 0.28, PALETTE.headLight, 0.01);
    if (dark) r.halo(frontX + 0.18, 0.44, lz, 0.9, HALO_HEAD);

    const rearCol: Color = reversing ? PALETTE.reverseLight : braking ? PALETTE.brake : PALETTE.vermilionDeep;
    r.glow(reversing || braking ? 1.2 : 0.15);
    r.box(rearX, 0.48, lz, 0.08, 0.12, 0.28, rearCol, 0.01);

    if (turning && ((car.delta < 0 && side < 0) || (car.delta > 0 && side > 0))) {
      r.glow(1.3);
      r.box(frontX + 0.02, 0.44, side * (spec.halfWidth - 0.12), 0.08, 0.08, 0.1, PALETTE.amber, 0.01);
    }
    r.glow(0);
  }
  r.pop();
}

function drawBerth3d(r: Renderer3D, stage: StageDef, lockGlow: number): void {
  const { berth } = stage;
  const col = lockGlow > 0 ? BERTH_LOCK : BERTH_LINE;
  r.push();
  r.translate(berth.cx, 0.022, berth.cz);
  r.rotateY(-berth.theta);
  r.material('enamel');
  r.glow(lockGlow > 0 ? 0.5 + lockGlow * 0.5 : 0.08);
  const hw = berth.width / 2;
  const hl = berth.length / 2;
  r.box(0, 0, -hw, berth.length, 0.016, 0.12, col, 0);
  r.box(0, 0, hw, berth.length, 0.016, 0.12, col, 0);
  r.box(-hl, 0, 0, 0.12, 0.016, berth.width, col, 0);
  r.box(hl, 0, 0, 0.12, 0.016, berth.width, col, 0);
  // Painted orientation chevron inside berth
  for (let s = -1; s <= 1; s += 2) {
    r.push();
    r.translate(0.28, 0, s * 0.36);
    r.rotateY(s * 0.65);
    r.box(0, 0, 0, 0.96, 0.016, 0.12, col, 0);
    r.pop();
  }
  r.glow(0);
  r.pop();
}

function drawGuideArcs3d(r: Renderer3D, stage: StageDef, car: CarState): void {
  const guideLen = LEVEL_GUIDE_LENGTH[stage.level];
  if (guideLen <= 0) return;
  const spec = VEHICLES[stage.vehicle];
  const dir = car.v < -0.05 || car.heldDrive < 0 || car.pulseDir < 0 ? -1 : 1;
  const steps = 8;
  const ds = (guideLen / steps) * dir;
  const trackHalf = spec.halfWidth - 0.14;
  let x = car.x, z = car.z, th = car.theta;
  const k = Math.tan(car.delta) / spec.wheelbase;

  r.material('brass');
  r.glow(0.35);
  for (let i = 0; i < steps; i++) {
    const ct = Math.cos(th), st = Math.sin(th);
    const nx = x + ds * ct;
    const nz = z + ds * st;
    const nth = th + ds * k;
    const mx = (x + nx) / 2;
    const mz = (z + nz) / 2;
    const segLen = Math.abs(ds) * 0.82;
    for (let s = -1; s <= 1; s += 2) {
      const sz = s * trackHalf;
      r.push();
      r.translate(mx - sz * st, 0.03, mz + sz * ct);
      r.rotateY(-th);
      r.box(0, 0, 0, segLen, 0.014, 0.08, GUIDE_BRASS, 0);
      r.pop();
    }
    x = nx;
    z = nz;
    th = nth;
  }
  r.glow(0);
}

export interface SceneView3D {
  fit(layout: Layout): void;
  update(carX: number, dt: number): void;
  draw(r3: Renderer3D, stage: StageDef, car: CarState, showHint: boolean, lockGlow: number, time: number): void;
}

const yawFor = (carX: number): number => Math.max(-0.08, Math.min(0.08, carX * 0.012));

export function createSceneView3D(startX: number): SceneView3D {
  let camera: CameraRig = createPerspectiveCamera({ width: 360, height: 540 }, { distance: 26, pitch: PITCH, fov: 46 * DEG, near: 2, far: 120 });
  let yaw = yawFor(startX);

  return {
    fit(layout) {
      const fov = layout.wide ? 42 * DEG : 46 * DEG;
      const halfV = Math.tan(fov / 2);
      const halfH = halfV * (layout.width / layout.height);
      const distW = 8.4 / halfH;
      const distH = 6.6 / (halfV * Math.sin(PITCH));
      const distance = Math.max(distW, distH);
      const targetZ = layout.wide ? 0.95 : 1.85;
      camera = createPerspectiveCamera(layout, {
        area: { x: 0, y: 0, width: layout.width, height: layout.height },
        target: [0, 0.25, targetZ],
        distance,
        pitch: PITCH,
        fov,
        near: 2,
        far: distance * 5,
      });
    },
    update(carX, dt) {
      yaw = approach(yaw, yawFor(carX), 3, dt);
    },
    draw(r3, stage, car, showHint, lockGlow, time) {
      const dark = r3.theme.dark;
      camera.turnTo(r3.reducedMotion ? 0 : yaw, PITCH);
      r3.begin(camera, dark ? NIGHT_LOOK : DAY_LOOK);

      const bakeKey = `${stage.index}:${stage.level}:${dark ? 'd' : 'l'}`;
      r3.still('quay', bake, (b) => drawStaticQuay(b, stage, dark), bakeKey);

      drawBerth3d(r3, stage, lockGlow);
      drawGuideArcs3d(r3, stage, car);

      if (showHint) {
        const spec = VEHICLES[stage.vehicle];
        r3.push();
        r3.translate(stage.hint.x, 0, stage.hint.z);
        r3.rotateY(-stage.hint.theta);
        r3.material('brass');
        r3.glow(0.45);
        r3.box(spec.centerOffset, 0.42, 0, spec.halfLength * 1.9, 0.56, spec.halfWidth * 1.9, withAlpha(PALETTE.brass, 0.32), 0.06);
        r3.glow(0);
        r3.pop();
      }

      if (dark) {
        for (const sx of [-1, 1]) {
          r3.halo(sx * (QUAY_HALF_W - 0.25), 2.32, -(QUAY_HALF_D + 0.22), 2.0, HALO_LAMP);
        }
      }

      drawPlayerCar(r3, stage, car, time, dark);

      if (car.bumpFlash > 0) {
        r3.halo(car.bumpX, 0.5, car.bumpZ, 1.3 * car.bumpFlash, withAlpha(PALETTE.amber, car.bumpFlash * 0.7));
      }
      // Keep TRIM_DARK referenced cleanly
      void TRIM_DARK;
    },
  };
}
