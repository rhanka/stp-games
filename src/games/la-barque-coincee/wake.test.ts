import { expect, it } from 'vitest';
import { wakeTracker } from './wake';

const pose = (x: number, y: number, vertical: boolean) =>
  ({ x, y, vertical, length: 2, ring: 0, selected: false });

it('merges overlapping glides by boat and expires the oldest trail first', () => {
  const wake = wakeTracker();
  wake.sample([pose(1, 2, false), pose(4, 1, true)], 0);
  for (let i = 1; i <= 20; i++) {
    wake.sample([pose(1 + i / 25, 2, false), pose(4, 1 + i / 25, true)], i / 50);
  }
  expect(wake.trails).toEqual([
    { boat: 0, from: 1, to: 1.8, end: 0.4 },
    { boat: 1, from: 1, to: 1.8, end: 0.4 },
  ]);

  wake.sample([pose(1.9, 2, false), pose(4, 1.8, true)], 0.45);
  wake.expire(1.91);
  expect(wake.trails).toEqual([{ boat: 0, from: 1, to: 1.9, end: 0.45 }]);
});

it.each([30, 12])('joins samples at %i FPS and forgets both the trail and the starting point on reset', fps => {
  const wake = wakeTracker();
  wake.sample([pose(1, 2, false)], 0);
  wake.sample([pose(2, 2, false)], 1 / fps);
  wake.sample([pose(3, 2, false)], 2 / fps);
  expect(wake.trails).toEqual([{ boat: 0, from: 1, to: 3, end: 2 / fps }]);
  wake.reset();
  wake.sample([pose(1, 2, false)], 3 / fps);
  expect(wake.trails).toEqual([]);
  wake.sample([pose(2, 2, false)], 4 / fps);
  expect(wake.trails).toEqual([{ boat: 0, from: 1, to: 2, end: 4 / fps }]);
});
