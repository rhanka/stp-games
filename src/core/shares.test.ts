import { expect, it } from 'vitest';
import { shareOf, sharesFor } from './shares';

it('has one share for a short list, and shares of about the same size for a long one', () => {
  expect([0, 1, 24, 25, 72, 73, 90, 200].map(sharesFor)).toEqual([1, 1, 1, 2, 3, 4, 4, 9]);
  const names = Array.from({ length: 200 }, (_, index) => `made-up-${index}`);
  const shares = sharesFor(names.length);
  const counts = Array.from({ length: shares }, (_, share) => names.filter((name) => shareOf(name, shares) === share).length);
  expect(counts.reduce((sum, count) => sum + count)).toBe(200);
  expect(Math.min(...counts)).toBeGreaterThan(10);
  expect(Math.max(...counts)).toBeLessThan(60);
  expect(names.every((name) => shareOf(name, 1) === 0)).toBe(true);
});
