import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { UNIT } from '../place';
import table from '../tables/theseus';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import { CUES, INWARD, OARS, OUTWARD, SPOOL } from './theseus.journey';
import { theseusFlat } from './theseus.flat';
import { AMBER, CREAM, GOLD, RED } from './theseus.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);
const moment = (more: Partial<FlatView> = {}): FlatView => ({
  time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0,
  on: () => true, age: () => 1e9, reached: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more,
});
type Drawn = { kind: 'disc' | 'line' | 'poly'; color: Color; at: readonly number[] };
const recorded = (draw: (b: Brush, view: FlatView) => void, view: FlatView) => {
  const calls: Drawn[] = [];
  draw({
    disc: (x, z, r, color) => void calls.push({ kind: 'disc', color, at: [x, z, r] }),
    line: (x1, z1, x2, z2, width, color) => void calls.push({ kind: 'line', color, at: [x1, z1, x2, z2, width] }),
    poly: (points, color) => void calls.push({ kind: 'poly', color, at: [...points] }),
    mix: (from) => from,
    withAlpha: (color) => color,
  }, view);
  return calls;
};
const middle = (points: readonly number[], axis: 0 | 1) => {
  const values = points.filter((_, i) => i % 2 === axis);
  return (Math.min(...values) + Math.max(...values)) / 2;
};

it('shows the same sail and the same sleep as in 3D in a whole story', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  let [checked, updates, moving, slept] = [0, 0, false, false];
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { told }) => {
    if (updates++ % 12 && !told) return;
    r2.reset();
    flat.render(r2, null);
    const shown = placed(view, r3);
    const [m] = shown.sail;
    const tall3 = (Math.hypot(m[1], m[5], m[9]) - 0.14) / (1.62 - 0.14);
    const cloth = r2.calls.filter(({ method, args }) => method === 'poly' && same(args[1] as Color, CREAM) && (args[0] as number[]).length === 8)
      .map(({ args }) => args[0] as readonly number[]).find((p) => p[1] === p[3] && p[5] === p[7] && p[4] - p[6] > (p[2] - p[0]) * 1.1)!;
    const tall2 = ((cloth[5] - cloth[1]) / UNIT / 0.82 - 0.16) / (1.7 - 0.16);
    expect(tall2).toBeCloseTo(tall3, 2);
    if (tall3 > 0.1 && tall3 < 0.9) moving = true;
    if (shown.asleep) slept = true;
    checked++;
  });
  expect(checked).toBeGreaterThan(15);
  expect([moving, slept]).toEqual([true, true]);
});

it('draws the three marks of each way on their lines, and only the next one in amber', () => {
  const look = theseusFlat(FLAT_TOOLS);
  for (const [step, way] of [[1, INWARD], [2, OUTWARD]] as const) for (let done = 0; done < 3; done++) {
    const calls = recorded(look.things!, moment({ step, left: (id) => (way.findIndex((one) => one.id === id) >= done ? 1 : 0) }));
    const amber = calls.filter(({ kind, color }) => kind === 'poly' && same(color, AMBER));
    expect(amber).toHaveLength(1);
    expect([middle(amber[0].at, 0), middle(amber[0].at, 1)].map((v) => +v.toFixed(3))).toEqual(way[done].at.map((v) => +v.toFixed(3)));
  }
});

it('lays the thread behind the ball on the way in, and winds it up on the way out', () => {
  const look = theseusFlat(FLAT_TOOLS);
  const long = (view: FlatView) => recorded(look.things!, view).filter(({ kind, color, at }) => kind === 'line' && same(color, RED) && at[4] === 0.13)
    .reduce((sum, { at }) => sum + Math.hypot(at[2] - at[0], at[3] - at[1]), 0);
  const inward = [0, 1, 2, 3].map((done) => long(moment({ step: 1, left: (id) => (INWARD.findIndex((one) => one.id === id) >= done ? 1 : 0) })));
  const outward = [0, 1, 2].map((done) => long(moment({ step: 2, left: (id) => (OUTWARD.findIndex((one) => one.id === id) >= done ? 1 : 0), reached: () => 9 })));
  expect(inward[0]).toBe(0);
  expect(inward).toEqual([...inward].sort((a, b) => a - b));
  expect(outward).toEqual([...outward].sort((a, b) => b - a));
  expect(outward[2]).toBeGreaterThan(0);
});

it('puts one ring on the next target of every chapter', () => {
  const look = theseusFlat(FLAT_TOOLS);
  table.story.forEach(({ goals }, step) => goals.forEach(({ id }) => {
    const rings = recorded(look.roofs!, moment({ step, left: (one) => (one === id ? 1 : 0) })).filter(({ color }) => same(color, GOLD));
    expect(rings, id).toHaveLength(1);
    const place = id === 'spool' ? [SPOOL[0] + 0.1, SPOOL[1]] : [CUES[id][0], CUES[id][2]];
    expect(rings[0].at.slice(0, 2), id).toEqual(place);
  }));
  expect(OARS).toHaveLength(3);
  expect(recorded(look.roofs!, moment({ step: 3, told: 1 }))).toEqual([]);
});

it('makes no colour and no shape in a frame', () => {
  const look = theseusFlat(FLAT_TOOLS);
  const ink = hex('000000');
  const riding = { s: 4, rail: { len: 10 } } as never;
  const ball = { live: true, x: 0, z: 12 } as never;
  for (const wide of [false, true]) for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 0.4]] as const) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({
        wide, step, told, ball: () => ball, time: (time += STEP), since: 0.2 + time, age: () => time, reached: () => time,
        left: (id) => (['s2', 's3', 't3', 'ship'].includes(id) ? 1 : 0), riding: (rail) => (step === 3 && rail === 'ship' ? riding : undefined),
      });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
      look.roofs!(b, view);
    }), `step ${step} told ${told}`).toEqual([]);
  }
});
