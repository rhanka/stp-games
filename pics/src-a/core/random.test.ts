import { expect, it } from 'vitest';
import { chance, createRandom } from './random';

it('gives the same numbers as ever for a seed: rounds that are kept, and dates, depend on them', () => {
  const random = createRandom(1);
  expect([random(), random(), random()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
});

it('gives a number of its own to each group of numbers, spread evenly from 0 to 1, whatever the order in which they are asked', () => {
  const tenths = Array.from({ length: 10 }, () => 0);
  const seen = new Set<number>();
  for (let a = -20; a < 20; a++) {
    for (let b = 0; b < 50; b++) {
      const number = chance(a, b, 7);
      expect(chance(a, b, 7)).toBe(number);
      tenths[Math.floor(number * 10)]++;
      seen.add(number);
    }
  }
  expect(seen.size).toBe(2000);
  for (const count of tenths) expect(Math.abs(count - 200)).toBeLessThan(60);
  // The order counts, and so does a small part of one.
  expect(new Set([chance(1, 2), chance(2, 1), chance(1, 2, 0), chance(1.5, 2), chance(1)]).size).toBe(5);
});
