import { expect, it } from 'vitest';
import { createFixedStep, STEP } from './loop';

function count(frames: number[]) {
  let steps = 0;
  const fixed = createFixedStep(() => steps++);
  frames.forEach(fixed.advance);
  return steps;
}

it('runs 60 steps per second whatever the screen rate', () => {
  for (const rate of [30, 60, 90, 120, 144]) {
    expect(Math.abs(count(Array(rate * 10).fill(1 / rate)) - 600), `${rate} Hz`).toBeLessThanOrEqual(1);
  }
});

it('drops the backlog after a stall', () => {
  expect(count([30])).toBe(Math.floor(0.1 / STEP + 1e-9));
  expect(count([-1])).toBe(0);
});
