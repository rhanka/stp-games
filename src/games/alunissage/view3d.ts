import { bake } from '../../gl3d/bake';
import { orbit, perspective } from '../../gl3d/matrix';
import type { Mood } from '../../gl3d/moods';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { FOOT_SPAN, LEG_H, padCenterAt, terrainClearance, WORLD_W } from './rules';
import { DUST_COUNT, type DrawState, PAL } from './view2d';

const FOV = 0.72;
const PITCH = 0.08;
const TAN_HALF_FOV = Math.tan(FOV * 0.5);
const STAGE_MIN: readonly [number, number, number] = [-10, -28, -32];
const STAGE_MAX: readonly [number, number, number] = [WORLD_W + 10, 110, 20];

// Crisp airless lunar sunlight with cool earthshine fill (neutral white, zero pink shift).
const MOOD_EVENING: Mood = {
  key: { direction: [-0.68, 0.58, 0.45], color: [1.65, 1.62, 1.56], soft: 0.14 },
  shadow: 0.72,
  sky: [0.14, 0.21, 0.34],
  bounce: [0.09, 0.11, 0.15],
  rim: { direction: [0.52, 0.35, -0.78], color: [0.36, 0.54, 0.84] },
  window: { direction: [-0.42, 0.62, 0.66], outer: 0.94, inner: 0.99, color: [1.6, 1.65, 1.78] },
  occlusion: { radius: 0.6, strength: 0.68 },
  exposure: 1.05,
  saturation: 1.08,
  vignette: 0.14,
  shine: 0.26,
  backdrop: {
    top: [0.008, 0.014, 0.032],
    middle: [0.018, 0.032, 0.068],
    bottom: [0.012, 0.020, 0.040],
    horizon: 0.42,
  },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.66, 0.62, 0.42], color: [1.85, 1.82, 1.76], soft: 0.16 },
  shadow: 0.62,
  sky: [0.24, 0.34, 0.50],
  bounce: [0.16, 0.19, 0.24],
  rim: { direction: [0.52, 0.35, -0.78], color: [0.32, 0.46, 0.72] },
  window: { direction: [-0.44, 0.62, 0.64], outer: 0.94, inner: 0.99, color: [1.8, 1.84, 1.92] },
  occlusion: { radius: 0.55, strength: 0.60 },
  exposure: 1.02,
  saturation: 1.06,
  vignette: 0.08,
  shine: 0.28,
  backdrop: {
    top: [0.025, 0.048, 0.105],
    middle: [0.055, 0.098, 0.185],
    bottom: [0.038, 0.062, 0.115],
    horizon: 0.44,
  },
};

const LOOK_EVENING: SceneLook = {
  mood: MOOD_EVENING,
  background: PAL.skyTopNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'alunissage',
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: PAL.skyTopDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'alunissage',
};

interface LunarMeshes {
  body: Mesh;
  bell: Mesh;
  plume: Mesh;
  dish: Mesh;
}

let cachedMeshes: LunarMeshes | null = null;
function meshesOf(): LunarMeshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    body: lathe(
      [
        [1.18, -0.62],
        [1.46, -0.35],
        [1.46, 0.45],
        [1.18, 0.64],
        [0.01, 0.64],
        [0.01, -0.62],
        [1.18, -0.62],
      ],
      8,
    ),
    bell: lathe(
      [
        [0.64, -1.28],
        [0.44, -0.84],
        [0.28, -0.58],
        [0.01, -0.58],
        [0.01, -1.28],
        [0.64, -1.28],
      ],
      14,
    ),
    plume: lathe(
      [
        [0.01, -2.9],
        [0.54, -0.2],
        [0.44, 0],
        [0.01, 0],
        [0.01, -2.9],
      ],
      12,
    ),
    dish: lathe(
      [
        [0.01, 0],
        [0.28, 0.04],
        [0.44, 0.16],
        [0.40, 0.19],
        [0.01, 0.05],
        [0.01, 0],
      ],
      12,
    ),
  };
  return cachedMeshes;
}

export interface LunarCamera {
  readonly camera: Camera;
  readonly proj: Float32Array;
  readonly view: Float32Array;
  area: { x: number; y: number; width: number; height: number };
}

export function createLunarCamera(layout: Layout): LunarCamera {
  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const area = { x: 0, y: 0, width: layout.width, height: layout.height };
  return {
    camera: { views: [{ projection: proj, view, area }] },
    proj,
    view,
    area,
  };
}

