import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Layout, MAP_H, MAP_W } from './layout';
import { CRAFT_RADIUS, type Launch, launchVelocity, moonPos } from './rules';
import { buildStarChart, type DrawState, hex, inBoard, PAL } from './view2d';

const PITCH = 1.12;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const Z_STEP = 1 / SIN_P;

const STAGE_MIN: readonly [number, number, number] = [-9, -0.6, -12];
const STAGE_MAX: readonly [number, number, number] = [9, 3.0, 12];

// Gentle neutral-warm observatory lighting so the slate stays a uniform deep night blue by day and evening.
const MOOD_EVENING: Mood = {
  key: { direction: [-0.45, 0.84, 0.30], color: [1.32, 1.24, 1.14], soft: 0.09 },
  shadow: 0.56,
  pool: { full: 6.2, end: 16.5, rest: 0.68 },
  sky: [0.22, 0.29, 0.42],
  bounce: [0.14, 0.15, 0.18],
  rim: { direction: [0.55, 0.42, -0.72], color: [0.42, 0.56, 0.78] },
  window: { direction: [-0.28, 0.72, -0.63], outer: 0.96, inner: 0.992, color: [1.45, 1.50, 1.60] },
  occlusion: { radius: 0.45, strength: 0.62 },
  exposure: 1.06,
  saturation: 1.10,
  vignette: 0.16,
  shine: 0.22,
  backdrop: {
    top: [0.024, 0.030, 0.042],
    middle: [0.050, 0.058, 0.072],
    bottom: [0.020, 0.022, 0.030],
    horizon: 0.35,
  },
};

