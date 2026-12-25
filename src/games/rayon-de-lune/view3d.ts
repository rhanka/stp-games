import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { DC, DR, type MirrorVal } from './rules';
import { type DrawState, hex, P } from './view2d';

const PITCH = 1.02, SIN_P = Math.sin(PITCH), COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-9, -0.6, -10];
const STAGE_MAX: readonly [number, number, number] = [9, 3.2, 8];

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.46, 0.84, 0.34], color: [0.96, 1.04, 1.16], soft: 0.08 },
  shadow: 0.62, sky: [0.24, 0.3, 0.4], bounce: [0.14, 0.16, 0.18],
  rim: { direction: [0.55, 0.46, -0.7], color: [0.42, 0.52, 0.66] },
  window: { direction: [0.12, 0.78, -0.62], outer: 0.92, inner: 0.985, color: [1.25, 1.35, 1.5] },
  occlusion: { radius: 0.48, strength: 0.78 }, exposure: 1.08, saturation: 1.04, vignette: 0.2, shine: 0.22,
  backdrop: { top: [0.015, 0.032, 0.06], middle: [0.038, 0.068, 0.115], bottom: [0.02, 0.038, 0.066], horizon: 0.34 },
};
const MOOD_DAY: Mood = {
  key: { direction: [-0.5, 0.82, 0.35], color: [1.28, 1.26, 1.22], soft: 0.1 },
  shadow: 0.58, sky: [0.38, 0.46, 0.58], bounce: [0.22, 0.24, 0.24],
  rim: { direction: [0.5, 0.45, -0.7], color: [0.36, 0.42, 0.52] },
  window: { direction: [-0.35, 0.7, -0.62], outer: 0.93, inner: 0.985, color: [1.4, 1.44, 1.5] },
  occlusion: { radius: 0.46, strength: 0.72 }, exposure: 1.02, saturation: 1.04, vignette: 0.12, shine: 0.3,
  backdrop: { top: [0.08, 0.14, 0.22], middle: [0.18, 0.26, 0.34], bottom: [0.1, 0.16, 0.2], horizon: 0.36 },
};
const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT, background: P.grassNight, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true, set: 'rayon-de-lune',
};
const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY, background: P.grassDay, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true, set: 'rayon-de-lune',
};

const C = {
  lawnNight: hex(0x162920), lawnDay: hex(0x2d4a36),
  moundNight: hex(0x1d3528), moundDay: hex(0x355740),
  earthNight: hex(0x181512), earthDay: hex(0x2e2822),
  stonesNight: [hex(0x2b3a4b), hex(0x334355), hex(0x253242), hex(0x3a4a5c)] as const,
  stonesDay: [hex(0x4a5968), hex(0x556474), hex(0x42505f), hex(0x5f6e7e)] as const,
  curbNight: hex(0x3d4b5a), curbDay: hex(0x63707f),
  archNight: hex(0x526070), archDay: hex(0x788492),
  hedgeNight: [hex(0x193122), hex(0x203c2a), hex(0x274731)] as const,
  hedgeDay: [hex(0x24422e), hex(0x2d5138), hex(0x375f42)] as const,
  moss: [hex(0x26442c), hex(0x375b35), hex(0x496f3e)] as const,
  lanternIron: hex(0x25282e), lanternStone: hex(0x4a525c), lanternGlass: hex(0x26313c),
  domeWhiteNight: hex(0xc6cfd8), domeWhiteDay: hex(0xe2dfd7),
  drumNight: hex(0xb6c0ca), drumDay: hex(0xd5d1c7), drumTrim: hex(0x6e7884),
  slotDark: hex(0x141820), scopeBrass: hex(0x8e7242),
  socketBrass: hex(0x5d492b), socketRim: hex(0x775f39), socketWell: hex(0x191613), socketSlot: hex(0x0b0907),
  mirrorSteel: hex(0x3a434f), mirrorPane: hex(0xcfe0ec), mirrorGlint: hex(0xf4faff),
  moonRim: hex(0x9b8456), moonCore: hex(0xfff5cc),
  petalWhiteOut: hex(0xf5ecda), petalWhiteIn: hex(0xfff8ea),
  petalBlueOut: hex(0x6fdfff), petalBlueIn: hex(0xb7f2ff),
  budWhite: hex(0xd7e0e8), budBlue: hex(0x8ac9ff),
  leafA: hex(0x284c32), leafB: hex(0x3a6540),
  raySpillWarm: [1.0, 0.94, 0.72, 0.13] as const, raySpillBlue: [0.35, 0.85, 1.0, 0.15] as const,
  rayRibbonWarm: [1.0, 0.95, 0.76, 0.25] as const, rayRibbonBlue: [0.38, 0.86, 1.0, 0.28] as const,
  tailWarm: [[1, 0.95, 0.76, 0.18], [1, 0.95, 0.76, 0.1], [1, 0.95, 0.76, 0.04]] as const,
  tailBlue: [[0.38, 0.86, 1, 0.2], [0.38, 0.86, 1, 0.11], [0.38, 0.86, 1, 0.04]] as const,
  haloDome: [1.0, 0.88, 0.48, 0.5] as const,
  glassBluePane: [0.22, 0.65, 0.92, 0.78] as const,
  prismGlass: [0.62, 0.92, 0.98, 0.82] as const,
};

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Meshes {
  stone: Mesh;
  moss: Mesh;
  tuft: Mesh;
  hedgeClump: Mesh;
  petalWhite: Mesh;
  petalBlue: Mesh;
  budWhite: Mesh;
  budBlue: Mesh;
  leaf: Mesh;
  domeHalf: Mesh;
  prism: Mesh;
  archWedge: Mesh;
}

