/** Where everything lies, in logical units: a phone held upright, then a screen held flat, where the board takes all the height and the buttons stand under the thumbs. */
import type { GameShape } from '../core/contract';

export const VIEW = { width: 360, height: 528 } as const;
export const WIDE = { height: 540 } as const;

export interface Box { x: number; y: number; width: number; height: number }
export type ButtonId = 'map' | 'again' | 'undo' | 'hint';
/** From the left on a phone. The last one is the nearest to the right thumb. */
export const BUTTONS: readonly ButtonId[] = ['map', 'again', 'undo', 'hint'];

export interface Layout {
  readonly wide: boolean;
  /** A phone held flat: few units make 44 px, and the pieces of the page take a large part of the height. */
  readonly low: boolean;
  /** Height of a letter on a button, and the least one anywhere. */
  readonly size: number;
  readonly width: number;
  readonly height: number;
  /** For the tray of the board, in both views. */
  readonly board: Box;
  /** The number of the level, its moves and its stars. */
  readonly head: Box;
  readonly buttons: Readonly<Record<ButtonId, Box>>;
  /** Of the paper at the end of a level: a card in the middle. */
  readonly card: Box;
}

const [KEY, GAP] = [54, 6];
/** Of the row under an upright board: each button has the room of its word, and the undo that of its arrow too. */
const SHARES: Readonly<Record<ButtonId, number>> = { map: 0.18, again: 0.25, undo: 0.32, hint: 0.25 };
/** Of the buttons at each side of a flat screen, with their margin. */
const SIDE = 118;
/** 44 px and 12 px on a phone of 568 x 320. In a lesson the bar is above the stage, which is then lower still. */
const LOW = { round: { key: 82, size: 22, side: 148 }, lesson: { key: 102, size: 28, side: 182 } } as const;
/** How far the capsule of the page can go from the left on such a phone: theme/round.css. */
const capsuleOf = (width: number) => width / 2 - 148;
const cardIn = (width: number, height: number, wide: number, key: number): Box => ({ x: (width - wide) / 2, y: (height - 142 - key) / 2, width: wide, height: 142 + key });

export function layoutOf({ width, height, wide, over }: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  const card = cardIn(width, height, 300, KEY);
  if (!wide) {
    const room = width - 8 - 3 * GAP;
    let x = 4;
    const next = (id: ButtonId): Box => {
      const box = { x, y, width: room * SHARES[id], height: KEY };
      x += box.width + GAP;
      return box;
    };
    const y = height - KEY - 2;
    return {
      wide, low: false, size: 16, width, height, card,
      head: { x: width / 2 - 108, y: 2, width: 216, height: 40 },
      board: { x: 4, y: 46, width: width - 8, height: y - 8 - 46 },
      buttons: Object.fromEntries(BUTTONS.map((id) => [id, next(id)])) as Record<ButtonId, Box>,
    };
  }
  const low = over.left > 0 ? over.left > 0.35 * height : width > 2.1 * height;
  if (low) {
    const { key, size, side } = over.left > 0 ? LOW.round : LOW.lesson;
    const across = side - 14;
    const at = (x: number, row: number): Box => ({ x, y: height - 8 - (row + 1) * key - row * 8, width: across, height: key });
    const [near, far] = [8, width - across - 8];
    // The board leaves the capsule at its left as long as a square one keeps all the height. In a lesson nothing lies over the box.
    const left = over.left > 0 ? Math.max(side, Math.min(capsuleOf(width), width - side - height)) : side;
    return {
      wide, low, size, width, height,
      card: cardIn(width, height, 400, key),
      head: { x: far, y: Math.min(over.right + 8, at(far, 1).y - 8 - 100), width: across, height: 100 },
      board: { x: left, y: 4, width: width - side - left, height: height - 8 },
      buttons: { map: at(near, 0), again: at(near, 1), undo: at(far, 0), hint: at(far, 1) },
    };
  }
  const key = SIDE - 14;
  const at = (x: number, row: number): Box => ({ x, y: height - 8 - (row + 1) * 62 - row * 8, width: key, height: 62 });
  return {
    wide, low, size: 18, width, height, card,
    head: { x: 8, y: Math.min(over.left + 8, height - 250), width: SIDE - 8, height: 62 },
    board: { x: SIDE, y: 4, width: width - 2 * SIDE, height: height - 8 },
    buttons: { map: at(8, 0), again: at(8, 1), undo: at(width - key - 8, 0), hint: at(width - key - 8, 1) },
  };
}

