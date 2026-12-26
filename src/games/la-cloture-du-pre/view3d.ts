import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import { fit, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { gridTopo, type Puzzle } from './rules';
import { canPlaceLanterns, type DrawState, hex, MEADOW_PITCH, P, RAIL_CENTER_Y } from './view2d';

const PITCH = MEADOW_PITCH;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-11, -0.8, -12];
const STAGE_MAX: readonly [number, number, number] = [11, 3.6, 10];

const MOOD_DAY: Mood = {
  key: { direction: [-0.58, 0.66, 0.48], color: [1.34, 1.24, 0.98], soft: 0.1 },
  shadow: 0.52,
  sky: [0.44, 0.56, 0.68],
  bounce: [0.22, 0.28, 0.16],
  rim: { direction: [0.56, 0.42, -0.72], color: [0.46, 0.44, 0.32] },
  window: { direction: [-0.45, 0.62, 0.64], outer: 0.92, inner: 0.985, color: [1.45, 1.32, 1.02] },
  occlusion: { radius: 0.44, strength: 0.64 },
  exposure: 1.0,
  saturation: 1.05,
  vignette: 0.14,
  shine: 0.22,
  backdrop: { top: [0.24, 0.42, 0.58], middle: [0.56, 0.62, 0.52], bottom: [0.18, 0.28, 0.14], horizon: 0.36 },
};

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.45, 0.8, 0.38], color: [0.88, 1.0, 1.22], soft: 0.1 },
  shadow: 0.58,
  sky: [0.2, 0.3, 0.44],
  bounce: [0.1, 0.16, 0.2],
  rim: { direction: [0.52, 0.46, -0.72], color: [0.34, 0.52, 0.74] },
  window: { direction: [0.15, 0.72, -0.68], outer: 0.91, inner: 0.98, color: [1.14, 1.28, 1.5] },
  occlusion: { radius: 0.46, strength: 0.72 },
  exposure: 1.08,
  saturation: 1.04,
  vignette: 0.18,
  shine: 0.2,
  backdrop: { top: [0.025, 0.055, 0.12], middle: [0.055, 0.105, 0.18], bottom: [0.025, 0.06, 0.09], horizon: 0.35 },
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.hillFarDay,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'la-cloture-du-pre',
};
const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.hillFarNight,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'la-cloture-du-pre',
};

const C = {
  lawnDay: P.hillDay,
  lawnNight: P.hillNight,
  moundDay: P.hillSoftDay,
  moundNight: P.hillSoftNight,
  grassDay: [P.grassDayA, P.grassDayB, P.grassDayC] as const,
  grassNight: [P.grassNightA, P.grassNightB, P.grassNightC] as const,
  grassWinDay: [P.grassWinDayA, P.grassWinDayB, P.grassWinDayC] as const,
  grassWinNight: [P.grassWinNightA, P.grassWinNightB, P.grassWinNightC] as const,
  hedgeDay: [P.hedgeDayA, P.hedgeDayB, P.hedgeDayC] as const,
  hedgeNight: [P.hedgeNightA, P.hedgeNightB, P.hedgeNightC] as const,
  tuftDay: P.tuftDay,
  tuftNight: P.tuftNight,
  cloverDay: P.cloverDay,
  cloverNight: P.cloverNight,
  daisy: P.daisyDay,
  butter: P.butterDay,
  flowerNight: P.flowerNight,
  bankDay: P.bankDay,
  bankNight: P.bankNight,
  bankWetDay: P.bankWetDay,
  bankWetNight: P.bankWetNight,
  brookDay: P.brookDay,
  brookNight: P.brookNight,
  pebbleDay: P.stoneDay,
  pebbleNight: P.stoneNight,
  trunkDay: P.trunkDay,
  trunkNight: P.trunkNight,
  leafDay: [P.treeLeafDayA, P.treeLeafDayB, P.treeLeafDayC] as const,
  leafNight: [P.treeLeafNightA, P.treeLeafNightB, P.treeLeafNightC] as const,
  treeShadeDay: hex(0x223b14),
  treeShadeNight: hex(0x0f1a24),
  pegBase: P.pegDark,
  pegCap: P.pegCap,
  postBase: P.postDark,
  postBody: P.postMid,
  postCap: P.postCap,
  railEdge: P.railDark,
  railTop: P.railLight,
  railMid: P.railMid,
  railWave: P.railWave,
  twigDarkDay: P.twigDarkDay,
  twigLightDay: P.twigLightDay,
  twigDarkNight: P.twigDarkNight,
  twigLightNight: P.twigLightNight,
  plaqueDay: P.plaqueDay,
  plaqueNight: P.plaqueNight,
  plaqueRimDay: P.plaqueRimDay,
  plaqueRimNight: P.plaqueRimNight,
  wool: P.sheepWool,
  woolShade: P.sheepShade,
  sheepHead: P.sheepFace,
  sheepEye: P.sheepEye,
  lanternIron: hex(0x252423),
  lanternGlassDay: hex(0x3a4d57),
  lanternGlow: P.lanternGlow,
  lanternHalo: [1.0, 0.8, 0.36, 0.36] as const,
  fireflyCore: P.fireflyCore,
  fireflyHalo: [0.9, 0.92, 0.42, 0.42] as const,
};

