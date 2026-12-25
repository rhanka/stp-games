import { bake } from '../../gl3d/bake';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import { fit, lathe, type Mesh, type Point2 } from '../../gl3d/shapes';
import type { Box3, Camera, Lamp, Renderer3D, SceneLook } from '../../gl3d/types';
import { PLINTH_BOT_Y, PLINTH_PAD, RAIL_TOP_Y, RAIL_W } from './layout';
import { GOAL_HALF_W, HL, HW, MALLET_R, type MatchState, POST_R, PUCK_R, type TableId, TRAIL_LEN } from './rules';
import { goalGlowAmt, mixColor, type Palette, paletteOf, PALETTES, withAlpha } from './view2d';

const STAGE: Box3 = { min: [-1.5, -0.3, -1.5], max: [1.5, 0.45, 1.5] };
const RAIL_BASE_Y = -0.022;
const SIDE_LEN = HL * 2 + RAIL_W * 2;
const END_SEG = HW - GOAL_HALF_W + RAIL_W;
const PUCK_BASE_Y = 0.0082;
const MALLET_BASE_Y = 0.0082;
const FLOOR_TOP_Y = -PLINTH_BOT_Y;

// Quiet balanced lighting with real shadow maps and AO disabled so shadows stay soft and round with zero scalloping.
const GLACE_DAY_MOOD: Mood = {
  ...DAY,
  key: { direction: [-0.46, 0.80, 0.38], color: [0.92, 0.90, 0.86], soft: 0.1 },
  shadow: 0,
  pool: { full: 5, end: 14, rest: 0.85 },
  sky: [0.38, 0.42, 0.47],
  bounce: [0.30, 0.27, 0.24],
  rim: { direction: [0.56, 0.38, -0.72], color: [0.28, 0.32, 0.38] },
  window: { direction: [-0.30, 0.72, -0.62], outer: 0.90, inner: 0.985, color: [1.25, 1.30, 1.38] },
  occlusion: { radius: 0.3, strength: 0 },
  exposure: 0.97,
  saturation: 1.06,
  vignette: 0.24,
  shine: 0.5,
  backdrop: { top: [0.015, 0.028, 0.042], middle: [0.028, 0.046, 0.068], bottom: [0.014, 0.024, 0.036], horizon: 0.38 },
};

const GLACE_NIGHT_MOOD: Mood = {
  ...EVENING,
  key: { direction: [-0.46, 0.80, 0.38], color: [0.90, 0.86, 0.80], soft: 0.1 },
  shadow: 0,
  pool: { full: 5, end: 14, rest: 0.8 },
  sky: [0.30, 0.34, 0.40],
  bounce: [0.22, 0.20, 0.18],
  rim: { direction: [0.56, 0.38, -0.72], color: [0.30, 0.34, 0.44] },
  window: { direction: [-0.30, 0.72, -0.62], outer: 0.90, inner: 0.985, color: [1.15, 1.22, 1.35] },
  occlusion: { radius: 0.3, strength: 0 },
  exposure: 0.98,
  saturation: 1.08,
  vignette: 0.34,
  shine: 0.5,
  backdrop: { top: [0.005, 0.010, 0.018], middle: [0.012, 0.020, 0.032], bottom: [0.004, 0.008, 0.014], horizon: 0.38 },
};

const LAITON_DAY_MOOD: Mood = {
  ...GLACE_DAY_MOOD,
  key: { direction: [-0.46, 0.80, 0.38], color: [0.95, 0.89, 0.78], soft: 0.1 },
  bounce: [0.34, 0.26, 0.19],
  window: { direction: [-0.30, 0.72, -0.62], outer: 0.91, inner: 0.985, color: [1.30, 1.24, 1.12] },
  backdrop: { top: [0.018, 0.012, 0.009], middle: [0.034, 0.024, 0.017], bottom: [0.015, 0.010, 0.007], horizon: 0.38 },
};

const LAITON_NIGHT_MOOD: Mood = {
  ...GLACE_NIGHT_MOOD,
  key: { direction: [-0.46, 0.80, 0.38], color: [0.94, 0.86, 0.74], soft: 0.1 },
  bounce: [0.26, 0.19, 0.13],
  window: { direction: [-0.30, 0.72, -0.62], outer: 0.91, inner: 0.985, color: [1.22, 1.12, 0.96] },
  backdrop: { top: [0.006, 0.004, 0.003], middle: [0.016, 0.011, 0.007], bottom: [0.005, 0.003, 0.002], horizon: 0.38 },
};

const NEON_DAY_MOOD: Mood = {
  ...GLACE_DAY_MOOD,
  key: { direction: [-0.42, 0.82, 0.38], color: [0.88, 0.90, 0.96], soft: 0.1 },
  sky: [0.30, 0.34, 0.42],
  bounce: [0.16, 0.18, 0.24],
  window: { direction: [-0.28, 0.74, -0.62], outer: 0.88, inner: 0.985, color: [1.35, 1.45, 1.65] },
  exposure: 1.0,
  saturation: 1.12,
  backdrop: { top: [0.008, 0.012, 0.020], middle: [0.018, 0.025, 0.040], bottom: [0.007, 0.010, 0.018], horizon: 0.38 },
};

