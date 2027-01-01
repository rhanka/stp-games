import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { ORIGIN, UNIT } from '../place';
import { riding } from '../rules';
import table from '../tables/arabian-nights';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import { arabianNightsFlat } from './arabian-nights.flat';
import { AMBER, CREAM, CRIMSON, NIGHT, SANDSTONE } from './arabian-nights.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);

const moment = (more: Partial<FlatView> = {}): FlatView => ({
  time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0,
  on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more,
});

it('puts the flying carpet, rock and Roc egg in the same places in both views through a whole story', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  let [rides, eggs, updates] = [0, 0, 0];
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step }, { sim }) => {
    if (updates++ % 10) return;
    r2.reset();
    flat.render(r2, null);
    const back = (x: number, z: number) => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT] as const;
    const { carpet: [carpet3], egg: egg3 } = placed(view, r3);
    // Crimson carpet polygon in 2D, above the rails and below the ball.
    const carpet2 = r2.calls.findLast(({ method, args }) => method === 'poly' && (args[0] as number[]).length === 8 && same(args[1] as Color, CRIMSON));
    expect(carpet2).toBeDefined();
    const pts = carpet2!.args[0] as number[];
    const [cx, cz] = back((pts[0] + pts[4]) / 2, (pts[1] + pts[5]) / 2);
    expect(Math.hypot(cx - carpet3[3], cz - carpet3[11])).toBeLessThan(0.02);
    if (riding(sim, 'carpet')) rides++;

    // Giant cream Roc egg (radius 0.76 * UNIT) appears only when `egg` is on.
    const egg2 = r2.calls.find(({ method, args }) => method === 'circle' && Math.abs((args[2] as number) / UNIT - 0.76) < 0.02 && same(args[3] as Color, CREAM));
    expect(Boolean(egg2)).toBe(Boolean(egg3));
    if (egg2) {
      eggs++;
      expect(step).toBe(3);
    }
  });
  expect(rides).toBeGreaterThan(5);
  expect(eggs).toBeGreaterThan(3);
});

it('draws the arches and rock, then the carpet above the rails and the Roc shadow when told', () => {
  const look = arabianNightsFlat(FLAT_TOOLS);
  const recorded = (draw: (b: Brush, v: FlatView) => void, view: FlatView) => {
    const calls: { kind: string; color: Color }[] = [];
    const brush: Brush = {
      disc: (_x, _z, _r, color) => void calls.push({ kind: 'disc', color }),
      line: (_a, _b, _c, _d, _w, color) => void calls.push({ kind: 'line', color }),
      poly: (_pts, color) => void calls.push({ kind: 'poly', color }),
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    draw(brush, view);
    return calls;
  };
  const overCalls = recorded(look.over!, moment({ step: 1 }));
  expect(recorded(look.carriers!, moment({ step: 1 })).some(({ kind, color }) => kind === 'poly' && same(color, CRIMSON))).toBe(true);
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, SANDSTONE))).toBe(true);
  expect(recorded(look.roofs!, moment({ step: 3, told: -1 }))).toHaveLength(0);
  const wingCalls = recorded(look.roofs!, moment({ step: 3, told: 0.35 }));
  expect(wingCalls).toHaveLength(5);
  expect(wingCalls.every(({ color }) => same(color, NIGHT))).toBe(true);
});

it('draws a large wanted-tower beacon inside the 2D viewport during the carpet ride on wide screens', () => {
  const look = arabianNightsFlat(FLAT_TOOLS);
  const measure = (wanted: 'tower2' | 'tower1') => {
    const discs: { x: number; y: number; r: number; color: Color }[] = [];
    const polys: { color: Color }[] = [];
    const brush: Brush = {
      disc: (x, z, r, color) => void discs.push({ x: ORIGIN.x + UNIT * x, y: ORIGIN.y + UNIT * z, r: UNIT * r, color }),
      line() {},
      poly: (_pts, color) => void polys.push({ color }),
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    look.carriers!(brush, moment({
      step: 2, wide: true, left: (id) => (id === wanted ? 1 : 0),
      riding: (rail) => (rail === 'carpet' ? ({ s: 2, rail: { len: 8 } } as never) : undefined),
    }));
    return { discs, polys };
  };
  const middle = measure('tower2');
  const leftTower = measure('tower1');
  for (const [label, cue] of [['middle', middle], ['left', leftTower]] as const) {
    const ring = cue.discs.find(({ color }) => same(color, AMBER));
    expect(ring, label).toBeDefined();
    expect(ring!.x - ring!.r, label).toBeGreaterThan(0);
    expect(ring!.x + ring!.r, label).toBeLessThan(size.width);
    expect(ring!.y - ring!.r, label).toBeGreaterThan(0);
    expect(ring!.y + ring!.r, label).toBeLessThan(size.height);
    expect(ring!.r * 2, label).toBeGreaterThan(40);
    expect(cue.polys.filter(({ color }) => same(color, AMBER))).toHaveLength(2);
  }
  expect(leftTower.discs[0].x).toBeLessThan(middle.discs[0].x - 50);
});

it('makes no colour and no shape in a frame', () => {
  const look = arabianNightsFlat(FLAT_TOOLS);
  const ink = hex('000000');
  const aboard = { s: 2, rail: { len: 8 } } as never;
  for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 0.35]] as const) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({
        step, told, time: (time += STEP), since: 1 + time, age: () => time,
        left: (id) => (step === 2 && id === 'tower2' ? 1 : 0),
        riding: (rail) => (step === 2 && rail === 'carpet' ? aboard : undefined),
      });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
      look.carriers!(b, view);
      look.roofs!(b, view);
    }), `step ${step} told ${told}`).toEqual([]);
  }
});