export function updateLunarCamera(lc: LunarCamera, layout: Layout, st: DrawState): void {
  const W = layout.width;
  const H = layout.height;
  lc.area.width = W;
  lc.area.height = H;
  const aspect = W / Math.max(1, H);
  const dist = st.camera.halfH / TAN_HALF_FOV;
  perspective(lc.proj, FOV, aspect, 1.5, 220);
  orbit(lc.view, st.camera.camX, st.camera.camY, 0, 0, PITCH, dist);
}

const farPts = Array.from({ length: 18 }, (_, i) => ({
  x: -10 + (i / 17) * (WORLD_W + 20),
  y: 42 + Math.sin(i * 0.95 + 0.5) * 10 + Math.cos(i * 2.1) * 4.5,
}));
const midPts = Array.from({ length: 20 }, (_, i) => ({
  x: -6 + (i / 19) * (WORLD_W + 12),
  y: 28 + Math.sin(i * 1.2 + 2.0) * 7.5 + Math.cos(i * 2.6) * 3.5,
}));
const bakedStars = Array.from({ length: 42 }, (_, i) => ({
  x: -8 + (((i * 73 + 19) % 97) / 97) * (WORLD_W + 16),
  y: 44 + (((i * 41 + 11) % 89) / 89) * 58,
  r: i % 5 === 0 ? 0.34 : 0.2,
}));

let stState: DrawState | null = null;
let stDark = true;

function drawTerrainPlane3D(
  r: Renderer3D,
  pts: readonly { readonly x: number; readonly y: number }[],
  z: number,
  depth: number,
  wallCol: readonly [number, number, number, number],
  topCol: readonly [number, number, number, number] | null,
) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy);
    if (segLen < 0.05) continue;
    const mx = (a.x + b.x) * 0.5;
    const minY = Math.min(a.y, b.y);
    const botY = -26;
    const wallH = Math.max(0.5, (a.y + b.y) * 0.5 - botY);
    r.material('stone', i * 0.7);
    r.box(mx, botY + wallH * 0.5, z, dx + 0.14, wallH, depth, wallCol, 0);
    if (topCol) {
      r.push();
      r.translate(mx, (a.y + b.y) * 0.5 - 0.35, z);
      r.rotateZ(Math.atan2(dy, dx));
      r.box(0, 0, 0, segLen + 0.25, Math.max(1.1, Math.min(2.2, minY * 0.2)), depth + 0.24, topCol, 0);
      r.pop();
    }
  }
}

function drawStaticLunar(r: Renderer3D): void {
  const s = stState!;
  const dark = stDark;

  // Opaque shapes only inside `still` (translucent halos are drawn per frame).
  r.push();
  r.glow(0.95);
  r.material('matte');
  for (let i = 0; i < bakedStars.length; i++) {
    const st = bakedStars[i];
    r.sphere(st.x, st.y, -28, st.r, PAL.starSolid);
  }
  r.pop();

  const ex = WORLD_W * 0.62;
  const ey = 72;
  const ez = -24;
  r.material('glass');
  r.sphere(ex, ey, ez, 9.2, PAL.earthOcean);
  r.material('matte');
  r.sphere(ex - 3.2, ey - 1.4, ez + 6.4, 3.6, PAL.earthLand);
  r.sphere(ex + 2.8, ey + 2.0, ez + 6.8, 2.8, PAL.earthLand);
  r.push();
  r.translate(ex, ey + 1.2, ez);
  r.rotateZ(0.28);
  r.scale(9.6, 0.9, 9.6);
  r.cylinder(0, 0, 0, 1, 1, PAL.earthCloudSolid);
  r.pop();

  drawTerrainPlane3D(r, farPts, -18, 4.0, dark ? PAL.farRidgeNight : PAL.farRidgeDay, null);
  drawTerrainPlane3D(r, midPts, -9, 3.8, dark ? PAL.midRidgeNight : PAL.midRidgeDay, null);
  drawTerrainPlane3D(
    r,
    s.sector.points,
    0,
    4.6,
    dark ? PAL.rockBodyNight : PAL.rockBodyDay,
    dark ? PAL.rockTopNight : PAL.rockTopDay,
  );

  r.material('stone', 9);
  r.box(-4, 42, -3, 8, 120, 14, dark ? PAL.rockShadeNight : PAL.rockShadeDay, 0);
  r.box(WORLD_W + 4, 42, -3, 8, 120, 14, dark ? PAL.rockShadeNight : PAL.rockShadeDay, 0);

  if (s.sector.padMoveAmp > 0) {
    const rw = s.sector.padMoveAmp * 2 + s.sector.padW + 1.6;
    r.material('steel');
    r.box(s.sector.padBaseX, s.sector.padY - 0.55, 0, rw, 0.4, 3.2, PAL.steelLo, 0);
    r.box(s.sector.padBaseX, s.sector.padY - 0.85, -1.2, rw, 0.25, 0.4, PAL.steel, 0);
    r.box(s.sector.padBaseX, s.sector.padY - 0.85, 1.2, rw, 0.25, 0.4, PAL.steel, 0);
  }
}

