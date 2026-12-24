/**
 * A round as a line of text, kept on the device: its pages, then every move, one after the other, and a point at the end that says that none is
 * missing. The moves go through the rules again: whatever the text holds, the round that comes out of it is one that can be played.
 *
 * `1|tc-01,pc6-012|c0-0-2 a0-0.`: the level; for each page its food, its goods in twelfths of a whole and its friends; then the moves.
 */
import { cut, FIRST, FOODS, type Food, give, giveAll, GUESTS, HIGHEST, isDone, LEVELS, type Order, ORDERS, type Page, PAGES, type Piece, serve, start, type State, takeBack, TWICE, undo, WHOLE, write, writingsOf } from './rules';

const FOOD_SIGNS: Readonly<Record<Food, string>> = { pain: 'p', tarte: 't', chocolat: 'c' };
const PART = WHOLE / 12;
const number = (text: string) => parseInt(text, 36);

export type Move =
  | { readonly kind: 'cut' | 'give'; readonly piece: Piece; readonly to: number }
  | { readonly kind: 'all'; readonly piece: Piece }
  | { readonly kind: 'back'; readonly friend: number }
  | { readonly kind: 'write'; readonly top: number; readonly bottom: number }
  | { readonly kind: 'undo' | 'serve' };

export function wordOf(move: Move): string {
  switch (move.kind) {
    case 'cut': case 'give': return `${move.kind[0]}${move.piece.good}-${move.piece.from.toString(36)}-${move.to}`;
    case 'all': return `a${move.piece.good}-${move.piece.from.toString(36)}`;
    case 'back': return `b${move.friend}`;
    case 'write': return `w${move.top}-${move.bottom}`;
    default: return move.kind[0];
  }
}

export const headOf = (pages: readonly Page[]): string =>
  `${LEVELS.indexOf(pages[0].level)}|${pages.map(({ food, goods, guests }) => `${FOOD_SIGNS[food]}${goods.map((length) => (length / PART).toString(36)).join('')}-${guests.map((guest) => GUESTS.indexOf(guest)).join('')}`).join()}|`;

/** The pages of a round of the game, or null for anything else. */
function pagesOf(level: string, text: string): Page[] | null {
  const name = LEVELS[Number(level)];
  if (!name || !/^\d$/.test(level)) return null;
  const pages = text.split(',').map((one, at): Page | null => {
    const [, sign, sizes, friends] = /^([ptc])([1-9a-c]{1,3})-([0-7]{2,8})$/.exec(one) ?? [];
    if (!sign || new Set(friends).size < friends.length) return null;
    const goods = [...sizes].map((size) => number(size) * PART);
    const fits = ([lengths, count]: Order) => count === friends.length && lengths.join() === goods.join();
    const writings = writingsOf(name, at);
    const { whole, begun } = writings === 2 ? TWICE : ORDERS[name];
    if (!(at === 0 ? fits(FIRST) : whole.some(fits) || begun.some(fits))) return null;
    return { level: name, food: FOODS.find((food) => FOOD_SIGNS[food] === sign)!, goods, guests: [...friends].map((index) => GUESTS[Number(index)]), writings };
  });
  return pages.length === PAGES && pages.every((page) => page !== null) ? pages : null;
}

/** The state after a move, or null when it cannot be made there. */
function played(state: State, word: string): State | null {
  const [, kind, ...numbers] = /^([cgabwsu])(\w*)(?:-(\w+))?(?:-(\w+))?$/.exec(word) ?? [];
  const [a, b, c] = numbers.map((text) => (text ? number(text) : -1));
  const { table, plates } = state.board;
  const piece = table.find(({ good, from }) => good === a && from === b);
  switch (kind) {
    case 'c': return piece && [2, 3, 4, 5, 6, 8].includes(c) ? cut(state, piece, c) : null;
    case 'g': return piece && c >= 0 && c < plates.length ? give(state, piece, c) : null;
    case 'a': {
      const gift = piece ? giveAll(state, piece) : null;
      return gift && 'state' in gift ? gift.state : null;
    }
    case 'b': return a >= 0 && a < plates.length ? takeBack(state, a) : null;
    case 'w': {
      const [top, bottom] = [Number(numbers[0]), Number(numbers[1])];
      return state.step !== 'share' && top > 0 && bottom > 0 && Math.max(top, bottom) <= HIGHEST ? write(state, { top, bottom }).state : null;
    }
    case 's': return state.step === 'share' ? serve(state).state : null;
    case 'u': return undo(state);
    default: return null;
  }
}

export interface Resumed {
  readonly state: State;
  /** The moves that were played again. */
  readonly words: readonly string[];
  /** Something was missing at the end: the round goes on from a little earlier. */
  readonly earlier: boolean;
}
export function resume(text: string): Resumed | null {
  const [level, list, moves] = text.split('|');
  const pages = moves === undefined ? null : pagesOf(level, list);
  if (!pages) return null;
  let state = start(pages);
  const whole = moves.endsWith('.');
  const all = moves.replace(/\.$/, '').split(' ').filter(Boolean);
  // The last one of a text that was cut may be a part of another one.
  if (!whole) all.pop();
  const words: string[] = [];
  for (const word of all) {
    const next = played(state, word);
    if (!next) return { state, words, earlier: true };
    // Left in the moment before the end: its last touch is to be made again.
    if (isDone(next)) break;
    state = next;
    words.push(word);
  }
  return { state, words, earlier: !whole };
}
