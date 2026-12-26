import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import table from '../tables/eighty-days';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import { FLAT_TOOLS, type FlatView } from '../flat';
import { ORIGIN, UNIT } from '../place';
import type { View2D } from '../view2d';
import { eightyDaysFlat } from './eighty-days.flat';
import { SKIES } from './eighty-days.journey';
import { INKS, printAt } from './eighty-days.paint';

const size = { width: 360, height: 592 };
const same = (a: ArrayLike<number>, b: Color) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 1e-5);
const [HOT, RED, ENGINE, WAGON, TOWER] = ['ff5a3a', 'b3261e', '2f6a5c', '2f8f96', 'd9bd86'].map(hex);
type Pair = readonly [number, number];
const middle = (points: readonly number[]): Pair => [0, 1].map((axis) => points.reduce((sum, value, i) => sum + (i % 2 === axis ? value : 0), 0) / (points.length / 2)) as [number, number];
/** The place of the wagon, from the side that stays when it leans: the other one comes nearer. */
const wagonAt = ([ax, az, bx, bz]: readonly number[]): Pair => {
  const long = Math.hypot(bx - ax, bz - az);
  return [(ax + bx) / 2 + (0.47 * (bz - az)) / long, (az + bz) / 2 - (0.47 * (bx - ax)) / long];
};

/** What each view shows of the journey through a whole story: the traveller, the engine, the steamer, the way to the clock tower, the wagon, and how many days. */
function story(reducedMotion: boolean, last?: number) {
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
    const polys = r2.calls.flatMap(({ method, args }) => (method === 'poly' ? [{ at: back(middle(args[0])), points: [0, 2].flatMap((i) => back([args[0][i], args[0][i + 1]])), color: args[1] }] : []));
    const disc = (r: number, color: Color) => discs.filter((one) => Math.abs(one.r - r) < 1e-6 && same(one.color, color));
    const poly = (color: Color) => polys.filter((one) => same(one.color, color));
    // In 3D, where each model of the scene has just been put.
    const put = placed(view, r3);
    const place = (at: Float32Array): Pair => [at[3], at[11]];
    const [tower] = poly(TOWER);
    const angle = Math.atan2(tower.at[0], 5 - tower.at[1]) - (6 * Math.PI) / 180;
    const [planet] = [0, 1, 2, 3].flatMap((n) => put[`planet ${n}`] ?? []);
    seen.push({
      step, told, ride: sim.balls.find(({ rail }) => rail?.ride)?.rail?.part.id ?? '',
      flat: [disc(0.18, HOT)[0].at, poly(ENGINE).at(-1)!.at, disc(0.2, RED)[0].at, [Math.cos(angle), Math.sin(angle)], wagonAt(poly(WAGON)[0].points)],
      solid: [place(put.dot.at(-1)!), place(put.engine[0]), [place(put.ship[0])[0] + 0.28, place(put.ship[0])[1]], [planet[0], planet[1]], place(put.wagon[0])],
      days: [disc(0.075, HOT).length, put.dot.length - 1],
      prints: INKS.map((ink, n) => poly(ink).some(({ at }) => Math.hypot(at[0] - printAt(n)[0], at[1] - printAt(n)[1]) < 0.4)),
      down: INKS.map((_, n) => step > 0 || told || left.find(({ id }) => id === `stamp${n + 1}`)?.count === 0),
    });
  }, 'calm', last);
  return seen;
}
/** Told once for all the tests. The third one ends inside its last turn. */
const [lively, calm, early] = [story(false), story(true), story(false, 40)];
const alike = (seen: typeof lively, far = 0.02) => {
  for (const { flat, solid, step, told, ride } of seen) flat.forEach((pair, i) => expect(Math.hypot(pair[0] - solid[i][0], pair[1] - solid[i][1]), `${['traveller', 'engine', 'steamer', 'planet', 'wagon'][i]}, step ${step} ${told} ${ride}: ${pair} ${solid[i]}`).toBeLessThan(far));
};

it('has the traveller, the train, the steamer and the planet at the same place in both views, at every moment of the story', () => {
  alike(lively);
  alike(early);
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

it('ends inside the last turn with a short movement, never a jump: the planet goes on to London from where it is', () => {
  const at = early.findIndex(({ told }) => told);
  const angles = early.slice(at - 1).map(({ solid }) => Math.atan2(solid[3][1], solid[3][0]));
  const turns = angles.slice(1).map((angle, i) => Math.abs(Math.atan2(Math.sin(angle - angles[i]), Math.cos(angle - angles[i]))));
  expect(Math.abs(angles[0])).toBeGreaterThan(1); // most of the turn is still to come
  expect(Math.max(...turns)).toBeLessThan(0.3); // in four updates
  expect(turns.filter((turn) => turn > 0.01).length).toBeGreaterThan(5);
  // A sample is four updates: all of it is over in less than a second.
  expect(turns.slice(15).every((turn) => turn < 1e-6)).toBe(true);
  expect(early.at(-1)!.solid.slice(0, 1).concat(early.at(-1)!.solid.slice(3, 4))).toEqual(lively.at(-1)!.solid.slice(0, 1).concat(lively.at(-1)!.solid.slice(3, 4)));
  for (let i = 1; i < early.length; i++) expect(early[i].days[0]).toBeGreaterThanOrEqual(early[i - 1].days[0]);
  expect(early.at(-1)!.days).toEqual([80, 80]);
});

/** A moment of the journey, with nothing on its way. */
const moment = (more: Partial<FlatView> = {}): FlatView => ({ wide: false, time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0, on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, hit: () => 0, ...more });

it('shows the three bands of the sky at the side of the planet', () => {
  const look = eightyDaysFlat(FLAT_TOOLS);
  SKIES.slice(0, 4).forEach((tones, step) => {
    const polys: { points: number[]; color: Color }[] = [];
    const none = () => {};
    look.behind!({ disc: none, line: none, poly: (points, color) => void polys.push({ points: [...points], color }), mix: (from) => from, withAlpha: (color) => color }, moment({ step: step === 3 ? 3 : step, since: step === 3 ? 0 : 1e9, left: () => 1 }));
    const inside = ({ points }: { points: number[] }, x: number, z: number) => {
      const sides = points.flatMap((_, i) => (i % 2 ? [] : [(points[(i + 2) % points.length] - points[i]) * (z - points[i + 1]) - (points[(i + 3) % points.length] - points[i + 1]) * (x - points[i])]));
      return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
    };
    // From the top of the shortest screen to the quay, at its edge.
    const tones2D = Array.from({ length: 46 }, (_, i) => polys.filter((poly) => inside(poly, 9, -0.6 + i * 0.1)).at(-1)!.color);
    for (const tone of tones) expect(tones2D.filter((color) => same(color, hex(tone))).length, `${step} ${tone}`).toBeGreaterThan(10);
  });
});

it('makes no colour and no shape in a frame', () => {
  const look = eightyDaysFlat(FLAT_TOOLS);
  const ink = hex('000000');
  for (const step of [0, 1, 2, 3]) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({ step, time: (time += STEP), since: 1 + time, age: () => time });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
    }), `step ${step}`).toEqual([]);
  }
});