export function drawMoon3D(r: Renderer3D, lc: LunarCamera, st: DrawState, layoutKey: string): void {
  const dark = r.theme.dark;
  const m = meshesOf();
  stState = st;
  stDark = dark;
  const staticKey = `${dark ? 'n' : 'd'}:${st.sector.seed}:${st.sector.index}:${layoutKey}`;

  r.begin(lc.camera, dark ? LOOK_EVENING : LOOK_DAY);
  r.still('lunar-static', bake, drawStaticLunar, staticKey);

  r.halo(WORLD_W * 0.62, 72, -24, 29, PAL.earthHalo);

  const pc = padCenterAt(st.sector, st.craft.time);
  const py = st.sector.padY;
  const pw = st.sector.padW;
  const envOk =
    Math.abs(st.craft.vy) <= st.sector.maxVy &&
    Math.abs(st.craft.vx) <= st.sector.maxVx + st.sector.padMoveAmp * st.sector.padMoveOmega &&
    Math.abs(st.craft.theta) <= st.sector.maxTilt;
  const beaconCol = envOk ? PAL.padBeaconOk : PAL.padAmber;

  r.material('steel');
  r.box(pc, py - 0.22, 0, pw, 0.48, 3.8, PAL.padDeck, 0);
  r.material('brass');
  r.box(pc, py + 0.04, 1.82, pw, 0.14, 0.22, PAL.padEdge, 0);
  r.box(pc, py + 0.04, -1.82, pw, 0.14, 0.22, PAL.padEdge, 0);
  for (let side = -1; side <= 1; side += 2) {
    const mx = pc + side * (pw * 0.5 - 0.22);
    r.material('steel');
    r.cylinder(mx, py + 1.15, 0, 0.18, 2.3, PAL.steel);
    r.push();
    r.glow(0.95);
    r.material('enamel');
    r.sphere(mx, py + 2.45, 0, 0.36, beaconCol);
    r.pop();
    r.halo(mx, py + 2.45, 0, 2.9, PAL.padBeaconHalo);
  }
  const bob = r.reducedMotion ? 0 : Math.sin(st.time * 4) * 0.35;
  r.push();
  r.translate(pc, py + 3.8 + bob, 0);
  r.rotateZ(Math.PI);
  r.glow(0.75);
  r.material('enamel');
  r.cone(0, 0, 0, 0.72, 1.25, beaconCol);
  r.pop();

  if (st.sector.pickup && !st.craft.pickupTaken) {
    const spin = r.reducedMotion ? 0 : st.time * 1.4;
    r.push();
    r.translate(st.sector.pickup.x, st.sector.pickup.y, 0);
    r.rotateY(spin);
    r.glow(0.65);
    r.material('brass');
    r.cylinder(0, 0, 0, 0.65, 1.65, PAL.pickupCore);
    r.material('steel');
    r.cylinder(0, 0.85, 0, 0.72, 0.16, PAL.steelHi);
    r.cylinder(0, -0.85, 0, 0.72, 0.16, PAL.steelHi);
    r.pop();
    r.halo(st.sector.pickup.x, st.sector.pickup.y, 0, 3.8, PAL.pickupHalo);
  }

  const alt = terrainClearance(st.sector, st.craft.x, st.craft.y, st.craft.time);
  const groundY = st.craft.y - LEG_H - alt;
  if (alt < 28) {
    const sw = 2.6 + alt * 0.22;
    r.shadow(st.craft.x, groundY + 0.08, 0, sw * 1.8, sw * 1.1);
    r.halo(st.craft.x, groundY + 0.12, 0, sw * 1.5, PAL.spotPatch, true);
    r.push();
    r.translate(st.craft.x, groundY + alt * 0.5, 0);
    r.material('glass');
    r.cone(0, 0, 0, sw * 0.85, Math.max(0.4, alt), PAL.spotCone);
    r.pop();
  }

  if (!r.reducedMotion) {
    r.material('matte');
    for (let i = 0; i < DUST_COUNT; i++) {
      if (st.dust.life[i] <= 0) continue;
      const t = 1 - st.dust.life[i] / Math.max(0.01, st.dust.maxLife[i]);
      r.sphere(st.dust.x[i], st.dust.y[i], (i % 3 - 1) * 0.4, 0.35 + t * 0.85, PAL.dustCol);
    }
  }

  const damaged = st.phase === 'crash';
  const footY = -LEG_H + st.strutCompress;
  r.push();
  r.translate(st.craft.x, st.craft.y, 0);
  r.rotateZ(st.craft.theta);

  r.material('brass', 1.2);
  r.mesh(m.body, 0, 0, 0, damaged ? PAL.crashTint : PAL.foil);
  r.box(0, 0, 1.38, 1.35, 0.9, 0.12, damaged ? PAL.crashTint : PAL.foilHi, 0);
  r.box(0, 0, -1.38, 1.35, 0.9, 0.12, damaged ? PAL.crashTint : PAL.foilLo, 0);

  r.material('steel');
  r.sphere(0, 0.35, 0, 0.92, PAL.steel);
  r.material('brass');
  r.cylinder(0, 0.65, 0, 0.98, 0.14, PAL.foilLo);

  r.material('steel');
  r.mesh(m.bell, 0, 0, 0, PAL.steelLo);

  r.material('ceramic');
  r.box(0, 1.28, 0, 1.56, 1.18, 1.44, PAL.cabin, 0);
  r.box(0, 1.92, 0, 1.22, 0.18, 1.14, PAL.cabinLo, 0);
  r.material('glass');
  r.box(-0.36, 1.4, 0.74, 0.42, 0.34, 0.08, PAL.visor, 0);
  r.box(0.36, 1.4, 0.74, 0.42, 0.34, 0.08, PAL.visor, 0);
  r.material('steel');
  r.sphere(-0.98, 1.28, 0, 0.16, PAL.steelLo);
  r.sphere(0.98, 1.28, 0, 0.16, PAL.steelLo);

  r.cylinder(0.46, 2.28, 0.12, 0.06, 0.95, PAL.steelHi);
  r.push();
  r.translate(0.54, 2.74, 0.12);
  r.rotateZ(-0.55);
  r.material('brass');
  r.mesh(m.dish, 0, 0, 0, PAL.foilHi);
  r.pop();

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const sx = Math.cos(a);
    const sz = Math.sin(a);
    const fx = sx * FOOT_SPAN;
    const fz = sz * FOOT_SPAN * 0.85;
    r.push();
    r.translate((sx * 0.95 + fx) * 0.5, (-0.28 + footY) * 0.5, (sz * 0.95 + fz) * 0.5);
    r.rotateY(-a);
    r.rotateZ(0.32);
    r.material('steel');
    r.cylinder(0, 0, 0, 0.095, Math.hypot(FOOT_SPAN - 0.95, footY + 0.28), PAL.steel);
    r.pop();
    r.material('brass');
    r.cylinder(fx, footY, fz, 0.36, 0.12, PAL.foilHi);
  }

  r.material('steel');
  r.box(0.42, 0.05, 1.48, 0.06, 1.25, 0.06, PAL.steelHi, 0);
  r.box(0.76, 0.05, 1.48, 0.06, 1.25, 0.06, PAL.steelHi, 0);
  for (let rung = 0; rung < 4; rung++) {
    r.box(0.59, -0.45 + rung * 0.32, 1.48, 0.34, 0.05, 0.06, PAL.steelHi, 0);
  }

  if (st.thrust > 0 && st.craft.fuel > 0 && st.phase !== 'crash') {
    const flicker = r.reducedMotion ? 1 : 0.88 + Math.sin(st.time * 48) * 0.14;
    const pScaleY = (0.9 + st.thrust * 0.95) * flicker;
    r.push();
    r.translate(0, -1.28, 0);
    r.scale(1.0 + st.thrust * 0.35, pScaleY, 1.0 + st.thrust * 0.35);
    r.glow(1.0);
    r.material('glass');
    r.mesh(m.plume, 0, 0, 0, PAL.plumeOuter);
    r.scale(0.55, 0.65, 0.55);
    r.mesh(m.plume, 0, 0, 0, PAL.plumeCore);
    r.pop();
    r.halo(0, -2.0, 0, 5.2 + st.thrust * 2.5, PAL.plumeHalo);
  }

  r.pop();
}
