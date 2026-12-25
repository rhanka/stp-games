import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Layout, MAP_H, MAP_W } from './layout';
import { type Launch, launchVelocity, type Matter, moonPos } from './rules';
import { type DrawState, hex, PAL } from './view2d';

const PITCH = 1.12;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const Z_STEP = 1 / SIN_P;

const STAGE_MIN: readonly [number, number, number] = [-9, -0.6, -12];
const STAGE_MAX: readonly [number, number, number] = [9, 3.0, 12];

// Warm brass observatory lamp from one side, crisp contact shadows, restrained saturation so inks keep their hue.
const MOOD_EVENING: Mood = {
  key: { direction: [-0.56, 0.78, 0.28], color: [1.55, 1.38, 1.16], soft: 0.08 },
  shadow: 0.68,
  sky: [0.22, 0.28, 0.38],
  bounce: [0.16, 0.14, 0.12],
  rim: { direction: [0.58, 0.42, -0.7], color: [0.46, 0.56, 0.72] },
  window: { direction: [-0.25, 0.76, -0.6], outer: 0.92, inner: 0.985, color: [1.4, 1.45, 1.55] },
  occlusion: { radius: 0.5, strength: 0.75 },
  exposure: 1.05,
  saturation: 1.02,
  vignette: 0.22,
  shine: 0.18,
  backdrop: {
    top: [0.025, 0.03, 0.04],
    middle: [0.055, 0.06, 0.072],
    bottom: [0.02, 0.022, 0.028],
    horizon: 0.35,
  },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.52, 0.8, 0.3], color: [1.65, 1.58, 1.46], soft: 0.1 },
  shadow: 0.6,
  sky: [0.42, 0.48, 0.56],
  bounce: [0.24, 0.22, 0.19],
  rim: { direction: [0.52, 0.44, -0.72], color: [0.36, 0.42, 0.5] },
  window: { direction: [-0.36, 0.72, -0.58], outer: 0.93, inner: 0.985, color: [1.6, 1.62, 1.65] },
  occlusion: { radius: 0.46, strength: 0.68 },
  exposure: 0.98,
  saturation: 1.04,
  vignette: 0.12,
  shine: 0.22,
  backdrop: {
    top: [0.14, 0.17, 0.2],
    middle: [0.24, 0.27, 0.3],
    bottom: [0.16, 0.17, 0.18],
    horizon: 0.36,
  },
};

const LOOK_EVENING: SceneLook = {
  mood: MOOD_EVENING,
  background: PAL.oakNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'en-orbite',
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: PAL.oakDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'en-orbite',
};

const C = {
  oakDark: hex(0x2d2016),
  oakDay: hex(0x523925),
  slateDark: hex(0x1b242e),
  slateDay: hex(0x2a3743),
  grid: hex(0x8d723e),
  brass: hex(0xc0974b),
  brassDark: hex(0x5e4621),
  brassBright: hex(0xe6c77c),
  steel: hex(0xd0dae2),
  ivory: hex(0xf2e7cd),
  ivoryDim: hex(0xbfb298),
  enamel: hex(0x2a76b0),
  enamelBright: hex(0x5bb2ec),
  enamelGlow: [0.24, 0.64, 0.92, 0.42] as const,
  lanternAmber: hex(0xffd870),
  lanternHalo: [1.0, 0.82, 0.36, 0.48] as const,
  lanternLit: hex(0x74d494),
  lanternLitHalo: [0.36, 0.86, 0.54, 0.4] as const,
  darkStar: hex(0x161920),
  darkEdge: hex(0x636f84),
  dustTray: hex(0x8b734e),
  dustSand: hex(0xb39a72),
  moon: hex(0xc8cfdc),
  hintArrow: [0.76, 0.92, 0.82, 0.85] as const,
  lastArrow: [0.85, 0.78, 0.62, 0.62] as const,
  aimLine: hex(0xe6c87a),
  danger: hex(0xd85c48),
};

interface Meshes {
  ring: Mesh;
  enamelHoop: Mesh;
  octa: Mesh;
  dart: Mesh;
}