const NEON_NIGHT_MOOD: Mood = {
  ...GLACE_NIGHT_MOOD,
  key: { direction: [-0.42, 0.82, 0.38], color: [0.86, 0.88, 0.95], soft: 0.1 },
  sky: [0.24, 0.28, 0.36],
  bounce: [0.12, 0.14, 0.20],
  window: { direction: [-0.28, 0.74, -0.62], outer: 0.88, inner: 0.985, color: [1.30, 1.40, 1.60] },
  exposure: 1.0,
  saturation: 1.14,
  backdrop: { top: [0.002, 0.004, 0.008], middle: [0.007, 0.011, 0.019], bottom: [0.002, 0.003, 0.006], horizon: 0.38 },
};

const WARM_LAMP: Lamp = { at: [-1.1, 1.35, -0.8], color: [0.55, 0.40, 0.22], reach: 3.8 };

const LOOKS: Readonly<Record<TableId, { day: SceneLook; night: SceneLook }>> = {
  glace: {
    day: { background: PALETTES.glace.day.room, mood: GLACE_DAY_MOOD, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.62 },
    night: { background: PALETTES.glace.night.room, mood: GLACE_NIGHT_MOOD, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.56 },
  },
  laiton: {
    day: { background: PALETTES.laiton.day.room, mood: LAITON_DAY_MOOD, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.58 },
    night: {
      background: PALETTES.laiton.night.room, mood: LAITON_NIGHT_MOOD, lamp: WARM_LAMP, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.52,
    },
  },
  neon: {
    day: { background: PALETTES.neon.day.room, mood: NEON_DAY_MOOD, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.52 },
    night: { background: PALETTES.neon.night.room, mood: NEON_NIGHT_MOOD, stage: STAGE, whole: true, set: 'palet-table', ambient: 0.48 },
  },
};

const STATE_KEYS: Readonly<Record<TableId, { day: string; night: string }>> = {
  glace: { day: 'g-d', night: 'g-e' },
  laiton: { day: 'l-d', night: 'l-e' },
  neon: { day: 'n-d', night: 'n-e' },
};

const HEAT_GLOW: readonly number[] = [0, 0.45, 0.6, 0.75, 0.88, 0.96, 1.0];
const HEAT_COL = [
  [0, 0, 0, 0] as const, [0.96, 0.65, 0.14, 0.72] as const, [0.96, 0.51, 0.12, 0.76] as const,
  [0.91, 0.35, 0.11, 0.80] as const, [0.85, 0.22, 0.16, 0.84] as const, [0.79, 0.13, 0.26, 0.88] as const,
  [1.0, 0.22, 0.39, 0.92] as const,
];
const SIGNS: readonly number[] = [-1, 1];
const SEG_MASKS: readonly number[] = [0x3f, 0x06, 0x5b, 0x4f, 0x66, 0x6d, 0x7d, 0x07, 0x7f, 0x6f];
const ROUND_SHADOW_SCALES: readonly number[] = [1.40, 1.16, 0.94];
const ROUND_SHADOW_DAY: readonly [number, number, number, number][] = [
  [0.06, 0.10, 0.15, 0.08], [0.06, 0.10, 0.15, 0.11], [0.06, 0.10, 0.15, 0.15],
];
const ROUND_SHADOW_NIGHT: readonly [number, number, number, number][] = [
  [0.01, 0.02, 0.04, 0.12], [0.01, 0.02, 0.04, 0.16], [0.01, 0.02, 0.04, 0.20],
];
const RAIL_SHADOW_REACH: readonly number[] = [0.072, 0.042, 0.018];
const RAIL_SHADOW_DAY: readonly [number, number, number, number][] = [
  [0.06, 0.09, 0.14, 0.055], [0.06, 0.09, 0.14, 0.075], [0.06, 0.09, 0.14, 0.095],
];
const RAIL_SHADOW_NIGHT: readonly [number, number, number, number][] = [
  [0.01, 0.02, 0.03, 0.09], [0.01, 0.02, 0.03, 0.11], [0.01, 0.02, 0.03, 0.14],
];
const FLOOR_SHADOW_COL: readonly [number, number, number, number] = [0.01, 0.015, 0.025, 0.22];
const ICE_SHEEN_DAY: readonly [number, number, number, number] = [0.95, 0.98, 1.0, 0.075];
const ICE_SHEEN_NIGHT: readonly [number, number, number, number] = [0.76, 0.88, 1.0, 0.06];
const GLASS_SHEEN_COL: readonly [number, number, number, number] = [0.65, 0.86, 1.0, 0.048];
const NEON_SPILL_0: readonly [number, number, number, number] = [1.0, 0.28, 0.54, 0.13];
const NEON_SPILL_1: readonly [number, number, number, number] = [0.22, 0.94, 0.88, 0.13];
const NEON_SPILL_0_IN: readonly [number, number, number, number] = [1.0, 0.34, 0.60, 0.22];
const NEON_SPILL_1_IN: readonly [number, number, number, number] = [0.28, 0.96, 0.90, 0.22];

// Deterministic faint veins under the ice surface: [x, z, length, width, angleY, brightness(0|1)].
const ICE_VEINS: readonly (readonly [number, number, number, number, number, number])[] = [
  [-0.24, -0.52, 0.36, 0.012, 0.62, 1], [-0.14, -0.42, 0.22, 0.007, 0.94, 0],
  [0.24, -0.56, 0.38, 0.011, -0.78, 1], [0.16, -0.38, 0.20, 0.006, -0.42, 0],
  [-0.31, -0.10, 0.30, 0.010, 0.48, 0], [-0.18, 0.08, 0.24, 0.013, 0.85, 1],
  [0.22, 0.02, 0.34, 0.012, -0.55, 1], [0.12, 0.18, 0.20, 0.006, -1.02, 0],
  [-0.22, 0.38, 0.36, 0.011, 0.68, 1], [0.02, 0.50, 0.24, 0.008, -0.32, 0],
  [0.28, 0.52, 0.32, 0.010, -0.82, 1], [-0.34, 0.62, 0.22, 0.007, 0.35, 0],
  [0.06, -0.68, 0.26, 0.008, 0.24, 0], [-0.08, -0.22, 0.20, 0.006, -0.64, 0],
  [0.36, -0.20, 0.18, 0.006, 1.12, 0], [-0.36, 0.24, 0.20, 0.007, -0.48, 0],
];

