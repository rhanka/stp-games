import { expect, it } from 'vitest';
import { CLOSER, createFramer } from './framing';

const upright = { width: 360, height: 540, wide: false, over: { left: 0, right: 0 } };
it('shows a room whole, then closer, without losing its height nor her', () => {
  const framer = createFramer(16, 12);
  framer.fit(upright);
  expect(framer.now.tile * 16).toBeCloseTo(360, 5);
  for (let i = 0; i < 200; i++) framer.step(2, 1, false, false);
  const { now } = framer;
  expect(now.tile).toBeCloseTo((360 / 16) * CLOSER, 5);
  for (const x of [1.3, 5, 9, 14.7]) {
    for (let i = 0; i < 200; i++) framer.step(x, 1, false, false);
    const half = 180 / now.tile;
    expect(Math.abs(x - now.x)).toBeLessThan(half - 0.6);
    // Nothing beyond the walls, and the floor and the vault are both there.
    expect([now.x - half >= -1e-9, now.x + half <= 16 + 1e-9]).toEqual([true, true]);
    expect((12 - now.y) * now.tile).toBeCloseTo(270, 5);
    expect(12 * now.tile).toBeLessThan(540);
  }
  for (let i = 0; i < 60; i++) framer.step(9, 1, true, false);
  expect(now.tile * 16).toBeCloseTo(360, 5);
});
it('shows a room whole all the time on a wide screen', () => {
  const framer = createFramer(16, 12);
  framer.fit({ width: 864, height: 540, wide: true, over: { left: 0, right: 0 } });
  for (let i = 0; i < 200; i++) framer.step(14, 1, false, false);
  expect(framer.now).toEqual({ x: 8, y: 6, tile: 45 });
});
