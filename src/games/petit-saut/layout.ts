/** Shared geometry, in logical units. */
import { COLUMNS, type Direction } from './rules';

export const VIEW = { width: 360, height: 540 };
export const CELL = VIEW.width / COLUMNS;
export const ROW_DEPTH = 44;
/** The meadow scene fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Direction[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;

export function padButton(direction: Direction): { x: number; y: number; width: number; height: number } {
  return { x: PAD.indexOf(direction) * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 };
}

export function padAt(x: number, y: number): Direction | null {
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}
