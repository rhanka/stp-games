/**
 * Chacun sa part : four pages. On each one, some food is shared between friends, with nothing left, then the share of each one is written as a
 * fraction of one whole. Any cut that is fair is right, and so is any fraction that is equal. Nothing is lost, and every page is shared in the end.
 * The easy level only shares: nothing is written there. The hard one asks for two writings of the same share on its last pages.
 *
 * The first page is always one whole for two. On half of the pages the food is already begun: half a tart for three. Neither the numbers of the order nor a count of the pieces gives
 * the fraction there, only their size against a whole.
 */
import { randomInt, shuffled } from '../../core/random';

export type Level = 'facile' | 'moyen' | 'difficile';
export const LEVELS: readonly Level[] = ['facile', 'moyen', 'difficile'];
export const FOODS = ['pain', 'tarte', 'chocolat'] as const;
export type Food = (typeof FOODS)[number];
export const GUESTS = ['lapin', 'renard', 'ours', 'chat', 'souris', 'herisson', 'chouette', 'grenouille'] as const;
export type Guest = (typeof GUESTS)[number];

/** One whole, in units: every cut that is allowed gives a whole number of them. */
export const WHOLE = 259_200;
/** The smallest piece that a knife still cuts out. */
export const LEAST = WHOLE / 24;
export const PAGES = 4;
/** Stars that win a round. Every round comes to its end without them too. */
export const WINNING = 3;
/** The largest number that can be written. */
export const HIGHEST = 12;

export interface Fraction { readonly top: number; readonly bottom: number }
const units = (top: number, bottom = 1): number => (WHOLE * top) / bottom;
const divisor = (a: number, b: number): number => (b === 0 ? a : divisor(b, a % b));
/** The smallest numbers that say this length. */
export const fractionOf = (length: number): Fraction => {
  const by = divisor(length, WHOLE);
  return { top: length / by, bottom: WHOLE / by };
};
export const lengthOf = ({ top, bottom }: Fraction): number => units(top, bottom);

export interface Page {
  readonly level: Level;
  readonly food: Food;
  /** Length of each good. What is under one whole was begun before. */
  readonly goods: readonly number[];
  readonly guests: readonly Guest[];
  /** How many times the share is written: 0, 1, or 2 with other numbers. */
  readonly writings: 0 | 1 | 2;
}

/** How many parts each knife makes. One that is of no use here is there too: it is chosen, not given. */
export const KNIVES: Readonly<Record<Level, readonly number[]>> = { facile: [2, 3, 4], moyen: [2, 3, 4, 6], difficile: [2, 3, 4, 5, 6, 8] };

export type Order = readonly [goods: readonly number[], friends: number];
const [ONE, HALF, THIRD, QUARTER] = [units(1), units(1, 2), units(1, 3), units(1, 4)];
/** `whole`: the goods are all whole. `begun`: one of them is not, and the count of the pieces does not give the fraction. */
interface Orders { readonly whole: readonly Order[]; readonly begun: readonly Order[] }
/** The first page of every round: two touches share it. */
export const FIRST: Order = [[ONE], 2];
export const ORDERS: Readonly<Record<Level, Orders>> = {
  facile: {
    whole: [[[ONE], 4], [[ONE, ONE], 4], [[ONE, ONE, ONE], 4]],
    begun: [[[HALF], 2], [[ONE, HALF], 2], [[ONE, HALF], 3], [[units(3, 4)], 3]],
  },
  moyen: {
    whole: [[[ONE], 3], [[ONE, ONE], 3], [[ONE, ONE], 6], [[ONE, ONE, ONE], 6], [[ONE, ONE, ONE], 2]],
    begun: [[[HALF], 3], [[THIRD], 2], [[ONE, HALF], 6], [[units(2, 3)], 2], [[ONE, THIRD], 2], [[ONE, ONE, HALF], 3]],
  },
  difficile: {
    whole: [[[ONE], 5], [[ONE, ONE], 5], [[ONE, ONE, ONE], 5], [[ONE], 8], [[ONE, ONE], 8], [[ONE, ONE, ONE], 8]],
    begun: [[[HALF], 4], [[HALF], 5], [[ONE, HALF], 4], [[ONE, ONE, HALF], 4], [[ONE, ONE, HALF], 5], [[units(3, 4)], 2], [[ONE, QUARTER], 2], [[QUARTER], 2]],
  },
};
/** The last pages of the hard level: shares that have two writings with numbers that can be written. */
export const TWICE: Orders = {
  whole: [[[ONE], 3], [[ONE, ONE], 3], [[ONE, ONE, ONE], 4], [[ONE, ONE], 5], [[ONE, ONE, ONE], 5], [[ONE, ONE, ONE], 2]],
  begun: [[[HALF], 2], [[HALF], 3], [[ONE, HALF], 3], [[ONE, HALF], 2], [[ONE, THIRD], 2], [[ONE, ONE, HALF], 3], [[ONE, ONE, HALF], 5]],
};

