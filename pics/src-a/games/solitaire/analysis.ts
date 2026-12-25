/** Looks for the next useful move, a few positions at a time, so that a frame is never blocked. */
import {
  type Card, cardsAt, COLUMNS, fitsColumn, fitsFoundation, hiddenCount, isRed, type Move, placedCount, play, rankOf, type Source, type State,
  stockMove, SUITS, type Target, usefulTargets,
} from './rules';

export type Advice =
  | { kind: 'move'; move: Move }
  /** Proven: no sequence of moves turns a card over, plays a card of the stock or fills the foundations further. */
  | { kind: 'stuck' }
  /** The search gave up before the end. */
  | { kind: 'unknown' };

export interface Analysis {
  /** Null until the end of the search. */
  readonly advice: Advice | null;
  /** Examines up to this many positions. */
  step(positions: number): void;
}

const MOST_POSITIONS = 6000;

/** The cards of the stock and the waste that draws can bring to the top, with the number of taps on the stock. */
export function reachableCards(state: State): { card: Card; taps: number }[] {
  const found = new Map<Card, number>();
  let current = state;
  for (let taps = 0, recycled = 0; recycled < 2; taps++) {
    const [card] = cardsAt(current, { pile: 'waste' });
    if (card !== undefined && !found.has(card)) found.set(card, taps);
    const move = stockMove(current);
    if (!move) break;
    // After one recycling the draws repeat themselves.
    if (move.type === 'recycle') recycled++;
    current = play(current, move)!;
  }
  return [...found].map(([card, taps]) => ({ card, taps }));
}

/** True when no card left in the columns can need this one: both foundations of the other colour are close behind. */
function isSafe(state: State, card: Card): boolean {
  const rank = rankOf(card);
  return rank <= 2 || SUITS.every((suit) => isRed(card) === (suit % 2 === 1) || state.foundations[suit] >= rank - 1);
}

const toFoundation: Target = { pile: 'foundation' };

/** The best move that makes progress at once, or null. `placed` is the count that the foundations must exceed. */
function progress(state: State, reachable: readonly { card: Card; taps: number }[], placed: number): Move | null {
  const counts = placedCount(state) >= placed;
  let fallback: Move | null = null;
  const waste: Source = { pile: 'waste' };
  const drawn = reachable.find(({ taps }) => taps === 0);

  if (counts) {
    for (let index = 0; index < COLUMNS; index++) {
      const from: Source = { pile: 'column', index, count: 1 };
      const [card] = cardsAt(state, from);
      if (card === undefined || !fitsFoundation(state, card)) continue;
      const move: Move = { type: 'move', from, to: toFoundation };
      if (isSafe(state, card)) return move;
      fallback ??= move;
    }
  }
  if (drawn && fitsFoundation(state, drawn.card) && isSafe(state, drawn.card)) return { type: 'move', from: waste, to: toFoundation };

  // Turn a card over, first in the column that hides the most.
  let reveal: Move | null = null;
  let most = 0;
  state.columns.forEach(({ down, up }, index) => {
    if (down.length <= most) return;
    const from: Source = { pile: 'column', index, count: up.length };
    const targets = usefulTargets(state, from);
    if (targets.length === 0) return;
    most = down.length;
    reveal = { type: 'move', from, to: targets[0] };
  });
  if (reveal) return reveal;

  if (drawn) {
    for (let index = 0; index < COLUMNS; index++) {
      if (fitsColumn(state, drawn.card, index)) return { type: 'move', from: waste, to: { pile: 'column', index } };
    }
    if (fitsFoundation(state, drawn.card)) return { type: 'move', from: waste, to: toFoundation };
  }
  if (fallback) return fallback;
  const further = reachable.some(({ card, taps }) =>
    taps > 0 && (fitsFoundation(state, card) || state.columns.some((_, index) => fitsColumn(state, card, index))));
  return further ? stockMove(state) : null;
}

/** Moves that rearrange the cards without any progress of their own. */
function* rearrangements(state: State): Generator<Move> {
  for (let index = 0; index < COLUMNS; index++) {
    for (let count = state.columns[index].up.length; count >= 1; count--) {
      const from: Source = { pile: 'column', index, count };
      for (const to of usefulTargets(state, from)) yield { type: 'move', from, to };
    }
  }
  for (const suit of SUITS) {
    const from: Source = { pile: 'foundation', suit };
    for (const to of usefulTargets(state, from)) yield { type: 'move', from, to };
  }
}

/** Columns in any order are the same position. */
const keyOf = ({ columns, foundations }: State) => `${foundations.join()}|${columns.map(({ down, up }) => `${down.length}:${up.join()}`).sort().join('|')}`;

/**
 * Breadth first, so the advice begins one of the shortest ways to progress. `placed` is the highest count that the
 * foundations reached with the same hidden cards and the same stock: putting back a card that was taken down is not progress.
 */
export function createAnalysis(start: State, placed = placedCount(start)): Analysis {
  const reachable = reachableCards(start);
  const queue: { state: State; first: Move | null }[] = [{ state: start, first: null }];
  const seen = new Set([keyOf(start)]);
  let at = 0;
  let advice: Advice | null = null;

  const examine = ({ state, first }: { state: State; first: Move | null }) => {
    const move = progress(state, reachable, placed);
    if (move) {
      advice = { kind: 'move', move: first ?? move };
      return;
    }
    for (const next of rearrangements(state)) {
      const reached = play(state, next)!;
      const key = keyOf(reached);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ state: reached, first: first ?? next });
    }
  };

  return {
    get advice() {
      return advice;
    },
    step(positions) {
      for (let i = 0; i < positions && !advice; i++) {
        if (at === queue.length) advice = { kind: 'stuck' };
        else if (at === MOST_POSITIONS) advice = { kind: 'unknown' };
        else examine(queue[at++]);
      }
    },
  };
}

/** Highest foundation count among the latest positions with the same hidden cards and the same stock. */
export function placedBefore(history: readonly State[], state: State): number {
  const left = (one: State) => one.stock.length + one.waste.length;
  let placed = placedCount(state);
  for (let i = history.length - 1; i >= 0; i--) {
    if (left(history[i]) !== left(state) || hiddenCount(history[i]) !== hiddenCount(state)) break;
    placed = Math.max(placed, placedCount(history[i]));
  }
  return placed;
}

