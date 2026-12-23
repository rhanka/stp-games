import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import type { Color } from '../../../gl/types';
import { hex } from '../kit';
import table from '../tables/twenty-thousand-leagues';
import { flatView, solidView } from '../testing/parts';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';

const size = { width: 360, height: 592 };
const same = (a: ArrayLike<number>, b: Color) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 1e-5);
const [RED, BLUE, PEARL] = ['d8361f', '0c3a5c', 'fbf6ee'].map(hex);
const GAUGE = [-0.4, 16.4];
/** Place of the colour in what the card gets for one thing. */
const COLOR = 16;

/** What each view says of the depth, through a whole story: how much of the blue is there, the way of the needle, the pearl. */
function story(reducedMotion: boolean) {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion }), new RecordingRenderer3D({ ...size, reducedMotion })];
  const seen: { step: number; told: boolean; rides: boolean; shut: boolean; flat: number[]; solid: number[]; pearl: [boolean, boolean] }[] = [];
  let updates = 0;
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step, told }, { sim }) => {
    if (updates++ % 4) return;
    r2.reset();
    flat.render(r2, null);
    r3.record({ render3d: (r) => view.render(r, null) });
    const lines = r2.calls.flatMap(({ method, args }) => (method === 'line' && same(args[5], RED) ? [args] : []));
    expect(lines).toHaveLength(1);
    const [[x1, y1, x2, y2]] = lines;
    const blue = r2.calls.flatMap(({ method, args }) => (method === 'poly' && same(args[1], BLUE) ? [args[1][3] / 0.76] : []))[0] ?? 0;
    // Things and models at their place in the world, without the shapes that each model is made of: a whole story of them takes too long.
    const things = r3.batches.flatMap(({ data, count, shape }) => Array.from({ length: count }, (_, i) => ({ shape, at: data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS) })));
    const [tip] = things.filter(({ shape, at }) => shape === 'still' && Math.hypot(at[3] - GAUGE[0], at[11] - GAUGE[1]) < 0.01);
    const way = (x: number, y: number) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
    const light = moodOf(r3.look!).key.color[0];
    const is = (id: string) => sim.on[sim.world.byId[id].index];
    seen.push({
      step, told, rides: sim.balls.some(({ rail }) => rail?.part.id === 'salon'), shut: is('clam'),
      flat: [blue, ...way(x2 - x1, y2 - y1)], solid: [(1.9 - light) / (1.9 - 0.66), ...way(tip.at[0], tip.at[8])],
      pearl: [
        r2.calls.some(({ method, args }) => method === 'circle' && same(args[3], PEARL)),
        things.some(({ shape, at }) => shape === 'mesh' && same(at.subarray(COLOR), PEARL) && Math.hypot(at[3] + 3.1, at[11] - 6.3) < 0.4),
      ],
    });
  });
  return seen;
}
/** Told once for all the tests. */
const [lively, calm] = [story(false), story(true)];

it('goes down with the ship, stays in the deep and comes back to the light at the same moment as the view in 3D, gauge and blue', () => {
  const seen = lively;
  for (const { flat, solid, step, told } of seen) flat.forEach((value, i) => expect(Math.abs(value - solid[i]), `step ${step} ${told}: ${flat} ${solid}`).toBeLessThan(0.02));
  const between = (from: typeof seen) => new Set(from.map(({ flat: [blue] }) => blue).filter((blue) => blue > 0.02 && blue < 0.98)).size;
  // Little by little, in the ride and at the end; at rest in all the others.
  expect(between(seen.filter(({ step, rides }) => step === 0 && rides))).toBeGreaterThan(10);
  expect(between(seen.filter(({ told }) => told))).toBeGreaterThan(10);
  expect(between(seen.filter(({ step, told }) => step > 0 && !told))).toBe(0);
  expect(seen[0].flat[0]).toBe(0);
  expect(seen.at(-1)!.flat[0]).toBe(0);
});

it('has no middle in the dive with reduced motion, in both views', () => {
  for (const { flat, solid } of calm) {
    expect([0, 1]).toContain(flat[0]);
    flat.forEach((value, i) => expect(Math.abs(value - solid[i])).toBeLessThan(0.02));
  }
});

it('shows the pearl once the shell opens, and nothing of it before, in both views', () => {
  const seen = lively;
  expect(new Set(seen.map(({ shut }) => shut)).size).toBe(2);
  for (const { shut, pearl } of seen) expect(pearl).toEqual([!shut, !shut]);
});
