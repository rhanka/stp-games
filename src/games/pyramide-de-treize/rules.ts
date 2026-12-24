/**
 * A pyramid of cards that cover each other: two free cards that make thirteen leave together, and a king leaves alone.
 * Ours has one flat stone where a card may wait: without it, half of the moves were forced.
 */
import { type Card, KING, rankOf } from '../../patience/cards';
import { cardsAt, moved, type Rules, type State, topOf, withPiles } from '../../patience/rules';

export const ROWS = 7;
/** Piles: one for each card of the pyramid, from the top, then the stock, the cards drawn, the stone, and those that have left. */
export const PYRAMID = (ROWS * (ROWS + 1)) / 2;
export const STOCK = PYRAMID;
export const WASTE = PYRAMID + 1;
export const STONE = PYRAMID + 2;
export const AWAY = PYRAMID + 3;
/** The stock is gone through twice at the first level, once at the others. */
export const AGAIN = [1, 0, 0] as const;

/** Row and column of each card of the pyramid. */
export const SPOTS = Array.from({ length: ROWS }, (_, row) => Array.from({ length: row + 1 }, (_, column) => ({ row, column }))).flat();
/** The two cards that lie on this one. */
export const coveredBy = (pile: number): readonly number[] => (SPOTS[pile].row < ROWS - 1 ? [pile + SPOTS[pile].row + 1, pile + SPOTS[pile].row + 2] : []);
const COVERS = SPOTS.map((_, pile) => coveredBy(pile));

export const isFree = ({ piles }: State, pile: number) => piles[pile].length > 0 && (pile === WASTE || pile === STONE || (pile < PYRAMID && COVERS[pile].every((above) => piles[above].length === 0)));
const pairs = (a: Card, b: Card) => rankOf(a) + rankOf(b) === KING;
export const left = ({ piles }: State) => piles.slice(0, PYRAMID).filter((pile) => pile.length > 0).length;

export const rules: Rules = {
  deal: (cards, level) => {
    const piles = [...cards.slice(0, PYRAMID).map((card) => [card]), cards.slice(PYRAMID), [], [], []];
    return { piles, down: piles.map((pile, i) => (i === STOCK ? pile.length : 0)), again: AGAIN[level] };
  },
  takes: (state, pile, count) => count === 1 && isFree(state, pile),
  accepts(state, step) {
    const [card] = cardsAt(state, step);
    if (step.to === AWAY) return rankOf(card) === KING;
    if (step.to === STONE && state.piles[STONE].length === 0) return rankOf(card) !== KING;
    return isFree(state, step.to) && pairs(card, topOf(state, step.to)!);
  },
  /** The two cards of a pair leave together. */
  after(state, step) {
    if (step.to === AWAY || state.piles[step.to].length === 0) return moved(state, step);
    const [card, other] = [topOf(state, step.from)!, topOf(state, step.to)!];
    return withPiles(state, {
      [step.from]: state.piles[step.from].slice(0, -1), [step.to]: state.piles[step.to].slice(0, -1), [AWAY]: [...state.piles[AWAY], card, other],
    });
  },
  stock(state) {
    const [stock, waste] = [state.piles[STOCK], state.piles[WASTE]];
    if (stock.length > 0) {
      const down = state.down.map((count, i) => (i === STOCK ? count - 1 : count));
      return { ...state, down, piles: state.piles.map((pile, i) => (i === STOCK ? stock.slice(0, -1) : i === WASTE ? [...waste, stock.at(-1)!] : pile)) };
    }
    if (state.again === 0 || waste.length === 0) return null;
    return {
      again: state.again - 1, down: state.down.map((count, i) => (i === STOCK ? waste.length : count)),
      piles: state.piles.map((pile, i) => (i === STOCK ? [...waste].reverse() : i === WASTE ? [] : pile)),
    };
  },
  // The same pair, taken by its other card.
  idle: ({ piles }, { from, to }) => to < from && piles[to].length > 0,
  sure(state) {
    const from = state.piles.findIndex((_, pile) => pile < AWAY && isFree(state, pile) && rankOf(topOf(state, pile)!) === KING);
    return from >= 0 ? { from, count: 1, to: AWAY } : null;
  },
  isWon: (state) => left(state) === 0,
  placed: (state) => PYRAMID - left(state),
  estimate: (state) => left(state) * 10 - state.again * 12 - state.piles[STOCK].length * 0.2 + state.piles[STONE].length * 4,
  /** The numbers of the cards are the characters: all come before the signs between them. */
  key: ({ piles, again }) => `${again}${piles.slice(0, PYRAMID).map(({ length }) => length).join('')}${[STOCK, STONE, WASTE].map((pile) => String.fromCharCode(...piles[pile])).join('|')}`,
};
