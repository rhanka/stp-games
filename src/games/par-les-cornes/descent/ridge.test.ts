import { expect, it } from 'vitest';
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
