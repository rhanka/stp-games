/** Where everything is, in logical units: the pieces, the rail where a word is made, and the buttons. */
import type { Rect } from '../../core/contract';

export const VIEW = { width: 336, height: 494 };
/** The landscape goes down to here. */
export const SCENE = 252;
export const RAIL: Rect = { x: 12, y: 262, width: 312, height: 50 };
export const BUTTONS: Readonly<Record<'clear' | 'go', Rect>> = {
  clear: { x: 12, y: 436, width: 110, height: 50 },
  go: { x: 132, y: 436, width: 192, height: 50 },
};

export type Target = { readonly kind: 'piece' | 'slot'; readonly index: number } | { readonly kind: 'clear' } | { readonly kind: 'go' };

const TRAY = { x: 6, y: 322, width: 324, height: 102 };
const GAP = 6;
const columnsOf = (count: number) => (count <= 6 ? 3 : count <= 8 ? 4 : 5);
/** Place of a piece on the tray: two rows, the second one centred when it is not full. */
export function trayRect(index: number, count: number): Rect {
  const columns = columnsOf(count);
  const width = Math.min(78, (TRAY.width - (columns - 1) * GAP) / columns);
  const row = Math.floor(index / columns);
  const here = row === 0 ? columns : count - columns;
  const left = TRAY.x + (TRAY.width - here * width - (here - 1) * GAP) / 2;
  return { x: left + (index - row * columns) * (width + GAP), y: TRAY.y + row * (48 + GAP), width, height: 48 };
}

/** Widths of bold letters, in thousandths of their size: a word looks like one word whatever the piece it is made of. */
const WIDTHS: Readonly<Record<string, number>> = {
  b: 611, d: 611, f: 333, g: 611, h: 611, i: 278, j: 278, l: 278, m: 889, n: 611, o: 611, p: 611, q: 611, r: 389, t: 333, u: 611, w: 778, z: 500,
};
/** Size of a word on the rail, and of the one under a thing. */
export const LETTERS = 26;
export const SAID = 18;
export function textWidth(text: string, size: number): number {
  let width = 0;
  for (let i = 0; i < text.length; i++) width += WIDTHS[text[i]] ?? 556;
  return (width * size) / 1000;
}

const END = 14;
/** The pieces of a word side by side: no gap, only their joints. */
export function railRects(pieces: readonly string[]): Rect[] {
  const widths = pieces.map((piece, i) => textWidth(piece, LETTERS) + 2 + (i === 0 ? END : 0) + (i === pieces.length - 1 ? END : 0));
  let x = VIEW.width / 2 - widths.reduce((sum, width) => sum + width, 0) / 2;
  return widths.map((width) => {
    const rect = { x, y: RAIL.y + 3, width, height: 44 };
    x += width;
    return rect;
  });
}

/**
 * The thought, over the head of the snail that waits: under the message of the page, which lies over the first 52 units on a phone held
 * sideways, where 72 units are 44 px.
 */
export const THOUGHT = { x: 125, bottom: 155, margin: 5, alone: 84, over: 72, line: 21 };
export function thoughtRect(written: string | null): Rect {
  const { x, bottom, margin, alone, over, line } = THOUGHT;
  const width = Math.max(alone, written === null ? 0 : textWidth(written, SAID) + 6) + 2 * margin;
  const height = (written === null ? alone : over + line) + 2 * margin;
  return { x: x - width / 2, y: bottom - height, width, height };
}

const inside = ({ x, y, width, height }: Rect, px: number, py: number, margin = 0) =>
  px >= x - margin && px < x + width + margin && py >= y - margin && py < y + height + margin;

/** `word`: the pieces on the rail. A touch beside the word goes to its nearest end. */
export function targetAt(x: number, y: number, count: number, word: readonly string[]): Target | null {
  for (const kind of ['clear', 'go'] as const) if (inside(BUTTONS[kind], x, y, 4)) return { kind };
  for (let index = 0; index < count; index++) if (inside(trayRect(index, count), x, y, GAP / 2)) return { kind: 'piece', index };
  if (!inside(RAIL, x, y) || word.length === 0) return null;
  // A narrow piece in the middle, as an "r", still has 44 units.
  const rects = railRects(word);
  if (rects.length === 3 && Math.abs(x - (rects[1].x + rects[1].width / 2)) <= Math.max(22, rects[1].width / 2)) return { kind: 'slot', index: 1 };
  const index = rects.findIndex((rect) => x < rect.x + rect.width);
  return { kind: 'slot', index: index < 0 ? rects.length - 1 : index };
}

/** The keyboard goes from one place to another by rows. */
export function rowsOf(count: number): Target[][] {
  const columns = columnsOf(count);
  const pieces = Array.from({ length: count }, (_, index): Target => ({ kind: 'piece', index }));
  return [pieces.slice(0, columns), pieces.slice(columns), [{ kind: 'clear' }, { kind: 'go' }]];
}
export const same = (a: Target | null, b: Target | null): boolean =>
  a === b || (a !== null && b !== null && a.kind === b.kind && ('index' in a ? a.index : -1) === ('index' in b ? b.index : -1));
export const rectOf = (target: Target, count: number): Rect =>
  target.kind === 'piece' ? trayRect(target.index, count) : target.kind === 'slot' ? RAIL : BUTTONS[target.kind];

// From the landscape, in metres, to the screen. The flat view and the labels use it; the camera is set to agree with it. -----------
export const METRE = 44;
export const GROUND = 205;
export const PITCH = 36;
const UP = METRE * Math.cos((PITCH * Math.PI) / 180);
const DEEP = METRE * Math.sin((PITCH * Math.PI) / 180);
export const screenX = (x: number): number => VIEW.width / 2 + x * METRE;
export const screenY = (z: number, lift: number): number => GROUND + z * DEEP - lift * UP;
