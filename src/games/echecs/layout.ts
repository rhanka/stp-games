/** Geometry shared by the drawing and the input code, in logical units (one CSS px on a 360 px wide phone). */
import { WHITE, type Side } from './rules';

export const SQUARE = 41;
export const BOARD = SQUARE * 8;
export const VIEW = { width: BOARD, height: 428 };
export const BOARD_TOP = 46;
export const BOARD_BOTTOM = BOARD_TOP + BOARD;
/** Part of the view that shows the 3D scene, between the names of the players. */
export const SCENE_AREA = { x: 0, y: BOARD_TOP - 2, width: BOARD, height: BOARD + 6 };
/** The board of the seated view, its frame and its pieces, clear of the names, with room under it for the arc. The table fills the view. */
export const SEATED_AREA = { x: 0, y: 40, width: BOARD, height: 292 };
/** The line that says how to turn around the board. */
export const HELP_Y = 365;
/** Half of the smallest comfortable touch target. */
export const REACH = 22;
/** So far around a piece or a mark, a drag does not turn the board. */
export const CLEAR = 26;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const TAKE_BACK_BUTTON: Box = { x: 212, y: 379, width: 116, height: 48 };

/** The two buttons of a lesson. The one on the right is as easy to reach as the button that it replaces. */
export const LESSON_BUTTONS: readonly Box[] = [{ x: 0, y: 379, width: 160, height: 48 }, { x: 168, y: 379, width: 160, height: 48 }];
/** What a lesson says, above the board. */
export const LESSON_PLATE: Box = { x: 0, y: 0, width: BOARD, height: 38 };

const TILE = 72;
const TILE_GAP = 6;
export const PROMOTION_PANEL: Box = { x: 5, y: BOARD_TOP + 94, width: 318, height: 140 };
export const promotionTile = (index: number): Box => ({
  x: PROMOTION_PANEL.x + 6 + index * (TILE + TILE_GAP),
  y: PROMOTION_PANEL.y + 38,
  width: TILE,
  height: 94,
});

export const inside = (box: Box, x: number, y: number): boolean =>
  x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;

/** Index of the promotion choice at a point, or -1. */
export const promotionAt = (x: number, y: number): number => [0, 1, 2, 3].findIndex((index) => inside(promotionTile(index), x, y));

/** Top left corner of a square, for a board whose nearest side is `bottom`. */
export function squarePosition(square: number, bottom: Side): { x: number; y: number } {
  const shown = bottom === WHITE ? square : 63 - square;
  return { x: (shown & 7) * SQUARE, y: BOARD_TOP + (shown >> 3) * SQUARE };
}

/**
 * Square meant by a touch, or -1. Squares are 41 px wide on a small phone, so a touch that lands just outside a useful
 * square still counts for it: every useful square is a target of at least 44 px, unless its neighbour is useful too.
 */
export function squareAt(x: number, y: number, bottom: Side, isUseful: (square: number) => boolean): number {
  const col = Math.floor(x / SQUARE);
  const row = Math.floor((y - BOARD_TOP) / SQUARE);
  const shown = col >= 0 && col < 8 && row >= 0 && row < 8 ? row * 8 + col : -1;
  const exact = shown < 0 || bottom === WHITE ? shown : 63 - shown;
  if (exact >= 0 && isUseful(exact)) return exact;
  let nearest = exact;
  let distance = Infinity;
  for (let square = 0; square < 64; square++) {
    const corner = squarePosition(square, bottom);
    const dx = Math.abs(x - corner.x - SQUARE / 2);
    const dy = Math.abs(y - corner.y - SQUARE / 2);
    if (dx <= REACH && dy <= REACH && dx + dy < distance && isUseful(square)) {
      nearest = square;
      distance = dx + dy;
    }
  }
  return nearest;
}