function addQuad(pts: number[][], idx: number[], a: number[], b: number[], c: number[], d: number[], nx: number, ny: number, nz: number) {
  const base = pts.length;
  pts.push([a[0], a[1], a[2], nx, ny, nz], [b[0], b[1], b[2], nx, ny, nz], [c[0], c[1], c[2], nx, ny, nz], [d[0], d[1], d[2], nx, ny, nz]);
  idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
}

function buildFlagstoneMesh(): Mesh {
  // Chamfered stone slab: 8-corner rounded perimeter, beveled top lip, flat top, no hidden bottom cap.
  const hw = 0.46, hd = 0.54, bevel = 0.045, ch = 0.045, y0 = -0.07, yLip = 0.015, yTop = 0.045;
  const ring = (w: number, d: number, c: number, y: number) => [
    [w, y, d - c], [w, y, -(d - c)], [w - c, y, -d], [-(w - c), y, -d],
    [-w, y, -(d - c)], [-w, y, d - c], [-(w - c), y, d], [w - c, y, d],
  ];
  const r0 = ring(hw, hd, ch, y0), r1 = ring(hw, hd, ch, yLip), r2 = ring(hw - bevel, hd - bevel, ch * 0.7, yTop);
  const pts: number[][] = [], idx: number[] = [];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    const dx = r1[j][0] - r1[i][0], dz = r1[j][2] - r1[i][2], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    addQuad(pts, idx, r0[i], r0[j], r1[j], r1[i], nx, 0, nz);
    addQuad(pts, idx, r1[i], r1[j], r2[j], r2[i], nx * 0.72, 0.69, nz * 0.72);
  }
  const base = pts.length;
  for (let i = 0; i < 8; i++) pts.push([r2[i][0], r2[i][1], r2[i][2], 0, 1, 0]);
  for (let i = 1; i < 7; i++) idx.push(base, base + i, base + i + 1);
  return fit({ points: pts, indices: idx }, [], []);
}

function buildClumpMesh(rx: number, ry: number, rz: number, wobble: number): Mesh {
  const sides = 8, pts: number[][] = [], idx: number[] = [];
  const rings = [[1, 0], [0.84, 0.62], [0.46, 0.94]] as const;
  for (let r = 0; r < rings.length; r++) {
    const [rad, h] = rings[r];
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const w = 1 + wobble * (hash(i * 3.1, r * 5.7) - 0.5);
      const x = Math.cos(a) * rx * rad * w, z = -Math.sin(a) * rz * rad * w, y = ry * h * (1 + wobble * 0.35 * (hash(i, r + 9) - 0.5));
      const nx = Math.cos(a) * rad, nz = -Math.sin(a) * rad, ny = h * 0.9 + 0.2;
      const len = Math.hypot(nx, ny, nz) || 1;
      pts.push([x, y, z, nx / len, ny / len, nz / len]);
    }
  }
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const a = r * sides + i, b = r * sides + j, c = (r + 1) * sides + j, d = (r + 1) * sides + i;
      idx.push(a, b, c, a, c, d);
    }
  }
  const top = pts.length;
  pts.push([0, ry * 1.02, 0, 0, 1, 0]);
  for (let i = 0; i < sides; i++) idx.push(2 * sides + i, 2 * sides + ((i + 1) % sides), top);
  return fit({ points: pts, indices: idx }, [], []);
}

function buildTuftMesh(): Mesh {
  // Three slender tapered blades leaning slightly outward.
  const pts: number[][] = [], idx: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3 + 0.3, ca = Math.cos(a), sa = Math.sin(a);
    const ox = ca * 0.025, oz = sa * 0.025, tipX = ca * 0.085, tipZ = sa * 0.085, h = 0.12 + b * 0.022;
    const tx = -sa * 0.018, tz = ca * 0.018;
    const base = pts.length;
    pts.push(
      [ox - tx, 0, oz - tz, ca, 0.2, sa], [ox + tx, 0, oz + tz, ca, 0.2, sa],
      [ox, 0, oz - 0.012, -ca, 0.2, -sa], [tipX, h, tipZ, ca, 0.6, sa],
    );
    idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3, base + 2, base, base + 3);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

