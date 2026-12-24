/** What the automatic player says of a deal: the numbers of the quality floor. For the tests, and to choose the deals; no player downloads it. */
import { createRandom, randomInt } from '../../core/random';
import { play, type Rules, type State, stepsOf } from '../rules';
import { solve } from '../search';

/** Somebody who plays whatever is possible, and touches the stock when nothing is. True when the round is won. */
export function careless(rules: Rules, start: State, seed: number): boolean {
  const random = createRandom(seed);
  const seen = new Set<string>();
  let state: State | null = start;
  for (let turn = 0; state && turn < 400; turn++) {
    if (rules.isWon(state)) return true;
    seen.add(rules.key(state));
    const now: State = state;
    const next = stepsOf(rules, now).map((step) => play(rules, now, step)!).filter((other) => !seen.has(rules.key(other)));
    state = next.length > 0 ? next[randomInt(random, next.length)] : rules.stock?.(now) ?? null;
  }
  return false;
}
/** Share of the rounds that such a player wins. */
export const luck = (rules: Rules, start: State, rounds = 20): number =>
  Array.from({ length: rounds }, (_, i) => careless(rules, start, i + 1)).filter(Boolean).length / rounds;

/** The way that the search finds: how long it is, and on how many of its positions there is something to choose. */
export function measure(rules: Rules, start: State, limit?: number) {
  const { answer, seen } = solve(rules, start, limit);
  if (!answer) return null;
  let [state, open, wide, all] = [start, 0, 0, 0];
  for (const move of answer) {
    // What the game proposes without a thought is not a choice.
    if (!rules.sure?.(state)) {
      const choices = stepsOf(rules, state).length + (rules.stock?.(state) ? 1 : 0);
      open++;
      all += choices;
      if (choices > 1) wide++;
    }
    state = play(rules, state, move)!;
  }
  return { answer, seen, moves: answer.length, choices: all / open, open: wide / open };
}

/** How many hints lead from a deal to the moment when the game can finish by itself. */
export function hintsOf(rules: Rules, start: State): number {
  let state = start;
  let hints = 0;
  for (const move of solve(rules, start).answer!) {
    if (rules.finish?.(state)) break;
    state = play(rules, state, move)!;
    hints++;
  }
  return hints;
}