function buildFlatRingMesh(inner: number, outer: number, thick: number, sides = 36): Mesh {
  return lathe([
    [inner, 0],
    [outer, 0],
    [outer, thick],
    [inner, thick],
    [inner, 0],
  ], sides);
}

function buildTorusMesh(major: number, minor: number, sides = 32): Mesh {
  const prof: [number, number][] = [];
  const seg = 12;
  for (let i = 0; i <= seg; i++) {
    const a = (i * Math.PI * 2) / seg;
    prof.push([major + Math.cos(a) * minor, Math.sin(a) * minor]);
  }
  return lathe(prof, sides);
}

function buildOctaMesh(): Mesh {
  // Faceted black star ball: 8 crisp flat triangles around origin.
  const v = [
    [0, 1, 0], [0, -1, 0],
    [1, 0, 0], [-1, 0, 0],
    [0, 0, 1], [0, 0, -1],
  ];
  const faces = [
    [0, 4, 2], [0, 2, 5], [0, 5, 3], [0, 3, 4],
    [1, 2, 4], [1, 5, 2], [1, 3, 5], [1, 4, 3],
  ];
  const pts: number[][] = [];
  const idx: number[] = [];
  for (let i = 0; i < faces.length; i++) {
    const [a, b, c] = faces[i];
    const p0 = v[a];
    const p1 = v[b];
    const p2 = v[c];
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const wx = p2[0] - p0[0], wy = p2[1] - p0[1], wz = p2[2] - p0[2];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const base = pts.length;
    pts.push(
      [p0[0], p0[1], p0[2], nx / len, ny / len, nz / len],
      [p1[0], p1[1], p1[2], nx / len, ny / len, nz / len],
      [p2[0], p2[1], p2[2], nx / len, ny / len, nz / len],
    );
    idx.push(base, base + 1, base + 2);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

function buildDartMesh(): Mesh {
  // Sleek brass dart along -Z (nose at z = -0.55).
  const pts: number[][] = [];
  const idx: number[] = [];
  const tri = (p0: number[], p1: number[], p2: number[]) => {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const wx = p2[0] - p0[0], wy = p2[1] - p0[1], wz = p2[2] - p0[2];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const base = pts.length;
    pts.push(
      [p0[0], p0[1], p0[2], nx / len, ny / len, nz / len],
      [p1[0], p1[1], p1[2], nx / len, ny / len, nz / len],
      [p2[0], p2[1], p2[2], nx / len, ny / len, nz / len],
    );
    idx.push(base, base + 1, base + 2);
  };
  const nose = [0, 0.04, -0.56];
  const l = [-0.24, 0.0, 0.28];
  const r = [0.24, 0.0, 0.28];
  const top = [0, 0.14, 0.18];
  const bot = [0, -0.05, 0.2];
  const fin = [0, 0.3, 0.34];
  tri(nose, top, r);
  tri(nose, l, top);
  tri(nose, r, bot);
  tri(nose, bot, l);
  tri(top, l, r);
  tri(bot, r, l);
  tri([0, 0.08, -0.1], fin, [0, 0.08, 0.26]);
  tri([0, 0.08, 0.26], fin, [0, 0.08, -0.1]);
  return fit({ points: pts, indices: idx }, [], []);
}

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    ring: buildFlatRingMesh(0.92, 1.0, 0.04, 36),
    enamelHoop: buildTorusMesh(1.0, 0.14, 32),
    octa: buildOctaMesh(),
    dart: buildDartMesh(),
  };
  return cachedMeshes;
}

function matterColor(m: Matter): readonly [number, number, number, number] {
  if (m === 'glass') return PAL.glass;
  if (m === 'copper') return PAL.copper;
  if (m === 'ivory') return PAL.ivoryBody;
  return PAL.stone;
}

function matterMat(m: Matter): 'stone' | 'glass' | 'brass' | 'ceramic' {
  if (m === 'glass') return 'glass';
  if (m === 'copper') return 'brass';
  if (m === 'ivory') return 'ceramic';
  return 'stone';
}