function buildPetalMesh(len: number, width: number, pointed: boolean): Mesh {
  // Closed thin cupped petal extending along +Z from origin (base) to tip.
  const segs = 4, thick = 0.014, pts: number[][] = [], idx: number[] = [];
  const halfW = (u: number) => pointed
    ? width * 0.5 * Math.pow(Math.max(0, 1 - u), 1.1) * Math.pow(Math.max(0.01, u), 0.42) * 1.9
    : width * 0.5 * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(Math.min(1, u), 0.72))), 0.62);
  const yMid = (u: number) => (pointed ? 0.06 : 0.085) * Math.sin(u * Math.PI * 0.62) + (pointed ? 0.01 : 0.028) * u * u;
  const row = (u: number, side: number) => {
    const w = halfW(u), z = u * len, y = yMid(u), cup = Math.sin(u * Math.PI) * 0.026;
    const dy = side * thick * 0.5;
    return [[-w, y + cup + dy, z], [0, y + dy, z], [w, y + cup + dy, z]] as const;
  };
  for (let i = 0; i < segs; i++) {
    const u0 = i / segs, u1 = (i + 1) / segs;
    const t0 = row(u0, 1), t1 = row(u1, 1), b0 = row(u0, -1), b1 = row(u1, -1);
    for (let s = 0; s < 2; s++) {
      // Top surface (+Y normal): CCW order (left0, left1, right1, right0).
      addQuad(pts, idx, [...t0[s]], [...t1[s]], [...t1[s + 1]], [...t0[s + 1]], s === 0 ? -0.18 : 0.18, 0.98, 0);
      // Bottom surface (-Y normal).
      addQuad(pts, idx, [...b0[s]], [...b0[s + 1]], [...b1[s + 1]], [...b1[s]], s === 0 ? -0.18 : 0.18, -0.98, 0);
    }
  }
  return fit({ points: pts, indices: idx }, [], []);
}

function buildDomeHalfMesh(radius: number): Mesh {
  // True curved hemispherical shell for X >= slotHalf, with real edge thickness along the meridian slot.
  const segA = 10, segB = 5, slotHalf = 0.055, thick = 0.045;
  const beta0 = Math.asin(slotHalf / radius), pts: number[][] = [], idx: number[] = [];
  const ptAt = (a: number, b: number, r: number) => [r * Math.sin(b), r * Math.cos(b) * Math.sin(a), r * Math.cos(b) * Math.cos(a)];
  const nAt = (a: number, b: number) => [Math.sin(b), Math.cos(b) * Math.sin(a), Math.cos(b) * Math.cos(a)];
  for (let ia = 0; ia < segA; ia++) {
    const a0 = (ia * Math.PI) / segA, a1 = ((ia + 1) * Math.PI) / segA;
    for (let ib = 0; ib < segB; ib++) {
      const b0 = beta0 + (ib * (Math.PI / 2 - beta0)) / segB;
      const b1 = beta0 + ((ib + 1) * (Math.PI / 2 - beta0)) / segB;
      const n = nAt((a0 + a1) / 2, (b0 + b1) / 2);
      addQuad(pts, idx, ptAt(a0, b0, radius), ptAt(a0, b1, radius), ptAt(a1, b1, radius), ptAt(a1, b0, radius), n[0], n[1], n[2]);
    }
    // Slot wall facing -X so the viewing slot looks solid and crisp from every angle.
    addQuad(pts, idx, ptAt(a0, beta0, radius - thick), ptAt(a0, beta0, radius), ptAt(a1, beta0, radius), ptAt(a1, beta0, radius - thick), -1, 0, 0);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

function buildPrismMesh(): Mesh {
  const r = 0.25, h = 0.44, pts: number[][] = [], idx: number[] = [];
  const ring = (y: number) => [0, 1, 2].map((i) => {
    const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  });
  const lo = ring(0), hi = ring(h);
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3, dx = lo[j][0] - lo[i][0], dz = lo[j][2] - lo[i][2], len = Math.hypot(dx, dz) || 1;
    addQuad(pts, idx, lo[i], lo[j], hi[j], hi[i], -dz / len, 0, dx / len);
  }
  const base = pts.length;
  for (let i = 0; i < 3; i++) pts.push([hi[i][0], hi[i][1], hi[i][2], 0, 1, 0]);
  idx.push(base, base + 1, base + 2);
  return fit({ points: pts, indices: idx }, [], []);
}

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    stone: buildFlagstoneMesh(),
    moss: buildClumpMesh(0.11, 0.048, 0.095, 0.34),
    tuft: buildTuftMesh(),
    hedgeClump: buildClumpMesh(0.32, 0.24, 0.28, 0.22),
    petalWhite: buildPetalMesh(0.3, 0.165, false),
    petalBlue: buildPetalMesh(0.34, 0.145, true),
    budWhite: lathe([[0.0, 0.0], [0.055, 0.03], [0.095, 0.11], [0.088, 0.2], [0.042, 0.29], [0.0, 0.33]], 10),
    budBlue: lathe([[0.0, 0.0], [0.05, 0.03], [0.082, 0.1], [0.068, 0.2], [0.025, 0.31], [0.0, 0.37]], 8),
    leaf: buildPetalMesh(0.24, 0.085, true),
    domeHalf: buildDomeHalfMesh(0.5),
    prism: buildPrismMesh(),
    archWedge: buildClumpMesh(0.14, 0.11, 0.16, 0.06),
  };
  return cachedMeshes;
}

