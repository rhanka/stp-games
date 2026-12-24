/**
 * Two hills of cards that cover each other. A free card goes on the open one when it is its neighbour: one more, or one less.
 * The numbers go round, so that an ace and a king are neighbours too. When no card fits, the stock opens another one.
 */
import { KING, rankOf } from '../../patience/cards';
import { cardsAt, type Rules, type State, topOf } from '../../patience/rules';

/** Row and column of each card, from the two summits down to the row that both hills share. */
export const SPOTS = [[1.5, 4.5], [1, 2, 4, 5], [0.5, 1.5, 2.5, 3.5, 4.5, 5.5], [0, 1, 2, 3, 4, 5, 6]].flatMap((columns, row) => columns.map((column) => ({ row, column })));
/** Piles: one for each card of the hills, then the stock, and the open card on those that it covers. */
export const HILLS = SPOTS.length;
export const STOCK = HILLS;
export const OPEN = HILLS + 1;
/** Cards of the hills and of the stock, by level: the easy hills have no lowest row. The others stay under the open card, out of the round. */
export const SIZES = [{ hills: 12, stock: 14 }, { hills: 19, stock: 20 }, { hills: 19, stock: 16 }] as const;

/** The two cards that lie on this one. */
const COVERS = SPOTS.map(({ row, column }) => SPOTS.flatMap((other, pile) => (other.row === row + 1 && Math.abs(other.column - column) === 0.5 ? [pile] : [])));
export const coveredBy = (pile: number): readonly number[] => COVERS[pile];
export const isFree = ({ piles }: State, pile: number) => pile < HILLS && piles[pile].length > 0 && COVERS[pile].every((above) => piles[above].length === 0);
const left = ({ piles }: State) => piles.slice(0, HILLS).filter(({ length }) => length > 0).length;
/** The numbers before and after that of the open card. */
export function neighboursOf(state: State): readonly number[] {
  const rank = rankOf(topOf(state, OPEN)!);
  return [rank === 1 ? KING : rank - 1, rank === KING ? 1 : rank + 1];
}

export const rules: Rules = {
  deal(cards, level) {
    const { hills, stock } = SIZES[level];
    const end = hills + stock;
    const piles = [...SPOTS.map((_, i) => (i < hills ? [cards[i]] : [])), cards.slice(hills, end), [...cards.slice(end + 1), cards[end]]];
    return { piles, down: piles.map(({ length }, i) => (i === STOCK ? length : i === OPEN ? length - 1 : 0)), again: 0 };
  },
  begins: ({ piles }) => piles[OPEN].length > 0 && piles.every(({ length }, pile) => pile >= HILLS || length < 2),
  takes: (state, pile, count) => count === 1 && isFree(state, pile),
  accepts: (state, step) => step.to === OPEN && neighboursOf(state).includes(rankOf(cardsAt(state, step)[0])),
  stock(state) {
    const card = topOf(state, STOCK);
    if (card === undefined) return null;
    return {
      ...state, down: state.down.map((count, i) => (i === STOCK ? count - 1 : count)),
      piles: state.piles.map((pile, i) => (i === STOCK ? pile.slice(0, -1) : i === OPEN ? [...pile, card] : pile)),
    };
  },
  isWon: (state) => left(state) === 0,
  /** The cards under the open one from the start tell the level. */
  placed: (state) => (SIZES.find(({ hills, stock }) => hills + stock + 1 + state.down[OPEN] === 52)?.hills ?? HILLS) - left(state),
  estimate: (state) => left(state) * 3 - state.piles[STOCK].length,
  key: ({ piles }) => `${piles.slice(0, HILLS).map(({ length }) => length).join('')}${piles[STOCK].length}.${rankOf(piles[OPEN].at(-1)!)}`,
};