const MOOD_DAY: Mood = {
  key: { direction: [-0.46, 0.83, 0.31], color: [1.48, 1.44, 1.38], soft: 0.10 },
  shadow: 0.48,
  pool: { full: 7.0, end: 18.0, rest: 0.84 },
  sky: [0.38, 0.46, 0.58],
  bounce: [0.22, 0.22, 0.23],
  rim: { direction: [0.55, 0.42, -0.72], color: [0.34, 0.42, 0.54] },
  window: { direction: [-0.32, 0.72, -0.61], outer: 0.96, inner: 0.992, color: [1.65, 1.68, 1.72] },
  occlusion: { radius: 0.42, strength: 0.56 },
  exposure: 1.00,
  saturation: 1.08,
  vignette: 0.10,
  shine: 0.24,
  backdrop: {
    top: [0.14, 0.17, 0.21],
    middle: [0.23, 0.26, 0.30],
    bottom: [0.15, 0.16, 0.18],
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
  oakDark: hex(0x2a1e15),
  oakDay: hex(0x4e3724),
  slateDark: hex(0x162438),
  slateDay: hex(0x1f334d),
  gridDark: hex(0x3a4856),
  gridDay: hex(0x4b5c6c),
  starLine: hex(0x6b5c3e),
  starSmall: hex(0x7c7054),
  starMed: hex(0x96855c),
  starBig: hex(0xad9767),
  brass: hex(0xc49c4f),
  brassDark: hex(0x5a4420),
  brassBright: hex(0xe8ca7e),
  pullInner: hex(0x9c8248),
  pullMid: hex(0x72623c),
  pullOuter: hex(0x4a4c4d),
  steel: hex(0xdde6f0),
  steelDark: hex(0x7c8a98),
  steelGlint: [1.0, 1.0, 1.0, 0.55] as const,
  ivory: hex(0xf2e7cd),
  ivoryDim: hex(0xb8ac92),
  enamel: hex(0x2278c4),
  enamelGlow: [0.28, 0.72, 0.98, 0.42] as const,
  targetCore: hex(0x7ed6ff),
  lanternAmber: hex(0xffd870),
  lanternHalo: [1.0, 0.82, 0.36, 0.48] as const,
  lanternLit: hex(0x74d494),
  lanternLitHalo: [0.36, 0.86, 0.54, 0.40] as const,
  stone: hex(0x8a867e),
  stoneRim: hex(0xbab4a8),
  crater: hex(0x55524a),
  glassWorld: hex(0x2a76b8),
  cloud: hex(0xe8eef4),
  rustWorld: hex(0xba5f3a),
  rustBand: hex(0x803820),
  iceCap: hex(0xeef3f6),
  gasBase: hex(0xd2a46a),
  gasBandA: hex(0xa85f34),
  gasBandB: hex(0xedd9b4),
  ringOuter: hex(0xe4d4b0),
  ringInner: hex(0xb89658),
  ivoryBody: hex(0xdad0b8),
  ivoryRim: hex(0xf5eedc),
  ivoryCrater: hex(0x968b74),
  darkStar: hex(0x161b25),
  darkEdge: hex(0x7685a0),
  dustTray: hex(0x8b734e),
  dustSand: hex(0xb39a72),
  moon: hex(0xc8cfdc),
  moonCrater: hex(0x7b8494),
  hintArrow: [0.70, 0.93, 0.80, 0.88] as const,
  lastArrow: [0.85, 0.78, 0.62, 0.62] as const,
  aimNear: hex(0xf2d98e),
  aimMid: hex(0xdcb969),
  aimFar: hex(0x9d8a5e),
  danger: hex(0xd85c48),
};

interface Meshes {
  thinRing: Mesh;
  wideRing: Mesh;
  enamelRing: Mesh;
  saturnOuter: Mesh;
  saturnInner: Mesh;
  bandRing: Mesh;
  craterRim: Mesh;
  octa: Mesh;
}

function buildFlatRingMesh(inner: number, outer: number, thick: number, sides = 72): Mesh {
  return lathe([
    [inner, 0],
    [outer, 0],
    [outer, thick],
    [inner, thick],
    [inner, 0],
  ], sides);
}

function buildBandMesh(inner: number, outer: number, height: number, sides = 48): Mesh {
  const h = height * 0.5;
  return lathe([
    [inner, -h],
    [outer, -h],
    [outer, h],
    [inner, h],
    [inner, -h],
  ], sides);
}

function buildOctaMesh(): Mesh {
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

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    thinRing: buildFlatRingMesh(0.976, 1.0, 0.012, 72),
    wideRing: buildFlatRingMesh(0.86, 1.12, 0.08, 72),
    enamelRing: buildFlatRingMesh(0.70, 0.87, 0.095, 72),
    saturnOuter: buildFlatRingMesh(1.42, 1.72, 0.025, 72),
    saturnInner: buildFlatRingMesh(1.16, 1.38, 0.028, 72),
    bandRing: buildBandMesh(0.96, 1.006, 0.12, 48),
    craterRim: buildFlatRingMesh(0.76, 1.0, 0.055, 24),
    octa: buildOctaMesh(),
  };
  return cachedMeshes;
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

const ptXZ: [number, number] = [0, 0];
function worldXZ(wide: boolean, ux: number, uy: number): readonly [number, number] {
  if (!wide) {
    ptXZ[0] = ux - MAP_W / 2;
    ptXZ[1] = (uy - MAP_H / 2) * Z_STEP;
  } else {
    ptXZ[0] = MAP_H - uy - MAP_H / 2;
    ptXZ[1] = (ux - MAP_W / 2) * Z_STEP;
  }
  return ptXZ;
}

function clampArrowReach(ux: number, uy: number, vx: number, vy: number, maxReach: number): number {
  const len = Math.hypot(vx, vy);
  if (len < 1e-4) return 0;
  const dx = vx / len;
  const dy = vy / len;
  let t = maxReach;
  if (dx > 1e-4) t = Math.min(t, (MAP_W - 0.2 - ux) / dx);
  else if (dx < -1e-4) t = Math.min(t, (0.2 - ux) / dx);
  if (dy > 1e-4) t = Math.min(t, (MAP_H - 0.2 - uy) / dy);
  else if (dy < -1e-4) t = Math.min(t, (0.2 - uy) / dy);
  return Math.max(0, t);
}

function drawCrater(
  r: Renderer3D,
  bx: number, py: number, bz: number, vr: number,
  theta: number, phi: number, cr: number,
  pitCol: readonly [number, number, number, number],
  rimCol: readonly [number, number, number, number],
  rimMesh: Mesh,
) {
  r.push();
  r.translate(bx, py, bz);
  r.rotateY(theta);
  r.rotateZ(phi);
  r.translate(0, vr * 0.96, 0);
  r.material('stone');
  r.cylinder(0, 0, 0, cr, 0.025, pitCol);
  r.push();
  r.scale(cr * 1.12, 1, cr * 1.12);
  r.mesh(rimMesh, 0, 0.008, 0, rimCol);
  r.pop();
  r.pop();
}

function drawCloudPatch(
  r: Renderer3D,
  bx: number, py: number, bz: number, vr: number,
  theta: number, phi: number, sx: number, sz: number,
) {
  r.push();
  r.translate(bx, py, bz);
  r.rotateY(theta);
  r.rotateZ(phi);
  r.translate(0, vr * 0.985, 0);
  r.scale(sx, 0.035, sz);
  r.material('matte');
  r.sphere(0, 0, 0, 1, C.cloud);
  r.pop();
}

function drawLatBand(
  r: Renderer3D,
  bx: number, py: number, bz: number, vr: number,
  k: number, col: readonly [number, number, number, number],
  bandMesh: Mesh,
) {
  const rad = vr * Math.sqrt(Math.max(0.1, 1 - k * k)) * 1.006;
  r.push();
  r.translate(bx, py + k * vr, bz);
  r.scale(rad, vr, rad);
  r.mesh(bandMesh, 0, 0, 0, col);
  r.pop();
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

  // Warm oak desk beneath the table (top cleanly at y = -0.20).
  r.material('wood');
  r.box(0, -0.35, 0, 40, 0.30, 36, dark ? C.oakDark : C.oakDay, 0);

  // Brass plinth strictly BELOW the slate top (y = -0.20 .. -0.04) so no brass face is ever coplanar with the slate.
  r.material('brass');
  r.box(0, -0.12, 0, tableW + 0.44, 0.16, tableD + 0.44, C.brassDark, 0.02);

  // Deep night-blue slate playing surface (y = -0.10 .. +0.02).
  r.material('stone');
  r.box(0, -0.04, 0, tableW, 0.12, tableD, dark ? C.slateDark : C.slateDay, 0);

  // Four separate raised brass perimeter frame rails around the outside edge of the slate (zero interior overlap).
  const railW = 0.22;
  const railH = 0.10;
  const railY = 0.01;
  r.material('brass');
  r.box(0, railY, -(tableD / 2 + railW / 2), tableW + railW * 2, railH, railW, C.brass, 0.015);
  r.box(0, railY, tableD / 2 + railW / 2, tableW + railW * 2, railH, railW, C.brass, 0.015);
  r.box(-(tableW / 2 + railW / 2), railY, 0, railW, railH, tableD, C.brass, 0.015);
  r.box(tableW / 2 + railW / 2, railY, 0, railW, railH, tableD, C.brass, 0.015);

  // Dark brass inner step lip along the outer seam (y = 0.024 .. 0.060).
  r.box(0, 0.042, -(tableD / 2 + 0.018), tableW + 0.072, 0.036, 0.036, C.brassDark, 0);
  r.box(0, 0.042, tableD / 2 + 0.018, tableW + 0.072, 0.036, 0.036, C.brassDark, 0);
  r.box(-(tableW / 2 + 0.018), 0.042, 0, 0.036, 0.036, tableD, C.brassDark, 0);
  r.box(tableW / 2 + 0.018, 0.042, 0, 0.036, 0.036, tableD, C.brassDark, 0);

  // Graduated scale ticks along all four brass rails (fine every 1, longer every 5).
  const cols = wide ? MAP_H : MAP_W;
  const rows = wide ? MAP_W : MAP_H;
  for (let c = 1; c < cols; c++) {
    const x = -tableW / 2 + c;
    const major = c % 5 === 0;
    const len = major ? 0.145 : 0.08;
    const w = major ? 0.034 : 0.020;
    const col = major ? C.ivory : C.brassDark;
    r.box(x, 0.065, -(tableD / 2 + len * 0.5 + 0.01), w, 0.008, len, col, 0);
    r.box(x, 0.065, tableD / 2 + len * 0.5 + 0.01, w, 0.008, len, col, 0);
  }
  for (let rw = 1; rw < rows; rw++) {
    const z = -tableD / 2 + rw * Z_STEP;
    const major = rw % 5 === 0;
    const len = major ? 0.145 : 0.08;
    const w = major ? 0.034 : 0.020;
    const col = major ? C.ivory : C.brassDark;
    r.box(-(tableW / 2 + len * 0.5 + 0.01), 0.065, z, len, 0.008, w, col, 0);
    r.box(tableW / 2 + len * 0.5 + 0.01, 0.065, z, len, 0.008, w, col, 0);
  }

  // Four corner brass medallions with enamel cabochons.
  for (let sx = -1; sx <= 1; sx += 2) {
    for (let sz = -1; sz <= 1; sz += 2) {
      const mx = sx * (tableW / 2 + railW * 0.5);
      const mz = sz * (tableD / 2 + railW * 0.5);
      r.material('brass');
      r.cylinder(mx, 0.028, mz, 0.165, 0.098, C.brassDark);
      r.cylinder(mx, 0.038, mz, 0.132, 0.098, C.brassBright);
      r.material('enamel');
      r.sphere(mx, 0.088, mz, 0.048, C.enamel);
    }
  }

  // Subtle engraved coordinate hairlines.
  const gridCol = dark ? C.gridDark : C.gridDay;
  r.material('matte');
  for (let c = 1; c < cols; c++) {
    r.box(-tableW / 2 + c, 0.023, 0, 0.014, 0.004, tableD - 0.08, gridCol, 0);
  }
  for (let rw = 1; rw < rows; rw++) {
    r.box(0, 0.023, -tableD / 2 + rw * Z_STEP, tableW - 0.08, 0.004, 0.014, gridCol, 0);
  }

  // Deterministic engraved brass constellation lines and dim inlaid stars of 3 sizes.
  const chart = buildStarChart(s.level);
  r.material('brass');
  for (let i = 0; i < chart.links.length; i++) {
    const ln = chart.links[i];
    const [x1, z1] = worldXZ(wide, ln.x1, ln.y1);
    const [x2, z2] = worldXZ(wide, ln.x2, ln.y2);
    const mx = (x1 + x2) * 0.5;
    const mz = (z1 + z2) * 0.5;
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) continue;
    r.push();
    r.translate(mx, 0.026, mz);
    r.rotateY(-Math.atan2(dz, dx));
    r.box(0, 0, 0, len, 0.004, 0.018, C.starLine, 0);
    r.pop();
  }
  r.material('matte');
  for (let i = 0; i < chart.stars.length; i++) {
    const sd = chart.stars[i];
    const [sx, sz] = worldXZ(wide, sd.x, sd.y);
    const sr = sd.size === 0 ? 0.026 : sd.size === 1 ? 0.042 : 0.058;
    const col = sd.size === 0 ? C.starSmall : sd.size === 1 ? C.starMed : C.starBig;
    r.push();
    r.translate(sx, 0.028, sz);
    r.scale(sr, 1, sr * Z_STEP);
    r.cylinder(0, 0, 0, 1, 0.006, col);
    r.pop();
    if (sd.size === 2) {
      r.box(sx, 0.029, sz, sr * 2.6, 0.004, 0.014, C.starLine, 0);
      r.box(sx, 0.029, sz, 0.014, 0.004, sr * 2.6 * Z_STEP, C.starLine, 0);
    }
  }

  // Launch brass compass rose base.
  const [lx, lz] = worldXZ(wide, s.level.launch.x, s.level.launch.y);
  r.material('brass');
  r.push();
  r.translate(lx, 0.025, lz);
  r.scale(0.62, 1, 0.62 * Z_STEP);
  r.mesh(m.thinRing, 0, 0, 0, C.brassBright);
  r.pop();
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const major = k % 3 === 0;
    const tickLen = major ? 0.14 : 0.08;
    const rr = 0.62 - tickLen * 0.5;
    r.push();
    r.translate(lx + Math.cos(a) * rr, 0.027, lz + Math.sin(a) * rr * Z_STEP);
    r.rotateY(-a);
    r.box(0, 0, 0, tickLen, 0.006, major ? 0.028 : 0.016, C.brassBright, 0);
    r.pop();
  }
  r.cylinder(lx, 0.046, lz, 0.17, 0.048, C.brassDark);

  // Target arrival portal: flat polished brass outer ring + cobalt enamel inner edge + 8 studs.
  const [tx, tz] = worldXZ(wide, s.level.target.x, s.level.target.y);
  const tr = s.ringRadius;
  r.push();
  r.translate(tx, 0.024, tz);
  r.scale(tr, 1, tr * Z_STEP);
  r.material('brass');
  r.mesh(m.wideRing, 0, 0, 0, C.brassBright);
  r.material('enamel');
  r.mesh(m.enamelRing, 0, 0.002, 0, C.enamel);
  r.pop();
  r.material('brass');
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    r.sphere(tx + Math.cos(a) * tr * 0.99, 0.106, tz + Math.sin(a) * tr * 0.99 * Z_STEP, 0.036, C.brassBright);
  }

  // Stationary bodies: sand trays, moon tracks, dark stars with outward chevrons, planets with 3 pull circles & marks.
  for (let i = 0; i < s.level.bodies.length; i++) {
    const b = s.level.bodies[i];
    const hOff = i * 0.0006;
    if (b.kind === 'dust') {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      r.material('brass');
      r.push();
      r.translate(bx, 0.025 + hOff, bz);
      r.scale(b.r, 1, b.r * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.brassDark);
      r.pop();
      r.material('stone');
      r.push();
      r.translate(bx, 0.022 + hOff, bz);
      r.scale(b.r * 0.97, 1, b.r * 0.97 * Z_STEP);
      r.cylinder(0, 0, 0, 1, 0.024, C.dustSand);
      r.cylinder(0, 0.014, 0, 0.72, 0.008, C.dustTray);
      r.pop();
    } else if (b.kind === 'moon') {
      const [bx, bz] = worldXZ(wide, b.cx, b.cy);
      r.material('brass');
      r.push();
      r.translate(bx, 0.026 + hOff, bz);
      r.scale(b.orbitR, 1, b.orbitR * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.brass);
      r.pop();
      r.cylinder(bx, 0.055, bz, 0.12, 0.07, C.brassDark);
      r.cylinder(bx, 0.095, bz, 0.06, 0.04, C.brassBright);
    } else if (b.kind === 'dark') {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      const vr = b.r * 1.03;
      const py = vr + 0.12;
      r.material('matte');
      r.push();
      r.translate(bx, 0.025 + hOff, bz);
      r.scale(b.r * 1.48, 1, b.r * 1.48 * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.darkEdge);
      r.pop();
      // 6 sharp outward-pointing chevrons (two angled bars each).
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const cx = bx + Math.cos(a) * b.r * 1.66;
        const cz = bz + Math.sin(a) * b.r * 1.66 * Z_STEP;
        r.push();
        r.translate(cx, 0.032, cz);
        r.rotateY(-a);
        r.box(0.03, 0, -0.065, 0.24, 0.018, 0.042, C.darkEdge, 0);
        r.push();
        r.translate(0.08, 0, -0.065);
        r.rotateY(-0.62);
        r.box(-0.08, 0, 0, 0.22, 0.018, 0.038, C.darkEdge, 0);
        r.pop();
        r.push();
        r.translate(0.08, 0, 0.065);
        r.rotateY(0.62);
        r.box(-0.08, 0, 0, 0.22, 0.018, 0.038, C.darkEdge, 0);
        r.pop();
        r.pop();
      }
      // Brass stand + 4-prong claw holding faceted dark star.
      r.material('brass');
      r.cylinder(bx, 0.04, bz, b.r * 0.36, 0.04, C.brassDark);
      r.cylinder(bx, py * 0.45, bz, Math.max(0.045, b.r * 0.09), py * 0.85, C.brass);
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        r.push();
        r.translate(bx + Math.cos(a) * vr * 0.62, vr * 0.48, bz + Math.sin(a) * vr * 0.62);
        r.rotateY(-a);
        r.rotateZ(-0.44);
        r.box(0, 0, 0, 0.07, vr * 0.90, 0.07, C.brass, 0.012);
        r.pop();
      }
      r.material('matte');
      r.push();
      r.translate(bx, py, bz);
      r.scale(vr * 0.98);
      r.mesh(m.octa, 0, 0, 0, C.darkStar);
      r.pop();
    } else {
      const [bx, bz] = worldXZ(wide, b.x, b.y);
      const vr = b.r * 1.04;
      const py = vr + 0.12;
      // Three fine concentric engraved pull circles on the slate.
      r.material('brass');
      r.push();
      r.translate(bx, 0.025 + hOff, bz);
      r.scale(b.r * 1.38, 1, b.r * 1.38 * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.pullInner);
      r.pop();
      r.push();
      r.translate(bx, 0.024 + hOff, bz);
      r.scale(b.r * 1.82, 1, b.r * 1.82 * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.pullMid);
      r.pop();
      r.push();
      r.translate(bx, 0.023 + hOff, bz);
      r.scale(b.r * 2.30, 1, b.r * 2.30 * Z_STEP);
      r.mesh(m.thinRing, 0, 0, 0, C.pullOuter);
      r.pop();

      // Brass base collar and mounting pin.
      r.cylinder(bx, 0.04, bz, b.r * 0.34, 0.04, C.brassDark);
      r.cylinder(bx, py * 0.45, bz, Math.max(0.04, b.r * 0.09), py * 0.85, C.brass);

      if (b.kind === 'ringed') {
        // Banded gas giant with multi-band tilted Saturn ring.
        r.material('ceramic');
        r.sphere(bx, py, bz, vr, C.gasBase);
        drawLatBand(r, bx, py, bz, vr, -0.26, C.gasBandA, m.bandRing);
        drawLatBand(r, bx, py, bz, vr, 0.08, C.gasBandB, m.bandRing);
        drawLatBand(r, bx, py, bz, vr, 0.40, C.gasBandA, m.bandRing);
        r.push();
        r.translate(bx, py, bz);
        r.rotateZ(b.ringTilt);
        r.rotateX(0.32);
        r.scale(vr, 1, vr);
        r.material('ceramic');
        r.mesh(m.saturnOuter, 0, 0, 0, C.ringOuter);
        r.material('brass');
        r.mesh(m.saturnInner, 0, 0.002, 0, C.ringInner);
        r.pop();
      } else if (b.matter === 'glass') {
        // Blue glass world with swirling ivory clouds.
        r.material('glass');
        r.sphere(bx, py, bz, vr, C.glassWorld);
        drawCloudPatch(r, bx, py, bz, vr, 0.4, 0.55, vr * 0.42, vr * 0.16);
        drawCloudPatch(r, bx, py, bz, vr, -1.2, 0.72, vr * 0.34, vr * 0.14);
        drawCloudPatch(r, bx, py, bz, vr, 2.1, 0.42, vr * 0.30, vr * 0.13);
        drawCloudPatch(r, bx, py, bz, vr, 0.9, 1.05, vr * 0.38, vr * 0.15);
      } else if (b.matter === 'copper') {
        // Rust desert world with icy polar cap and darker rust bands.
        r.material('earth');
        r.sphere(bx, py, bz, vr, C.rustWorld);
        drawLatBand(r, bx, py, bz, vr, -0.16, C.rustBand, m.bandRing);
        drawLatBand(r, bx, py, bz, vr, 0.24, C.rustBand, m.bandRing);
        r.push();
        r.translate(bx, py, bz);
        r.rotateZ(0.24);
        r.translate(0, vr * 0.88, 0);
        r.material('ceramic');
        r.cylinder(0, 0, 0, vr * 0.42, 0.06, C.iceCap);
        r.pop();
      } else if (b.matter === 'ivory') {
        // Pale cratered ivory moon.
        r.material('ceramic');
        r.sphere(bx, py, bz, vr, C.ivoryBody);
        drawCrater(r, bx, py, bz, vr, 0.5, 0.55, vr * 0.20, C.ivoryCrater, C.ivoryRim, m.craterRim);
        drawCrater(r, bx, py, bz, vr, -1.1, 0.75, vr * 0.15, C.ivoryCrater, C.ivoryRim, m.craterRim);
        drawCrater(r, bx, py, bz, vr, 2.2, 0.48, vr * 0.12, C.ivoryCrater, C.ivoryRim, m.craterRim);
      } else {
        // Cratered rocky stone world.
        r.material('stone');
        r.sphere(bx, py, bz, vr, C.stone);
        drawCrater(r, bx, py, bz, vr, 0.35, 0.52, vr * 0.22, C.crater, C.stoneRim, m.craterRim);
        drawCrater(r, bx, py, bz, vr, -0.95, 0.80, vr * 0.16, C.crater, C.stoneRim, m.craterRim);
        drawCrater(r, bx, py, bz, vr, 1.95, 0.62, vr * 0.14, C.crater, C.stoneRim, m.craterRim);
        drawCrater(r, bx, py, bz, vr, 3.0, 0.95, vr * 0.12, C.crater, C.stoneRim, m.craterRim);
      }
    }
  }
}

