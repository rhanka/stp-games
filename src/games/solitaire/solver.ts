/** Proves that a deal can be won. It feeds the list of `deals.ts` and the tests; the game itself does not run it. */
import { reachableCards } from './analysis';
import {
  type Card, cardsAt, COLUMNS, fitsColumn, fitsFoundation, isRed, isWon, type Move, placedCount, play, rankOf, type Source, type State, stockMove,
  SUITS, usefulTargets,
} from './rules';

interface Node {
  state: State;
  parent: Node | null;
  /** The moves from the parent. */
  moves: Move[];
  cost: number;
}

/** Lower is closer to a win. */
function estimate({ columns, stock, waste, foundations }: State): number {
  let cost = (stock.length + waste.length) * 2 - foundations.reduce((sum, count) => sum + count, 0) * 5;
  for (const { down, up } of columns) {
    cost += down.length * 10 + (down.length * down.length) / 2;
    // A card above a smaller one of its suit has to move first.
    down.forEach((card, i) => {
      if ([...down.slice(0, i), ...up].some((other) => other < card && Math.floor(other / 13) === Math.floor(card / 13))) cost += 1;
    });
    if (up.length === 0) cost -= 3;
  }
  return cost;
}

const keyOf = ({ stock, waste, columns }: State) =>
  `${stock.join()}/${waste.join()}/${columns.map(({ down, up }) => `${down.length}:${up.join()}`).sort().join('|')}`;

function safeMove(state: State): Move | null {
  for (let index = 0; index < COLUMNS; index++) {
    const from: Source = { pile: 'column', index, count: 1 };
    const [card] = cardsAt(state, from);
    if (card === undefined || !fitsFoundation(state, card)) continue;
    const rank = rankOf(card);
    if (rank <= 2 || SUITS.every((suit) => isRed(card) === (suit % 2 === 1) || state.foundations[suit] >= rank - 1)) {
      return { type: 'move', from, to: { pile: 'foundation' } };
    }
  }
  return null;
}

function* choices(state: State): Generator<Move[]> {
  const sure = safeMove(state);
  if (sure) {
    yield [sure];
    return;
  }
  for (let index = 0; index < COLUMNS; index++) {
    for (let count = 1; count <= state.columns[index].up.length; count++) {
      const from: Source = { pile: 'column', index, count };
      for (const to of usefulTargets(state, from)) yield [{ type: 'move', from, to }];
    }
  }
  for (const suit of SUITS) {
    const from: Source = { pile: 'foundation', suit };
    for (const to of usefulTargets(state, from)) yield [{ type: 'move', from, to }];
  }
  const fits = (card: Card) => fitsFoundation(state, card) || state.columns.some((_, index) => fitsColumn(state, card, index));
  for (const { card, taps } of reachableCards(state)) {
    if (!fits(card)) continue;
    const draws: Move[] = [];
    let current = state;
    for (let i = 0; i < taps; i++) {
      const move = stockMove(current)!;
      draws.push(move);
      current = play(current, move)!;
    }
    for (const to of usefulTargets(current, { pile: 'waste' })) yield [...draws, { type: 'move', from: { pile: 'waste' }, to }];
  }
}

/** Moves that win the deal, or null when none was found among `positions` positions: the deal may still be winnable. */
export function solve(start: State, positions: number): Move[] | null {
  const heap: Node[] = [{ state: start, parent: null, moves: [], cost: estimate(start) }];
  const seen = new Set([keyOf(start)]);
  for (let examined = 0; examined < positions && heap.length > 0; examined++) {
    const node = pop(heap);
    if (isWon(node.state)) return pathTo(node);
    for (const moves of choices(node.state)) {
      const state = moves.reduce((current, move) => play(current, move)!, node.state);
      const key = keyOf(state);
      if (seen.has(key)) continue;
      seen.add(key);
      const next: Node = { state, parent: node, moves, cost: estimate(state) };
      if (placedCount(state) === 52) return pathTo(next);
      push(heap, next);
    }
  }
  return null;
}

function pathTo(node: Node): Move[] {
  const parts: Move[][] = [];
  for (let at: Node | null = node; at; at = at.parent) parts.push(at.moves);
  return parts.reverse().flat();
}

function push(heap: Node[], node: Node): void {
  let at = heap.push(node) - 1;
  while (at > 0) {
    const parent = (at - 1) >> 1;
    if (heap[parent].cost <= node.cost) break;
    heap[at] = heap[parent];
    at = parent;
  }
  heap[at] = node;
}

function pop(heap: Node[]): Node {
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length === 0) return top;
  let at = 0;
  for (;;) {
    let child = at * 2 + 1;
    if (child >= heap.length) break;
    if (child + 1 < heap.length && heap[child + 1].cost < heap[child].cost) child++;
    if (heap[child].cost >= last.cost) break;
    heap[at] = heap[child];
    at = child;
  }
  heap[at] = last;
  return top;
}