export function createRound(random: () => number, level: Level): Page[] {
  const pick = ({ whole, begun }: Orders, wholes: number, parts: number) => shuffled(random, [...shuffled(random, whole).slice(0, wholes), ...shuffled(random, begun).slice(0, parts)]);
  // One whole order and two that are begun come after the first page.
  const early = randomInt(random, 2);
  const orders = [FIRST, ...(level === 'difficile' ? [...pick(ORDERS[level], early, 1 - early), ...pick(TWICE, 1 - early, 1 + early)] : pick(ORDERS[level], 1, 2))];
  // A tart to begin with: it is the one that children know best how to cut.
  const foods: readonly Food[] = ['tarte', ...shuffled(random, ['pain', 'chocolat'] as const)];
  return orders.map(([goods, friends], at) => ({ level, goods, food: foods[at % foods.length], guests: shuffled(random, GUESTS).slice(0, friends), writings: writingsOf(level, at) }));
}
export const writingsOf = (level: Level, at: number): Page['writings'] => (level === 'facile' ? 0 : level === 'difficile' && at >= PAGES / 2 ? 2 : 1);

/** A piece keeps its place in the good that it comes from: no other piece has the same one at the same time. */
export interface Piece {
  readonly good: number;
  readonly from: number;
  readonly length: number;
  /** The cuts that made it, from the first one. */
  readonly path: readonly number[];
}
export const samePiece = (a: Piece | null, b: Piece | null): boolean => a?.good === b?.good && a?.from === b?.from && a?.length === b?.length;
export interface Board { readonly table: readonly Piece[]; readonly plates: readonly (readonly Piece[])[] }

export interface State {
  readonly pages: readonly Page[];
  readonly at: number;
  /** `other`: the same share is asked for with other numbers. */
  readonly step: 'share' | 'name' | 'other';
  readonly board: Board;
  /** The boards of this page before this one. */
  readonly past: readonly Board[];
  /** Mistakes of this step, then of the whole page. */
  readonly misses: number;
  readonly pageMisses: number;
  /** What was written last and is not the share: to write it again costs nothing. */
  readonly refused: Fraction | null;
  /** The first writing of the share, once it is right. */
  readonly named: Fraction | null;
  readonly stars: number;
  readonly counts: Counts;
}

const opened = ({ goods, guests }: Page): Board => ({ table: goods.map((length, good) => ({ good, from: 0, length, path: [] })), plates: guests.map(() => []) });
const NEW = { step: 'share', past: [], misses: 0, pageMisses: 0, refused: null, named: null } as const;
export const start = (pages: readonly Page[]): State => ({ ...NEW, pages, at: 0, board: opened(pages[0]), stars: 0, counts: NOTHING });
export const isDone = ({ at, pages }: State): boolean => at >= pages.length;
export const isWon = ({ stars }: State): boolean => stars >= WINNING;
/** The page of now, or the last one once the round is done. */
export const pageOf = ({ pages, at }: State): Page => pages[Math.min(at, pages.length - 1)];

const sum = (pieces: readonly Piece[]): number => pieces.reduce((all, { length }) => all + length, 0);
/** What each friend must have. */
export const shareOf = ({ goods, guests }: Page): number => goods.reduce((all, length) => all + length, 0) / guests.length;
/** Wholes that a plate can hold. */
export const roomOf = (page: Page): number => Math.ceil(shareOf(page) / WHOLE);
export const isBegun = ({ goods }: Page): boolean => goods.some((length) => length < WHOLE);

// Sharing --------------------------------------------------------------------------------------------------------------

/** The largest piece on the table, the first one of its size: the one that is chosen when the player has chosen none. */
export const largest = ({ board }: State): Piece | null => board.table.reduce<Piece | null>((best, piece) => (best && best.length >= piece.length ? best : piece), null);

const moved = (state: State, board: Board): State => ({ ...state, board, past: [...state.past, state.board] });
const sorted = (table: readonly Piece[]): Piece[] => [...table].sort((a, b) => a.good - b.good || a.from - b.from);