export function gardenCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2, scale = b.width / size;
  const near = 0.5, far = 44, dist = 16;
  const view = new Float32Array([1, 0, 0, 0, 0, COS_P, SIN_P, 0, 0, -SIN_P, COS_P, 0, 0, 0, -dist, 1]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0, 0, (2 * scale) / H, 0, 0, 0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

function drawLantern(r: Renderer3D, x: number, z: number) {
  r.material('stone');
  r.box(x, 0.06, z, 0.36, 0.12, 0.36, C.lanternStone, 0.02);
  r.cylinder(x, 0.28, z, 0.075, 0.34, C.lanternStone);
  r.material('steel');
  r.box(x, 0.48, z, 0.24, 0.04, 0.24, C.lanternIron, 0.01);
  // Dark unlit glass chamber and 4 slender iron corner bars.
  r.material('glass');
  r.box(x, 0.6, z, 0.14, 0.2, 0.14, C.lanternGlass, 0.008);
  r.material('steel');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) r.box(x + sx * 0.085, 0.6, z + sz * 0.085, 0.024, 0.22, 0.024, C.lanternIron, 0);
  r.material('stone');
  r.cone(x, 0.78, z, 0.22, 0.14, C.lanternStone);
  r.sphere(x, 0.87, z, 0.036, C.lanternIron);
}

function drawStoneArch(r: Renderer3D, ex: number, ez: number, dir: number, zStep: number, dark: boolean, m: Meshes) {
  const ang = -Math.atan2(DR[dir] * zStep, DC[dir]);
  const stone = dark ? C.archNight : C.archDay;
  r.push();
  r.translate(ex, 0, ez);
  r.rotateY(ang);
  r.material('stone');
  for (const sz of [-0.34, 0.34]) {
    r.box(0, 0.04, sz, 0.28, 0.08, 0.22, stone, 0.015);
    r.box(0, 0.28, sz, 0.22, 0.42, 0.18, stone, 0.02);
  }
  for (let k = 0; k < 5; k++) {
    const a = -0.95 + k * 0.475;
    r.push();
    r.translate(0, 0.46 + Math.cos(a) * 0.3, Math.sin(a) * 0.3);
    r.rotateX(a);
    r.mesh(m.archWedge, 0, 0, 0, stone);
    r.pop();
  }
  // Brass bezel ring for the glowing moon disc.
  r.material('brass');
  r.cylinder(0.02, 0.56, 0, 0.17, 0.05, C.moonRim);
  r.pop();
}

let staticState: DrawState | null = null;
let staticDark = true;
let staticObsX = 0;
let staticObsZ = 0;

