import { expect, it, vi } from 'vitest';
import type { Renderer3D } from '../../../gl3d/types';
import { track } from '../testHands';
import { createRidge } from './ridge';

it('finishes one strip of snow at most in a frame, the nearest first, until the picture is whole', () => {
  const ridge = createRidge(track(), () => {}), seen = new Map<string, number>();
  let fresh = 0, drawn = 0;
  const r = { still(name: string, _make: unknown, _draw: unknown, model: { revision: number }) { drawn++; if (seen.get(name) !== model.revision) { fresh++; seen.set(name, model.revision); } } } as unknown as Renderer3D;
  const frame = (s: number, way = 0) => { fresh = drawn = 0; ridge.draw(r, s, way, false); return { fresh, drawn }; };
  ridge.prime(5);
  expect(frame(5).drawn).toBeGreaterThan(0);
  let most = 0, whole = 0;
  for (let i = 0; i < 3000; i++) { const now = frame(5); most = Math.max(most, now.fresh); whole = Math.max(whole, now.drawn); }
  expect(most).toBeLessThanOrEqual(1);
  expect(whole).toBeGreaterThan(4);
  // A jump to another place of the run: the picture comes back strip by strip.
  const far = Array.from({ length: 3000 }, () => frame(1300, track().ways.findIndex(({ spec }) => spec.id === 'end')));
  expect(Math.max(...far.map((one) => one.fresh))).toBeLessThanOrEqual(1);
  expect(far.at(-1)!.drawn).toBeGreaterThan(4);
});

it('misses no strip of the picture in the race, by both ways of the fork and through changes of quality, when there is no time to prepare any', () => {
  const { ways } = track(), end = ways.at(-1)!.to, branches = ways.filter(({ from, to }) => from > 0 && to < end);
  expect(branches.length).toBeGreaterThan(1);
  let now = 0, pace = 0;
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += pace));
  for (const branch of branches) {
    const late = createRidge(track(), () => {}), ready = createRidge(track(), () => {});
    for (let s = 5; s < end - 1; s += 31) {
      const way = ways.findIndex((one) => s >= one.from && s < one.to && (one === branch || one.to <= branch.from || one.from >= branch.to)), low = Math.floor(s / 200) % 2 > 0;
      const picture = (ridge: ReturnType<typeof createRidge>, whole: boolean) => { let strips = 0; ridge.draw({ still() { strips++; } } as unknown as Renderer3D, s, way, low, whole); return strips; };
      // The clock stands still: as many frames as it takes, each with all its time.
      pace = 0;
      let settled = 0;
      for (let i = 0; i < 16; i++) settled = picture(ready, false);
      // Each look at the clock is a second later: not one row is made ahead of its time.
      pace = 1000;
      expect(picture(late, true), `${branch.spec.id} ${s}`).toBe(settled);
    }
  }
  clock.mockRestore();
});