// Deterministic trapped air bubbles under the ice surface: [x, z, radius, depthTier(0|1)].
const ICE_BUBBLES: readonly (readonly [number, number, number, number])[] = [
  [-0.32, -0.46, 0.011, 1], [-0.29, -0.43, 0.006, 0], [0.29, -0.54, 0.010, 1],
  [0.33, -0.51, 0.005, 0], [-0.12, -0.70, 0.008, 0], [0.09, -0.62, 0.006, 1],
  [-0.38, 0.06, 0.009, 1], [-0.35, 0.10, 0.005, 0], [0.34, -0.09, 0.011, 1],
  [0.37, -0.05, 0.006, 0], [-0.15, -0.18, 0.007, 0], [0.11, 0.22, 0.009, 1],
  [-0.25, 0.44, 0.011, 1], [-0.21, 0.47, 0.005, 0], [0.22, 0.59, 0.009, 1],
  [0.26, 0.56, 0.005, 0], [-0.06, 0.68, 0.008, 0], [0.14, 0.72, 0.006, 1],
  [-0.34, -0.26, 0.006, 0], [0.26, 0.28, 0.007, 0],
];

// CCW rail cross-section in XY extruded along Z (length 1.0, centred at x = 0, z = 0).
const RAIL_BODY_PROFILE: readonly Point2[] = [
  [-RAIL_W / 2, 0], [RAIL_W / 2, 0],
  [RAIL_W / 2, 0.072], [RAIL_W / 2 - 0.005, 0.078],
  [-RAIL_W / 2 + 0.005, 0.078], [-RAIL_W / 2, 0.072],
];
const RAIL_CAP_PROFILE: readonly Point2[] = [
  [-RAIL_W / 2 + 0.002, 0.075], [RAIL_W / 2 - 0.002, 0.075],
  [RAIL_W / 2 - 0.002, 0.084], [RAIL_W / 2 - 0.013, 0.096],
  [-RAIL_W / 2 + 0.013, 0.096], [-RAIL_W / 2 + 0.002, 0.084],
];

function extrudeProfileZ(profile: readonly Point2[]): Mesh {
  const n = profile.length;
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = profile[i];
    const b = profile[(i + 1) % n];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = dy / len;
    const ny = -dx / len;
    const v = points.length;
    points.push(
      [a[0], a[1], 0.5, nx, ny, 0],
      [b[0], b[1], 0.5, nx, ny, 0],
      [b[0], b[1], -0.5, nx, ny, 0],
      [a[0], a[1], -0.5, nx, ny, 0],
    );
    indices.push(v, v + 3, v + 2, v, v + 2, v + 1);
  }
  const fBase = points.length;
  for (let i = 0; i < n; i++) points.push([profile[i][0], profile[i][1], 0.5, 0, 0, 1]);
  for (let j = 1; j < n - 1; j++) indices.push(fBase, fBase + j, fBase + j + 1);
  const bBase = points.length;
  for (let i = 0; i < n; i++) points.push([profile[i][0], profile[i][1], -0.5, 0, 0, -1]);
  for (let j = 1; j < n - 1; j++) indices.push(bBase, bBase + j + 1, bBase + j);
  return fit({ points, indices }, [], []);
}

function buildFlatQuad(): Mesh {
  const points: number[][] = [
    [-0.5, 0, 0.5, 0, 1, 0], [0.5, 0, 0.5, 0, 1, 0],
    [0.5, 0, -0.5, 0, 1, 0], [-0.5, 0, -0.5, 0, 1, 0],
  ];
  return fit({ points, indices: [0, 1, 2, 0, 2, 3] }, [], []);
}

function buildFlatDisc(sides: number): Mesh {
  const points: number[][] = [[0, 0, 0, 0, 1, 0]];
  const indices: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * Math.PI * 2) / sides;
    points.push([Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5, 0, 1, 0]);
    indices.push(0, 1 + i, 1 + ((i + 1) % sides));
  }
  return fit({ points, indices }, [], []);
}

