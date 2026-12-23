/** How hard a level is, and whether it is worth playing. Runs when levels are made and in the tests, never in the page. */
import { createRandom, randomInt } from '../core/random';
import { type Rules, solve } from './rules';

export interface Measure {
  /** Moves of the shortest answer. */
  readonly length: number;
  /** Positions that can be reached. */
  readonly states: number;
  /** Moves of the answer where another move, just as legal, makes the way longer or loses. */
  readonly traps: number;
  /** Of them, those where the other move can lose the level. */
  readonly fatal: number;
  /** Useful choices on average, and the share of the moves that are forced. */
  readonly choices: number;
  readonly forced: number;
}

/** Everything about a level, or null when it has more than `limit` positions, or no answer. */
export function measure(rules: Rules, limit = 60_000): Measure | null {
  const key = (state: string) => rules.key?.(state) ?? state;
  const states = [rules.start];
  const names = new Map([[key(rules.start), 0]]);
  const before: number[][] = [[]];
  const after: number[][] = [];
  const ends: number[] = [];
  for (let at = 0; at < states.length; at++) {
    if (states.length > limit) return null;
    const next = new Set<number>();
    if (rules.isDone(states[at])) ends.push(at);
    else if (!rules.isLost?.(states[at])) for (const state of rules.next(states[at])) {
      const name = key(state);
      let index = names.get(name);
      if (index === undefined) {
        index = states.length;
        names.set(name, index);
        states.push(state);
        before.push([]);
      }
      if (!next.has(index)) before[index].push(at);
      next.add(index);
    }
    after.push([...next]);
  }
  // From the ends back: how far each position is from the nearest one.
  const far = new Float64Array(states.length).fill(Infinity);
  const queue = [...ends];
  for (const end of ends) far[end] = 0;
  for (let i = 0; i < queue.length; i++) for (const one of before[queue[i]]) {
    if (far[one] !== Infinity) continue;
    far[one] = far[queue[i]] + 1;
    queue.push(one);
  }
  if (far[0] === Infinity) return null;
  let [at, traps, fatal, forced, choices] = [0, 0, 0, 0, 0];
  while (far[at] > 0) {
    const others = after[at].filter((one) => far[one] >= far[at]);
    if (others.length > 0) traps++;
    if (others.some((one) => far[one] === Infinity)) fatal++;
    if (after[at].length === 1) forced++;
    choices += after[at].length;
    at = after[at].find((one) => far[one] === far[at] - 1)!;
  }
  const length = far[0];
  return { length, states: states.length, traps, fatal, choices: length ? choices / length : 0, forced: length ? forced / length : 0 };
}

/** One number to put levels in order: long, with false ways, with choices, in a large space. */
export const hardness = ({ length, traps, fatal, choices, states }: Measure): number =>
  length + 0.8 * traps + 0.5 * fatal + 2 * Math.log2(Math.max(choices, 1)) + 1.5 * Math.log10(states);

/** Share of the rounds that a player wins who takes any legal move, within twice the shortest answer. */
export function luck(rules: Rules, length: number, tries = 60, seed = 1): number {
  const random = createRandom(seed);
  let won = 0;
  for (let i = 0; i < tries; i++) {
    let state = rules.start;
    for (let move = 0; move < 2 * length && !rules.isDone(state); move++) {
      const next = rules.next(state);
      if (next.length === 0) break;
      state = next[randomInt(random, next.length)];
    }
    if (rules.isDone(state)) won++;
  }
  return won / tries;
}
export { solve };
