import { expect, it } from 'vitest';
import { flow, rotate, sides } from './flow';

it('turns both ways and respects symmetry', () => {
  expect(sides.map((s) => rotate(s))).toEqual([2, 4, 8, 1]);
  expect(rotate(3, -1)).toBe(9);
  expect(rotate(5, 2)).toBe(5);
  expect(rotate(15)).toBe(15);
});

it('visits a loop once, by shortest distance', () => {
  expect(flow(2, [6, 12, 3, 9], 0)).toEqual({ distance: [0, 1, 1, 2], leaks: [0, 0, 0, 0], order: [0, 1, 2, 3] });
});

it('never wraps rows, crosses gaps or follows a one-sided port', () => {
  expect(flow(2, [2, 6, 8, 0], 0)).toMatchObject({ distance: [0, -1, -1, -1], leaks: [2, 6, 8, 0] });
  expect(flow(2, [0, 8], 0).order).toEqual([]);
});

it('records each incoming side and clears dry branches without wrapping vertically', () => {
  const inlet = [0, 0, 0, 0];
  flow(2, [6, 12, 3, 9], 0, inlet);
  expect(inlet).toEqual([0, 8, 1, 1]);
  expect(flow(2, [1, 4, 4, 1], 0, inlet).leaks).toEqual([1, 0, 4, 0]);
  expect(inlet).toEqual([0, 0, 0, 0]);
  expect(flow(2, [2, 8, 2, 8], 0)).toMatchObject({ distance: [0, 1, -1, -1], leaks: [0, 0, 0, 0] });
});
