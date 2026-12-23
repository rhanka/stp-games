/** Where everything is, in logical units: the touch areas are the same in both views. */
import type { Rect } from '../../core/contract';

export const VIEW = { width: 336, height: 494 };

/** Seven stones are in view. The first one is in the middle of its column at `STONE_X`. */
export const VISIBLE = 7;
export const STONE_X = 30;
export const STONE_GAP = 46;
/** Height of the water at the foot of the stones, and of the top of the stones. */
export const WATER_Y = 240;
const TOUCH_TOP = 120;
const TOUCH_BOTTOM = 300;

/** The frog is on the first stone in view, or on the last one with a step back to play. Near the end, the flag stays in sight. */
export const firstStone = (at: number, length: number, back = false): number =>
  back ? Math.max(0, at - (VISIBLE - 1)) : Math.min(at, Math.max(0, length - 5));

export const stoneX = (stone: number, scroll: number): number => STONE_X + (stone - scroll) * STONE_GAP;
export const stoneAt = (x: number, y: number, scroll: number): number | null =>
  y >= TOUCH_TOP && y < TOUCH_BOTTOM ? Math.round(scroll + (x - STONE_X) / STONE_GAP) : null;

export const RULER: Rect = { x: 10, y: 4, width: 316, height: 44 };

const CARD_GAP = 4;
const CARD_Y = 324;
const CARD_HEIGHT = 84;
/** Seven cards of 44 units fill the width, but 2 units on each side. */
export function cardRect(index: number, count: number): Rect {
  const width = Math.min(66, (VIEW.width - 4 - (count - 1) * CARD_GAP) / count);
  const left = (VIEW.width - count * width - (count - 1) * CARD_GAP) / 2;
  return { x: left + index * (width + CARD_GAP), y: CARD_Y, width, height: CARD_HEIGHT };
}

export const UNDO: Rect = { x: 12, y: 434, width: 150, height: 50 };
export const RESTART: Rect = { x: 174, y: 434, width: 150, height: 50 };

export const inside = ({ x, y, width, height }: Rect, px: number, py: number, margin = 0): boolean =>
  px >= x - margin && px < x + width + margin && py >= y - margin && py < y + height + margin;