const FIREFLY_SPOTS: readonly (readonly [number, number])[] = [
  [-0.64, -0.52], [-0.72, -0.08], [-0.66, 0.42], [-0.32, -0.66],
  [0.14, -0.68], [0.56, -0.62], [0.7, -0.26], [0.74, 0.18],
  [0.68, 0.56], [0.36, 0.68], [-0.14, 0.68], [-0.52, 0.64],
];

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

interface Meshes {
  turf: Mesh;
  clump: Mesh;
  canopy: Mesh;
  tuft: Mesh;
}

function buildTurfMesh(): Mesh {
  const hw = 0.495;
  const hd = 0.495;
  const b = 0.025;
  const y0 = -0.05;
  const y1 = 0.022;
  const pts: number[][] = [
    [-hw, y1, -hd, 0, 1, 0], [hw, y1, -hd, 0, 1, 0], [hw, y1, hd, 0, 1, 0], [-hw, y1, hd, 0, 1, 0],
    [-hw - b, y0, hd + b, 0, 0, 1], [hw + b, y0, hd + b, 0, 0, 1], [hw, y1, hd, 0, 0, 1], [-hw, y1, hd, 0, 0, 1],
    [hw + b, y0, hd + b, 1, 0, 0], [hw + b, y0, -hd - b, 1, 0, 0], [hw, y1, -hd, 1, 0, 0], [hw, y1, hd, 1, 0, 0],
    [-hw - b, y0, -hd - b, -1, 0, 0], [-hw - b, y0, hd + b, -1, 0, 0], [-hw, y1, hd, -1, 0, 0], [-hw, y1, -hd, -1, 0, 0],
  ];
  const idx = [0, 3, 2, 0, 2, 1, 4, 5, 6, 4, 6, 7, 8, 9, 10, 8, 10, 11, 12, 13, 14, 12, 14, 15];
  return fit({ points: pts, indices: idx }, [], []);
}

function buildClumpMesh(rx: number, ry: number, rz: number, wobble: number): Mesh {
  const sides = 8;
  const pts: number[][] = [];
  const idx: number[] = [];
  const rings = [[1, 0], [0.86, 0.58], [0.48, 0.94]] as const;
  for (let r = 0; r < rings.length; r++) {
    const [rad, h] = rings[r];
    for (let i = 0; i < sides; i++) {
      const a = (i * Math.PI * 2) / sides;
      const w = 1 + wobble * (hash(i * 3.1, r * 5.7) - 0.5);
      const x = Math.cos(a) * rx * rad * w;
      const z = -Math.sin(a) * rz * rad * w;
      const y = ry * h * (1 + wobble * 0.3 * (hash(i, r + 9) - 0.5));
      const nx = Math.cos(a) * rad;
      const nz = -Math.sin(a) * rad;
      const ny = h * 0.9 + 0.2;
      const len = Math.hypot(nx, ny, nz) || 1;
      pts.push([x, y, z, nx / len, ny / len, nz / len]);
    }
  }
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const a = r * sides + i;
      const b = r * sides + j;
      const c = (r + 1) * sides + j;
      const d = (r + 1) * sides + i;
      idx.push(a, b, c, a, c, d);
    }
  }
  const top = pts.length;
  pts.push([0, ry * 1.02, 0, 0, 1, 0]);
  for (let i = 0; i < sides; i++) idx.push(2 * sides + i, 2 * sides + ((i + 1) % sides), top);
  return fit({ points: pts, indices: idx }, [], []);
}