export const upright = layoutOf({ ...VIEW, wide: false, over: { left: 0, right: 0 } });

/** How the tiles of a board are laid flat in a box: the side of one, and the corner of the first one. `rim`: the edge around them, in tiles. */
export function gridIn(box: Box, columns: number, rows: number, rim: number): { size: number; x: number; y: number } {
  const size = Math.min(box.width / (columns + 2 * rim), box.height / (rows + 2 * rim));
  return { size, x: box.x + (box.width - columns * size) / 2, y: box.y + (box.height - rows * size) / 2 };
}
export type Grid = ReturnType<typeof gridIn>;

export const inside = ({ x, y, width, height }: Box, px: number, py: number, more = 0): boolean => px >= x - more && px <= x + width + more && py >= y - more && py <= y + height + more;

/** The middle and the size of a place that nothing covers beside the board. */
export interface Room { readonly x: number; readonly y: number; readonly size: number }
/** On a flat screen, the largest room at each side of the tray, for the place in 2D. Null upright: it is then above and below the box. */
export function roomsOf({ wide, low, width, height, head, buttons }: Layout, tray: Box): readonly Room[] | null {
  if (!wide) return null;
  const rooms: Room[] = [];
  const right = tray.x + tray.width;
  // Between the buttons and the tray, under the message, or else over the buttons.
  const [left, end] = [buttons.map.x + buttons.map.width, buttons.undo.x];
  const add = (from: number, to: number, top: number, foot: number) => {
    const size = Math.min(to - from, foot - top, 170) - 16;
    if (size > 60) rooms.push({ x: (from + to) / 2, y: (top + foot) / 2, size });
  };
  if (tray.x - left > 90) add(left, tray.x, height * 0.6, height);
  else if (!low) add(0, tray.x, head.y + head.height, buttons.again.y);
  if (end - right > 90) add(right, end, height * 0.6, height);
  else if (!low) add(right, width, head.y, buttons.hint.y);
  return rooms;
}

/** The two buttons at the foot of the card. */
export function cardBoxes({ card: { x, y, width, height } }: Pick<Layout, 'card'>): Record<'retry' | 'next', Box> {
  const key = height - 142;
  const [retry, next] = [width * 0.39, width * 0.44];
  return { retry: { x: x + 14, y: y + height - key - 12, width: retry, height: key }, next: { x: x + width - 14 - next, y: y + height - key - 12, width: next, height: key } };
}

/** The map: three rows of five levels, a chapter at a time. */
export const PER_CHAPTER = 15;
export function mapOf({ width, height, wide, low, buttons }: Pick<Layout, 'width' | 'height' | 'wide' | 'low' | 'buttons'>) {
  const across = Math.min(width - 16, 520);
  const key = low ? buttons.map.height : KEY;
  // On a phone held flat, beside the capsule; 80 at the right for the help.
  const left = Math.max((width - across) / 2, low ? Math.min(capsuleOf(width), width - across - 80) : 0);
  const top = low ? 84 : wide ? 104 : 96;
  const foot = height - key - 8;
  const [middle, end] = [left + across / 2, Math.max(62, key)];
  const [w, h] = [(across - 4 * 8) / 5, Math.min(96, (foot - top - 60 - 2 * 10) / 3)];
  return {
    title: { x: middle, y: top - 44 },
    levels: Array.from({ length: PER_CHAPTER }, (_, i): Box => ({ x: left + (i % 5) * (w + 8), y: top + Math.floor(i / 5) * (h + 10), width: w, height: h })),
    rewards: { x: left, y: top + 3 * (h + 10) + 2, width: across, height: 44 },
    before: { x: left, y: foot, width: end, height: key } as Box,
    back: { x: middle - 70, y: foot, width: 140, height: key } as Box,
    after: { x: left + across - end, y: foot, width: end, height: key } as Box,
  };
}
