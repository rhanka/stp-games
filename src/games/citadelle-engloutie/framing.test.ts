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
    expect(12 * now.tile).toBeLessThanOrEqual(540 + 1e-9);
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
it('keeps twelve metres of a higher room in view, and goes up with her', () => {
  for (const shape of [upright, { width: 864, height: 540, wide: true, over: { left: 0, right: 0 } }]) {
    const framer = createFramer(16, 21);
    framer.fit(shape);
    expect(21 * framer.now.tile).toBeLessThanOrEqual(540 + 1e-9);
    for (const y of [1, 5, 9, 17]) {
      for (let i = 0; i < 200; i++) framer.step(5, 1, false, false, null, y);
      const { now } = framer;
      expect(now.tile).toBeCloseTo(45, 5);
      expect([now.y - 6 >= -1e-6, now.y + 6 <= 21 + 1e-6, y > now.y - 6, y + 2 < now.y + 6]).toEqual([true, true, true, true]);
    }
  }
});
it('goes to what it is asked to look at, then comes back to her; without glides it shows the whole room', () => {
  const framer = createFramer(16, 12);
  framer.fit(upright);
  const steps = (count: number, look: number | null, still = false) => { for (let i = 0; i < count; i++) framer.step(14, 1, false, still, look); };
  const sees = (x: number) => Math.abs(x - framer.now.x) < 180 / framer.now.tile;
  steps(200, null);
  expect([sees(14), sees(3)]).toEqual([true, false]);
  steps(60, 3);
  expect([sees(14), sees(3)]).toEqual([false, true]);
  steps(80, null);
  expect(sees(14)).toBe(true);
  steps(1, 3, true);
  expect([sees(14), sees(3)]).toEqual([true, true]);
});
