/** 2D slate and light-wood board with marked camp goal rows, last-move highlights and distinct pawn shapes. */
import type { Layout } from '../../boards/types';
import { drawPanel } from '../../boards/view';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { drawDisc, woodsOf } from '../../gl/wood';
import { type Breakthrough, SIZE } from './rules';

export const SLATE: Color = [0.27, 0.30, 0.34, 1];
export const LIGHT_WOOD: Color = [0.78, 0.72, 0.61, 1];
export const SLATE_GOAL_TOP: Color = [0.21, 0.25, 0.30, 1];
export const WOOD_GOAL_TOP: Color = [0.68, 0.64, 0.56, 1];
export const SLATE_GOAL_BOT: Color = [0.33, 0.35, 0.38, 1];
export const WOOD_GOAL_BOT: Color = [0.85, 0.80, 0.70, 1];
export const BRASS: Color = [0.79, 0.64, 0.36, 1];
export const GOAL_DARK: Color = [0.10, 0.12, 0.15, 1];
export const GOAL_LIGHT: Color = [0.94, 0.92, 0.87, 1];
const LAST_WASH: Color = [0.88, 0.72, 0.38, 0.26];
const FRAME_LAST = roundOf(2, 2.4);
const RING_OPT = roundOf(0, 2.4);
const RING_SMALL = roundOf(0, 1.8);

/** Per-render snapshot read synchronously in `plate(position, 0)` just before `drawFlat`/`drawSolid`. */
export const boardState = { lastFrom: -1, lastTo: -1 };

export function readBoard(position: Breakthrough): void {
  const last = position.lastMove;
  boardState.lastFrom = last < 0 ? -1 : last >> 6;
  boardState.lastTo = last < 0 ? -1 : last & 63;
}

/** Dark pawns are plain discs; light pawns carry a bold dark ring, so shape and lightness both tell them apart. */
export function drawFlatPiece(r: Renderer, x: number, y: number, radius: number, piece: number): void {
  const { ebony, ivory } = woodsOf(r.theme);
  if (piece === 1) {
    drawDisc(r, x, y, radius, ebony);
    return;
  }
  drawDisc(r, x, y, radius, ivory);
  r.circle(x, y, radius * 0.6, ebony.face, radius < 13 ? RING_SMALL : RING_OPT);
}

export function drawFlat(r: Renderer, layout: Layout): void {
  const { cell } = layout;
  const left = layout.x - cell / 2;
  const top = layout.y - cell / 2;
  const span = cell * 8;
  drawPanel(r, SIZE, layout, SLATE, 2);
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const dark = (row + col) % 2 === 1;
      const color = row === 0 ? (dark ? SLATE_GOAL_TOP : WOOD_GOAL_TOP)
        : row === 7 ? (dark ? SLATE_GOAL_BOT : WOOD_GOAL_BOT)
          : dark ? SLATE : LIGHT_WOOD;
      r.rect(left + col * cell, top + row * cell, cell, cell, color);
    }
  }
  // Marked camp goal edges and inlaid brass dividers on row 0 (dark's goal) and row 7 (light's goal).
  r.rect(left, top, span, 4.5, GOAL_DARK);
  r.rect(left, top + span - 5, span, 5, GOAL_DARK);
  r.rect(left, top + span - 4, span, 4, GOAL_LIGHT);
  r.line(left, top + cell, left + span, top + cell, 2.4, BRASS);
  r.line(left, top + span - cell, left + span, top + span - cell, 2.4, BRASS);
  for (let i = 0; i < 2; i++) {
    const square = i === 0 ? boardState.lastFrom : boardState.lastTo;
    if (square < 0) continue;
    const sx = left + (square & 7) * cell + 2;
    const sy = top + (square >> 3) * cell + 2;
    r.rect(sx, sy, cell - 4, cell - 4, LAST_WASH);
    r.rect(sx, sy, cell - 4, cell - 4, BRASS, FRAME_LAST);
  }
}
