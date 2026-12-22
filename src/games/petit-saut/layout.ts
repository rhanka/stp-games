/** Shared geometry, in logical units. */
import type { Rect } from '../../core/contract';
import { COLUMNS, type Direction } from './rules';

export const VIEW = { width: 360, height: 540 };
export const CELL = VIEW.width / COLUMNS;
export const ROW_DEPTH = 44;
/** The scene fills the view down to this line; the direction buttons sit below it. */
export const FIELD_HEIGHT = 474;

/** Left to right. Each touch zone is 90 x 66 units, so it stays above 44 CSS px at 360 x 640. */
export const PAD: readonly Direction[] = ['left', 'down', 'up', 'right'];
const ZONE = VIEW.width / PAD.length;

export function padButton(direction: Direction): Rect {
  return { x: PAD.indexOf(direction) * ZONE + 4, y: FIELD_HEIGHT + 6, width: ZONE - 8, height: VIEW.height - FIELD_HEIGHT - 12 };
}

export function padAt(x: number, y: number): Direction | null {
  if (y < FIELD_HEIGHT || y > VIEW.height || x < 0 || x >= VIEW.width) return null;
  return PAD[Math.floor(x / ZONE)];
}

/** Opens the choice of the hero, before the first hop only. */
export const CHOOSE: Rect = { x: VIEW.width - 134, y: 8, width: 126, height: 50 };
/** The arrows of the choice, on both sides of the hero. */
export const PREVIOUS: Rect = { x: 6, y: 190, width: 54, height: 72 };
export const NEXT: Rect = { x: VIEW.width - 60, y: 190, width: 54, height: 72 };
/** Takes the hero that is shown. */
export const TAKE: Rect = { x: 80, y: 412, width: 200, height: 52 };

export const inside = ({ x, y, width, height }: Rect, px: number, py: number): boolean =>
  px >= x && px <= x + width && py >= y && py <= y + height;
