/**
 * Where everything is, in units of the view: the friends at the far side with their trays, the food on the counter, then what the game says,
 * the knives and the buttons. On a screen held flat, the friends and the food have all the height in the middle; what is said is at their left, what
 * is touched at their right. Both views use it, so the same finger touches the same thing.
 */
import type { GameShape, Rect } from '../../core/contract';
import { type Fraction, HIGHEST, KNIVES, type Page, roomOf } from './rules';

export const VIEW = { width: 336, height: 494 };
/** Of the box on a screen held flat. */
export const WIDE = { height: 400 };

export type Target =
  | { readonly kind: 'guest' | 'row' | 'knife' | 'number'; readonly index: number }
  | { readonly kind: 'all' | 'serve' | 'undo' | 'top' | 'bottom' | 'check' };
const indexOf = (target: Target | null): number => (target && 'index' in target ? target.index : 0);
export const same = (a: Target | null, b: Target | null): boolean => a?.kind === b?.kind && indexOf(a) === indexOf(b);

/** Where a length lies: its left end, the middle of its depth, how many units one whole takes, and its depth. */
export interface Lane { readonly x: number; readonly y: number; readonly whole: number; readonly deep: number }

export interface Places {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  /** The friends and the food against those of the upright box, how far apart they are from top to bottom, and where the corner of their part is. */
  readonly scale: number;
  readonly spread: number;
  readonly left: number;
  readonly top: number;
  /** For what is said while the food is shared, and while the share is written. */
  readonly paper: Rect;
  readonly side: Rect;
  /** Height of the letters on the paper, at the most and at the least, then of a name on the counter. */
  readonly letters: readonly [most: number, least: number];
  readonly small: number;
  readonly check: Rect;
  readonly buttons: Readonly<Record<'undo' | 'all' | 'serve', Rect>>;
  readonly star: { readonly x: number; readonly y: number };
  knife(count: number, index: number): Rect;
  number(index: number): Rect;
}

/** Of the upright box: what is above the paper. */
const PART = { width: 336, height: 312 };
const UPRIGHT: Places = {
  ...VIEW, wide: false, scale: 1, spread: 1, left: 0, top: 0,
  paper: { x: 8, y: 314, width: 320, height: 53 }, side: { x: 8, y: 286, width: 226, height: 82 }, letters: [15, 12], small: 12,
  check: { x: 240, y: 294, width: 90, height: 50 },
  buttons: { undo: { x: 8, y: 436, width: 92, height: 50 }, all: { x: 106, y: 436, width: 124, height: 50 }, serve: { x: 236, y: 436, width: 92, height: 50 } },
  star: { x: 168, y: 424 },
  knife(count, index) {
    const width = Math.min(74, (320 + 6) / count - 6);
    return { x: 168 + (index - count / 2) * (width + 6) + 3, y: 372, width, height: 54 };
  },
  number: (index) => ({ x: 8 + (index % 6) * 54, y: 374 + Math.floor(index / 6) * 58, width: 50, height: 52 }),
};

