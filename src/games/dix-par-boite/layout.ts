/** Where everything is, in logical units: the touch areas and the places of the marbles are the same in both views. */
import type { Rect } from '../../core/contract';
import { BOX, TRAY } from './rules';

export const VIEW = { width: 336, height: 494 };

export type Target = 'pile' | 'undo' | 'one' | 'five' | 'boxes' | 'loose' | 'pack' | 'open' | 'give';

export const CUSTOMER = { x: 38, y: 108 };
export const BUBBLE: Rect = { x: 78, y: 6, width: 250, height: 94 };
export const COUNTER: Rect = { x: 6, y: 114, width: 324, height: 102 };
export const PILE: Rect = { x: 6, y: 226, width: 150, height: 148 };
export const TRAY_RECT: Rect = { x: 160, y: 226, width: 170, height: 148 };

export const BUTTONS: Readonly<Record<'undo' | 'one' | 'five' | 'pack' | 'open' | 'give', Rect>> = {
  undo: { x: 6, y: 380, width: 148, height: 48 },
  one: { x: 160, y: 380, width: 82, height: 48 },
  five: { x: 248, y: 380, width: 82, height: 48 },
  pack: { x: 6, y: 434, width: 104, height: 52 },
  open: { x: 116, y: 434, width: 104, height: 52 },
  give: { x: 226, y: 434, width: 104, height: 52 },
};
/** What a target covers on the screen, buttons apart: the outline of the keyboard. */
export const AREAS: Readonly<Record<'pile' | 'boxes' | 'loose', Rect>> = {
  pile: PILE,
  boxes: { x: 10, y: 118, width: 144, height: 94 },
  loose: { x: 174, y: 118, width: 142, height: 94 },
};

const inside = ({ x, y, width, height }: Rect, px: number, py: number) => px >= x && px < x + width && py >= y && py < y + height;

export function targetAt(x: number, y: number): Target | null {
  for (const name of ['undo', 'one', 'five', 'pack', 'open', 'give'] as const) {
    const { x: left, y: top, width, height } = BUTTONS[name];
    if (inside({ x: left - 3, y: top - 3, width: width + 6, height: height + 6 }, x, y)) return name;
  }
  if (inside(PILE, x, y)) return 'pile';
  // A marble of the tray gives itself.
  if (inside(TRAY_RECT, x, y)) return 'one';
  if (inside(COUNTER, x, y)) return x < 166 ? 'boxes' : 'loose';
  return null;
}

/** Where each arrow of the keyboard goes: up, down, left, right. A row goes round. */
export const WAYS: Readonly<Record<Target, Readonly<Record<'up' | 'down' | 'left' | 'right', Target>>>> = {
  boxes: { up: 'boxes', down: 'pile', left: 'loose', right: 'loose' },
  loose: { up: 'loose', down: 'one', left: 'boxes', right: 'boxes' },
  pile: { up: 'boxes', down: 'undo', left: 'five', right: 'one' },
  undo: { up: 'pile', down: 'pack', left: 'five', right: 'one' },
  one: { up: 'loose', down: 'open', left: 'pile', right: 'five' },
  five: { up: 'loose', down: 'give', left: 'one', right: 'pile' },
  pack: { up: 'undo', down: 'pack', left: 'give', right: 'open' },
  open: { up: 'one', down: 'open', left: 'pack', right: 'give' },
  give: { up: 'five', down: 'give', left: 'open', right: 'pack' },
};

// Places: a full row is five, a full frame is ten ------------------------------------------------------------------

export type Place = { x: number; y: number };
const grid = (left: number, top: number, cellX: number, cellY: number, frame: number): readonly Place[] =>
  Array.from({ length: TRAY + 1 }, (_, i) => ({
    x: left + ((i % 5) + 0.5) * cellX,
    y: top + (Math.floor(i / 5) + 0.5) * cellY + (i >= BOX ? frame : 0),
  }));

export const TRAY_CELL = 31;
export const TRAY_PLACES = grid(168, 233, TRAY_CELL, 32, 6);
export const GIVEN_CELL = 26;
export const GIVEN_PLACES = grid(180, 120, GIVEN_CELL, 21, 5);

const boxes = (left: number, top: number, cellX: number, cellY: number): readonly Place[] =>
  Array.from({ length: 10 }, (_, i) => ({ x: left + ((i % 5) + 0.5) * cellX, y: top + (Math.floor(i / 5) + 0.5) * cellY }));
export const PILE_PLACES = boxes(9, 227, 28.6, 73);
export const GIVEN_BOXES = boxes(10, 118, 28.8, 47);

/** A box from above: five rows of two marbles. On the counter it is seen from farther away. */
export const BOX_WIDTH = 27;
export const BOX_HEIGHT = 68;
export const GIVEN_SCALE = 0.66;
/** Place of a marble in its box, from the middle of the box: the first five on the left. */
export const inBox = (marble: number): Place => ({ x: marble < 5 ? -5.9 : 5.9, y: ((marble % 5) - 2) * 12.2 });