function buildFlatRing(rIn: number, rOut: number, sides: number): Mesh {
  const points: number[][] = [];
  const indices: number[] = [];
  for (let i = 0; i < sides; i++) {
    const a0 = (i * Math.PI * 2) / sides;
    const a1 = ((i + 1) * Math.PI * 2) / sides;
    const v = points.length;
    points.push(
      [Math.cos(a0) * rOut, 0, -Math.sin(a0) * rOut, 0, 1, 0],
      [Math.cos(a1) * rOut, 0, -Math.sin(a1) * rOut, 0, 1, 0],
      [Math.cos(a1) * rIn, 0, -Math.sin(a1) * rIn, 0, 1, 0],
      [Math.cos(a0) * rIn, 0, -Math.sin(a0) * rIn, 0, 1, 0],
    );
    indices.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  return fit({ points, indices }, [], []);
}

function buildRoundedSeg(): Mesh {
  const points: number[][] = [
    [-0.5, 0, 0, 0, 1, 0], [-0.36, 0, 0.13, 0, 1, 0], [0.36, 0, 0.13, 0, 1, 0],
    [0.5, 0, 0, 0, 1, 0], [0.36, 0, -0.13, 0, 1, 0], [-0.36, 0, -0.13, 0, 1, 0],
  ];
  return fit({ points, indices: [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5] }, [], []);
}

function buildAirHolesMesh(): Mesh {
  const cols = 7;
  const rows = 11;
  const dx = 0.13;
  const dz = 0.14;
  const r = 0.0048;
  const sides = 6;
  const points: number[][] = [];
  const indices: number[] = [];
  for (let rz = 0; rz < rows; rz++) {
    const cz = (rz - (rows - 1) / 2) * dz;
    for (let cx = 0; cx < cols; cx++) {
      const wx = (cx - (cols - 1) / 2) * dx;
      const base = points.length;
      points.push([wx, 0, cz, 0, 1, 0]);
      for (let k = 0; k < sides; k++) {
        const a = (k * Math.PI * 2) / sides;
        points.push([wx + Math.cos(a) * r, 0, cz - Math.sin(a) * r, 0, 1, 0]);
        indices.push(base, base + 1 + k, base + 1 + ((k + 1) % sides));
      }
    }
  }
  return fit({ points, indices }, [], []);
}

// Lazily built shared meshes.
let mRailBody: Mesh | null = null;
let mRailCap: Mesh | null = null;
let mFlatQuad: Mesh | null = null;
let mRoundDisc: Mesh | null = null;
let mSmallDisc: Mesh | null = null;
let mCircleCore: Mesh | null = null;
let mCircleMid: Mesh | null = null;
let mCircleOut: Mesh | null = null;
let mSegBar: Mesh | null = null;
let mAirHoles: Mesh | null = null;
let mMalletFoot: Mesh | null = null;
let mMalletLower: Mesh | null = null;
let mMalletGroove: Mesh | null = null;
let mMalletUpper: Mesh | null = null;
let mMalletCrown: Mesh | null = null;
let mPuckBody: Mesh | null = null;
let mPuckRing: Mesh | null = null;
let mPuckCenter: Mesh | null = null;

const railBodyMesh = () => (mRailBody ??= extrudeProfileZ(RAIL_BODY_PROFILE));
const railCapMesh = () => (mRailCap ??= extrudeProfileZ(RAIL_CAP_PROFILE));
const flatQuadMesh = () => (mFlatQuad ??= buildFlatQuad());
const roundDiscMesh = () => (mRoundDisc ??= buildFlatDisc(24));
const smallDiscMesh = () => (mSmallDisc ??= buildFlatDisc(12));
const circleCoreMesh = () => (mCircleCore ??= buildFlatRing(0.136, 0.144, 36));
const circleMidMesh = () => (mCircleMid ??= buildFlatRing(0.132, 0.148, 36));
const circleOutMesh = () => (mCircleOut ??= buildFlatRing(0.126, 0.154, 36));
const segBarMesh = () => (mSegBar ??= buildRoundedSeg());
const airHolesMesh = () => (mAirHoles ??= buildAirHolesMesh());
const malletFootMesh = () => (mMalletFoot ??= lathe([
  [0, 0], [MALLET_R, 0], [MALLET_R, 0.008], [MALLET_R - 0.003, 0.011], [MALLET_R - 0.006, 0.012], [0, 0.012],
], 24));
const malletLowerMesh = () => (mMalletLower ??= lathe([
  [0, 0.010], [0.064, 0.010], [0.066, 0.014], [0.066, 0.022], [0.061, 0.029],
  [0.048, 0.036], [0.032, 0.040], [0.024, 0.044], [0, 0.044],
], 24));
const malletGrooveMesh = () => (mMalletGroove ??= lathe([
  [0, 0.042], [0.0265, 0.042], [0.0272, 0.0445], [0.0265, 0.047], [0, 0.047],
], 24));
const malletUpperMesh = () => (mMalletUpper ??= lathe([
  [0, 0.046], [0.023, 0.046], [0.022, 0.056], [0.028, 0.066], [0.0325, 0.075],
  [0.0325, 0.084], [0.029, 0.092], [0.022, 0.098], [0.012, 0.102], [0, 0.103],
], 24));
const malletCrownMesh = () => (mMalletCrown ??= lathe([
  [0, 0.100], [0.0135, 0.100], [0.0105, 0.1025], [0, 0.1038],
], 20));
const puckBodyMesh = () => (mPuckBody ??= lathe([
  [0, 0], [PUCK_R - 0.003, 0], [PUCK_R, 0.0035], [PUCK_R, 0.0165],
  [PUCK_R - 0.004, 0.021], [PUCK_R - 0.008, 0.022], [0.019, 0.021], [0, 0.0205],
], 24));
const puckRingMesh = () => (mPuckRing ??= lathe([
  [0, 0.0195], [0.0345, 0.0195], [0.0345, 0.0222], [0.032, 0.0238], [0, 0.0238],
], 24));
const puckCenterMesh = () => (mPuckCenter ??= lathe([
  [0, 0.0225], [0.0215, 0.0225], [0.020, 0.0246], [0, 0.0246],
], 20));

// Scratch state read by drawStaticTable so baking creates zero closures per frame.
let staticPal: Palette = PALETTES.glace.day;
let staticTable: TableId = 'glace';

function drawLayeredLine(
  sub: Renderer3D, x: number, z: number, lenX: number, lenZ: number,
  coreW: number, coreCol: Palette['lines'], blurMid: Palette['lines'], blurOut: Palette['lines'],
): void {
  const horiz = lenX >= lenZ;
  const q = flatQuadMesh();
  sub.push();
  sub.translate(x, 0.0018, z);
  sub.scale(horiz ? lenX : coreW + 0.020, 1, horiz ? coreW + 0.020 : lenZ);
  sub.mesh(q, 0, 0, 0, blurOut);
  sub.pop();
  sub.push();
  sub.translate(x, 0.0023, z);
  sub.scale(horiz ? lenX : coreW + 0.009, 1, horiz ? coreW + 0.009 : lenZ);
  sub.mesh(q, 0, 0, 0, blurMid);
  sub.pop();
  sub.push();
  sub.translate(x, 0.0028, z);
  sub.scale(horiz ? lenX : coreW, 1, horiz ? coreW : lenZ);
  sub.mesh(q, 0, 0, 0, coreCol);
  sub.pop();
}

function drawStaticTable(sub: Renderer3D): void {
  const pal = staticPal;
  const glace = staticTable === 'glace';
  const laiton = staticTable === 'laiton';
  const neon = staticTable === 'neon';
  const quad = flatQuadMesh();

  // Single quiet matte room floor darker than the table (no stripes or bands).
  sub.material(laiton ? 'polish' : 'stone', 1);
  sub.box(0, FLOOR_TOP_Y - 0.03, 0, 10, 0.06, 10, pal.room, 0);

  // Heavy lower plinth skirt and inner sub-surface.
  const railMat = neon ? 'matte' : 'wood';
  const capMat = neon ? 'satin' : 'polish';
  const trimMat = neon ? 'steel' : 'brass';
  sub.material(railMat, 3);
  sub.box(0, (RAIL_BASE_Y - PLINTH_BOT_Y) / 2, 0,
    HW * 2 + (RAIL_W + PLINTH_PAD) * 2, RAIL_BASE_Y + PLINTH_BOT_Y, HL * 2 + (RAIL_W + PLINTH_PAD) * 2, pal.plinth, 0.015);

  // Playing surface: multi-layer ice sheet, dark walnut planks, or glossy black glass.
  sub.material(glace ? 'glass' : laiton ? 'polish' : 'glass', 2);
  sub.box(0, -0.014, 0, HW * 2 + 0.01, 0.028, HL * 2 + 0.01, pal.surface, 0);

  if (laiton) {
    // Subtle book-matched dark walnut strips with quiet tone variation.
    sub.material('polish', 7);
    for (let i = -2; i <= 2; i += 2) {
      sub.push();
      sub.translate(i * 0.2, 0.0005, 0);
      sub.scale(0.198, 1, HL * 2);
      sub.mesh(quad, 0, 0, 0, pal.surfaceDeep);
      sub.pop();
    }
  }

  if (glace) {
    // Faint white veins and deep trapped air bubbles frozen inside the ice sheet.
    sub.material('enamel', 0);
    const softVein = mixColor(pal.surface, pal.iceVein, 0.45);
    const brightVein = mixColor(pal.surface, pal.iceVein, 0.72);
    for (let i = 0; i < ICE_VEINS.length; i++) {
      const v = ICE_VEINS[i];
      sub.push();
      sub.translate(v[0], v[5] === 1 ? 0.0011 : 0.0006, v[1]);
      sub.rotateY(v[4]);
      sub.scale(v[2], 1, v[3]);
      sub.mesh(quad, 0, 0, 0, v[5] === 1 ? brightVein : softVein);
      sub.pop();
    }
    const bubble = smallDiscMesh();
    const softBub = mixColor(pal.surface, pal.iceBubble, 0.50);
    const brightBub = mixColor(pal.surface, pal.iceBubble, 0.80);
    for (let i = 0; i < ICE_BUBBLES.length; i++) {
      const bb = ICE_BUBBLES[i];
      sub.push();
      sub.translate(bb[0], bb[3] === 1 ? 0.0012 : 0.0007, bb[1]);
      sub.scale(bb[2] * 2, 1, bb[2] * 2);
      sub.mesh(bubble, 0, 0, 0, bb[3] === 1 ? brightBub : softBub);
      sub.pop();
    }
  }

  // Painted rink lines blurred in ice, inlaid brass lines on walnut, or thin bright lines on black glass.
  const blurOut = glace ? mixColor(pal.surface, pal.lines, 0.19) : laiton ? mixColor(pal.surface, pal.plinth, 0.55) : mixColor(pal.surface, pal.lines, 0.16);
  const blurMid = glace ? mixColor(pal.surface, pal.lines, 0.44) : laiton ? mixColor(pal.surface, pal.plinth, 0.72) : mixColor(pal.surface, pal.lines, 0.34);
  const lw = neon ? 0.0058 : 0.009;
  sub.material(laiton ? 'enamel' : 'matte', 0);
  if (neon) sub.glow(0.68);
  drawLayeredLine(sub, 0, 0, HW * 2 - 0.008, lw, lw, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, 0, -0.58, 0.56, lw * 0.9, lw * 0.9, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, 0, 0.58, 0.56, lw * 0.9, lw * 0.9, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, -0.28, -0.74, lw * 0.9, 0.32, lw * 0.9, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, 0.28, -0.74, lw * 0.9, 0.32, lw * 0.9, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, -0.28, 0.74, lw * 0.9, 0.32, lw * 0.9, pal.lines, blurMid, blurOut);
  drawLayeredLine(sub, 0.28, 0.74, lw * 0.9, 0.32, lw * 0.9, pal.lines, blurMid, blurOut);
  sub.mesh(circleOutMesh(), 0, 0.0018, 0, blurOut);
  sub.mesh(circleMidMesh(), 0, 0.0023, 0, blurMid);
  sub.mesh(circleCoreMesh(), 0, 0.0028, 0, pal.lines);
  if (neon) sub.glow(0);

  // Subtle air holes.
  sub.material('matte', 0);
  sub.mesh(airHolesMesh(), 0, 0.0033, 0, pal.holes);

  // Bevelled two-tone rails (darker wood body + lighter chamfered upper cap).
  const rBody = railBodyMesh();
  const rCap = railCapMesh();
  for (let i = 0; i < SIGNS.length; i++) {
    const sx = SIGNS[i];
    sub.push();
    sub.translate(sx * (HW + RAIL_W / 2), RAIL_BASE_Y, 0);
    sub.scale(1, 1, SIDE_LEN);
    sub.material(railMat, i + 1);
    sub.mesh(rBody, 0, 0, 0, pal.rail);
    sub.material(capMat, i + 5);
    sub.mesh(rCap, 0, 0, 0, pal.railTop);
    sub.pop();
  }
  for (let j = 0; j < SIGNS.length; j++) {
    const sz = SIGNS[j];
    for (let i = 0; i < SIGNS.length; i++) {
      const sx = SIGNS[i];
      const cx = sx * (GOAL_HALF_W + END_SEG / 2);
      sub.push();
      sub.translate(cx, RAIL_BASE_Y, sz * (HL + RAIL_W / 2));
      sub.rotateY(Math.PI / 2);
      sub.scale(1, 1, END_SEG);
      sub.material(railMat, i + j * 2 + 2);
      sub.mesh(rBody, 0, 0, 0, pal.rail);
      sub.material(capMat, i + j * 2 + 7);
      sub.mesh(rCap, 0, 0, 0, pal.railTop);
      sub.pop();
      // Turned brass/steel goal posts at the exact physics coordinates.
      sub.material(trimMat, 0);
      sub.cylinder(sx * GOAL_HALF_W, (RAIL_TOP_Y - 0.002) / 2, sz * HL, POST_R, RAIL_TOP_Y - 0.002, pal.trim);
    }
    // Recessed dark goal pocket back wall and inner floor.
    sub.material('matte', 0);
    sub.box(0, 0.018, sz * (HL + RAIL_W - 0.01), GOAL_HALF_W * 2, 0.068, 0.022, pal.plinth, 0.004);
    sub.box(0, -0.010, sz * (HL + RAIL_W / 2), GOAL_HALF_W * 2, 0.020, RAIL_W, pal.plinth, 0);
  }

  // Brass or chrome corner brackets with tiny top rivet studs.
  sub.material(trimMat, 0);
  for (let i = 0; i < SIGNS.length; i++) {
    const sx = SIGNS[i];
    for (let j = 0; j < SIGNS.length; j++) {
      const sz = SIGNS[j];
      const bx = sx * (HW + RAIL_W / 2 + 0.002);
      const bz = sz * (HL + RAIL_W / 2 + 0.002);
      sub.box(bx, (RAIL_BASE_Y + RAIL_TOP_Y) / 2 + 0.001, bz, RAIL_W + 0.014, RAIL_TOP_Y - RAIL_BASE_Y + 0.004, RAIL_W + 0.014, pal.trim, 0.012);
      sub.cylinder(bx, RAIL_TOP_Y + 0.003, bz, 0.009, 0.005, pal.plinth);
    }
  }

  // Neon always-on thin LED tube strips mounted along the inside vertical face of the rails.
  if (neon) {
    sub.material('enamel', 0);
    sub.glow(0.88);
    for (let i = 0; i < SIGNS.length; i++) {
      const sx = SIGNS[i];
      sub.box(sx * (HW - 0.001), 0.026, HL / 2, 0.005, 0.010, HL - 0.01, pal.railLed0, 0);
      sub.box(sx * (HW - 0.001), 0.026, -HL / 2, 0.005, 0.010, HL - 0.01, pal.railLed1, 0);
    }
    sub.glow(0);
  }
}

function drawInlaidDigit(
  r: Renderer3D, n: number, cx: number, cz: number, rotY: number, h: number,
  color: Palette['scoreInk'], back: Palette['scoreInk'], glowAmt: number,
): void {
  const mask = SEG_MASKS[Math.max(0, Math.min(9, n))];
  const hw = h * 0.27;
  const hh = h * 0.45;
  const segLen = hw * 1.92;
  const vLen = hh * 0.96;
  const thick = h * 0.14;
  const bar = segBarMesh();

  r.push();
  r.translate(cx, 0, cz);
  if (rotY !== 0) r.rotateY(rotY);
  if (glowAmt > 0) r.glow(glowAmt);
  for (let pass = 0; pass < 2; pass++) {
    const col = pass === 0 ? back : color;
    const py = pass === 0 ? 0.0038 : 0.0044;
    const scaleW = pass === 0 ? thick * 1.48 : thick;
    const sBit = (bit: number, x: number, z: number, len: number, turn: number) => {
      if (!(mask & bit)) return;
      r.push();
      r.translate(x, py, z);
      if (turn !== 0) r.rotateY(turn);
      r.scale(len, 1, scaleW / 0.26);
      r.mesh(bar, 0, 0, 0, col);
      r.pop();
    };
    sBit(1, 0, -hh, segLen, 0);
    sBit(2, hw, -hh / 2, vLen, Math.PI / 2);
    sBit(4, hw, hh / 2, vLen, Math.PI / 2);
    sBit(8, 0, hh, segLen, 0);
    sBit(16, -hw, hh / 2, vLen, Math.PI / 2);
    sBit(32, -hw, -hh / 2, vLen, Math.PI / 2);
    sBit(64, 0, 0, segLen, 0);
  }
  r.pop();
}

function drawRoundShadow3D(r: Renderer3D, x: number, z: number, radius: number, dark: boolean): void {
  const disc = roundDiscMesh();
  const cols = dark ? ROUND_SHADOW_NIGHT : ROUND_SHADOW_DAY;
  r.material('matte', 0);
  r.glow(0);
  for (let i = 0; i < ROUND_SHADOW_SCALES.length; i++) {
    const d = radius * 2 * ROUND_SHADOW_SCALES[i];
    r.push();
    r.translate(x + 0.010, 0.0072 + i * 0.0005, z - 0.006);
    r.scale(d, 1, d);
    r.mesh(disc, 0, 0, 0, cols[i]);
    r.pop();
  }
}

function drawRailShadows(r: Renderer3D, dark: boolean, neon: boolean): void {
  const q = flatQuadMesh();
  r.material('matte', 0);
  r.glow(0);
  if (neon) {
    // Soft coloured light spill on the black glass along the inside of both side rails.
    for (let i = 0; i < SIGNS.length; i++) {
      const sx = SIGNS[i];
      r.push();
      r.translate(sx * (HW - 0.048), 0.0056, HL / 2);
      r.scale(0.096, 1, HL);
      r.mesh(q, 0, 0, 0, NEON_SPILL_0);
      r.pop();
      r.push();
      r.translate(sx * (HW - 0.018), 0.0061, HL / 2);
      r.scale(0.036, 1, HL);
      r.mesh(q, 0, 0, 0, NEON_SPILL_0_IN);
      r.pop();
      r.push();
      r.translate(sx * (HW - 0.048), 0.0056, -HL / 2);
      r.scale(0.096, 1, HL);
      r.mesh(q, 0, 0, 0, NEON_SPILL_1);
      r.pop();
      r.push();
      r.translate(sx * (HW - 0.018), 0.0061, -HL / 2);
      r.scale(0.036, 1, HL);
      r.mesh(q, 0, 0, 0, NEON_SPILL_1_IN);
      r.pop();
    }
    return;
  }
  const cols = dark ? RAIL_SHADOW_NIGHT : RAIL_SHADOW_DAY;
  for (let i = 0; i < RAIL_SHADOW_REACH.length; i++) {
    const reach = RAIL_SHADOW_REACH[i];
    const wy = 0.0056 + i * 0.0005;
    const col = cols[i];
    for (let k = 0; k < SIGNS.length; k++) {
      const s = SIGNS[k];
      r.push();
      r.translate(s * (HW - reach / 2), wy, 0);
      r.scale(reach, 1, HL * 2);
      r.mesh(q, 0, 0, 0, col);
      r.pop();
      r.push();
      r.translate(0, wy, s * (HL - reach / 2));
      r.scale(HW * 2, 1, reach);
      r.mesh(q, 0, 0, 0, col);
      r.pop();
    }
  }
}

export function drawTable3D(r: Renderer3D, camera: Camera, s: MatchState): void {
  const dark = r.theme.dark;
  const wide = r.width > r.height;
  const pal = paletteOf(s.table, dark);
  const glace = s.table === 'glace';
  const laiton = s.table === 'laiton';
  const neon = s.table === 'neon';
  const look = dark ? LOOKS[s.table].night : LOOKS[s.table].day;
  const stateKey = dark ? STATE_KEYS[s.table].night : STATE_KEYS[s.table].day;

  r.begin(camera, look);
  staticPal = pal;
  staticTable = s.table;
  r.still('table', bake, drawStaticTable, stateKey);

  // Soft grounded drop shadow around the table plinth on the floor.
  const q = flatQuadMesh();
  r.material('matte', 0);
  r.push();
  r.translate(0.03, FLOOR_TOP_Y + 0.003, -0.02);
  r.scale(HW * 2 + (RAIL_W + PLINTH_PAD) * 2 + 0.14, 1, HL * 2 + (RAIL_W + PLINTH_PAD) * 2 + 0.14);
  r.mesh(q, 0, 0, 0, FLOOR_SHADOW_COL);
  r.pop();

  // Soft linear contact shadows under rails (or coloured LED spill on Neon glass).
  drawRailShadows(r, dark, neon);

  // Subtle diagonal window-reflection sheen across ice and black glass.
  if (glace || neon) {
    const sheenCol = neon ? GLASS_SHEEN_COL : dark ? ICE_SHEEN_NIGHT : ICE_SHEEN_DAY;
    r.push();
    r.translate(-0.08, 0.0050, -0.34);
    r.rotateY(-0.52);
    r.scale(0.86, 1, 0.16);
    r.mesh(q, 0, 0, 0, sheenCol);
    r.pop();
    r.push();
    r.translate(0.14, 0.0050, 0.36);
    r.rotateY(-0.52);
    r.scale(0.62, 1, 0.09);
    r.mesh(q, 0, 0, 0, sheenCol);
    r.pop();
  }

  // Large inlaid score numerals centred in each half, turned toward each player.
  const rot0 = wide ? (s.players === 2 ? 0 : Math.PI / 2) : 0;
  const rot1 = wide ? (s.players === 2 ? Math.PI : Math.PI / 2) : (s.players === 2 ? Math.PI : 0);
  const numBack = glace ? mixColor(pal.surface, pal.scoreInk, 0.28) : laiton ? pal.plinth : mixColor(pal.surface, pal.scoreInk, 0.24);
  r.material(laiton ? 'enamel' : 'matte', 0);
  drawInlaidDigit(r, s.score0, 0, 0.435, rot0, 0.27, pal.scoreInk, numBack, neon ? 0.58 : 0);
  drawInlaidDigit(r, s.score1, 0, -0.435, rot1, 0.27, pal.scoreInk, numBack, neon ? 0.58 : 0);

  // Smooth 0.8 s goal glow: thin glowing slot lip, inner rail pulse strips, and soft mouth halo (no green block).
  const glow0 = goalGlowAmt(s.goalGlow0);
  const glow1 = goalGlowAmt(s.goalGlow1);
  const glowMax = Math.max(glow0, glow1);
  if (glowMax > 0) {
    r.material('enamel', 0);
    r.push();
    r.glow(0.9 * glowMax);
    for (let i = 0; i < SIGNS.length; i++) {
      const sx = SIGNS[i];
      r.box(sx * (HW - 0.002), 0.022, 0, 0.005, 0.008, HL * 2 - 0.02, pal.slotGlow, 0);
    }
    if (glow0 > 0) {
      r.box(0, 0.020, HL + RAIL_W - 0.02, GOAL_HALF_W * 2 - 0.02, 0.010, 0.008, pal.slotGlow, 0);
      if (!r.reducedMotion) r.halo(0, 0.012, HL - 0.04, 0.46, withAlpha(pal.slotGlow, glow0 * 0.42), true);
    }
    if (glow1 > 0) {
      r.box(0, 0.020, -(HL + RAIL_W - 0.02), GOAL_HALF_W * 2 - 0.02, 0.010, 0.008, pal.slotGlow, 0);
      if (!r.reducedMotion) r.halo(0, 0.012, -(HL - 0.04), 0.46, withAlpha(pal.slotGlow, glow1 * 0.42), true);
    }
    r.pop();
  }

  // Motion trail and bounce ring.
  if (!r.reducedMotion && Math.hypot(s.pvx, s.pvz) > 0.7) {
    for (let i = 0; i < TRAIL_LEN; i++) {
      const idx = (s.trailHead - i + TRAIL_LEN) % TRAIL_LEN;
      const frac = 1 - i / TRAIL_LEN;
      r.halo(s.trailX[idx], 0.010, s.trailZ[idx], PUCK_R * (1.1 + frac * 1.1), pal.trail, true);
    }
  }
  if (!r.reducedMotion && s.ringTimer > 0) {
    const t = 1 - s.ringTimer / 0.28;
    r.halo(s.ringX, 0.012, s.ringZ, 0.09 + 0.24 * t, withAlpha(pal.ring, 0.55 * (1 - t)), true);
  }

  // Bevelled puck with contrasting inlay ring and smooth round contact shadow.
  drawRoundShadow3D(r, s.px, s.pz, PUCK_R, dark);
  if (s.heat > 0) {
    r.push();
    r.glow(HEAT_GLOW[s.heat]);
    r.halo(s.px, 0.010, s.pz, PUCK_R * 3.6, HEAT_COL[s.heat], true);
    r.pop();
  }
  r.material(laiton ? 'ceramic' : neon ? 'enamel' : 'stone', 0);
  r.mesh(puckBodyMesh(), s.px, PUCK_BASE_Y, s.pz, pal.puck);
  r.material(laiton ? 'enamel' : 'ceramic', 0);
  r.mesh(puckRingMesh(), s.px, PUCK_BASE_Y, s.pz, pal.puckRing);
  r.material(laiton ? 'ceramic' : 'enamel', 0);
  r.mesh(puckCenterMesh(), s.px, PUCK_BASE_Y, s.pz, pal.puckTop);

  // Turned two-tone mallets: wide felt foot, domed body, machined groove collar, rounded glossy knob and crown highlight.
  const foot = malletFootMesh();
  const lower = malletLowerMesh();
  const groove = malletGrooveMesh();
  const upper = malletUpperMesh();
  const crown = malletCrownMesh();
  for (let side = 0; side < 2; side++) {
    const m = s.m[side];
    drawRoundShadow3D(r, m.x, m.z, MALLET_R, dark);
    r.material('felt', side);
    r.mesh(foot, m.x, MALLET_BASE_Y, m.z, side === 0 ? pal.m0Foot : pal.m1Foot);
    r.material('turned', side);
    r.mesh(lower, m.x, MALLET_BASE_Y, m.z, side === 0 ? pal.m0 : pal.m1);
    r.material(glace ? 'brass' : 'enamel', 0);
    r.mesh(groove, m.x, MALLET_BASE_Y, m.z, side === 0 ? pal.m0Groove : pal.m1Groove);
    r.material('ceramic', 0);
    r.mesh(upper, m.x, MALLET_BASE_Y, m.z, side === 0 ? pal.m0Knob : pal.m1Knob);
    r.material('enamel', 0);
    r.mesh(crown, m.x, MALLET_BASE_Y, m.z, side === 0 ? pal.m0Hi : pal.m1Hi);
  }
}