function drawArrow3D(
  r: Renderer3D,
  wide: boolean,
  ux: number, uy: number,
  launch: Launch,
  col: readonly [number, number, number, number],
) {
  const v = launchVelocity(launch);
  const reach = clampArrowReach(ux, uy, v.vx, v.vy, 0.45 + launch.force * 1.75);
  if (reach < 0.35) return;
  const [sx, sz] = worldXZ(wide, ux, uy);
  const dx = wide ? -v.vy : v.vx;
  const dz = (wide ? v.vx : v.vy) * Z_STEP;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return;
  const ang = -Math.atan2(dz, dx);
  r.push();
  r.translate(sx, 0.19, sz);
  r.rotateY(ang);
  r.material('brass');
  r.box(reach * 0.5, 0, 0, reach, 0.032, 0.048, col, 0.008);
  r.box(reach - 0.13, 0, -0.09, 0.24, 0.036, 0.045, col, 0.008);
  r.pop();
}

function drawSpringLauncher3D(
  r: Renderer3D,
  wide: boolean,
  ux: number, uy: number,
  launch: Launch,
  compressed: boolean,
) {
  const [sx, sz] = worldXZ(wide, ux, uy);
  const v = launchVelocity(launch);
  const vx = wide ? -v.vy : v.vx;
  const vz = (wide ? v.vx : v.vy) * Z_STEP;
  const yaw = Math.atan2(-vx, -vz);
  const normF = compressed ? (launch.force - 0.15) / 0.85 : 0.15;
  const springLen = 0.50 - normF * 0.28;

  r.push();
  r.translate(sx, 0.06, sz);
  r.rotateY(yaw);
  // Two slim brass guide rails flanking the marble cradle.
  r.material('brass');
  r.box(-0.22, 0.12, -0.02, 0.048, 0.09, 0.48, C.brass, 0.01);
  r.box(0.22, 0.12, -0.02, 0.048, 0.09, 0.48, C.brass, 0.01);
  // Rear cross-yoke stop plate.
  r.box(0, 0.12, 0.22, 0.49, 0.10, 0.06, C.brassDark, 0.01);

  // Central steel plunger rod extending behind the yoke.
  r.material('steel');
  r.push();
  r.translate(0, 0.12, 0.26 + (springLen + 0.08) * 0.5);
  r.rotateX(Math.PI / 2);
  r.cylinder(0, 0, 0, 0.036, springLen + 0.08, C.steelDark);
  r.pop();

  // Five brass spring coils that visibly compress/shorten as force grows.
  r.material('brass');
  for (let i = 0; i < 5; i++) {
    const cz = 0.26 + ((i + 0.5) / 5) * springLen;
    r.push();
    r.translate(0, 0.12, cz);
    r.rotateX(Math.PI / 2);
    r.cylinder(0, 0, 0, 0.105, 0.026, C.brassBright);
    r.pop();
  }
  // Rear brass pull knob.
  r.sphere(0, 0.12, 0.26 + springLen + 0.09, 0.075, C.brassBright);
  r.pop();
}