/** `CLOSE`: between the numbers, which are many. */
const [EDGE, GAP, CLOSE] = [6, 6, 4];
/** Of what lies over the box at the left, the pause and the capsule. The rest is the message, which the game writes itself. */
const CAPSULE = 2 / 3;
function wide({ width, height, over }: GameShape): Places {
  // On a phone on its side a finger and a letter take more units, and there is more room at both sides.
  const low = over.left > 0.35 * height || width > 2.1 * height;
  const least = low ? 191 : 104;
  const middle = Math.min(430, width - 2 * (least + EDGE + 8));
  const column = Math.min(low ? 230 : 180, (width - middle) / 2 - EDGE - 8);
  const scale = middle / PART.width;
  const spread = Math.min((height - 4) / PART.height, scale * (low ? 1.44 : 1.36));
  const [x, key] = [width - EDGE - column, low ? 61 : 46];
  const cell = (columns: number, rowsBelow: number, at: number, tall = key, gap = GAP): Rect => {
    const one = (column - (columns - 1) * GAP) / columns;
    return { x: x + at * (one + GAP), y: height - gap - tall - rowsBelow * (tall + gap), width: one, height: tall };
  };
  // The numbers, three in a row, and the button under them: as high as the room under the help.
  const [across, down] = [3, HIGHEST / 3];
  const pad = Math.min(key, (height - over.right - 1) / (down + 1) - CLOSE);
  const above = low ? 2 : 3;
  const words: Rect = { x: EDGE, y: over.left * CAPSULE + EDGE, width: column, height: low ? 150 : 128 };
  return {
    width, height, wide: true, scale, spread, left: (width - middle) / 2, top: (height - PART.height * spread) / 2,
    paper: words, side: words, letters: low ? [18, 16.5] : [14, 9], small: low ? 16.5 : 12,
    check: cell(1, 0, 0, pad, CLOSE),
    buttons: low ? { all: cell(1, 1, 0), undo: cell(2, 0, 0), serve: cell(2, 0, 1) } : { all: cell(1, 2, 0), serve: cell(1, 1, 0), undo: cell(1, 0, 0) },
    star: { x: x + column / 2, y: height * 0.6 },
    knife(count, index) {
      const columns = count === 3 || (low && count > 4) ? 3 : 2;
      const rows = Math.ceil(count / columns);
      return cell(columns, above + rows - 1 - Math.floor(index / columns), index % columns);
    },
    number: (index) => cell(across, down - Math.floor(index / across), index % across, pad, CLOSE),
  };
}
export const placesOf = (shape?: GameShape): Places => (shape?.wide ? wide(shape) : UPRIGHT);

const laneIn = ({ scale, spread, left, top }: Places, { x, y, whole, deep }: Lane): Lane => ({ x: left + x * scale, y: top + y * spread, whole: whole * scale, deep: deep * scale });
const rectIn = ({ scale, spread, left, top }: Places, { x, y, width, height }: Rect): Rect => ({ x: left + x * scale, y: top + y * spread, width: width * scale, height: height * spread });
/** Around the friends and the food, x and y in turn. */
export function outlineOf(at: Places): number[] {
  const { x, y, width, height } = rectIn(at, { x: 0, y: 0, ...PART });
  return [x, y, x + width, y, x + width, y + height, x, y + height];
}

const TOP = 3;
const GUESTS = 172;
/** Four friends stand on one line, more of them on two. */
const columnsOf = (count: number) => (count > 4 ? Math.ceil(count / 2) : count);
function standing(count: number, index: number): Rect {
  const columns = columnsOf(count);
  const back = index < columns;
  const inRow = back ? columns : count - columns;
  const height = count > 4 ? GUESTS / 2 : GUESTS;
  // The first line of an odd number has one more: both lines are centred.
  const width = 328 / columns;
  return { x: 168 + ((back ? index : index - columns) - inRow / 2) * width + 2, y: TOP + (back ? 0 : height), width: width - 4, height: height - 3 };
}
export const guestRect = (at: Places, count: number, index: number): Rect => rectIn(at, standing(count, index));
/** The tray of a friend: as long as the wholes that it holds. */
export function plateLane(at: Places, page: Page, index: number): Lane {
  const { length } = page.guests;
  const { x, y, width, height } = standing(length, index);
  const wholes = roomOf(page);
  const whole = Math.min(118, (width - 12) / wholes);
  const deep = length > 4 ? 19 : 26;
  return laneIn(at, { x: x + (width - whole * wholes) / 2, y: y + height - deep / 2 - 7, whole, deep });
}
/** Where a friend stands, right behind its tray, and how many units one of its metres takes: its head is a little less wide than that. */
export function guestFoot(at: Places, count: number, index: number): { x: number; y: number; size: number } {
  const { x, width, y, height } = guestRect(at, count, index);
  const [tray, behind] = count > 4 ? [16.5, 9.5] : [20, 18];
  return { x: x + width / 2, y: y + height - tray * at.spread - behind * at.scale, size: at.scale * (at.wide ? 0.86 : 1) * (count > 4 ? 42 : count === 4 ? 74 : count === 3 ? 90 : 100) };
}