function buildTuftMesh(): Mesh {
  const pts: number[][] = [];
  const idx: number[] = [];
  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3 + 0.3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const ox = ca * 0.025;
    const oz = sa * 0.025;
    const tipX = ca * 0.085;
    const tipZ = sa * 0.085;
    const h = 0.13 + b * 0.025;
    const tx = -sa * 0.02;
    const tz = ca * 0.02;
    const base = pts.length;
    pts.push(
      [ox - tx, 0, oz - tz, ca, 0.2, sa],
      [ox + tx, 0, oz + tz, ca, 0.2, sa],
      [ox, 0, oz - 0.014, -ca, 0.2, -sa],
      [tipX, h, tipZ, ca, 0.6, sa],
    );
    idx.push(base, base + 1, base + 3, base + 1, base + 2, base + 3, base + 2, base, base + 3);
  }
  return fit({ points: pts, indices: idx }, [], []);
}

let cachedMeshes: Meshes | null = null;
function meshesOf(): Meshes {
  if (cachedMeshes) return cachedMeshes;
  cachedMeshes = {
    turf: buildTurfMesh(),
    clump: buildClumpMesh(0.36, 0.24, 0.32, 0.28),
    canopy: buildClumpMesh(0.95, 0.72, 0.88, 0.2),
    tuft: buildTuftMesh(),
  };
  return cachedMeshes;
}

function bounceProgress(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  return 1 - Math.exp(-5.5 * t) * Math.cos(t * Math.PI * 2.1);
}

export function meadowCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const scale = b.width / size;
  const near = 0.5;
  const far = 48;
  const dist = 16;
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

function drawLanternBase(r: Renderer3D, x: number, z: number, dark: boolean) {
  r.material('stone');
  r.cylinder(x, 0.05, z, 0.14, 0.1, C.pebbleNight);
  r.material('steel');
  r.cylinder(x, 0.22, z, 0.04, 0.28, C.lanternIron);
  r.box(x, 0.37, z, 0.18, 0.032, 0.18, C.lanternIron, 0.008);
  r.cone(x, 0.55, z, 0.16, 0.11, C.lanternIron);
  if (!dark) {
    r.material('glass');
    r.box(x, 0.45, z, 0.11, 0.14, 0.11, C.lanternGlassDay, 0.01);
  }
}

let staticState: DrawState | null = null;
let staticDark = false;
let staticLayout: Layout | undefined;
let meadowKey = '';
let meadowDark = false;
let meadowSize = -1;
let meadowHasLayout = false;
let meadowWide = false;
let meadowW = NaN;
let meadowH = NaN;
let meadowBx = NaN;
let meadowBy = NaN;
let meadowBw = NaN;
let meadowBh = NaN;
let meadowLanterns = false;
let plaqueKey = '';
let plaqueDark = false;
let plaqueSize = -1;
let plaquePuzzle: Puzzle | null = null;
const postHasFence = new Uint8Array(64);
const edgeLoopIdx = new Int16Array(128);

function getMeadowKey(dark: boolean, size: number, layout?: Layout): string {
  const hasL = layout !== undefined;
  const wide = layout ? layout.wide : false;
  const w = layout ? layout.width : 0;
  const h = layout ? layout.height : 0;
  const bx = layout ? layout.board.x : 0;
  const by = layout ? layout.board.y : 0;
  const bw = layout ? layout.board.width : 0;
  const bh = layout ? layout.board.height : 0;
  const lanterns = canPlaceLanterns(layout, size);
  if (
    meadowKey !== '' &&
    dark === meadowDark && size === meadowSize && hasL === meadowHasLayout &&
    wide === meadowWide && w === meadowW && h === meadowH &&
    bx === meadowBx && by === meadowBy && bw === meadowBw && bh === meadowBh &&
    lanterns === meadowLanterns
  ) {
    return meadowKey;
  }
  meadowDark = dark;
  meadowSize = size;
  meadowHasLayout = hasL;
  meadowWide = wide;
  meadowW = w;
  meadowH = h;
  meadowBx = bx;
  meadowBy = by;
  meadowBw = bw;
  meadowBh = bh;
  meadowLanterns = lanterns;
  meadowKey = hasL
    ? `${dark ? 'n' : 'd'}:${size}:${wide ? 1 : 0}:${lanterns ? 1 : 0}:${w.toFixed(1)},${h.toFixed(1)},${bx.toFixed(1)},${by.toFixed(1)},${bw.toFixed(1)},${bh.toFixed(1)}`
    : `${dark ? 'n' : 'd'}:${size}:default`;
  return meadowKey;
}

