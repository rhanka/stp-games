/** Seven columns with hidden cards under columns 1 to 6, no stock: any face-up card carries every card resting on it, in order or not. */
import { type Card, cardOf, isRed, KING, rankOf, SUITS, suitOf } from '../../patience/cards';
import { moved, type Rules, type State, type Step, topOf } from '../../patience/rules';

/** Piles: the four suit families, then the seven columns. */
export const FAMILIES = 4;
export const COLUMNS = 7;
export const FIRST_FAMILY = 0;
export const FIRST_COLUMN = FAMILIES;
const PILES = FIRST_COLUMN + COLUMNS;

const isFamily = (pile: number) => pile < FIRST_COLUMN;
const isColumn = (pile: number) => pile >= FIRST_COLUMN;
/** One rank below, and of the other colour. */
export const follows = (above: Card, below: Card) => rankOf(above) === rankOf(below) - 1 && isRed(above) !== isRed(below);
const familyOf = (card: Card) => FIRST_FAMILY + suitOf(card);

function empties({ piles }: State): number {
  let count = 0;
  for (let i = FIRST_COLUMN; i < PILES; i++) if (piles[i].length === 0) count++;
  return count;
}

/** Every card of the other colour that could still land on this one is already home. */
function isSafe({ piles }: State, card: Card): boolean {
  const rank = rankOf(card);
  return rank === 1 || SUITS.every((suit) => (suit % 2 === 1) === isRed(card) || piles[FIRST_FAMILY + suit].length >= rank - 1);
}

function toFamily(state: State, onlySafe: boolean): Step | null {
  let best: Step | null = null;
  let lowest = Infinity;
  for (let from = FIRST_COLUMN; from < PILES; from++) {
    const card = topOf(state, from);
    if (card === undefined || rankOf(card) >= lowest || !rules.accepts(state, { from, count: 1, to: familyOf(card) })) continue;
    if (onlySafe && !isSafe(state, card)) continue;
    lowest = rankOf(card);
    best = { from, count: 1, to: familyOf(card) };
  }
  return best;
}

export const rules: Rules = {
  exact: true,
  deal(cards) {
    const piles: Card[][] = Array.from({ length: PILES }, () => []);
    const down = piles.map(() => 0);
    let next = 0;
    for (let col = 0; col < COLUMNS; col++) {
      const pile = FIRST_COLUMN + col;
      const hidden = COLUMNS - 1 - col;
      const open = hidden === 0 ? 1 : 5;
      down[pile] = hidden;
      for (let j = 0; j < hidden + open; j++) piles[pile].push(cards[next++]);
    }
    return { piles, down, again: 0 };
  },
  takes({ piles, down }, pile, count) {
    return !isFamily(pile) && count >= 1 && count <= piles[pile].length - down[pile];
  },
  accepts(state, { from, count, to }) {
    const source = state.piles[from];
    const card = source[source.length - count];
    const last = topOf(state, to);
    if (isFamily(to)) return count === 1 && to === familyOf(card) && state.piles[to].length === rankOf(card) - 1;
    return last === undefined ? rankOf(card) === KING : follows(card, last);
  },
  idle(state, { from, count, to }) {
    // Moving a whole face-up column (no card left behind, nothing to turn over) to an empty column leaves the same position; only the first empty column matters.
    if (isFamily(to) || state.piles[to].length > 0) return false;
    return (state.down[from] === 0 && count === state.piles[from].length) || state.piles.findIndex((pile, i) => isColumn(i) && pile.length === 0) !== to;
  },
  sure: (state) => toFamily(state, true),
  finish(state) {
    if (state.down.some((count) => count > 0)) return null;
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
    const { piles, down } = state;
    let cost = (52 - rules.placed(state)) * 4 - empties(state) * 6;
    for (const suit of SUITS) {
      const nextRank = piles[FIRST_FAMILY + suit].length + 1;
      if (nextRank > KING) continue;
      const next = cardOf(suit, nextRank);
      for (let i = FIRST_COLUMN; i < PILES; i++) {
        const at = piles[i].indexOf(next);
        if (at >= 0) {
          cost += (piles[i].length - 1 - at) * 2;
          break;
        }
      }
    }
    for (let i = FIRST_COLUMN; i < PILES; i++) {
      const pile = piles[i];
      cost += down[i] * 5;
      for (let k = Math.max(1, down[i] + 1); k < pile.length; k++) {
        if (!follows(pile[k], pile[k - 1])) cost += rankOf(pile[k]) > rankOf(pile[k - 1]) ? 1.8 : 1.0;
        if (suitOf(pile[k]) === suitOf(pile[k - 1]) && rankOf(pile[k]) < rankOf(pile[k - 1])) cost += 1.2;
      }
    }
    return cost;
  },
  key({ piles, down }) {
    return piles.slice(FIRST_COLUMN).map((pile, i) => `${down[FIRST_COLUMN + i]}:${String.fromCharCode(...pile)}`).sort().join('~');
  },
};