function drawStaticGarden(r: Renderer3D) {
  const s = staticState!;
  const dark = staticDark;
  const m = meshesOf();
  const { size, cells, entryRow, entryCol, entryDir } = s.board;
  const zStep = 1 / SIN_P;
  const worldX = (col: number) => col + 0.5 - size / 2;
  const worldZ = (row: number) => (row + 0.5 - size / 2) * zStep;
  const halfW = size / 2, halfD = (size * zStep) / 2;
  const ex = worldX(entryCol) - DC[entryDir] * 0.56, ez = worldZ(entryRow) - DR[entryDir] * 0.56 * zStep;

  // Vast moonlit lawn and gentle side garden mounds reaching well past wide screens.
  r.material('grass');
  r.box(0, -0.26, 0, 44, 0.2, 34, dark ? C.lawnNight : C.lawnDay, 0);
  r.push(); r.translate(-halfW - 4.4, -0.22, -1.6); r.scale(3.6, 0.55, 4.2); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.push(); r.translate(halfW + 4.4, -0.22, -1.2); r.scale(3.4, 0.5, 4.0); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  // Dark packed earth bed directly beneath the terrace flagstones.
  r.material('earth');
  r.box(0, -0.1, 0, size + 0.36, 0.08, size * zStep + 0.36, dark ? C.earthNight : C.earthDay, 0.02);

  // Outer stone curb border.
  const curb = dark ? C.curbNight : C.curbDay;
  r.material('stone');
  for (const sy of [-1, 1]) r.box(0, -0.025, sy * (halfD + 0.14), size + 0.52, 0.1, 0.18, curb, 0.02);
  for (const sx of [-1, 1]) r.box(sx * (halfW + 0.14), -0.025, 0, 0.18, 0.1, size * zStep + 0.28, curb, 0.02);

  // Low clipped hedge built from a leafy core plus irregular rounded cushion clumps.
  const hedgePal = dark ? C.hedgeNight : C.hedgeDay;
  const hw = halfW + 0.52, hd = halfD + 0.54;
  r.material('leaf');
  const placeHedgeLine = (x0: number, z0: number, x1: number, z1: number, count: number) => {
    for (let k = 0; k <= count; k++) {
      const f = k / count, hx = x0 + (x1 - x0) * f, hz = z0 + (z1 - z0) * f;
      if (Math.hypot(hx - ex, hz - ez) < 0.62) continue;
      const sc = 0.85 + hash(hx * 3, hz * 3) * 0.38;
      r.push();
      r.translate(hx, 0.0, hz);
      r.rotateY(hash(hx, hz) * Math.PI);
      r.scale(sc, 0.85 + hash(hz, hx) * 0.35, sc * 0.9);
      r.mesh(m.hedgeClump, 0, 0, 0, hedgePal[k % 3]);
      r.pop();
    }
  };
  const nx = size * 2 + 2, nz = size * 2 + 2;
  placeHedgeLine(-hw, -hd, hw, -hd, nx);
  placeHedgeLine(-hw, hd, hw, hd, nx);
  placeHedgeLine(-hw, -hd + 0.25, -hw, hd - 0.25, nz);
  placeHedgeLine(hw, -hd + 0.25, hw, hd - 0.25, nz);

  // Two unlit garden lanterns flanking the front corners.
  drawLantern(r, -hw - 0.34, hd - 0.18);
  drawLantern(r, hw + 0.34, hd - 0.18);

  // Observatory grassy hill, stone skirt, shrubs, and round white drum.
  const ox = staticObsX, oz = staticObsZ;
  r.material('grass');
  r.push(); r.translate(ox, -0.22, oz); r.scale(2.1, 0.44, 1.35); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.material('leaf');
  r.push(); r.translate(ox - 0.92, 0.08, oz + 0.12); r.scale(1.1, 0.9, 1.0); r.mesh(m.hedgeClump, 0, 0, 0, hedgePal[0]); r.pop();
  r.push(); r.translate(ox + 0.92, 0.08, oz + 0.16); r.scale(1.0, 0.85, 0.95); r.mesh(m.hedgeClump, 0, 0, 0, hedgePal[2]); r.pop();
  r.material('stone');
  r.cylinder(ox, 0.16, oz, 0.62, 0.12, C.drumTrim);
  r.cylinder(ox, 0.44, oz, 0.54, 0.46, dark ? C.drumNight : C.drumDay);
  r.cylinder(ox, 0.67, oz, 0.58, 0.06, C.drumTrim);
  // Small dark recessed arched door for architectural scale.
  r.material('matte');
  r.box(ox, 0.34, oz + 0.525, 0.16, 0.24, 0.04, C.slotDark, 0.01);

  // Beveled flagstones with slight deterministic height and tone differences.
  const stones = dark ? C.stonesNight : C.stonesDay;
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size, wx = worldX(col), wz = worldZ(row);
    const hVar = (hash(col * 1.7, row * 2.3) - 0.5) * 0.022;
    const tone = stones[Math.floor(hash(col + 3, row + 7) * 4) % 4];
    r.material('stone', i * 1.37);
    r.push();
    r.translate(wx, hVar, wz);
    r.scale(1, 1, zStep / 1.17);
    r.mesh(m.stone, 0, 0, 0, tone);
    r.pop();

    const k = cells[i];
    if (k === 1) {
      // Quiet sunken old-brass socket with dark inner well and cross slot.
      r.material('brass');
      r.cylinder(wx, 0.04 + hVar, wz, 0.22, 0.024, C.socketRim);
      r.material('matte');
      r.cylinder(wx, 0.046 + hVar, wz, 0.175, 0.02, C.socketWell);
      r.box(wx, 0.056 + hVar, wz, 0.21, 0.014, 0.045, C.socketSlot, 0);
      r.box(wx, 0.056 + hVar, wz, 0.045, 0.014, 0.21, C.socketSlot, 0);
    } else if (k === 4) {
      r.material('stone', i + 40);
      r.box(wx, 0.13 + hVar, wz, 0.84, 0.18, 0.84, dark ? P.blockNight : P.blockDay, 0.03);
      r.box(wx, 0.32 + hVar, wz, 0.68, 0.26, 0.68, P.blockTop, 0.035);
      r.material('leaf');
      r.push(); r.translate(wx - 0.28, 0.04 + hVar, wz + 0.34); r.scale(1.2, 1.1, 1.0); r.mesh(m.moss, 0, 0, 0, C.moss[1]); r.pop();
    } else if (k === 7) {
      r.material('brass');
      r.cylinder(wx, 0.055 + hVar, wz, 0.27, 0.05, C.socketRim);
      r.box(wx + DC[s.board.prismDir] * 0.28, 0.09 + hVar, wz + DR[s.board.prismDir] * 0.28, 0.15, 0.05, 0.15, P.brassHi, 0.015);
    } else if (k === 8) {
      r.material('brass');
      for (const sx of [-0.26, 0.26]) for (const sz of [-0.26, 0.26]) r.box(wx + sx, 0.26 + hVar, wz + sz, 0.04, 0.44, 0.04, P.brass, 0.008);
      r.box(wx, 0.055 + hVar, wz, 0.56, 0.04, 0.56, C.socketBrass, 0.01);
    }
  }

  // Irregular soft moss clumps and small grass tufts inside select joints and along the edge.
  for (let row = 0; row <= size; row++) {
    for (let col = 0; col <= size; col++) {
      const p = hash(col + 13, row + 23);
      if (p > 0.34) continue;
      const onEdge = row === 0 || row === size || col === 0 || col === size;
      const mx = col - halfW + (col === 0 ? -0.02 : col === size ? 0.02 : (hash(col, row + 4) - 0.5) * 0.25);
      const mz = (row - size / 2) * zStep + (row === 0 ? -0.02 : row === size ? 0.02 : (hash(row, col + 7) - 0.5) * 0.25);
      r.material('leaf');
      r.push();
      r.translate(mx, 0.022, mz);
      r.rotateY(p * Math.PI * 6);
      const ms = onEdge ? 1.05 + p * 1.1 : 0.72 + p * 0.6;
      r.scale(ms, 0.9 + p * 0.5, ms * 0.85);
      r.mesh(m.moss, 0, 0, 0, C.moss[Math.floor(p * 10) % 3]);
      if (onEdge && p < 0.22) r.mesh(m.tuft, 0.06, 0, 0.02, C.moss[2]);
      r.pop();
    }
  }

  // Stone moon arch straddling the entry beam.
  drawStoneArch(r, ex, ez, entryDir, zStep, dark, m);
}