function getPlaqueKey(dark: boolean, size: number, p: Puzzle): string {
  if (plaqueKey !== '' && dark === plaqueDark && size === plaqueSize && p === plaquePuzzle) {
    return plaqueKey;
  }
  plaqueDark = dark;
  plaqueSize = size;
  plaquePuzzle = p;
  plaqueKey = `${dark ? 'n' : 'd'}:${size}:${p.level}:${p.seed}:${p.puzzleIndex}`;
  return plaqueKey;
}

function drawStaticPlaques(r: Renderer3D) {
  const s = staticState!;
  const p = s.puzzle;
  if (!p) return;
  const dark = staticDark;
  const size = s.size;
  const topo = gridTopo(size);
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  r.material('ceramic');
  const pFill = dark ? C.plaqueNight : C.plaqueDay;
  const pRim = dark ? C.plaqueRimNight : C.plaqueRimDay;
  for (let c = 0; c < topo.numCells; c++) {
    if (p.clues[c] < 0) continue;
    const row = (c / size) | 0;
    const col = c % size;
    const wx = col + 0.5 - halfW;
    const wz = (row + 0.5 - size / 2) * zStep;
    r.box(wx, 0.05, wz, 0.56, 0.04, 0.56 * zStep, pRim, 0.04);
    r.box(wx, 0.072, wz, 0.49, 0.028, 0.49 * zStep, pFill, 0.035);
  }
}

