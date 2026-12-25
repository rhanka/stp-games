/** 3D slate and light-wood board with marked camp goal rows, last-move frames and turned pawns. */
import { columnX, drawBoard, drawFrame, rowZ } from '../../gl3d/board/board';
import { WOODS } from '../../gl3d/places/table';
import { type Mesh, type Point2, lathe } from '../../gl3d/shapes';
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { SIZE } from './rules';
import { BRASS, GOAL_DARK, GOAL_LIGHT, LIGHT_WOOD, SLATE, SLATE_GOAL_BOT, SLATE_GOAL_TOP, WOOD_GOAL_BOT, WOOD_GOAL_TOP, boardState } from './view';

const PAWN_PROFILE: Point2[] = [
  [0, 0], [0.34, 0], [0.36, 0.03], [0.34, 0.09], [0.25, 0.14],
  [0.19, 0.26], [0.22, 0.31], [0.19, 0.36], [0.24, 0.43],
  [0.24, 0.51], [0.20, 0.54], [0, 0.54],
];
let pawnMesh: Mesh | null = null;

function colorOf(cell: number): Color {
  const row = cell >> 3;
  const dark = (row + (cell & 7)) % 2 === 1;
  if (row === 0) return dark ? SLATE_GOAL_TOP : WOOD_GOAL_TOP;
  if (row === 7) return dark ? SLATE_GOAL_BOT : WOOD_GOAL_BOT;
  return dark ? SLATE : LIGHT_WOOD;
}

/** Dark pawns are plain turned wood; light pawns carry a dark collar notch and top inlaid ring. */
export function drawSolidPiece(r3: Renderer3D, piece: number): void {
  const dark = piece === 1;
  r3.push();
  r3.material('turned', piece);
  r3.mesh((pawnMesh ??= lathe(PAWN_PROFILE, 24)), 0, 0, 0, dark ? WOODS.ebony : WOODS.boxwood);
  if (!dark) {
    r3.cylinder(0, 0.31, 0, 0.238, 0.045, WOODS.ebony);
    r3.cylinder(0, 0.545, 0, 0.18, 0.02, WOODS.ebony);
    r3.cylinder(0, 0.55, 0, 0.11, 0.018, WOODS.boxwood);
  }
  r3.pop();
}

export function drawSolid(r3: Renderer3D, rim: number): void {
  drawBoard(r3, SIZE, WOODS.frame, colorOf, rim);
  r3.push();
  r3.material('matte');
  // Inlaid brass dividers and camp goal strips on row 0 (dark's goal) and row 7 (light's goal).
  r3.box(0, 0.01, -3, 8, 0.02, 0.065, BRASS);
  r3.box(0, 0.01, 3, 8, 0.02, 0.065, BRASS);
  r3.box(0, 0.018, -3.96, 8, 0.036, 0.08, GOAL_DARK);
  r3.box(0, 0.018, 3.96, 8, 0.036, 0.08, GOAL_LIGHT);
  if (boardState.lastFrom >= 0) drawFrame(r3, columnX(SIZE, boardState.lastFrom & 7), rowZ(SIZE, boardState.lastFrom >> 3), 0.055, 0.024, BRASS);
  if (boardState.lastTo >= 0) drawFrame(r3, columnX(SIZE, boardState.lastTo & 7), rowZ(SIZE, boardState.lastTo >> 3), 0.055, 0.024, BRASS);
  r3.pop();
}
