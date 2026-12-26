/** 3D walnut board, inlaid brass lines, enamel dais, flush stone gates, table cloth and carved pieces. */
import type { Ground } from '../../boards/types';
import { TABLE_TOP, columnX, drawRing, rowZ } from '../../gl3d/board/board';
import type { Mood } from '../../gl3d/moods';
import { type Mesh, type Point2, lathe } from '../../gl3d/shapes';
import { STUFFS, type Stuff, made } from '../../gl3d/stuffs';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { BESIEGER, GUARD, MIDDLE, SIZE, isCorner } from './rules';
import {
  BRASS,
  CLOTH_DAY,
  CLOTH_NIGHT,
  EBONY,
  ENAMEL,
  GATE_ARCH,
  IVORY,
  STONE,
  STONE_SHADE,
  WALNUT_A,
  WALNUT_B,
  drawFlatGround,
} from './view';

const WALNUT_CELL_A: Stuff = { color: WALNUT_A, material: 'polish', vary: 0.04 };
const WALNUT_CELL_B: Stuff = { color: WALNUT_B, material: 'polish', vary: 0.04 };
const EBONY_SHIELD: Stuff = { color: EBONY, material: 'turned', vary: 0.04 };
const IVORY_SHIELD: Stuff = { color: IVORY, material: 'turned', vary: 0.03 };
const ENAMEL_DAIS: Stuff = { color: ENAMEL, material: 'enamel' };
const PALE_STONE: Stuff = { color: STONE, material: 'stone', vary: 0.03 };
const SHADE_STONE: Stuff = { color: STONE_SHADE, material: 'stone' };
const ARCH_DARK: Stuff = { color: GATE_ARCH, material: 'matte' };
const BRASS_INLAY: Stuff = { color: BRASS, material: 'brass' };

const DAY_MOOD: Mood = {
  key: { direction: [-0.52, 0.74, -0.44], color: [1.52, 1.46, 1.38], soft: 0.1 },
  shadow: 0.9,
  pool: { full: 6.2, end: 16, rest: 0.65 },
  sky: [0.42, 0.46, 0.54],
  bounce: [0.34, 0.30, 0.24],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.32, 0.35, 0.40] },
  window: { direction: [-0.42, 0.62, -0.66], outer: 0.94, inner: 0.98, color: [1.9, 2.0, 2.1] },
  occlusion: { radius: 0.5, strength: 0.78 },
  exposure: 0.95,
  saturation: 1.04,
  vignette: 0.18,
  shine: 0,
  backdrop: { top: [0.16, 0.19, 0.22], middle: [0.27, 0.30, 0.34], bottom: [0.18, 0.21, 0.24], horizon: 0.38 },
};

// Soft balanced lamp light: keeps green baize, walnut and ivory hues true without pink cast.
const EVENING_MOOD: Mood = {
  key: { direction: [-0.48, 0.76, -0.44], color: [1.60, 1.44, 1.24], soft: 0.08 },
  shadow: 0.95,
  pool: { full: 4.8, end: 13.5, rest: 0.18 },
  sky: [0.28, 0.32, 0.42],
  bounce: [0.20, 0.19, 0.18],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.62, 0.78, 1.15] },
  window: { direction: [0.2, 0.7, -0.69], outer: 0.95, inner: 0.988, color: [1.2, 1.35, 1.6] },
  occlusion: { radius: 0.5, strength: 0.82 },
  exposure: 1.04,
  saturation: 1.03,
  vignette: 0.32,
  shine: 0,
  backdrop: {
    top: [0.024, 0.045, 0.036],
    middle: [0.055, 0.105, 0.082],
    bottom: [0.032, 0.062, 0.048],
    horizon: 0.36,
    glow: { x: 0.3, y: 0.24, radius: 0.34, color: [0.24, 0.20, 0.12] },
  },
};