function drawStaticMeadow(r: Renderer3D) {
  const s = staticState!;
  const dark = staticDark;
  const layout = staticLayout;
  const m = meshesOf();
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  const rightRoom = layout ? (layout.width - (layout.board.x + layout.board.width)) / (layout.board.width / size) : 2.5;

  // Wide darker rolling meadow extending seamlessly past every edge (no stone curb).
  r.material('grass');
  r.box(0, -0.22, 0, 48, 0.2, 38, dark ? C.lawnNight : C.lawnDay, 0);
  r.push(); r.translate(-halfW - 4.4, -0.18, -1.6); r.scale(4.5, 0.62, 5.2); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.push(); r.translate(halfW + 6.4, -0.18, -1.2); r.scale(3.6, 0.45, 4.6); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();
  r.push(); r.translate(0, -0.2, -halfD - 4.5); r.scale(8.2, 0.68, 3.4); r.sphere(0, 0, 0, 1, dark ? C.moundNight : C.moundDay); r.pop();

  // Soft winding brook with grassy banks and round stones when there is room on the right.
  if (rightRoom >= 1.5) {
    const bankCol = dark ? C.bankNight : C.bankDay;
    const bankWetCol = dark ? C.bankWetNight : C.bankWetDay;
    const brookCol = dark ? C.brookNight : C.brookDay;
    const pebbleCol = dark ? C.pebbleNight : C.pebbleDay;
    const baseX = halfW + Math.min(1.65, rightRoom * 0.56);
    const zHalf = halfD + 4.8;
    const zSpan = zHalf * 2;
    const segs = 56;
    const brookX = (f: number) => baseX + Math.sin(f * Math.PI * 1.8) * 0.28;
    r.material('grass');
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      r.cylinder(brookX(f), -0.118, -zHalf + f * zSpan, 0.62, 0.014, bankCol);
    }
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      r.cylinder(brookX(f), -0.113, -zHalf + f * zSpan, 0.44, 0.012, bankWetCol);
    }
    r.material('water');
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      r.cylinder(brookX(f), -0.107, -zHalf + f * zSpan, 0.36, 0.012, brookCol);
    }
    r.material('stone');
    for (let i = 0; i < 6; i++) {
      const f = 0.14 + i * 0.145;
      const bz = -zHalf + f * zSpan;
      const side = i % 2 === 0 ? -1 : 1;
      const bx = brookX(f) + side * (0.43 + hash(i, 3.1) * 0.1);
      const rad = 0.09 + hash(i, 7.3) * 0.055;
      r.push();
      r.translate(bx, -0.095, bz);
      r.scale(1.15, 0.52, 0.92);
      r.sphere(0, 0, 0, rad, pebbleCol);
      r.pop();
    }
  }

  // Irregular low hedge & tall grass loosely outside the grid (cannot be mistaken for a fence).
  const hedgePal = dark ? C.hedgeNight : C.hedgeDay;
  r.material('leaf');
  const placeEdgeClump = (hx: number, hz: number, k: number) => {
    const sc = 0.72 + hash(hx * 2.7, hz * 3.1) * 0.65;
    r.push();
    r.translate(hx, -0.06, hz);
    r.rotateY(hash(hx, hz) * Math.PI * 2);
    r.scale(sc, 0.7 + hash(hz, hx) * 0.65, sc * 0.88);
    r.mesh(m.clump, 0, 0, 0, hedgePal[k % 3]);
    if (hash(k, 8.3) > 0.42) r.mesh(m.tuft, 0.22, 0.02, 0.12, dark ? C.tuftNight : C.tuftDay);
    r.pop();
  };
  for (let i = 0; i <= size + 1; i++) {
    const f = i / (size + 1);
    const x = -halfW - 0.35 + f * (size + 0.7);
    if (hash(i, 1.3) > 0.18) placeEdgeClump(x, -halfD - 0.68 - hash(i, 2.7) * 0.48, i);
    if (hash(i, 3.9) > 0.24) placeEdgeClump(x, halfD + 0.7 + hash(i, 5.1) * 0.45, i + 1);
    const z = -halfD - 0.3 + f * (size * zStep + 0.6);
    if (hash(i, 6.2) > 0.22) placeEdgeClump(-halfW - 0.72 - hash(i, 7.4) * 0.5, z, i + 2);
  }

  // Oak/chestnut tree outside the top-left corner and its long golden shadow on the outer grass.
  const tx = -halfW - 1.48;
  const tz = -halfD - 0.62 * zStep;
  r.material('grass');
  r.push();
  r.translate(tx + 1.45, -0.106, tz + 0.85);
  r.rotateY(-0.52);
  r.scale(1.9, 0.02, 0.92);
  r.sphere(0, 0, 0, 1, dark ? C.treeShadeNight : C.treeShadeDay);
  r.pop();
  r.material('wood');
  r.cylinder(tx, 0.48, tz, 0.19, 1.18, dark ? C.trunkNight : C.trunkDay);
  r.cylinder(tx, 0.06, tz, 0.3, 0.28, dark ? C.trunkNight : C.trunkDay);
  const leafPal = dark ? C.leafNight : C.leafDay;
  r.material('leaf');
  r.push(); r.translate(tx, 1.16, tz); r.scale(1.12, 0.92, 1.05); r.mesh(m.canopy, 0, 0, 0, leafPal[0]); r.pop();
  r.push(); r.translate(tx - 0.52, 1.0, tz + 0.28); r.scale(0.75, 0.7, 0.78); r.mesh(m.canopy, 0, 0, 0, leafPal[1]); r.pop();
  r.push(); r.translate(tx + 0.5, 1.1, tz - 0.22); r.scale(0.72, 0.68, 0.72); r.mesh(m.canopy, 0, 0, 0, leafPal[2]); r.pop();
  r.push(); r.translate(tx + 0.12, 1.56, tz + 0.08); r.scale(0.72, 0.58, 0.68); r.mesh(m.canopy, 0, 0, 0, leafPal[2]); r.pop();

  // Four garden lantern posts outside the corners of the grid, only when all four fit cleanly inside.
  if (canPlaceLanterns(layout, size)) {
    const lx = halfW + 0.5;
    const lz = halfD + 0.48 * zStep;
    drawLanternBase(r, -lx, -lz, dark);
    drawLanternBase(r, lx, -lz, dark);
    drawLanternBase(r, -lx, lz, dark);
    drawLanternBase(r, lx, lz, dark);
  }

  // Mown grass squares with stripes in turn along and across, plus quiet corner tufts/clover/flowers.
  const pal = dark ? C.grassNight : C.grassDay;
  const tuftCol = dark ? C.tuftNight : C.tuftDay;
  const cloverCol = dark ? C.cloverNight : C.cloverDay;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const wx = col + 0.5 - halfW;
      const wz = (row + 0.5 - size / 2) * zStep;
      const hVar = (hash(col * 1.9, row * 2.7) - 0.5) * 0.008;
      const along = (row + col) % 2 === 0;
      const cA = pal[along ? 0 : 1];
      const cB = pal[along ? 1 : 2];
      r.material('grass');
      r.push();
      r.translate(wx, hVar, wz);
      r.scale(1, 1, zStep);
      r.mesh(m.turf, 0, 0, 0, cA);
      r.pop();
      if (along) {
        r.box(wx + 0.24, 0.02 + hVar, wz, 0.49, 0.008, 0.98 * zStep, cB, 0);
      } else {
        r.box(wx, 0.02 + hVar, wz + 0.24 * zStep, 0.98, 0.008, 0.49 * zStep, cB, 0);
      }
      // Small tufts, clover & flowers tucked into corners, well away from center plaques.
      const h1 = hash(col + 19, row + 11);
      if (h1 > 0.34) {
        const corner = Math.floor(hash(row * 3.1, col * 5.3) * 4);
        const fx = wx + ((corner & 1) === 0 ? -0.34 : 0.34);
        const fz = wz + (corner < 2 ? -0.32 * zStep : 0.32 * zStep);
        r.material('leaf');
        r.push();
        r.translate(fx, 0.02 + hVar, fz);
        r.rotateY(h1 * Math.PI * 2);
        r.mesh(m.tuft, 0, 0, 0, tuftCol);
        r.pop();
        if (h1 > 0.72) {
          r.material('ceramic');
          const fcol = dark ? C.flowerNight : ((row + col) % 2 === 0 ? C.daisy : C.butter);
          r.sphere(fx + 0.06, 0.045 + hVar, fz + 0.04, 0.036, fcol);
          r.sphere(fx - 0.05, 0.04 + hVar, fz - 0.04, 0.026, fcol);
        } else if (h1 > 0.46) {
          r.material('leaf');
          r.sphere(fx + 0.05, 0.032 + hVar, fz, 0.034, cloverCol);
          r.sphere(fx - 0.02, 0.032 + hVar, fz + 0.05, 0.032, cloverCol);
        }
      }
    }
  }

  // Quiet low timber pegs at every grid vertex (built rails add sturdy tall corner posts).
  r.material('wood');
  for (let pr = 0; pr <= size; pr++) {
    for (let pc = 0; pc <= size; pc++) {
      const wx = pc - halfW;
      const wz = (pr - size / 2) * zStep;
      r.cylinder(wx, 0.048, wz, 0.058, 0.06, C.pegBase);
      r.box(wx, 0.084, wz, 0.1, 0.02, 0.1, C.pegCap, 0.008);
    }
  }
}

