import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { INSTANCE_FLOATS } from '../../../gl3d/scene';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import table from '../tables/eighty-days';
import { flatView, solidView } from '../testing/parts';
import { tell } from '../testing/story';
import { ORIGIN, UNIT, type View2D } from '../view2d';
import { INKS, printAt } from './eighty-days.paint';

const size = { width: 360, height: 592 };
const same = (a: ArrayLike<number>, b: Color) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 1e-5);
const [HOT, RED, ENGINE, TOWER] = ['ff5a3a', 'b3261e', '1f6a4c', 'd9bd86'].map(hex);
type Pair = readonly [number, number];
const middle = (points: readonly number[]): Pair => [0, 1].map((axis) => points.reduce((sum, value, i) => sum + (i % 2 === axis ? value : 0), 0) / (points.length / 2)) as [number, number];

/** What each view shows of the journey through a whole story: the traveller, the engine, the steamer, the way to the clock tower, and how many days. */
function story(reducedMotion: boolean) {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion }), new RecordingRenderer3D({ ...size, reducedMotion })];
  const seen: { step: number; told: boolean; ride: string; flat: Pair[]; solid: Pair[]; days: Pair; prints: boolean[]; down: boolean[] }[] = [];
  let updates = 0;
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step, told }, { sim, left }) => {
    if (updates++ % 4) return;
    r2.reset();
    flat.render(r2, null);
    const back = ([x, z]: Pair): Pair => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT];
    const discs = r2.calls.flatMap(({ method, args }) => (method === 'circle' ? [{ at: back([args[0], args[1]]), r: args[2] / UNIT, color: args[3] }] : []));
    const polys = r2.calls.flatMap(({ method, args }) => (method === 'poly' ? [{ at: back(middle(args[0])), color: args[1] }] : []));
    const disc = (r: number, color: Color) => discs.filter((one) => Math.abs(one.r - r) < 1e-6 && same(one.color, color));
    const poly = (color: Color) => polys.filter((one) => same(one.color, color));
    // In 3D, where each model of the scene has just been put.
    const put: Record<string, Float32Array[]> = {};
    r3.record({ render3d: (r) => {
      const { still } = r;
      r.still = (name, ...rest) => {
        const before = new Map(r3.batches.map((batch) => [batch, batch.count]));
        still.call(r, name, ...rest);
        const batch = r3.batches.find((one) => one.count > (before.get(one) ?? 0));
        if (batch) (put[name] ??= []).push(batch.data.slice((batch.count - 1) * INSTANCE_FLOATS, batch.count * INSTANCE_FLOATS));
      };
      try {
        view.render(r, null);
      } finally {
        r.still = still;
      }
    } });
    const place = (at: Float32Array): Pair => [at[3], at[11]];
    const [tower] = poly(TOWER);
    const angle = Math.atan2(tower.at[0], 5 - tower.at[1]) - (6 * Math.PI) / 180;
    const [planet] = put.planet;
    seen.push({
      step, told, ride: sim.balls.find(({ rail }) => rail?.ride)?.rail?.part.id ?? '',
      flat: [disc(0.18, HOT)[0].at, poly(ENGINE)[0].at, disc(0.2, RED)[0].at, [Math.cos(angle), Math.sin(angle)]],
      solid: [place(put.dot.at(-1)!), place(put.engine[0]), [place(put.ship[0])[0] + 0.28, place(put.ship[0])[1]], [planet[0], planet[1]]],
      days: [disc(0.075, HOT).length, put.dot.length - 1],
      prints: INKS.map((ink, n) => poly(ink).some(({ at }) => Math.hypot(at[0] - printAt(n)[0], at[1] - printAt(n)[1]) < 0.4)),
      down: INKS.map((_, n) => step > 0 || told || left.find(({ id }) => id === `stamp${n + 1}`)?.count === 0),
    });
  });
  return seen;
}
/** Told once for all the tests. */
const [lively, calm] = [story(false), story(true)];
const alike = (seen: typeof lively, far = 0.02) => {
  for (const { flat, solid, step, told, ride } of seen) flat.forEach((pair, i) => expect(Math.hypot(pair[0] - solid[i][0], pair[1] - solid[i][1]), `${['traveller', 'engine', 'steamer', 'planet'][i]}, step ${step} ${told} ${ride}: ${pair} ${solid[i]}`).toBeLessThan(far));
};

it('has the traveller, the train, the steamer and the planet at the same place in both views, at every moment of the story', () => {
  alike(lively);
  const goes = (i: number) => new Set(lively.map(({ solid }) => solid[i].map((n) => n.toFixed(2)).join())).size;
  for (const i of [0, 1, 3]) expect(goes(i)).toBeGreaterThan(20); // and they do move
});

it('counts the same days in both views: the first in London, and all of the eighty at the end', () => {
  for (const { days: [flat, solid] } of lively) expect(flat).toBe(solid);
  expect(lively[0].days[0]).toBe(1);
  expect(lively.at(-1)!.days[0]).toBe(80);
  for (let i = 1; i < lively.length; i++) expect(lively[i].days[0]).toBeGreaterThanOrEqual(lively[i - 1].days[0]);
});

it('has no middle in the journey with reduced motion, in both views', () => {
  alike(calm);
  expect(new Set(calm.map(({ days }) => days[0])).size).toBeLessThanOrEqual(5);
});

it('prints on the passport what the stamps have done, and nothing before', () => {
  for (const { prints, down } of lively) expect(prints).toEqual(down);
  expect(lively[0].prints).toEqual([false, false, false]);
});
