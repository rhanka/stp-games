/** Four free cells and seven columns: nothing is hidden, and a free place is worth more than a card. */
import { type Card, cardOf, isRed, rankOf, SUITS, suitOf } from '../../patience/cards';
import { moved, type Rules, type State, type Step, topOf } from '../../patience/rules';

/** Piles: the four cells, the four families, the seven columns. */
export const CELLS = 4;
export const FAMILIES = 4;
export const COLUMNS = 7;
export const FIRST_FAMILY = CELLS;
export const FIRST_COLUMN = CELLS + FAMILIES;
const PILES = FIRST_COLUMN + COLUMNS;

const isCell = (pile: number) => pile < FIRST_FAMILY;
const isFamily = (pile: number) => pile >= FIRST_FAMILY && pile < FIRST_COLUMN;
const isColumn = (pile: number) => pile >= FIRST_COLUMN;
/** Of the other colour, and just below. */
export const follows = (above: Card, below: Card) => rankOf(above) === rankOf(below) - 1 && isRed(above) !== isRed(below);
const familyOf = (card: Card) => FIRST_FAMILY + suitOf(card);

function empties({ piles }: State, from: number, to: number): number {
  let count = 0;
  for (let i = from; i < to; i++) if (piles[i].length === 0) count++;
  return count;
}
/** How many cards move together: those that would go one by one through the free places. */
export function longest(state: State, to: number, cells = CELLS): number {
  const columns = empties(state, FIRST_COLUMN, PILES) - (isColumn(to) && state.piles[to].length === 0 ? 1 : 0);
  return (empties(state, 0, cells) + 1) * 2 ** columns;
}

/** Every card of the other colour that could still need this one is on its family already. */
function isSafe({ piles }: State, card: Card): boolean {
  const rank = rankOf(card);
  return rank <= 2 || SUITS.every((suit) => (suit % 2 === 1) === isRed(card) || piles[FIRST_FAMILY + suit].length >= rank - 1);
}

function toFamily(state: State, onlySafe: boolean): Step | null {
  let best: Step | null = null;
  let lowest = Infinity;
  for (let from = 0; from < PILES; from++) {
    const card = topOf(state, from);
    if (isFamily(from) || card === undefined || rankOf(card) >= lowest || !rules.accepts(state, { from, count: 1, to: familyOf(card) })) continue;
    if (onlySafe && !isSafe(state, card)) continue;
    lowest = rankOf(card);
    best = { from, count: 1, to: familyOf(card) };
  }
  return best;
}

const rulesFor = (cells: number): Rules => ({
  deal(cards) {
    const piles: Card[][] = Array.from({ length: PILES }, () => []);
    cards.forEach((card, i) => piles[FIRST_COLUMN + (i % COLUMNS)].push(card));
    return { piles, down: piles.map(() => 0), again: 0 };
  },
  takes({ piles }, pile, count) {
    if (isFamily(pile)) return false;
    const cards = piles[pile];
    for (let i = cards.length - count + 1; i < cards.length; i++) if (!follows(cards[i], cards[i - 1])) return false;
    return true;
  },
  accepts(state, step) {
    const { from, count, to } = step;
    const card = state.piles[from][state.piles[from].length - count];
    const last = topOf(state, to);
    if (isCell(to)) return count === 1 && last === undefined && to < cells;
    if (isFamily(to)) return count === 1 && to === familyOf(card) && state.piles[to].length === rankOf(card) - 1;
    return (last === undefined || follows(card, last)) && (count === 1 || count <= longest(state, to, cells));
  },
  idle(state, { from, count, to }) {
    // Between two cells, or a whole column to an empty one: the same position. All empty places of a kind are the same: the first one will do.
    if (state.piles[to].length > 0 || isFamily(to)) return false;
    if (isCell(to)) return isCell(from) || state.piles.findIndex((pile) => pile.length === 0) !== to;
    return count === state.piles[from].length && isColumn(from) || state.piles.findIndex((pile, i) => isColumn(i) && pile.length === 0) !== to;
  },
  sure: (state) => toFamily(state, true),
  finish(state) {
    const steps: Step[] = [];
    let current = state;
    while (!rules.isWon(current)) {
      const step = toFamily(current, false);
      if (!step) return null;
      steps.push(step);
      current = moved(current, step);
    }
    return steps.length > 0 ? steps : null;
  },
  isWon: (state) => rules.placed(state) === 52,
  placed: ({ piles }) => piles.slice(FIRST_FAMILY, FIRST_COLUMN).reduce((sum, pile) => sum + pile.length, 0),
  estimate(state) {
    const { piles } = state;
    let cost = (52 - rules.placed(state)) * 4 + (CELLS - empties(state, 0, CELLS)) * 3 - empties(state, FIRST_COLUMN, PILES) * 5;
    // What lies on the next card of each family has to leave first.
    for (const suit of SUITS) {
      const next = cardOf(suit, piles[FIRST_FAMILY + suit].length + 1);
      for (let i = FIRST_COLUMN; i < PILES; i++) {
        const at = piles[i].indexOf(next);
        if (at >= 0) cost += (piles[i].length - 1 - at) * 2;
      }
    }
    for (let i = FIRST_COLUMN; i < PILES; i++) {
      const pile = piles[i];
      // A card that is in nobody's way: under it, no smaller one.
      for (let k = 1; k < pile.length; k++) if (!follows(pile[k], pile[k - 1])) cost += rankOf(pile[k]) > rankOf(pile[k - 1]) ? 1.6 : 0.8;
    }
    return cost;
  },
  key({ piles }) {
    // The numbers of the cards are the characters: all come before the signs between them.
    const sorted = (from: number, to: number) => piles.slice(from, to).map((pile) => String.fromCharCode(...pile)).sort().join('~');
    return `${sorted(0, CELLS)}|${sorted(FIRST_COLUMN, PILES)}`;
  },
});

export const rules = rulesFor(CELLS);
/** The same deal with fewer cells: how much help it leaves. For the measure of the deals only. */
export const harder = rulesFor;
