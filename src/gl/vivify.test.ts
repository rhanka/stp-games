import { expect, it } from 'vitest';
import { luminance } from './color';
import { vivify } from './vivify';

it('puts more colour in a colour, and none in a grey', () => {
  const [red, green, blue, alpha] = vivify([0.6, 0.4, 0.4, 0.5], 0.5);
  expect(red).toBeGreaterThan(0.6);
  expect(green).toBeLessThan(0.4);
  expect([blue, alpha]).toEqual([green, 0.5]);
  expect(vivify([0.5, 0.5, 0.5, 1], 1).map((part) => Number(part.toFixed(6)))).toEqual([0.5, 0.5, 0.5, 1]);
  expect(vivify([1, 0, 0, 1], 1)).toEqual([1, 0, 0, 1]);
  expect(luminance(vivify([0.6, 0.4, 0.4, 1], 0.3))).toBeCloseTo(luminance([0.6, 0.4, 0.4, 1]), 1);
});