const FOOD = { y: 178, height: 134 };
function lying({ goods: { length } }: Page, index: number): Rect {
  // Three rows take all that is free, for a finger on a small phone held flat.
  if (length === 3) return { x: 4, y: 172 + index * 47, width: 328, height: 47 };
  const height = length === 1 ? 92 : FOOD.height / length;
  return { x: 4, y: FOOD.y + (FOOD.height - height * length) / 2 + index * height, width: 328, height };
}
export const rowRect = (at: Places, page: Page, index: number): Rect => rectIn(at, lying(page, index));
export function rowLane(at: Places, page: Page, index: number): Lane {
  const { y, height } = lying(page, index);
  const { length } = page.goods;
  const whole = [0, 286, 270, 252][length];
  return laneIn(at, { x: 168 - whole / 2, y: y + height / 2, whole, deep: [0, 58, 44, 31][length] });
}

/** The share of one friend, near the player, and the length of what was written. */
export const shareLane = (at: Places, page: Page, second = false): Lane =>
  laneIn(at, { x: 18, y: second ? 262 : 210, whole: roomOf(page) > 1 ? 104 : 206, deep: second ? 24 : 42 });
/** The share where nothing is written: alone, in the middle. */
export function toldLane(at: Places, page: Page): Lane {
  const wholes = roomOf(page);
  const whole = wholes > 1 ? 140 : 240;
  return laneIn(at, { x: 168 - (whole * wholes) / 2, y: 236, whole, deep: 46 });
}
/** Two friends whose shares are not the same, side by side. */
export const versusLane = (at: Places, page: Page, second: boolean): Lane => laneIn(at, { x: 74, y: second ? 279 : 211, whole: 238 / roomOf(page), deep: 40 });
/** Where they stand, beside it. */
export const besideOf = (at: Places): number => at.left + 36 * at.scale;
/** Longer than this, what was written goes on beyond the lane. */
export const LONGEST = 1.05;
export const laneEnd = (at: Places): number => at.left + 230 * at.scale;
export const slotRect = (at: Places, kind: 'top' | 'bottom'): Rect => rectIn(at, { x: 246, y: kind === 'top' ? 179 : 233, width: 78, height: 48 });

export function rectOf(at: Places, target: Target, page: Page): Rect {
  switch (target.kind) {
    case 'guest': return guestRect(at, page.guests.length, target.index);
    case 'row': return rowRect(at, page, target.index);
    case 'knife': return at.knife(KNIVES[page.level].length, target.index);
    case 'number': return at.number(target.index);
    case 'check': return at.check;
    case 'top': case 'bottom': return slotRect(at, target.kind);
    default: return at.buttons[target.kind];
  }
}
const listOf = (kind: 'guest' | 'row' | 'knife' | 'number', length: number): Target[] => Array.from({ length }, (_, index) => ({ kind, index }));
/** All that can be touched: while the food is shared, or while the share is written. */
export const targetsOf = (page: Page, writes: boolean): Target[] => (writes
  ? [{ kind: 'top' }, { kind: 'bottom' }, { kind: 'check' }, ...listOf('number', HIGHEST)]
  : [...listOf('guest', page.guests.length), ...listOf('row', page.goods.length), ...listOf('knife', KNIVES[page.level].length), { kind: 'undo' }, { kind: 'all' }, { kind: 'serve' }]);
export const within = (x: number, y: number, at: Rect): boolean => x >= at.x && x < at.x + at.width && y >= at.y && y < at.y + at.height;
export const targetAt = (at: Places, page: Page, writes: boolean, x: number, y: number): Target | null => targetsOf(page, writes).find((target) => within(x, y, rectOf(at, target, page))) ?? null;

/** The length of a fraction on a lane, cut where the lane ends. */
export const drawnLength = (page: Page, { top, bottom }: Fraction): number => Math.min(top / bottom, roomOf(page) > 1 ? 2.05 : LONGEST);
