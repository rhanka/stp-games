import { expect, it } from 'vitest';
import { actionOf, isActing, omenOf, sinceStart } from './rhythm';

const beat = { period: 6, hot: 1, warn: 1.5 };

it('acts at each beat, before the first one too, and warns until it does', () => {
  expect(sinceStart(beat, 2, 0)).toBe(4);
  for (const time of [2, 2.9, 8.5, -3.5]) expect(isActing(beat, 2, time)).toBe(true);
  for (const time of [1.99, 3, 7.9]) expect(isActing(beat, 2, time)).toBe(false);
  expect(actionOf(beat, 2, 8.5)).toBeCloseTo(0.5);
  expect(actionOf(beat, 2, 4)).toBe(-1);
  expect([omenOf(beat, 2, 6), omenOf(beat, 2, 2.5), omenOf({ ...beat, warn: 0 }, 2, 7.9)]).toEqual([0, 0, 0]);
  expect(omenOf(beat, 2, 7.25)).toBeCloseTo(0.5);
  expect(omenOf(beat, 2, 7.99)).toBeGreaterThan(0.99);
});