function drawMirror3D(r: Renderer3D, wx: number, wz: number, mv: 1 | 2, fixed: boolean) {
  r.shadow(wx, 0.048, wz, 0.82, 0.82);
  // Small brass pivot stem and collar.
  r.material(fixed ? 'steel' : 'brass');
  r.cylinder(wx, 0.08, wz, fixed ? 0.14 : 0.1, 0.07, fixed ? C.mirrorSteel : C.socketRim);
  r.cylinder(wx, 0.16, wz, 0.045, 0.12, fixed ? C.mirrorSteel : P.brass);
  r.push();
  r.translate(wx, 0.34, wz);
  r.rotateY(mv === 1 ? Math.PI / 4 : -Math.PI / 4);
  // Thin brass frame (or darker steel bezel for fixed mirrors) around a larger silver glass pane.
  const frameCol = fixed ? C.mirrorSteel : P.brass;
  r.material(fixed ? 'steel' : 'brass');
  r.box(0, 0.215, 0, 0.82, 0.046, 0.072, frameCol, 0.01);
  r.box(0, -0.215, 0, 0.82, 0.046, 0.072, frameCol, 0.01);
  r.box(-0.388, 0, 0, 0.046, 0.45, 0.072, frameCol, 0.01);
  r.box(0.388, 0, 0, 0.046, 0.45, 0.072, frameCol, 0.01);
  // Silver reflective pane with a clear diagonal highlight reflection strip.
  r.material('steel');
  r.box(0, 0, 0, 0.74, 0.39, 0.045, C.mirrorPane, 0.008);
  r.material('glass');
  r.push(); r.glow(0.32); r.translate(-0.1, 0, 0); r.rotateZ(0.5); r.box(0, 0, 0, 0.14, 0.37, 0.056, C.mirrorGlint, 0); r.pop();
  r.push(); r.glow(0.45); r.box(0, 0.242, 0, 0.74, 0.018, 0.036, C.mirrorGlint, 0); r.pop();
  r.pop();
}

function drawFlower3D(r: Renderer3D, wx: number, wz: number, blue: boolean, openRaw: number, m: Meshes) {
  const t = Math.max(0, Math.min(1, openRaw));
  const ease = 1 - (1 - t) * (1 - t) * (1 - t);
  r.shadow(wx, 0.048, wz, 0.72, 0.72);
  // Stem and two arched lance leaves visible in both closed and open states.
  r.material('leaf');
  r.cylinder(wx, 0.085, wz, 0.034, 0.1, C.leafA);
  for (const dir of [-1, 1]) {
    r.push(); r.translate(wx, 0.068, wz); r.rotateY(dir === 1 ? 0.85 : -0.85); r.rotateX(0.18);
    r.mesh(m.leaf, 0, 0, 0, dir === 1 ? C.leafB : C.leafA); r.pop();
  }
  if (ease < 0.04) {
    // Slender closed bud with a pale tip, tilted slightly forward so the tip reads clearly from above.
    r.push(); r.translate(wx, 0.11, wz); r.rotateX(0.28);
    r.material('ceramic');
    r.mesh(blue ? m.budBlue : m.budWhite, 0, 0, 0, blue ? C.budBlue : C.budWhite);
    r.push(); r.glow(0.28); r.sphere(0, blue ? 0.31 : 0.28, 0, 0.046, blue ? P.flowerBlueTip : P.flowerWhiteTip); r.pop();
    if (blue) { r.material('brass'); r.cylinder(0, 0.06, 0, 0.072, 0.036, C.socketRim); }
    r.pop();
    return;
  }
  // Open blossom: two curved crowns (8 outer + 6 inner rounded white, or 6+6 pointed blue) plus warm heart and soft halo.
  r.halo(wx, 0.085, wz, 1.05 * (0.5 + 0.5 * ease), blue ? P.haloBlue : P.haloWarm, true);
  const outer = blue ? 6 : 8, inner = 6;
  const pitchOut = 1.05 * (1 - ease) + 0.12;
  const easeIn = Math.max(0, (ease - 0.14) / 0.86);
  const pitchIn = 1.15 * (1 - easeIn) + 0.34;
  const pMesh = blue ? m.petalBlue : m.petalWhite;
  r.push(); r.translate(wx, 0.13, wz);
  r.material('ceramic');
  r.glow(0.42 * ease);
  for (let k = 0; k < outer; k++) {
    r.push(); r.rotateY((k * Math.PI * 2) / outer); r.rotateX(pitchOut);
    r.scale(0.65 + 0.45 * ease, 1, 0.55 + 0.55 * ease);
    r.mesh(pMesh, 0, 0, 0.04, blue ? C.petalBlueOut : C.petalWhiteOut);
    r.pop();
  }
  for (let k = 0; k < inner; k++) {
    r.push(); r.rotateY((k * Math.PI * 2) / inner + Math.PI / outer); r.rotateX(pitchIn);
    r.scale(0.5 + 0.34 * easeIn, 1, 0.45 + 0.4 * easeIn);
    r.mesh(pMesh, 0, 0.02, 0.03, blue ? C.petalBlueIn : C.petalWhiteIn);
    r.pop();
  }
  r.glow(0.85 * ease);
  r.sphere(0, 0.045, 0, 0.095 + 0.025 * ease, blue ? P.rayMoon : P.gold);
  r.pop();
}