const DAY_LOOK: SceneLook = { mood: DAY_MOOD, stage: { min: [-6.5, TABLE_TOP, -6.5], max: [6.5, 3, 6.5] }, whole: true, background: CLOTH_DAY, ambient: 0.52 };
const EVENING_LOOK: SceneLook = { mood: EVENING_MOOD, stage: { min: [-6.5, TABLE_TOP, -6.5], max: [6.5, 3, 6.5] }, whole: true, background: CLOTH_NIGHT, ambient: 0.42 };

const BESIEGER_PROFILE: Point2[] = [
  [0, 0], [0.35, 0], [0.37, 0.03], [0.37, 0.09], [0.30, 0.17], [0.16, 0.20], [0, 0.20],
];
const GUARD_PROFILE: Point2[] = [
  [0, 0], [0.35, 0], [0.36, 0.03], [0.36, 0.095], [0.29, 0.17], [0.18, 0.19], [0, 0.19],
];
const KING_PROFILE: Point2[] = [
  [0, 0], [0.33, 0], [0.35, 0.04], [0.31, 0.10], [0.22, 0.17],
  [0.18, 0.30], [0.23, 0.35], [0.19, 0.40], [0.23, 0.46], [0.22, 0.55], [0.17, 0.57], [0, 0.57],
];
const CROWN_OFFSETS: readonly (readonly [number, number])[] = [[0.175, 0], [-0.175, 0], [0, 0.175], [0, -0.175]];
const FRAME_CORNERS: readonly (readonly [number, number])[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

let besiegerMesh: Mesh | null = null;
let guardMesh: Mesh | null = null;
let kingMesh: Mesh | null = null;

export function drawSolidPiece(r3: Renderer3D, piece: number): void {
  r3.push();
  if (piece === BESIEGER) {
    const ebony = made(r3, EBONY_SHIELD, 1);
    r3.rotateY(Math.PI / 8);
    r3.mesh((besiegerMesh ??= lathe(BESIEGER_PROFILE, 8)), 0, 0, 0, ebony);
    const brass = made(r3, BRASS_INLAY);
    r3.cylinder(0, 0.205, 0, 0.135, 0.036, brass);
    r3.sphere(0, 0.225, 0, 0.072, brass);
  } else if (piece === GUARD) {
    const ivory = made(r3, IVORY_SHIELD, 2);
    r3.mesh((guardMesh ??= lathe(GUARD_PROFILE, 24)), 0, 0, 0, ivory);
    const ebony = made(r3, EBONY_SHIELD, 2);
    r3.cylinder(0, 0.025, 0, 0.365, 0.045, ebony);
    r3.box(0, 0.192, 0, 0.46, 0.022, 0.085, ebony, 0.006);
    r3.box(0, 0.192, 0, 0.085, 0.022, 0.46, ebony, 0.006);
    r3.cylinder(0, 0.204, 0, 0.055, 0.02, made(r3, BRASS_INLAY));
  } else {
    const ivory = made(r3, IVORY_SHIELD, 3);
    r3.mesh((kingMesh ??= lathe(KING_PROFILE, 28)), 0, 0, 0, ivory);
    const ebony = made(r3, EBONY_SHIELD, 3);
    r3.cylinder(0, 0.025, 0, 0.355, 0.05, ebony);
    const brass = made(r3, BRASS_INLAY);
    r3.cylinder(0, 0.35, 0, 0.238, 0.038, brass);
    r3.cylinder(0, 0.555, 0, 0.23, 0.085, brass);
    for (let i = 0; i < 4; i++) {
      r3.cone(CROWN_OFFSETS[i][0], 0.64, CROWN_OFFSETS[i][1], 0.072, 0.115, brass);
    }
    r3.sphere(0, 0.59, 0, 0.075, ivory);
  }
  r3.pop();
}

function drawSolidGate(r3: Renderer3D, x: number, z: number): void {
  const stone = made(r3, PALE_STONE, Math.round((x + z) * 3));
  r3.box(x, -0.04, z, 0.96, 0.08, 0.96, stone, 0.01);
  const shade = made(r3, SHADE_STONE);
  r3.box(x, 0.008, z, 0.68, 0.016, 0.54, shade, 0.006);
  for (let i = -1; i <= 1; i++) r3.box(x + i * 0.24, 0.01, z - 0.31, 0.15, 0.02, 0.12, shade, 0.004);
  const arch = made(r3, ARCH_DARK);
  r3.box(x, 0.012, z + 0.08, 0.30, 0.018, 0.34, arch, 0);
  r3.cylinder(x, 0.012, z - 0.08, 0.15, 0.018, arch);
  r3.box(x, 0.016, z + 0.02, 0.035, 0.016, 0.42, shade, 0);
  r3.box(x, 0.016, z + 0.08, 0.26, 0.016, 0.035, shade, 0);
}

export function drawSolid(r3: Renderer3D, rim: number): void {
  const span = 7;
  const wide = span + 2 * rim;
  const frameH = -TABLE_TOP - 0.03;
  r3.push();
  const frame = made(r3, STUFFS.walnut, 5);
  r3.box(0, TABLE_TOP + frameH / 2, 0, wide, frameH, wide, frame, 0.05);
  const brass = made(r3, BRASS_INLAY);
  const edge = wide / 2 - 0.04;
  for (let i = 0; i < 4; i++) {
    const sx = FRAME_CORNERS[i][0];
    const sz = FRAME_CORNERS[i][1];
    r3.box(sx * (edge - 0.16), -0.024, sz * edge, 0.34, 0.014, 0.06, brass, 0.004);
    r3.box(sx * edge, -0.024, sz * (edge - 0.16), 0.06, 0.014, 0.34, brass, 0.004);
  }
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 7; col++) {
      const cell = row * 7 + col;
      const x = columnX(SIZE, col);
      const z = rowZ(SIZE, row);
      if (isCorner(cell)) {
        drawSolidGate(r3, x, z);
        continue;
      }
      const color = made(r3, (row + col) % 2 === 0 ? WALNUT_CELL_A : WALNUT_CELL_B, cell + 3);
      r3.box(x, -0.04, z, 0.99, 0.08, 0.99, color, 0.012);
    }
  }
  const lineColor = made(r3, BRASS_INLAY);
  for (let i = 0; i <= 7; i++) {
    const pos = i - 3.5;
    const thick = i === 0 || i === 7 ? 0.055 : 0.036;
    r3.box(pos, 0.002, 0, thick, 0.012, span + 0.04, lineColor, 0);
    r3.box(0, 0.002, pos, span + 0.04, 0.012, thick, lineColor, 0);
  }
  const mx = columnX(SIZE, MIDDLE % 7);
  const mz = rowZ(SIZE, (MIDDLE / 7) | 0);
  r3.cylinder(mx, 0.006, mz, 0.42, 0.014, made(r3, ENAMEL_DAIS));
  drawRing(r3, mx, mz, 0.43, 0.042, 0.018, lineColor);
  drawRing(r3, mx, mz, 0.27, 0.022, 0.016, lineColor);
  r3.push();
  r3.translate(mx, 0.015, mz);
  r3.rotateY(Math.PI / 4);
  r3.box(0, 0, 0, 0.14, 0.012, 0.14, lineColor, 0);
  r3.pop();
  r3.pop();
}

export const ground: Ground = {
  look: ({ dark }) => (dark ? EVENING_LOOK : DAY_LOOK),
  drawFlat: (r, layout) => drawFlatGround(r, layout),
  drawSolid(r3) {
    const cloth = made(r3, r3.theme.dark ? STUFFS.baize : STUFFS.slate);
    r3.box(0, TABLE_TOP - 0.25, 0, 90, 0.5, 90, cloth, 0);
  },
};
