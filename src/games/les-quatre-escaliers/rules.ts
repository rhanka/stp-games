/** Four staircases climbing by +1, +2, +3 and +4 mod 13 from A, 2, 3 and 4 to K; four waiting piles; one stock and waste. */
import { type Card, KING, rankOf } from '../../patience/cards';
import { moved, type Rules, type State, type Step, topOf } from '../../patience/rules';

/** Piles: 0..3 staircases, 4..7 waiting piles, 8 stock, 9 waste. */
export const STAIRS = 4;
export const WAITS = 4;
export const FIRST_STAIR = 0;
export const FIRST_WAIT = STAIRS;
export const STOCK = FIRST_WAIT + WAITS;
export const WASTE = STOCK + 1;
const PILES = WASTE + 1;

const isStair = (pile: number) => pile < FIRST_WAIT;
const isWait = (pile: number) => pile >= FIRST_WAIT && pile < STOCK;

/** Rank (1..13) wanted next on a staircase holding `length` cards, or 0 once complete at king. */
export const wantedRank = (stair: number, length: number): number =>
  (length >= KING ? 0 : (((length + 1) * (stair + 1) - 1) % KING) + 1);

/** Fewest cards still needed before any incomplete staircase wants `rank` next. */
function distanceToNeed(piles: readonly (readonly Card[])[], rank: number): number {
  let best = KING;
  for (let s = 0; s < STAIRS; s++) {
    const start = piles[s].length;
    for (let len = start; len < KING; len++) {
      if (wantedRank(s, len) === rank) {
        if (len - start < best) best = len - start;
        break;
      }
    }
  }
  return best;
}

function toStair(state: State, onlyKing: boolean): Step | null {
  for (let from = FIRST_WAIT; from < PILES; from++) {
    if (from === STOCK) continue;
    const card = topOf(state, from);
    if (card === undefined || (onlyKing && rankOf(card) !== KING)) continue;
    const rank = rankOf(card);
    for (let to = FIRST_STAIR; to < FIRST_WAIT; to++) {
      if (wantedRank(to, state.piles[to].length) === rank) return { from, count: 1, to };
    }
  }
  return null;
}

export const rules: Rules = {
  exact: true,
  deal(cards, level) {
    const remaining = [...cards];
    const piles: Card[][] = Array.from({ length: PILES }, () => []);
    for (let s = 0; s < STAIRS; s++) {
      const at = remaining.findIndex((card) => rankOf(card) === s + 1);
      if (at >= 0) piles[s].push(remaining.splice(at, 1)[0]);
    }
    piles[STOCK] = remaining;
    const down = piles.map((_, i) => (i === STOCK ? remaining.length : 0));
    return { piles, down, again: level === 0 ? 1 : 0 };
  },
  begins({ piles, down, again }) {
    const stairsOk = piles.slice(0, FIRST_STAIR + STAIRS).every((p, i) => p.length === 1 && rankOf(p[0]) === i + 1 && down[i] === 0);
    const middleOk = piles.slice(FIRST_WAIT, STOCK).every((p, i) => p.length === 0 && down[FIRST_WAIT + i] === 0);
    return stairsOk && middleOk && piles[STOCK].length === 48 && down[STOCK] === 48 && piles[WASTE].length === 0 && (again === 0 || again === 1);
  },
  takes: (state, pile, count) => count === 1 && (isWait(pile) || pile === WASTE) && state.piles[pile].length > 0,
  accepts(state, { from, count, to }) {
    const card = topOf(state, from);
    if (count !== 1 || card === undefined) return false;
    if (isStair(to)) return rankOf(card) === wantedRank(to, state.piles[to].length);
    return isWait(to) && from === WASTE;
  },
  stock(state) {
    const stock = state.piles[STOCK];
    if (stock.length > 0) {
      const piles = state.piles.slice();
      const down = state.down.slice();
      piles[STOCK] = stock.slice(0, -1);
      piles[WASTE] = [...state.piles[WASTE], stock.at(-1)!];
      down[STOCK] = piles[STOCK].length;
      return { ...state, piles, down };
    }
    if (state.again > 0 && state.piles[WASTE].length > 0) {
      const piles = state.piles.slice();
      const down = state.down.slice();
      piles[STOCK] = [...state.piles[WASTE]].reverse();
      piles[WASTE] = [];
      down[STOCK] = piles[STOCK].length;
      return { piles, down, again: state.again - 1 };
    }
    return null;
  },
  idle(state, { to }) {
    if (!isWait(to) || state.piles[to].length > 0) return false;
    return state.piles.findIndex((pile, i) => isWait(i) && pile.length === 0) !== to;
  },
  sure: (state) => toStair(state, true),
  finish(state) {
    if (state.piles[STOCK].length > 0 || state.again > 0) return null;
    const steps: Step[] = [];
    let current = state;
    while (!rules.isWon(current)) {
      const step = toStair(current, false);
      if (!step) return null;
      steps.push(step);
      current = moved(current, step);
    }
    return steps.length > 0 ? steps : null;
  },
  isWon: (state) => rules.placed(state) === 52,
  placed: ({ piles }) => piles.slice(FIRST_STAIR, FIRST_WAIT).reduce((sum, pile) => sum + pile.length, 0),
  estimate(state) {
    const { piles, again } = state;
    let cost = (52 - rules.placed(state)) * 6 - (again > 0 ? 12 : 0);
    let empties = 0;
    for (let i = FIRST_WAIT; i < STOCK; i++) {
      const pile = piles[i];
      if (pile.length === 0) {
        empties++;
        continue;
      }
      const topDist = distanceToNeed(piles, rankOf(pile.at(-1)!));
      if (topDist === 0) cost -= 3;
      let aboveMin = topDist;
      for (let k = pile.length - 2; k >= 0; k--) {
        const rank = rankOf(pile[k]);
        const dist = distanceToNeed(piles, rank);
        if (dist < aboveMin) cost += dist === 0 ? 8 : 3;
        if (rank !== KING && rankOf(pile[k + 1]) === KING) cost += 2;
        if (dist < aboveMin) aboveMin = dist;
      }
    }
    cost -= empties * 4;
    if (empties === 0) cost += 6;
    const waste = piles[WASTE];
    if (waste.length > 0) {
      if (distanceToNeed(piles, rankOf(waste.at(-1)!)) === 0) cost -= 3;
      cost += waste.length * (again > 0 ? 1 : 3);
    }
    return cost;
  },
  key({ piles, again }) {
    const enc = (pile: readonly Card[]) => String.fromCharCode(...pile.map((c) => rankOf(c) + 48));
    const waits = piles.slice(FIRST_WAIT, STOCK).map(enc).sort().join('~');
    return `${piles.slice(FIRST_STAIR, FIRST_WAIT).map((p) => p.length).join(',')}|${waits}|${enc(piles[STOCK])}|${enc(piles[WASTE])}|${again}`;
  },
};