function drawSheep3D(r: Renderer3D, wx: number, wz: number, facing: number, nod: number) {
  // Total length ~0.64 units (>= 28 CSS px on 7x7 phone).
  r.shadow(wx, 0.035, wz, 0.62, 0.42);
  r.push();
  r.translate(wx, 0.21, wz);
  r.rotateY(facing > 0 ? 0.22 : Math.PI - 0.22);
  r.material('matte');
  for (const sx of [-0.13, 0.13]) {
    for (const sz of [-0.085, 0.085]) {
      r.cylinder(sx, -0.11, sz, 0.032, 0.16, C.sheepHead);
    }
  }
  r.material('felt');
  r.push(); r.scale(0.24, 0.16, 0.18); r.sphere(0, 0.02, 0, 1, C.wool); r.pop();
  r.sphere(-0.11, 0.04, 0.05, 0.13, C.woolShade);
  r.sphere(0.08, 0.06, -0.05, 0.125, C.wool);
  r.sphere(-0.02, 0.09, 0.02, 0.11, C.wool);
  r.sphere(-0.24, 0.04, 0, 0.06, C.wool);
  r.push();
  r.translate(0.24, 0.03 - nod * 0.12, 0);
  r.rotateZ(-nod * 0.62);
  r.material('matte');
  r.push(); r.scale(0.115, 0.088, 0.092); r.sphere(0.04, 0, 0, 1, C.sheepHead); r.pop();
  r.box(0.02, 0.058, 0.1, 0.068, 0.032, 0.032, C.sheepHead, 0.01);
  r.box(0.02, 0.058, -0.1, 0.068, 0.032, 0.032, C.sheepHead, 0.01);
  r.sphere(0.08, 0.02, 0.072, 0.018, C.sheepEye);
  r.sphere(0.08, 0.02, -0.072, 0.018, C.sheepEye);
  r.pop();
  r.pop();
}

