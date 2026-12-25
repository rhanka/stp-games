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

export type Target = { readonly kind: 'piece' | 'slot'; readonly index: number } | { readonly kind: 'clear' } | { readonly kind: 'go' } | { readonly kind: 'hint' } | { readonly kind: 'thought' };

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

const BOX = { width: 94, gap: 5, height: 44 };
const row = (count: number): readonly Rect[] => Array.from({ length: count }, (_, i) =>
  ({ x: VIEW.width / 2 - (count * (BOX.width + BOX.gap) - BOX.gap) / 2 + i * (BOX.width + BOX.gap), y: RAIL.y + 3, width: BOX.width, height: BOX.height }));
const ROWS = [row(0), row(1), row(2), row(3)];
/** The boxes on the rail, all alike: only their number helps. The same list at each call. */
export const boxRects = (count: number): readonly Rect[] => ROWS[count];
/** Edge of a box that stays around its piece. */
export const FRAME = 3;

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

/**
 * The bubble while it is closed: the button of the hint. It is not in the row of the other buttons, which is 28 px high on a phone of 740 x 360
 * held sideways: 80 units are 44 px there.
 */
export const HINT: Rect = { x: THOUGHT.x - 42, y: THOUGHT.bottom - 80, width: 84, height: 80 };

/** The arrow that says that a touch brings another thought: beside the bubble, on the side of the bush, over nothing. */
export const AGAIN = 13;
export const againRect = ({ x, y, height }: Rect): Rect => ({ x: x - 2 * AGAIN - 1, y: y + height - 34, width: 2 * AGAIN, height: 2 * AGAIN });

const inside = ({ x, y, width, height }: Rect, px: number, py: number, margin = 0) =>
  px >= x - margin && px < x + width + margin && py >= y - margin && py < y + height + margin;

/** `count`: pieces of the tray; `laid`: those that are in the `boxes`; `bubble`: where the thought is, or `HINT` while it is closed. An empty box does nothing. */
export function targetAt(x: number, y: number, count: number, laid: number, boxes: number, bubble: Rect | null): Target | null {
  for (const kind of ['clear', 'go'] as const) if (inside(BUTTONS[kind], x, y, 4)) return { kind };
  for (let index = 0; index < count; index++) if (inside(trayRect(index, count), x, y, GAP / 2)) return { kind: 'piece', index };
  if (bubble === HINT) {
    if (inside(HINT, x, y, 4)) return { kind: 'hint' };
  } else if (bubble && (inside(bubble, x, y, 4) || inside(againRect(bubble), x, y, 4))) return { kind: 'thought' };
  if (!inside(RAIL, x, y)) return null;
  const index = boxRects(boxes).findIndex((rect) => x >= rect.x - BOX.gap / 2 && x < rect.x + rect.width + BOX.gap / 2);
  return index >= 0 && index < laid ? { kind: 'slot', index } : null;
}

/** The keyboard goes from one place to another by rows, from the bubble to the buttons. */
export function rowsOf(count: number, open: boolean): Target[][] {
  const columns = columnsOf(count);
  const pieces = Array.from({ length: count }, (_, index): Target => ({ kind: 'piece', index }));
  return [[{ kind: open ? 'thought' : 'hint' }], pieces.slice(0, columns), pieces.slice(columns), [{ kind: 'clear' }, { kind: 'go' }]];
}
export const same = (a: Target | null, b: Target | null): boolean =>
  a === b || (a !== null && b !== null && a.kind === b.kind && ('index' in a ? a.index : -1) === ('index' in b ? b.index : -1));

// From the landscape, in metres, to the screen. The flat view and the labels use it; the camera is set to agree with it. -----------
export const METRE = 44;
export const GROUND = 205;
export const PITCH = 36;
const UP = METRE * Math.cos((PITCH * Math.PI) / 180);
const DEEP = METRE * Math.sin((PITCH * Math.PI) / 180);
export const screenX = (x: number): number => VIEW.width / 2 + x * METRE;
export const screenY = (z: number, lift: number): number => GROUND + z * DEEP - lift * UP;