/** Cuts a piece of the table into equal parts; null when they would be too small. */
export function cut(state: State, piece: Piece, parts: number): State | null {
  const length = piece.length / parts;
  if (state.step !== 'share' || length < LEAST) return null;
  const made = Array.from({ length: parts }, (_, i): Piece => ({ good: piece.good, from: piece.from + i * length, length, path: [...piece.path, parts] }));
  return moved(state, { ...state.board, table: state.board.table.flatMap((one) => (samePiece(one, piece) ? made : [one])) });
}

/** Gives a piece of the table to one friend; null when it has no room on the plate. */
export function give(state: State, piece: Piece, friend: number): State | null {
  const { table, plates } = state.board;
  if (state.step !== 'share' || sum(plates[friend]) + piece.length > roomOf(pageOf(state)) * WHOLE) return null;
  return moved(state, { table: table.filter((one) => !samePiece(one, piece)), plates: plates.map((plate, i) => (i === friend ? [...plate, piece] : plate)) });
}

export type Gift = { readonly state: State } | { readonly missing: number } | { readonly full: number };
/** Gives a piece as long as this one to every friend. */
export function giveAll(state: State, piece: Piece): Gift {
  const { plates, table } = state.board;
  const same = table.filter(({ length }) => length === piece.length);
  if (same.length < plates.length) return { missing: plates.length - same.length };
  const full = plates.findIndex((plate) => sum(plate) + piece.length > roomOf(pageOf(state)) * WHOLE);
  if (full >= 0 || state.step !== 'share') return { full };
  const given = same.slice(0, plates.length);
  return { state: moved(state, { table: table.filter((one) => !given.includes(one)), plates: plates.map((plate, i) => [...plate, given[i]]) }) };
}

/** Whether every friend can be given a piece as long as this one, with `most` on each plate at the end. No list is made: a frame asks it. */
function goesToAll({ board: { table, plates } }: State, length: number, more: number, most: number): boolean {
  let count = more;
  for (const piece of table) if (piece.length === length) count++;
  if (count < plates.length) return false;
  for (const plate of plates) {
    let all = length;
    for (const piece of plate) all += piece.length;
    if (all > most) return false;
  }
  return true;
}
/** What `giveAll` accepts. */
export const canGiveAll = (state: State, piece: Piece): boolean => state.step === 'share' && goesToAll(state, piece.length, 0, roomOf(pageOf(state)) * WHOLE);

/** What helps to go on, with this piece. What is named can always be done, and never gives a friend too much. */
export type Help = 'serve' | 'undo' | 'give' | 'one' | 'cut' | 'smaller' | 'write';
export function helpOf(state: State, piece: Piece | null): Help {
  if (state.step !== 'share') return 'write';
  if (!piece) return 'serve';
  const page = pageOf(state);
  const share = shareOf(page);
  const least = Math.min(...state.board.plates.map(sum));
  if (state.board.plates.some((plate) => sum(plate) > share)) return 'undo';
  if (goesToAll(state, piece.length, 0, share)) return 'give';
  if (least + piece.length <= share) return 'one';
  const parts = KNIVES[page.level].filter((one) => piece.length / one >= LEAST);
  if (parts.some((one) => goesToAll(state, piece.length / one, one, share))) return 'cut';
  return parts.length > 0 ? 'smaller' : 'undo';
}

/** The last piece that a friend received comes back to the table; null when there is none. */
export function takeBack(state: State, friend: number): State | null {
  const { table, plates } = state.board;
  const piece = plates[friend].at(-1);
  if (!piece || state.step !== 'share') return null;
  return moved(state, { table: sorted([...table, piece]), plates: plates.map((plate, i) => (i === friend ? plate.slice(0, -1) : plate)) });
}

export function undo(state: State): State | null {
  const board = state.past.at(-1);
  return board && state.step === 'share' ? { ...state, board, past: state.past.slice(0, -1) } : null;
}

