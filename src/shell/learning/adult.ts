// The question for adults: a calculation in two steps, and a wait that grows with the errors. It helps, it does not lock.
import { randomInt } from '../../core/random';

export interface Problem {
  /** `first` times `second`, then plus or minus `third`. */
  first: number;
  second: number;
  third: number;
  add: boolean;
  answer: number;
}

/** A new problem, never the same twice in a row. */
export function makeProblem(random: () => number, previous: Problem | null = null): Problem {
  for (;;) {
    const first = 13 + randomInt(random, 7); // 13 to 19
    const second = 6 + randomInt(random, 4); // 6 to 9
    const third = 13 + randomInt(random, 47); // 13 to 59
    const add = random() < 0.5;
    const answer = first * second + (add ? third : -third);
    if (answer !== previous?.answer) return { first, second, third, add, answer };
  }
}

/** Accepts spaces around or between the digits, nothing else. */
export const isAnswer = (typed: string, expected: number) => typed.replace(/\s/g, '') === String(expected);

/** Seconds to wait after each wrong answer in a row; the last one repeats. */
export const WAITS = [5, 15, 30, 60, 120, 300] as const;
/** Wrong answers older than this are forgotten. It is longer than any wait. */
const FORGET_AFTER = 15 * 60 * 1000;

/** Errors that still count. A clock moved backwards does not erase them. */
export const recentErrors = (errors: number, failedAt: number, now: number) => (now - failedAt > FORGET_AFTER ? 0 : errors);

/** Whole wait after this many errors, in seconds. */
export const waitAfter = (errors: number) => (errors > 0 ? WAITS[Math.min(errors, WAITS.length) - 1] : 0);

/** Milliseconds before the next try. Never more than the whole wait, even if the clock went backwards. */
export function waitLeft(errors: number, failedAt: number, now: number): number {
  const wait = waitAfter(recentErrors(errors, failedAt, now)) * 1000;
  return Math.max(wait - Math.max(now - failedAt, 0), 0);
}