export function orreryCamera(layout: Layout): Camera {
  const W = layout.width;
  const H = layout.height;
  const b = layout.board;
  const tableW = layout.wide ? MAP_H : MAP_W;
  const scale = b.width / tableW;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const near = 0.5;
  const far = 56;
  const dist = 18;
  const view = new Float32Array([
    1, 0, 0, 0,
    0, COS_P, SIN_P, 0,
    0, -SIN_P, COS_P, 0,
    0, 0, -dist, 1,
  ]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

function worldXZ(wide: boolean, ux: number, uy: number): readonly [number, number] {
  if (!wide) return [ux - MAP_W / 2, (uy - MAP_H / 2) * Z_STEP];
  return [MAP_H - uy - MAP_H / 2, (ux - MAP_W / 2) * Z_STEP];
}

let stState: DrawState | null = null;
let stWide = false;
let stDark = true;

function drawStaticOrrery(r: Renderer3D) {
  const s = stState!;
  const wide = stWide;
  const dark = stDark;
  const m = meshesOf();
  const tableW = wide ? MAP_H : MAP_W;
  const tableD = (wide ? MAP_W : MAP_H) * Z_STEP;

  // Vast oak desk around the slate orrery plate.
  r.material('wood');
  r.box(0, -0.34, 0, 40, 0.3, 36, dark ? C.oakDark : C.oakDay, 0);

  // Dark slate plate framed in aged brass.
  r.material('brass');
  r.box(0, -0.1, 0, tableW + 0.56, 0.2, tableD + 0.56, C.brassDark, 0.04);
  r.box(0, -0.08, 0, tableW + 0.4, 0.2, tableD + 0.4, C.brass, 0.03);
  r.material('stone');
  r.box(0, -0.06, 0, tableW, 0.16, tableD, dark ? C.slateDark : C.slateDay, 0.02);

  // Thin engraved brass meridian and parallel bars.
  const cols = wide ? 14 : 9;
  const rows = wide ? 9 : 14;
  r.material('brass');
  for (let c = 1; c < cols; c++) {
    r.box(-tableW / 2 + c, 0.022, 0, 0.018, 0.008, tableD - 0.1, C.grid, 0);
  }
  for (let rw = 1; rw < rows; rw++) {
    r.box(0, 0.022, -tableD / 2 + rw * Z_STEP, tableW - 0.1, 0.008, 0.018, C.grid, 0);
  }

  // Launch brass compass rose ring.
  const [lx, lz] = worldXZ(wide, s.level.launch.x, s.level.launch.y);
  r.push();
  r.translate(lx, 0.02, lz);
  r.scale(0.58, 1, 0.58 * Z_STEP);
  r.material('brass');
  r.mesh(m.ring, 0, 0, 0, C.brassBright);
  r.pop();

  // Blue enamel arrival ring standing upright on brass feet.
  const [tx, tz] = worldXZ(wide, s.level.target.x, s.level.target.y);
  const tr = s.ringRadius;
  r.push();
  r.translate(tx, tr + 0.06, tz);
  r.material('brass');
  r.box(-tr * 0.65, -tr, 0, 0.12, 0.14, 0.24, C.brassDark, 0.02);
  r.box(tr * 0.65, -tr, 0, 0.12, 0.14, 0.24, C.brassDark, 0.02);
  r.material('enamel');
  r.rotateX(Math.PI / 2);
  r.scale(tr, tr, tr);
  r.mesh(m.enamelHoop, 0, 0, 0, C.enamel);
  r.pop();

  // Dust cloud sand trays, brass moon tracks, and stationary bodies.
  for (let i = 0; i < s.level.bodies.length; i++) {
    const b = s.level.bodies[i];
    if (b.kind === 'dust') {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      r.material('brass');
      r.push();
      r.translate(bx, 0.025, bz);
      r.scale(b.r, 1, b.r * Z_STEP);
      r.mesh(m.ring, 0, 0, 0, C.brassDark);
      r.pop();
      r.material('stone');
      r.push();
      r.translate(bx, 0.02, bz);
      r.scale(b.r * 0.96, 1, b.r * 0.96 * Z_STEP);
      r.cylinder(0, 0, 0, 1, 0.03, C.dustSand);
      r.cylinder(0, 0.016, 0, 0.72, 0.01, C.dustTray);
      r.pop();
    } else if (b.kind === 'moon') {
      const [bx, bz] = worldXZ(wide, b.cx, b.cy);
      r.material('brass');
      r.push();
      r.translate(bx, 0.03, bz);
      r.scale(b.orbitR, 1, b.orbitR * Z_STEP);
      r.mesh(m.ring, 0, 0, 0, C.brass);
      r.pop();
      r.cylinder(bx, 0.08, bz, 0.12, 0.12, C.brassDark);
    } else if (b.kind === 'dark') {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      // Outward chevron bars on the slate.
      r.material('brass');
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        r.push();
        r.translate(bx + Math.cos(a) * b.r * 1.55, 0.03, bz + Math.sin(a) * b.r * 1.55 * Z_STEP);
        r.rotateY(-a);
        r.box(0, 0, 0, 0.22, 0.02, 0.05, C.darkEdge, 0);
        r.pop();
      }
      // 4-prong brass claw holding the faceted black star.
      r.cylinder(bx, 0.08, bz, b.r * 0.45, 0.14, C.brassDark);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        r.push();
        r.translate(bx + Math.cos(a) * b.r * 0.68, b.r * 0.46, bz + Math.sin(a) * b.r * 0.68);
        r.rotateY(-a);
        r.rotateZ(-0.45);
        r.box(0, 0, 0, 0.08, b.r * 0.95, 0.08, C.brass, 0.015);
        r.pop();
      }
      r.material('matte');
      r.push();
      r.translate(bx, b.r * 0.95 + 0.12, bz);
      r.scale(b.r * 0.95);
      r.mesh(m.octa, 0, 0, 0, C.darkStar);
      r.pop();
    } else {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      // Inward puller brass ring(s).
      r.material('brass');
      r.push();
      r.translate(bx, 0.026, bz);
      r.scale(b.r * 1.55, 1, b.r * 1.55 * Z_STEP);
      r.mesh(m.ring, 0, 0, 0, C.brass);
      r.pop();
      if (b.kind === 'ringed') {
        r.push();
        r.translate(bx, 0.028, bz);
        r.scale(b.r * 2.05, 1, b.r * 2.05 * Z_STEP);
        r.mesh(m.ring, 0, 0, 0, C.brassBright);
        r.pop();
      }
      // Brass stand arm and collar.
      r.cylinder(bx, 0.06, bz, b.r * 0.36, 0.12, C.brassDark);
      r.cylinder(bx, b.r * 0.48, bz, 0.065, b.r * 0.9, C.brass);
      // Turned sphere of real matter.
      r.material(matterMat(b.matter));
      r.sphere(bx, b.r * 0.92 + 0.14, bz, b.r, matterColor(b.matter));
      if (b.kind === 'ringed') {
        r.push();
        r.translate(bx, b.r * 0.92 + 0.14, bz);
        r.rotateZ(b.ringTilt);
        r.rotateX(0.32);
        r.scale(b.r * 1.65, 1, b.r * 1.65);
        r.material('brass');
        r.mesh(m.ring, 0, 0, 0, C.ivory);
        r.pop();
      }
    }
  }
}

