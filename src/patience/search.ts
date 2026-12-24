/** Looks for the end of a patience from a position, a few positions at a time: the proof of each deal, and the hint of the game. */
import { after, type Move, type Rules, type State, stepsOf } from './rules';

interface Node { state: State; parent: Node | null; move: Move | null; depth: number }

export interface Search {
  /** The moves up to the end; `null` when there is no way at all; `undefined` when it is not known, yet or for good. */
  readonly answer: Move[] | null | undefined;
  readonly over: boolean;
  /** Positions looked at. */
  readonly seen: number;
  step(positions: number): void;
}

/** Positions looked at, at most: every deal is proved with fewer, and a hint keeps a child waiting for three seconds at most. */
export const LIMIT = 3000;
/** No estimate is lower than its opposite. */
const LOWEST = 100;
/** A long way costs a little: hints that wander are not good hints. */
const LENGTH = 0.35;

export function createSearch(rules: Rules, start: State, limit = LIMIT): Search {
  /** The positions to look at, by what they are worth: the last one found first. */
  const shelves: Node[][] = [];
  let first = 0;
  const keep = (state: State, parent: Node | null, move: Move | null) => {
    const depth = parent ? parent.depth + 1 : 0;
    const cost = Math.max(0, Math.round(rules.estimate(state) + depth * LENGTH) + LOWEST);
    (shelves[cost] ??= []).push({ state, parent, move, depth });
    first = Math.min(first, cost);
  };
  keep(start, null, null);
  const known = new Set([rules.key(start)]);
  let answer: Move[] | null | undefined;
  let over = false;
  let seen = 0;

  const look = (node: Node) => {
    const { state } = node;
    if (rules.isWon(state)) {
      answer = [];
      for (let at: Node = node; at.parent; at = at.parent) answer.unshift(at.move!);
      over = true;
      return;
    }
    const sure = rules.sure?.(state);
    const moves: Move[] = sure ? [sure] : stepsOf(rules, state);
    if (!sure && rules.stock) moves.push('stock');
    for (const move of moves) {
      const next = move === 'stock' ? rules.stock!(state) : after(rules, state, move);
      if (!next) continue;
      const key = rules.key(next);
      if (known.has(key)) continue;
      known.add(key);
      keep(next, node, move);
    }
  };

  return {
    get answer() { return answer; },
    get over() { return over; },
    get seen() { return seen; },
    step(positions) {
      for (let i = 0; i < positions && !over; i++) {
        while (first < shelves.length && !shelves[first]?.length) first++;
        if (first >= shelves.length) {
          answer = null;
          over = true;
        } else if (seen === limit) {
          over = true;
        } else {
          seen++;
          look(shelves[first].pop()!);
        }
      }
    },
  };
}

export function solve(rules: Rules, state: State, limit?: number): Search {
  const search = createSearch(rules, state, limit);
  search.step(Infinity);
  return search;
}