export type Served = { readonly kind: 'left'; readonly count: number } | { readonly kind: 'unequal'; readonly most: number; readonly least: number } | { readonly kind: 'fair'; /** The page is done, and gave a star: only where nothing is written. */ readonly star: boolean };
/** Everybody is served: nothing must be left, and all must have the same length, cut in any way. */
export function serve(state: State): { state: State; answer: Served } {
  const { table, plates } = state.board;
  const lengths = plates.map(sum);
  const [most, least] = [lengths.indexOf(Math.max(...lengths)), lengths.indexOf(Math.min(...lengths))];
  const answer: Served = table.length > 0 ? { kind: 'left', count: table.length } : lengths[most] !== lengths[least] ? { kind: 'unequal', most, least } : { kind: 'fair', star: false };
  const fair = answer.kind === 'fair';
  const counted = counting(state, 'share', fair);
  if (fair && pageOf(state).writings === 0) return { answer: { ...answer, star: state.pageMisses === 0 }, state: closed(counted) };
  return { answer, state: fair ? { ...counted, step: 'name', past: [], misses: 0 } : missed(counted) };
}
/** The next page, with the star of this one. */
const closed = (state: State): State => {
  const at = state.at + 1;
  return { ...state, ...NEW, at, board: at < state.pages.length ? opened(state.pages[at]) : state.board, stars: state.stars + (state.pageMisses === 0 ? 1 : 0) };
};
const missed = (state: State): State => ({ ...state, misses: state.misses + 1, pageMisses: state.pageMisses + 1 });

// Writing ---------------------------------------------------------------------------------------------------------------

/** `same`: right, but these are the numbers of the first writing. `again`: refused a moment ago. */
export type Verdict = 'right' | 'short' | 'long' | 'swapped' | 'same' | 'again';
export interface Named { readonly verdict: Verdict; /** The page is done, and gave a star. */ readonly star: boolean }

const alike = (a: Fraction | null, b: Fraction): boolean => a?.top === b.top && a.bottom === b.bottom;

export function write(state: State, fraction: Fraction): { state: State; answer: Named } {
  const { step, named, refused } = state;
  const page = pageOf(state);
  const share = shareOf(page);
  const no = (verdict: Verdict) => ({ state, answer: { verdict, star: false } });
  if (alike(refused, fraction)) return no('again');
  if (step === 'other' && alike(named, fraction)) return no('same');
  const gap = fraction.top * WHOLE - share * fraction.bottom;
  const counted = counting(state, step === 'other' ? 'other' : 'name', gap === 0);
  if (gap !== 0) {
    const swapped = fraction.bottom * WHOLE === share * fraction.top;
    return { state: { ...missed(counted), refused: fraction }, answer: { verdict: swapped ? 'swapped' : gap < 0 ? 'short' : 'long', star: false } };
  }
  if (page.writings === 2 && step === 'name') return { state: { ...counted, step: 'other', named: fraction, refused: null, misses: 0 }, answer: { verdict: 'right', star: false } };
  return { state: closed(counted), answer: { verdict: 'right', star: state.pageMisses === 0 } };
}

/** The parts of one whole that show the share, for a player who needs them: as many as its fraction says, or more of them for another writing. */
export function marksOf(state: State): Fraction {
  const { top, bottom } = fractionOf(shareOf(pageOf(state)));
  const { named } = state;
  if (state.step !== 'other') return { top, bottom };
  const by = [1, 2, 3, 4, 5, 6].find((times) => !alike(named, { top: top * times, bottom: bottom * times })
    && (times > 1 || named!.bottom !== bottom) && Math.max(top, bottom) * times <= HIGHEST) ?? 1;
  return { top: top * by, bottom: bottom * by };
}

// What the round showed -----------------------------------------------------------------------------------------------

interface Count { readonly tries: number; readonly pages: number; readonly firstTry: number }
type Counts = Readonly<Record<'share' | 'name' | 'other', Count>>;
const ZERO: Count = { tries: 0, pages: 0, firstTry: 0 };
const NOTHING: Counts = { share: ZERO, name: ZERO, other: ZERO };

/** The name of a share of whole goods can be copied from the order, "3 pour 4": it proves nothing, and is not counted. */
function counting(state: State, what: keyof Counts, right: boolean): State {
  if (what === 'name' && !isBegun(pageOf(state))) return state;
  const { tries, pages, firstTry } = state.counts[what];
  return { ...state, counts: { ...state.counts, [what]: { tries: tries + 1, pages: pages + (right ? 1 : 0), firstTry: firstTry + (right && state.misses === 0 ? 1 : 0) } } };
}

export interface Evidence { readonly skill: string; readonly tries: number; readonly firstTry: number }
/** Counts only, and only of what was really asked for. */
export const evidence = ({ counts }: State): Evidence[] =>
  ([['skill_fair_shares', counts.share], ['skill_fraction_name', counts.name], ['skill_equal_fractions', counts.other]] as const)
    .flatMap(([skill, { tries, firstTry }]) => (tries > 0 ? [{ skill, tries, firstTry }] : []));