function drawArrow3D(r: Renderer3D, wide: boolean, ux: number, uy: number, launch: Launch, col: readonly [number, number, number, number]) {
  const [sx, sz] = worldXZ(wide, ux, uy);
  const v = launchVelocity(launch);
  const dx = wide ? -v.vy : v.vx;
  const dz = (wide ? v.vx : v.vy) * Z_STEP;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  const reach = 0.4 + launch.force * 1.75;
  const ang = -Math.atan2(dz, dx);
  r.push();
  r.translate(sx, 0.24, sz);
  r.rotateY(ang);
  r.material('brass');
  r.box(reach * 0.5, 0, 0, reach, 0.04, 0.06, col, 0.01);
  r.box(reach - 0.14, 0, -0.1, 0.28, 0.045, 0.055, col, 0.01);
  r.pop();
}

export function drawOrrery3D(r: Renderer3D, camera: Camera, st: DrawState, wide: boolean) {
  const dark = r.theme.dark;
  const m = meshesOf();
  stState = st;
  stWide = wide;
  stDark = dark;
  const staticKey = `${dark ? 'n' : 'd'}:${wide ? 'w' : 'u'}:${st.level.id}:${st.ringRadius}`;

  r.begin(camera, dark ? LOOK_EVENING : LOOK_DAY);
  r.still('orrery-static', bake, drawStaticOrrery, staticKey);

  // Soft cobalt halo around the blue enamel ring.
  const [tx, tz] = worldXZ(wide, st.level.target.x, st.level.target.y);
  r.halo(tx, st.ringRadius * 0.85, tz, st.ringRadius * 1.75, C.enamelGlow);

  // Moving moons on their brass orbital circles.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const b = st.level.bodies[i];
    if (b.kind !== 'moon') continue;
    const mp = moonPos(b, st.flightTime);
    const [mx, mz] = worldXZ(wide, mp.x, mp.y);
    r.shadow(mx, 0.035, mz, b.r * 2.1, b.r * 2.1);
    r.material('brass');
    r.cylinder(mx, 0.2, mz, 0.04, 0.34, C.brass);
    r.material('ceramic');
    r.sphere(mx, b.r * 0.8 + 0.36, mz, b.r, C.moon);
  }

  // Beacon lanterns (amber when waiting, emerald-gold once lit).
  for (let i = 0; i < st.level.beacons.length; i++) {
    const bc = st.level.beacons[i];
    const lit = (st.collectedMask & (1 << i)) !== 0;
    const [bx, bz] = worldXZ(wide, bc.x, bc.y);
    r.shadow(bx, 0.035, bz, 0.45, 0.45);
    r.material('brass');
    r.cylinder(bx, 0.14, bz, 0.04, 0.24, C.brassDark);
    r.push();
    r.glow(lit ? 0.6 : 0.95);
    r.material('glass');
    r.sphere(bx, 0.32, bz, 0.16, lit ? C.lanternLit : C.lanternAmber);
    r.pop();
    r.halo(bx, 0.32, bz, 0.62, lit ? C.lanternLitHalo : C.lanternHalo);
  }

  // Previous try ivory pin trail and arrows.
  r.material('ceramic');
  for (let i = 0; i < st.lastPath.length; i += 4) {
    const [px, pz] = worldXZ(wide, st.lastPath[i], st.lastPath[i + 1]);
    r.sphere(px, 0.09, pz, 0.055, C.ivoryDim);
  }
  if (st.lastLaunch) {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.lastLaunch, C.lastArrow);
  }
  if (st.hintShown) {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.level.answer, C.hintArrow);
  }

  // Aim preview beads.
  if (st.phase === 'aim') {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.aimLaunch, C.aimLine);
    r.material('brass');
    for (let i = 0; i < st.previewPath.length; i += 2) {
      const [px, pz] = worldXZ(wide, st.previewPath[i], st.previewPath[i + 1]);
      r.sphere(px, 0.22, pz, 0.06, C.brassBright);
    }
  } else {
    r.material('ceramic');
    for (let i = 0; i < st.livePath.length; i += 2) {
      const [px, pz] = worldXZ(wide, st.livePath[i], st.livePath[i + 1]);
      r.sphere(px, 0.1, pz, 0.065, C.ivory);
    }
  }

  // Brass dart craft.
  const [cx, cz] = worldXZ(wide, st.craftX, st.craftY);
  let dx = st.craftVx;
  let dy = st.craftVy;
  if (st.phase === 'aim') {
    const av = launchVelocity(st.aimLaunch);
    dx = av.vx;
    dy = av.vy;
  }
  const vx = wide ? -dy : dx;
  const vz = (wide ? dx : dy) * Z_STEP;
  const yaw = Math.atan2(-vx, -vz);
  r.shadow(cx, 0.035, cz, 0.56, 0.56);
  r.push();
  r.translate(cx, 0.34, cz);
  r.rotateY(yaw);
  r.scale(0.68);
  r.material('brass');
  r.mesh(m.dart, 0, 0, 0, st.phase === 'lost' ? C.danger : C.brassBright);
  r.pop();
}
