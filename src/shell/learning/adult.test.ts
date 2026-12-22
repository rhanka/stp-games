import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { isAnswer, makeProblem, recentErrors, waitAfter, waitLeft, WAITS, type Problem } from './adult';

it('asks a calculation in two steps, never the same answer twice in a row', () => {
  const random = createRandom(4);
  const seen = new Set<string>();
  let previous: Problem | null = null;
  for (let i = 0; i < 500; i++) {
    const problem = makeProblem(random, previous);
    const { first, second, third, add, answer } = problem;
    expect(first * second + (add ? third : -third)).toBe(answer);
    expect(first).toBeGreaterThan(12); // beyond the tables learned at school
    expect(second).toBeGreaterThan(5);
    expect(answer).toBeGreaterThan(0);
    expect(answer).not.toBe(previous?.answer);
    seen.add(`${first} ${second} ${third} ${add}`);
    previous = problem;
  }
  expect(seen.size).toBeGreaterThan(400);
});

it('reads the answer as it is typed', () => {
  for (const typed of ['98', ' 98 ', '9 8']) expect(isAnswer(typed, 98)).toBe(true);
  for (const typed of ['', '8', '098', '98.0', '98a', '-98']) expect(isAnswer(typed, 98)).toBe(false);
});

it('waits longer after each error, up to five minutes', () => {
  expect(waitAfter(0)).toBe(0);
  const waits = [1, 2, 3, 4, 5, 6, 50].map(waitAfter);
  expect(waits).toEqual([...WAITS, 300]);
  expect([...waits].sort((a, b) => a - b)).toEqual(waits);
});

it('counts the wait from the last error, whatever the clock does', () => {
  expect(waitLeft(0, 0, 5000)).toBe(0);
  expect(waitLeft(2, 10_000, 14_000)).toBe(11_000);
  expect(waitLeft(2, 10_000, 25_000)).toBe(0);
  expect(waitLeft(2, 10_000_000, 0)).toBe(15_000); // backwards: the whole wait, never more
  expect(recentErrors(6, 0, 10 * 60_000)).toBe(6);
  expect(recentErrors(6, 0, 16 * 60_000)).toBe(0);
});
