import { expect, it } from 'vitest';
import { detectSwipe } from './input';

it('detects the four directions', () => {
  expect(detectSwipe(50, 5, 0.2)).toBe('right');
  expect(detectSwipe(-50, 5, 0.2)).toBe('left');
  expect(detectSwipe(5, 50, 0.2)).toBe('down');
  expect(detectSwipe(5, -50, 0.2)).toBe('up');
});

it('ignores taps, slow drags and diagonals', () => {
  expect(detectSwipe(10, 0, 0.1)).toBeNull();
  expect(detectSwipe(80, 0, 1)).toBeNull();
  expect(detectSwipe(50, 45, 0.2)).toBeNull();
});
