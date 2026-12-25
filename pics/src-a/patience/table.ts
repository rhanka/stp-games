/**
 * Where everything lies, in the logical units of the 2D view. A game gives the place of each pile; the 3D view stretches the same plan, so that
 * a game writes it once.
 */
import type { GameShape, Rect } from '../core/contract';
import type { Card } from './cards';
import type { Mark } from './figures';
import type { State } from './rules';

/** At 360 x 640 one unit is 336 / 360 CSS px: 13 units are the smallest text, 48 the smallest button. */
export const VIEW = { width: 360, height: 486 };
export const CARD = { width: 48, height: 66 };
/** No card goes further down. */
export const BOTTOM = 431;
/** From one column to the next, and the left edge of the first of seven: the widest table there is. */
export const PITCH = 51;
export const LEFT = 3;
export const TOP = 5;
/** Reach around a card, 22 CSS px at 360 x 640. */
export const AIM = 24;
/** What is seen of a card in a column, at most. */
const OPEN = 30;

export interface Place {
  /** What the tutorial calls it (`to-cell`), and the text of a card that goes there while it is empty. */
  readonly name: string;
  readonly x: number;
  readonly y: number;
  /**
   * The cards go down the table, one over another. Otherwise they lie in a pile, and the last one hides the others. A function: whether `card` follows `under`
   * in a run, for columns that may get long.
   */
  readonly column?: true | ((card: Card, under: Card) => boolean);
  /** Nothing is drawn there once it is empty. */
  readonly bare?: true;
  /** Cards that leave the round go there: a tap sends them at once, and nobody takes them back. */
  readonly exit?: true;
  /** The cards of a family are home: they stay, and lie as one, so that the next pile may cover a part of them. */
  readonly home?: true;
  /** Says what the place is for, while it is empty: drawn around `cx`, `cy` on both tables, some 26 units large. */
  readonly mark?: Mark;
  /** The piles whose cards lie on this one. */
  readonly under?: readonly number[];
  /** How many cards lean one on the other up to this one, for a pile that covers others, and how far they are from each other. */
  readonly lean?: { readonly level: number; readonly step: number };
  /** Of the stand under it, in metres of the 3D view. */
  readonly rise?: number;
  /** Of a column, where its cards end while they can: a button of the page is under it. */
  readonly foot?: number;
  /** Where cards may be let go for it, when this is larger than the place. */
  readonly zone?: Rect;
}

export type ButtonId = 'undo' | 'middle' | 'hint';
export const BUTTON = { width: 114, height: 48, y: 435 };
export const BUTTONS: readonly ButtonId[] = ['undo', 'middle', 'hint'];

/** The table in the box of the moment, for the 2D view, and the buttons of both views. */
export interface Plan {
  readonly width: number;
  readonly places: readonly Place[];
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
  /** The columns go apart from the middle, by this much: where a screen held flat leaves room for it, and on a small phone for a finger. */
  readonly middle: number;
  readonly stretch: number;
  /** On a small phone held flat, where the button of the view begins: its upper left corner. */
  readonly corner: { readonly x: number; readonly y: number } | null;
  /** The button in the middle takes the place of the hint, which has nothing to say then: beside a table there is room for two. */
  readonly swaps: boolean;
}
/** The box on a screen held flat: as high as the table, with a message no wider than the name of the game, beside the first column. docs/WIDE_SCREENS.md */
export const WIDE = { height: 436, paper: 162 };
const TABLE = 7 * PITCH;
/** What each button takes beside the table. */
const ASIDE = 122;

/** CSS pixels: the smallest phone is 320 wide, and no card touches its edges. */
const NARROWEST = 312;

/** CSS pixels at the sides of a wide stage: under the name of the game at the left, under the round buttons at the right, and under the one that changes the view, `low` over the foot of them all. */
const PAGE = { left: 174, right: 72, view: 108, low: 64 } as const;

type Shape = Pick<GameShape, 'width' | 'height' | 'wide'> & Partial<Pick<GameShape, 'over'>>;
/** `pixels`: CSS pixels of a unit on this screen. The buttons keep 44 of them, and so does each column: on a phone of 320 px, the outer ones go into the margin of the page. */
export function planOf(places: readonly Place[], { width, height, wide, over }: Shape, pixels = 1): Plan {
  const tall = Math.max(BUTTON.height, 44 / pixels);
  const least = 44 / pixels / PITCH;
  const stretch = Math.max(1, wide ? Math.min(Math.max(1.25, least), (width - 2 * ASIDE) / TABLE, Math.max(least, (width - (PAGE.left + PAGE.view) / pixels) / TABLE)) : Math.min((NARROWEST / pixels - CARD.width) / (6 * PITCH), least));
  // On a small phone held flat the table makes room for the name of the game, that would hide cards of the first column. A column can stop
  // above the button of the view; without columns, all the cards stay at the left of it, unless those at the right lie over it.
  const beside = (width - TABLE * stretch) / 2;
  const middle = width / 2 + (wide && over?.left ? Math.max(0, Math.min(PAGE.left / pixels - beside, beside - (places.every(({ column, x, y }) => column || x < 250 || y + CARD.height < (over.right ?? 0) - PAGE.low / pixels) ? PAGE.right : PAGE.view) / pixels)) : 0);
  const x = (left: number) => middle + (left - VIEW.width / 2) * stretch;
  const corner = wide && over?.left && over.right ? { x: width - PAGE.view / pixels, y: over.right - PAGE.low / pixels } : null;
  const apart = stretch === 1 && middle === VIEW.width / 2 ? places : places.map((place) => ({ ...place, x: x(place.x + CARD.width / 2) - CARD.width / 2, zone: place.zone && { ...place.zone, x: x(place.zone.x), width: place.zone.width * stretch } }));
  if (!wide) {
    const box = (i: number) => ({ x: LEFT + i * (BUTTON.width + 6), y: Math.min(BUTTON.y, height - tall), width: BUTTON.width, height: tall });
    return { width, places: apart, buttons: { undo: box(0), middle: box(1), hint: box(2) }, middle, stretch, corner, swaps: false };
  }
  const y = height - 5 - tall;
  // On a small phone the buttons of the view take all the height at the right: ours are then one over the other, at the left.
  const left = y < (over?.right ?? 0) - 8 / pixels;
  const size = { width: Math.min((BUTTON.width * tall) / BUTTON.height, beside + (left ? 0 : width / 2 - middle) - 10), height: tall };
  const hint = left ? { x: 5, y: y - tall - 8, ...size } : { x: width - 5 - size.width, y, ...size };
  return {
    width, places: apart.map((place) => (corner && place.column && place.x + CARD.width > corner.x ? { ...place, foot: corner.y } : place)), middle, stretch, corner, swaps: true, buttons: { undo: { x: 5, y, ...size }, middle: hint, hint },
  };
}