export function drawMeadow3D(r: Renderer3D, camera: Camera, s: DrawState, layout?: Layout) {
  const dark = r.theme.dark;
  const size = s.size;
  const topo = gridTopo(size);
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;

  staticState = s;
  staticDark = dark;
  staticLayout = layout;
  const p = s.puzzle;

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('meadow', bake, drawStaticMeadow, getMeadowKey(dark, size, layout));

  // Evening corner lantern glow (only when all four fit cleanly inside) & still fireflies outside the grid.
  if (dark) {
    if (canPlaceLanterns(layout, size)) {
      const lx = halfW + 0.5;
      const lz = halfD + 0.48 * zStep;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          r.material('glass');
          r.push();
          r.glow(0.95);
          r.box(sx * lx, 0.45, sz * lz, 0.11, 0.14, 0.11, C.lanternGlow, 0.01);
          r.pop();
          r.halo(sx * lx, 0.46, sz * lz, 1.35, C.lanternHalo);
        }
      }
    }
    r.material('matte');
    for (let k = 0; k < FIREFLY_SPOTS.length; k++) {
      const fx = FIREFLY_SPOTS[k][0] * size;
      const fz = FIREFLY_SPOTS[k][1] * size * zStep;
      const fy = 0.24 + (k % 3) * 0.12;
      r.push();
      r.glow(0.9);
      r.sphere(fx, fy, fz, 0.032, C.fireflyCore);
      r.pop();
      r.halo(fx, fy, fz, 0.28, C.fireflyHalo);
    }
  }

  // Brightened pasture tiles strictly inside the closed fence loop.
  if (s.won) {
    const winPal = dark ? C.grassWinNight : C.grassWinDay;
    r.material('grass');
    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        if (s.inside[row * size + col] !== 1) continue;
        const wx = col + 0.5 - halfW;
        const wz = (row + 0.5 - size / 2) * zStep;
        r.box(wx, 0.03, wz, 0.96, 0.018, 0.96 * zStep, winPal[(row + col) % 3], 0.008);
      }
    }
  }

  // Enamelled ivory clue plaques seated flat on the meadow (baked apart from scenery).
  if (p && !s.making) {
    r.still('plaques', bake, drawStaticPlaques, getPlaqueKey(dark, size, p));
  }

  // Broad twin pale-chestnut rails in BOTH directions + sturdy posts joining every corner cleanly.
  postHasFence.fill(0, 0, topo.numPosts);
  const wavePos = s.won && !r.reducedMotion && s.waveT < 1 ? s.waveT * s.loopOrder.edges.length : -10;
  if (wavePos >= 0) {
    edgeLoopIdx.fill(-1, 0, topo.numEdges);
    for (let i = 0; i < s.loopOrder.edges.length; i++) edgeLoopIdx[s.loopOrder.edges[i]] = i;
  }

  const railOffX = 0.058;
  const railOffZ = 0.058 * zStep;
  r.material('wood');
  for (let e = 0; e < topo.numEdges; e++) {
    const st = s.edges[e];
    if (st === 0) continue;
    const info = topo.edgeInfo[e];
    const ax = info.c - halfW;
    const az = (info.r - size / 2) * zStep;
    const bx = info.horiz ? ax + 1 : ax;
    const bz = info.horiz ? az : az + zStep;
    const mx = (ax + bx) / 2;
    const mz = (az + bz) / 2;
    if (st === 1) {
      const [p0, p1] = topo.edgePosts[e];
      postHasFence[p0] = 1;
      postHasFence[p1] = 1;
      const drop = r.reducedMotion ? 1 : s.edgeDrop[e];
      const b1 = bounceProgress(Math.min(1, drop * 1.35));
      const b2 = bounceProgress(Math.max(0, Math.min(1, (drop - 0.12) * 1.35)));
      const lift1 = (1 - b1) * 0.24;
      const lift2 = (1 - b2) * 0.28;
      let glow = 0;
      if (wavePos >= 0) {
        const idx = edgeLoopIdx[e];
        if (idx >= 0) glow = Math.max(0, 1 - Math.abs(idx - wavePos) / 2.2);
      }
      const topA = glow > 0.15 ? C.railWave : C.railTop;
      const topB = glow > 0.15 ? C.railWave : C.railMid;
      const lowY = RAIL_CENTER_Y - 0.0095;
      const topY = RAIL_CENTER_Y + 0.0205;
      r.push();
      r.translate(mx, 0, mz);
      if (glow > 0.15) r.glow(glow * 0.7);
      if (info.horiz) {
        r.shadow(0, 0.032, 0, 1.04, 0.3 * zStep);
        r.box(0, lowY + lift1, -railOffZ, 1.0, 0.044, 0.076 * zStep, C.railEdge, 0.008);
        r.box(0, topY + lift1, -railOffZ, 1.0, 0.022, 0.068 * zStep, topA, 0.006);
        if (drop > 0.12) {
          r.box(0, lowY + lift2, railOffZ, 1.0, 0.044, 0.076 * zStep, C.railEdge, 0.008);
          r.box(0, topY + lift2, railOffZ, 1.0, 0.022, 0.068 * zStep, topB, 0.006);
        }
      } else {
        const len = zStep;
        r.shadow(0, 0.032, 0, 0.3, len + 0.04);
        r.box(-railOffX, lowY + lift1, 0, 0.078, 0.044, len, C.railEdge, 0.008);
        r.box(-railOffX, topY + lift1, 0, 0.068, 0.022, len, topA, 0.006);
        if (drop > 0.12) {
          r.box(railOffX, lowY + lift2, 0, 0.078, 0.044, len, C.railEdge, 0.008);
          r.box(railOffX, topY + lift2, 0, 0.068, 0.022, len, topB, 0.006);
        }
      }
      r.pop();
    } else {
      // Two short pale dry twigs (readable at 360 px, clearly weaker than a twin-rail fence).
      const tDark = dark ? C.twigDarkNight : C.twigDarkDay;
      const tLight = dark ? C.twigLightNight : C.twigLightDay;
      r.push();
      r.translate(mx, 0.052, mz);
      r.rotateY(Math.PI / 4);
      r.box(0, 0, 0, 0.3, 0.02, 0.044, tDark, 0.006);
      r.box(0, 0.014, 0, 0.29, 0.012, 0.032, tLight, 0.004);
      r.rotateY(Math.PI / 2);
      r.box(0, 0.006, 0, 0.3, 0.02, 0.044, tDark, 0.006);
      r.box(0, 0.02, 0, 0.29, 0.012, 0.032, tLight, 0.004);
      r.pop();
    }
  }

  // Sturdy chestnut corner posts enclosing every meeting pair of twin rails.
  r.material('wood');
  for (let pr = 0; pr <= size; pr++) {
    for (let pc = 0; pc <= size; pc++) {
      if (postHasFence[pr * (size + 1) + pc] !== 1) continue;
      const wx = pc - halfW;
      const wz = (pr - size / 2) * zStep;
      r.shadow(wx, 0.032, wz, 0.3, 0.3 * zStep);
      r.box(wx, 0.045, wz, 0.22, 0.05, 0.22 * zStep, C.postBase, 0.012);
      r.box(wx, 0.115, wz, 0.21, 0.13, 0.21 * zStep, C.postBody, 0.012);
      r.box(wx, 0.18, wz, 0.23, 0.028, 0.23 * zStep, C.postCap, 0.01);
    }
  }

  // Evening dusk lanterns on every fourth post of the closed fence loop.
  if (s.won && dark) {
    const posts = s.loopOrder.posts;
    for (let i = 0; i < posts.length; i += 4) {
      const post = posts[i];
      const pr = (post / (size + 1)) | 0;
      const pc = post % (size + 1);
      const wx = pc - halfW;
      const wz = (pr - size / 2) * zStep;
      r.material('steel');
      r.box(wx, 0.21, wz, 0.15, 0.022, 0.15, C.lanternIron, 0.006);
      r.cone(wx, 0.345, wz, 0.11, 0.07, C.lanternIron);
      r.material('glass');
      r.push();
      r.glow(0.95);
      r.box(wx, 0.275, wz, 0.095, 0.1, 0.095, C.lanternGlow, 0.01);
      r.pop();
      r.halo(wx, 0.275, wz, 0.72, C.lanternHalo);
    }
  }

  // Three grazing sheep strictly inside empty squares of the closed meadow.
  if (s.won) {
    for (let i = 0; i < s.sheep.length; i++) {
      const sh = s.sheep[i];
      const wx = sh.c + 0.5 - halfW;
      const wz = (sh.r + 0.5 - size / 2) * zStep;
      const nod = r.reducedMotion ? 0.5 : 0.45 + 0.45 * Math.sin(s.time * 2.1 + sh.phase);
      drawSheep3D(r, wx, wz, sh.facing, nod);
    }
  }
}
