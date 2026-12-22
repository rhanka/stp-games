/**
 * Layout, in logical units. At 360 x 640 the shell leaves 336 x 494 CSS px to the canvas (view.test.ts works it
 * out from its style sheet), so with this view one unit is one CSS px there.
 */
import { colOf, rowOf, type Size } from './rules';

export const VIEW = { width: 336, height: 492 };
export const BOARD = { x: 1, y: 1, size: 334 };

/** Digits are their own identifiers. `close` and `apply` belong to the hint panel. */
export type KeyId = number | 'notes' | 'digitFirst' | 'undo' | 'hint' | 'erase' | 'close' | 'apply';

export interface Key {
  id: KeyId;
  /** Rows are numbered from the top, for the arrow keys. */
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

const KEYS_X = 3;
const KEYS_Y = 341;
const KEYS_WIDTH = 330;
const KEY_HEIGHT = 46;
const GAP = 5;

/** One row of keys; an entry can be several columns wide. */
function keyRow(row: number, columns: number, entries: readonly (readonly [KeyId, number])[]): Key[] {
  const column = (KEYS_WIDTH + GAP) / columns;
  let at = 0;
  return entries.map(([id, span]) => {
    const key = { id, row, x: KEYS_X + at * column, y: KEYS_Y + row * (KEY_HEIGHT + GAP), width: span * column - GAP, height: KEY_HEIGHT };
    at += span;
    return key;
  });
}

const single = (ids: readonly KeyId[]) => ids.map((id) => [id, 1] as const);
const CONTROLS = keyRow(0, 4, single(['notes', 'digitFirst', 'undo', 'hint']));

export const PLAY_KEYS: Record<Size, readonly Key[]> = {
  4: [...CONTROLS, ...keyRow(1, 4, single([1, 2, 3, 4])), ...keyRow(2, 4, [['erase', 4]])],
  6: [...CONTROLS, ...keyRow(1, 4, single([1, 2, 3, 4])), ...keyRow(2, 4, [[5, 1], [6, 1], ['erase', 2]])],
  // The last column is wider, for the label of the eraser.
  9: [
    ...CONTROLS,
    ...keyRow(1, 5.2, [...single([1, 2, 3, 4]), [5, 1.2]]),
    ...keyRow(2, 5.2, [...single([6, 7, 8, 9]), ['erase', 1.2]]),
  ],
};

/** While a hint is shown, its text and these two buttons replace the keys. */
export const PANEL = { x: KEYS_X, y: KEYS_Y, width: KEYS_WIDTH, height: 2 * KEY_HEIGHT + GAP };
export const PANEL_KEYS: readonly Key[] = keyRow(2, 2, single(['close', 'apply']));

export function cellBox(size: Size, cell: number) {
  const pitch = BOARD.size / size;
  return { x: BOARD.x + colOf(cell, size) * pitch, y: BOARD.y + rowOf(cell, size) * pitch, pitch };
}

export function cellAt(size: Size, x: number, y: number): number | null {
  const col = Math.floor(((x - BOARD.x) / BOARD.size) * size);
  const row = Math.floor(((y - BOARD.y) / BOARD.size) * size);
  return col >= 0 && col < size && row >= 0 && row < size ? row * size + col : null;
}

/** The key under a point. The gaps between keys belong to their neighbours, so there is no dead strip. */
export function keyAt(keys: readonly Key[], x: number, y: number): KeyId | null {
  const half = GAP / 2;
  const key = keys.find((k) => x >= k.x - half && x < k.x + k.width + half && y >= k.y - half && y < k.y + k.height + half);
  return key ? key.id : null;
}

/** The key of a row that is closest to a horizontal position, for the up and down arrows. */
export function nearestKey(keys: readonly Key[], row: number, x: number): Key | null {
  let best: Key | null = null;
  let bestDistance = Infinity;
  for (const key of keys) {
    if (key.row !== row) continue;
    const distance = Math.max(key.x - x, x - key.x - key.width, 0);
    if (distance < bestDistance) [best, bestDistance] = [key, distance];
  }
  return best;
}
