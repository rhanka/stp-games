/** Where the table of a screen lies in the box of the page, in both views. */
import type { GameShape } from '../../core/contract';
import { COLUMNS, ROWS } from './screens';

export const VIEW = { width: 336, height: 494 };
/** On a screen held flat, the height of the box; about the CSS pixels of a phone. */
export const FLAT = 340;
/** Rows in sight on a screen held flat: the camera follows the keeper. */
const SIGHT = 15.4;
/** Upright, the top row lies under the message of the page, and the thumbs have the foot. */
const TOP = 26;

export interface Frame { readonly wide: boolean; readonly width: number; readonly height: number; /** Units of a metre. */ readonly unit: number; /** Where column 0 begins. */ readonly left: number; /** The row at the top of the box. */ readonly from: number }

export function frameOf({ width, height, wide }: Pick<GameShape, 'width' | 'height' | 'wide'>, y = 0): Frame {
  if (!wide) {
    const unit = width / (COLUMNS + 0.4);
    return { wide, width, height, unit, left: 0.2 * unit, from: -TOP / unit };
  }
  const unit = height / SIGHT;
  return { wide, width, height, unit, left: (width - COLUMNS * unit) / 2, from: Math.min(ROWS + 1.2 - SIGHT, Math.max(-1.4, y - SIGHT * 0.6)) };
}

/** Convex outline of what is played, in the box. */
export function fieldOf({ wide, height, unit, left, from }: Frame): number[] {
  const [right, top, foot] = [left + COLUMNS * unit, wide ? 0 : -from * unit, wide ? height : (ROWS - from) * unit];
  return [left, top, right, top, right, foot, left, foot];
}
