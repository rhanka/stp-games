import { expect, it } from 'vitest';
import { placeWide } from '../shell/placeBoard';
import { readable } from './readable';

it('keeps a text at 12 CSS pixels and a button at 44 on a phone of 740 x 360 held flat, and changes nothing where there is room', () => {
  const { scale: pixels } = placeWide({ width: 716, height: 336 }, 494);
  expect(pixels).toBeLessThan(0.7);
  for (const size of [9, 12, 15, 40]) expect(readable({ pixels }, size) * pixels).toBeGreaterThanOrEqual(11.99);
  expect(readable({ pixels }, 60, 44) * pixels).toBeCloseTo(44, 5);
  expect(readable({ pixels }, 46)).toBe(46);
  expect(readable({ pixels: 1.57 }, 12)).toBe(12);
  expect(readable({}, 13)).toBe(13);
});
