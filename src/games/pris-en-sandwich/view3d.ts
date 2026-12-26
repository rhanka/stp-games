/** 3D travertine and slate courtyard board with brass corner clamps and carved relief stone pieces. */
import type { Ground } from '../../boards/types';
import type { Theme } from '../../gl/types';
import { columnX, drawBoard, drawFrame, rowZ } from '../../gl3d/board/board';
import { DAY, type Mood } from '../../gl3d/moods';
import { type Mesh, type Point2, lathe } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { SIZE } from './rules';
import {
  ALABASTER,
  BRASS,
  BRASS_DARK,
  OBSIDIAN,
  SLATE,
  SLATE_ALT,
  STONE_FRAME,
  STONE_TABLE_DAY,
  STONE_TABLE_EVE,
  TRAVERTINE,
  TRAVERTINE_ALT,
  boardState,
  drawFlatYard,
  isAltTone,
} from './view';

const OBSIDIAN_PROFILE: Point2[] = [
  [0, 0], [0.37, 0], [0.40, 0.03], [0.40, 0.12],
  [0.37, 0.18], [0.30, 0.22], [0.22, 0.225], [0.19, 0.205], [0, 0.205],
];

const ALABASTER_PROFILE: Point2[] = [
  [0, 0], [0.37, 0], [0.40, 0.03], [0.40, 0.10],
  [0.365, 0.115], [0.40, 0.13], [0.39, 0.19], [0.34, 0.225], [0, 0.225],
];

/** Balanced evening courtyard lantern mood: preserves cool slate, warm travertine and >= 3:1 contrast without pink shift. */
export const EVENING_YARD: Mood = {
  key: { direction: [-0.52, 0.74, -0.42], color: [2.15, 1.92, 1.62], soft: 0.08 },
  shadow: 0.9,
  pool: { full: 4.5, end: 14, rest: 0.25 },
  sky: [0.28, 0.31, 0.38],
  bounce: [0.26, 0.22, 0.18],
  rim: { direction: [0.66, 0.3, -0.68], color: [0.65, 0.85, 1.25] },
  window: { direction: [0.2, 0.7, -0.69], outer: 0.952, inner: 0.988, color: [0.6, 0.75, 1.05] },
  occlusion: { radius: 0.5, strength: 0.8 },
  exposure: 1.02,
  saturation: 1.03,
  vignette: 0.28,
  shine: 0,
  backdrop: {
    top: [0.025, 0.028, 0.036],
    middle: [0.08, 0.075, 0.072],
    bottom: [0.045, 0.04, 0.038],
    horizon: 0.36,
    glow: { x: 0.26, y: 0.22, radius: 0.32, color: [0.28, 0.20, 0.12] },
  },
};

const DAY_LOOK: SceneLook = { mood: DAY };
const EVENING_LOOK: SceneLook = { mood: EVENING_YARD };
const SEAM_DAY: readonly [number, number, number, number] = [0.46, 0.42, 0.36, 1];
const SEAM_EVE: readonly [number, number, number, number] = [0.16, 0.14, 0.13, 1];
const CURB_DAY: readonly [number, number, number, number] = [0.50, 0.46, 0.40, 1];
const CURB_EVE: readonly [number, number, number, number] = [0.20, 0.18, 0.16, 1];

let obsidianMesh: Mesh | null = null;
let alabasterMesh: Mesh | null = null;

function colorOf(cell: number) {
  const row = cell >> 3;
  const col = cell & 7;
  const dark = (row + col) % 2 === 1;
  const alt = isAltTone(row, col);
  return dark ? (alt ? SLATE_ALT : SLATE) : (alt ? TRAVERTINE_ALT : TRAVERTINE);
}

/** Obsidian carries a turned brass centre boss; alabaster carries a dark waist ring and carved diamond inlay. */
export function drawSolidPiece(r3: Renderer3D, piece: number): void {
  r3.push();
  if (piece === 1) {
    r3.material('stone', 1);
    r3.mesh((obsidianMesh ??= lathe(OBSIDIAN_PROFILE, 24)), 0, 0, 0, OBSIDIAN);
    r3.material('brass', 3);
    r3.cylinder(0, 0.215, 0, 0.145, 0.04, BRASS_DARK);
    r3.cylinder(0, 0.235, 0, 0.105, 0.036, BRASS);
  } else {
    r3.material('stone', 2);
    r3.mesh((alabasterMesh ??= lathe(ALABASTER_PROFILE, 24)), 0, 0, 0, ALABASTER);
    r3.material('stone', 9);
    r3.cylinder(0, 0.115, 0, 0.392, 0.025, SLATE);
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0.232, 0, 0.26, 0.022, 0.26, OBSIDIAN, 0.01);
    r3.material('stone', 2);
    r3.box(0, 0.244, 0, 0.125, 0.014, 0.125, ALABASTER, 0.006);
  }
  r3.pop();
}

export function drawSolid(r3: Renderer3D, rim: number): void {
  r3.push();
  r3.material('stone', 5);
  drawBoard(r3, SIZE, STONE_FRAME, colorOf, rim);
  // Four brass corner clamps visibly mark the corner-capture rules.
  r3.material('brass', 7);
  const outer = 4 + rim * 0.42;
  const arm = 0.62;
  const thick = 0.11;
  for (let sz = -1; sz <= 1; sz += 2) {
    for (let sx = -1; sx <= 1; sx += 2) {
      r3.box(sx * (outer - arm / 2), 0.022, sz * outer, arm, 0.056, thick, BRASS, 0.015);
      r3.box(sx * outer, 0.022, sz * (outer - arm / 2), thick, 0.056, arm, BRASS, 0.015);
      r3.cylinder(sx * outer, 0.052, sz * outer, 0.048, 0.024, BRASS_DARK);
    }
  }
  r3.material('matte');
  if (boardState.lastFrom >= 0) drawFrame(r3, columnX(SIZE, boardState.lastFrom & 7), rowZ(SIZE, boardState.lastFrom >> 3), 0.055, 0.024, BRASS);
  if (boardState.lastTo >= 0) drawFrame(r3, columnX(SIZE, boardState.lastTo & 7), rowZ(SIZE, boardState.lastTo >> 3), 0.055, 0.024, BRASS);
  r3.pop();
}

/** Mediterranean courtyard stone tabletop shared by day and evening views. */
export const courtyardGround: Ground = {
  look: (theme: Theme) => (theme.dark ? EVENING_LOOK : DAY_LOOK),
  drawFlat(r, layout, _glad) {
    void _glad;
    drawFlatYard(r, layout);
  },
  drawSolid(r3, _camera, _glad) {
    void _camera;
    void _glad;
    const dark = r3.theme.dark;
    const slab = dark ? STONE_TABLE_EVE : STONE_TABLE_DAY;
    const seam = dark ? SEAM_EVE : SEAM_DAY;
    const curb = dark ? CURB_EVE : CURB_DAY;
    r3.push();
    r3.material('stone', 3);
    r3.box(0, -0.58, 0, 22, 0.36, 22, slab, 0.04);
    r3.material('stone', 11);
    for (let s = -1; s <= 1; s += 2) {
      r3.box(0, -0.34, s * 7.8, 16, 0.16, 0.45, curb, 0.03);
      r3.box(s * 7.8, -0.34, 0, 0.45, 0.16, 15.2, curb, 0.03);
    }
    r3.material('matte');
    for (const offset of [-4.6, 0, 4.6]) {
      r3.box(0, -0.398, offset, 15.2, 0.008, 0.05, seam);
      r3.box(offset, -0.398, 0, 0.05, 0.008, 15.2, seam);
    }
    r3.pop();
  },
};
