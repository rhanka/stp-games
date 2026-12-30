import { expect, it } from 'vitest';
import { wakeTracker } from './wake';

it('merges overlapping glides by boat and expires the oldest trail first', () => {
  const wake = wakeTracker();
  const pose = (x: number, y: number, vertical: boolean) =>
    ({ x, y, vertical, length: 2, ring: 0, selected: false });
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