export function drawOrrery3D(r: Renderer3D, camera: Camera, st: DrawState, wide: boolean, layoutKey = '') {
  const dark = r.theme.dark;
  stState = st;
  stWide = wide;
  stDark = dark;
  const staticKey = `${dark ? 'n' : 'd'}:${wide ? 'w' : 'u'}:${st.level.id}:${st.ringRadius}:${layoutKey}`;

  r.begin(camera, dark ? LOOK_EVENING : LOOK_DAY);
  r.still('orrery-static', bake, drawStaticOrrery, staticKey);

  // Contact shadows beneath every static body.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const b = st.level.bodies[i];
    if (b.kind === 'dust' || b.kind === 'moon') continue;
    const [bx, bz] = worldXZ(wide, b.x, b.y);
    r.shadow(bx, 0.032, bz, b.r * 2.25, b.r * 2.25);
  }

  // Soft glowing core inside the blue enamel arrival ring.
  const [tx, tz] = worldXZ(wide, st.level.target.x, st.level.target.y);
  r.push();
  r.glow(0.85);
  r.material('glass');
  r.cylinder(tx, 0.044, tz, st.ringRadius * 0.64, 0.02, C.targetCore);
  r.pop();
  r.halo(tx, 0.056, tz, st.ringRadius * 1.95, C.enamelGlow, true);

  // Moving cratered moons on their brass orbital tracks.
  for (let i = 0; i < st.level.bodies.length; i++) {
    const b = st.level.bodies[i];
    if (b.kind !== 'moon') continue;
    const mp = moonPos(b, st.flightTime);
    const [mx, mz] = worldXZ(wide, mp.x, mp.y);
    const mr = b.r * 1.04;
    r.shadow(mx, 0.036, mz, mr * 2.2, mr * 2.2);
    r.material('brass');
    r.cylinder(mx, 0.14, mz, 0.042, 0.24, C.brass);
    r.material('ceramic');
    r.sphere(mx, mr + 0.18, mz, mr, C.moon);
    r.material('stone');
    r.cylinder(mx + mr * 0.28, mr * 1.72 + 0.18, mz + mr * 0.12, mr * 0.24, 0.03, C.moonCrater);
  }

  // Beacon lanterns (amber waiting, emerald-gold once lit).
  for (let i = 0; i < st.level.beacons.length; i++) {
    const bc = st.level.beacons[i];
    const lit = (st.collectedMask & (1 << i)) !== 0;
    const [bx, bz] = worldXZ(wide, bc.x, bc.y);
    r.shadow(bx, 0.036, bz, 0.48, 0.48);
    r.material('brass');
    r.cylinder(bx, 0.13, bz, 0.042, 0.22, C.brassDark);
    r.push();
    r.glow(lit ? 0.65 : 0.95);
    r.material('glass');
    r.sphere(bx, 0.30, bz, 0.155, lit ? C.lanternLit : C.lanternAmber);
    r.pop();
    r.halo(bx, 0.30, bz, 0.62, lit ? C.lanternLitHalo : C.lanternHalo);
  }

  // Previous try ivory pin trail and arrow (strictly inside board).
  r.material('ceramic');
  for (let i = 0; i < st.lastPath.length; i += 4) {
    const ux = st.lastPath[i];
    const uy = st.lastPath[i + 1];
    if (!inBoard(ux, uy)) continue;
    const [px, pz] = worldXZ(wide, ux, uy);
    r.sphere(px, 0.075, pz, 0.046, C.ivoryDim);
  }
  if (st.lastLaunch) {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.lastLaunch, C.lastArrow);
  }
  if (st.hintShown) {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.level.answer, C.hintArrow);
  }

  // Aim dots shrink smoothly as they go (strictly inside board).
  if (st.phase === 'aim') {
    drawArrow3D(r, wide, st.level.launch.x, st.level.launch.y, st.aimLaunch, C.aimNear);
    const nDots = st.previewPath.length / 2;
    r.material('brass');
    for (let i = 0; i < st.previewPath.length; i += 2) {
      const ux = st.previewPath[i];
      const uy = st.previewPath[i + 1];
      if (!inBoard(ux, uy)) continue;
      const [px, pz] = worldXZ(wide, ux, uy);
      const t = (i / 2) / Math.max(1, nDots - 1);
      const rad = 0.068 - t * 0.044;
      const col = t < 0.35 ? C.aimNear : t < 0.72 ? C.aimMid : C.aimFar;
      r.sphere(px, 0.19, pz, rad, col);
    }
  } else {
    r.material('ceramic');
    for (let i = 0; i < st.livePath.length; i += 2) {
      const ux = st.livePath[i];
      const uy = st.livePath[i + 1];
      if (!inBoard(ux, uy)) continue;
      const [px, pz] = worldXZ(wide, ux, uy);
      r.sphere(px, 0.085, pz, 0.052, C.ivory);
    }
  }

  // Real brass spring launcher rotating with aim and shortening with force.
  const launcherVec = st.phase === 'aim' ? st.aimLaunch : (st.lastLaunch ?? st.aimLaunch);
  drawSpringLauncher3D(r, wide, st.level.launch.x, st.level.launch.y, launcherVec, st.phase === 'aim');

  // Polished steel marble with visible highlight (kept inside board).
  if (inBoard(st.craftX, st.craftY, 0.02)) {
    const [cx, cz] = worldXZ(wide, st.craftX, st.craftY);
    r.shadow(cx, 0.036, cz, 0.46, 0.46);
    r.push();
    r.glow(0.18);
    r.material('steel');
    r.sphere(cx, 0.24, cz, CRAFT_RADIUS * 1.15, st.phase === 'lost' ? C.danger : C.steel);
    r.pop();
    if (st.phase !== 'lost') {
      r.halo(cx - 0.05, 0.37, cz - 0.05, 0.24, C.steelGlint);
    }
  }
}