export function drawGarden3D(r: Renderer3D, camera: Camera, s: DrawState) {
  const dark = r.theme.dark;
  const m = meshesOf();
  const { size, cells, entryRow, entryCol, entryDir } = s.board;
  const zStep = 1 / SIN_P;
  const worldX = (col: number) => col + 0.5 - size / 2;
  const worldZ = (row: number) => (row + 0.5 - size / 2) * zStep;
  const ex = worldX(entryCol) - DC[entryDir] * 0.56, ez = worldZ(entryRow) - DR[entryDir] * 0.56 * zStep;
  const obsX = entryDir === 2 && Math.abs(worldX(entryCol)) < 1.15 ? (worldX(entryCol) >= 0 ? -1.28 : 1.28) : 0;
  const obsZ = -(size * zStep) / 2 - 1.32;

  staticState = s;
  staticDark = dark;
  staticObsX = obsX;
  staticObsZ = obsZ;
  const staticKey = `${dark ? 'n' : 'd'}:${s.board.level}:${s.board.seed}:${s.board.boardIndex}`;

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('garden', bake, drawStaticGarden, staticKey);

  // Observatory white dome halves that slide apart smoothly when all flowers are open.
  const gap = s.openT * 0.24;
  r.push();
  r.translate(obsX, 0.69, obsZ);
  // Warm interior glow and telescope peeking out as the slot opens.
  r.material('matte'); r.cylinder(0, 0.06, 0, 0.42, 0.2, C.slotDark);
  if (s.openT > 0.01) {
    r.push(); r.glow(0.35 + s.openT * 0.9); r.sphere(0, 0.16, 0, 0.24, P.core); r.pop();
    r.halo(0, 0.46, 0, 0.85 + s.openT * 0.7, C.haloDome);
    r.push(); r.translate(0, 0.2, 0.08); r.rotateX(-0.55); r.material('brass'); r.cylinder(0, 0.14, 0, 0.065, 0.42, C.scopeBrass); r.pop();
  }
  r.material('stone');
  const domeCol = dark ? C.domeWhiteNight : C.domeWhiteDay;
  r.push(); r.translate(gap, 0, 0); r.mesh(m.domeHalf, 0, 0, 0, domeCol); r.pop();
  r.push(); r.translate(-gap, 0, 0); r.rotateY(Math.PI); r.mesh(m.domeHalf, 0, 0, 0, domeCol); r.pop();
  r.pop();

  // Glowing moon disc nestled inside the stone entry arch.
  const archAng = -Math.atan2(DR[entryDir] * zStep, DC[entryDir]);
  r.push(); r.translate(ex, 0.56, ez); r.rotateY(archAng); r.glow(0.95); r.material('matte');
  r.cylinder(0.035, 0, 0, 0.135, 0.06, C.moonCore); r.pop();
  r.halo(ex, 0.56, ez, 0.58, P.haloWarm);

  // Dynamic pieces: mirrors, crystal prism, blue glass pane, and animated flowers.
  const reached = r.reducedMotion ? s.trace.maxDist : s.animT * s.trace.maxDist;
  for (let i = 0; i < size * size; i++) {
    const k = cells[i], row = Math.floor(i / size), col = i % size, wx = worldX(col), wz = worldZ(row);
    if (k === 1 && s.mirrors[i] !== 0 && i !== s.dragFrom) drawMirror3D(r, wx, wz, s.mirrors[i] as 1 | 2, false);
    else if (k === 2 || k === 3) drawMirror3D(r, wx, wz, k === 2 ? 1 : 2, true);
    else if (k === 7) {
      r.material('glass'); r.push(); r.glow(0.25); r.mesh(m.prism, wx, 0.06, wz, C.prismGlass); r.pop();
    } else if (k === 8) {
      r.material('glass'); r.box(wx, 0.28, wz, 0.48, 0.4, 0.48, C.glassBluePane, 0.01);
    } else if (k === 5 || k === 6) {
      const ft = s.trace.flowerTime[i];
      const open = r.reducedMotion ? (ft >= 0 && ft <= reached ? 1 : 0) : s.bloom[i];
      drawFlower3D(r, wx, wz, k === 6, open, m);
    }
  }

  // Moonbeam: light spilt on stones, wide soft ribbon, bright thin heart, dying tail at edges, slow dust motes.
  for (let si = 0; si < s.trace.segments.length; si++) {
    const seg = s.trace.segments[si];
    if (seg.t0 >= reached) continue;
    const f = Math.min(1, (reached - seg.t0) / seg.len);
    const ax = seg.x0 - size / 2, az = (seg.y0 - size / 2) * zStep;
    const bx = ax + (seg.x1 - seg.x0) * f, bz = az + (seg.y1 - seg.y0) * f * zStep;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) continue;
    const ang = -Math.atan2(bz - az, bx - ax);
    r.push(); r.translate((ax + bx) / 2, 0, (az + bz) / 2); r.rotateY(ang);
    r.material('matte');
    r.box(0, 0.056, 0, len + 0.08, 0.012, 0.54, seg.color ? C.raySpillBlue : C.raySpillWarm, 0);
    r.glow(0.85);
    r.box(0, 0.22, 0, len + 0.04, 0.032, 0.23, seg.color ? C.rayRibbonBlue : C.rayRibbonWarm, 0);
    r.glow(1.0);
    r.box(0, 0.23, 0, len + 0.02, 0.034, 0.055, seg.color ? P.rayBlue : P.rayMoon, 0);
    r.pop();
    const atEdge = seg.t0 > 0 && f >= 1 && (seg.x1 <= 0.001 || seg.x1 >= size - 0.001 || seg.y1 <= 0.001 || seg.y1 >= size - 0.001);
    if (atEdge) {
      const tails = seg.color ? C.tailBlue : C.tailWarm;
      for (let k = 0; k < 3; k++) {
        const tx = bx + DC[seg.dir] * (0.09 + k * 0.16), tz = bz + DR[seg.dir] * (0.09 + k * 0.16) * zStep;
        r.push(); r.translate(tx, 0.22, tz); r.rotateY(ang); r.glow(0.8); r.material('matte');
        r.box(0, 0, 0, 0.16, 0.026, 0.2 - k * 0.05, tails[k], 0);
        r.pop();
      }
    }
    if (!r.reducedMotion && si % 2 === 0) {
      const dm = (s.time * 0.18 + si * 0.37) % 1;
      const dx = ax + (bx - ax) * dm + Math.sin(s.time * 1.1 + si) * 0.06;
      const dz = az + (bz - az) * dm + Math.cos(s.time * 0.9 + si) * 0.06;
      const dy = 0.2 + Math.sin(s.time * 1.6 + si * 2) * 0.07;
      r.push(); r.glow(0.95); r.sphere(dx, dy, dz, 0.022, seg.color ? P.rayBlue : P.rayMoon); r.pop();
    }
  }

  // Small 4-point star and soft halo on each mirror, prism, and blue pane hit.
  for (const st of s.trace.stars) {
    if (st.t0 > reached) continue;
    const sx = st.x - size / 2, sz = (st.y - size / 2) * zStep, col = st.color ? P.rayBlue : P.rayMoon;
    r.halo(sx, 0.25, sz, 0.5, st.color ? P.haloBlue : P.haloWarm);
    r.push(); r.translate(sx, 0.25, sz); r.glow(1.0); r.material('matte');
    r.box(0, 0, 0, 0.32, 0.02, 0.04, col, 0);
    r.box(0, 0, 0, 0.04, 0.02, 0.32, col, 0);
    r.sphere(0, 0, 0, 0.048, col);
    r.pop();
  }

  // Fireflies rising over the garden and observatory hill when all flowers are open.
  if (s.won && !r.reducedMotion) {
    r.push(); r.glow(0.95); r.material('matte');
    for (let k = 0; k < 12; k++) {
      const fx = Math.sin(s.time * 0.9 + k * 1.7) * (size * 0.44);
      const fy = 0.28 + ((s.time * 0.58 + k * 0.33) % 2.1);
      const fz = Math.cos(s.time * 0.8 + k * 1.3) * (size * 0.44) - (k % 3 === 0 ? 1.0 : 0);
      r.sphere(fx, fy, fz, 0.048, P.moonCore);
      r.halo(fx, fy, fz, 0.24, P.haloWarm);
    }
    r.pop();
  }
}