/** 0 inside the box. */
const distance = ({ x: left, y: top, width, height }: Rect, x: number, y: number) =>
  Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));

/** The button under a position. The one in the middle is not always there. */
export const buttonAt = ({ buttons }: Plan, x: number, y: number, middle: boolean): ButtonId | null =>
  BUTTONS.find((id) => (id !== 'middle' || middle) && distance(buttons[id], x, y) === 0) ?? null;

/** What a covered card shows at the least, so that its rank and its suit have 12 CSS px on every phone: seen from above, then by a seated player. */
export const SEEN = { flat: 18, solid: 24 } as const;
/**
 * What is seen of each card of a pile, under the next one. A long column is pressed together; past `least`, only the cards inside a run give way, for the
 * first and the last one tell them.
 */
export function stepsIn(place: Place, pile: readonly Card[], least: number = SEEN.flat): number[] {
  if (!place.column) return pile.map(() => 0);
  const { length } = pile;
  const { foot = BOTTOM } = place;
  const room = foot - place.y - CARD.height;
  const even = Math.min(OPEN, room / Math.max(1, length - 1));
  const runs = place.column === true ? null : place.column;
  const inside = pile.map((card, i) => runs !== null && i > 0 && i < length - 1 && runs(card, pile[i - 1]) && runs(pile[i + 1], card));
  const many = inside.filter(Boolean).length;
  const tight = (room - (length - 1 - many) * least) / many;
  const open = even >= least;
  if (!open && (!many || tight < 4)) return foot === BOTTOM ? pile.map(() => even) : stepsIn({ ...place, foot: BOTTOM }, pile, least);
  return inside.map((isInside) => (open ? even : isInside ? tight : least));
}
/** Top edge of a card. */
export const cardY = (place: Place, pile: readonly Card[], index: number, least?: number) =>
  place.y + stepsIn(place, pile, least).slice(0, Math.max(0, index)).reduce((sum, step) => sum + step, 0);

/** Which part of a table is meant: a pile, and the card that is seen there; -1 when the pile is empty. */
export interface Spot { readonly pile: number; readonly index: number }

const areaOf = (place: Place): Rect => (place.column
  ? { x: place.x - 1.5, y: place.y - 6, width: PITCH, height: BOTTOM - place.y + 6 }
  : { x: place.x - (place.home ? 0 : 1.5), y: place.y - 1.5, width: place.home ? CARD.width : PITCH, height: CARD.height + 3 });

/** A card that is home lies over the empty place beside it: what is seen there is the card. */
const isUnder = (places: readonly Place[], { piles }: State, pile: number, x: number, y: number) =>
  places[pile].home && piles[pile].length === 0 && places[pile - 1]?.home && piles[pile - 1].length > 0 && distance(areaOf(places[pile - 1]), x, y) === 0;
const isThere = (places: readonly Place[], { piles }: State, pile: number) => piles[pile].length > 0 || !places[pile].bare;

/** The pile under a point, the last one first since it lies on the others; else the nearest one within reach. */
export function spotAt(places: readonly Place[], state: State, x: number, y: number): Spot | null {
  let pile = -1;
  let nearest = AIM;
  for (let i = places.length - 1; i >= 0; i--) {
    if (!isThere(places, state, i) || isUnder(places, state, i, x, y)) continue;
    const away = distance(areaOf(places[i]), x, y);
    if (away >= nearest) continue;
    pile = i;
    nearest = away;
    if (away === 0) break;
  }
  if (pile < 0) return null;
  const cards = state.piles[pile];
  const { length } = cards;
  if (!places[pile].column) return { pile, index: length - 1 };
  // Far under the last card, a column does not answer: the cloth turns the table there.
  if (y > cardY(places[pile], cards, length - 1) + CARD.height + AIM) return null;
  return { pile, index: length === 0 ? -1 : Math.max(0, cards.findLastIndex((_, i) => cardY(places[pile], cards, i) <= y)) };
}

/** The pile, among those that are allowed, nearest to the middle of a card in hand. */
export function aimedAt(places: readonly Place[], from: number, targets: readonly number[], x: number, y: number): number | null {
  if (distance(areaOf(places[from]), x, y) === 0 && !places[from].under) return null;
  let best: number | null = null;
  let nearest = Infinity;
  for (const target of targets) {
    const place = places[target];
    const away = distance(place.zone ?? areaOf(place), x, y);
    if (away > AIM) continue;
    // Between two that are as near, the one whose middle is.
    const score = away * 100 + Math.hypot(place.x + CARD.width / 2 - x, place.column ? 0 : place.y + CARD.height / 2 - y);
    if (score < nearest) [best, nearest] = [target, score];
  }
  return best;
}
