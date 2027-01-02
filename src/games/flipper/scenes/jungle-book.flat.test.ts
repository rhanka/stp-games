import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { ORIGIN, UNIT } from '../place';
import table from '../tables/jungle-book';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import { TIGER, TORCH_PLACES, WOLF_PLACES } from './jungle-book.journey';
import { jungleBookFlat } from './jungle-book.flat';
import { AMBER, BAMBOO, CREAM, EMBER, KAA_GOLD, KAA_OLIVE, TIGER_FUR } from './jungle-book.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);

const moment = (more: Partial<FlatView> = {}): FlatView => ({
  time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0,
  on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more,
});

it('puts Kaa’s head and Shere Khan in the same places in both views through a whole story', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  let [heads, tigers, updates] = [0, 0, 0];
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step, told }) => {
    if (updates++ % 10) return;
    r2.reset();
    flat.render(r2, null);
    const back = (x: number, z: number) => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT] as const;
    const { kaaHead: [head3], tiger: tiger3 } = placed(view, r3);
    // Kaa's olive diamond crown mark in 2D `over` (8 floats, KAA_OLIVE): exact centre AND turn angle match 3D `kaaHead`!
    const mark2 = r2.calls.find(({ method, args }) => method === 'poly' && (args[0] as number[]).length === 8 && same(args[1] as Color, KAA_OLIVE));
    expect(mark2).toBeDefined();
    const mPts = mark2!.args[0] as number[];
    const [kx, kz] = back((mPts[0] + mPts[4]) / 2, (mPts[1] + mPts[5]) / 2);
    expect(Math.hypot(kx - head3[3], kz - head3[11])).toBeLessThan(0.02);
    const angle2 = Math.atan2(mPts[4] - mPts[0], mPts[5] - mPts[1]);
    const angle3 = Math.atan2(head3[2], head3[10]);
    expect(Math.abs(angle2 - angle3)).toBeLessThan(0.02);
    heads++;

    // Shere Khan body polygon in 2D (8 floats, TIGER_FUR): matches 3D step-back & leap within < 0.02 units.
    const tiger2 = r2.calls.find(({ method, args }) => method === 'poly' && (args[0] as number[]).length === 8 && same(args[1] as Color, TIGER_FUR));
    if (!told) expect(Boolean(tiger2)).toBe(Boolean(tiger3));
    if (tiger2 && tiger3) {
      const pts = tiger2.args[0] as number[];
      const [tx, tz] = back((pts[0] + pts[2] + pts[4] + pts[6]) / 4, (pts[1] + pts[3] + pts[5] + pts[7]) / 4);
      expect(Math.hypot(tx - tiger3[0][3], tz - tiger3[0][11])).toBeLessThan(0.02);
      tigers++;
      expect(step).toBe(3);
    }
  });
  expect(heads).toBeGreaterThan(20);
  expect(tigers).toBeGreaterThan(3);
});

it('draws Kaa’s ramp along WAY_IN only, twin wires from the fork and turning head in over, and leaps Shere Khan in roofs when told', () => {
  const look = jungleBookFlat(FLAT_TOOLS);
  const recorded = (draw: (b: Brush, v: FlatView) => void, view: FlatView) => {
    const calls: { kind: string; color: Color; width?: number; z1?: number; z2?: number }[] = [];
    const brush: Brush = {
      disc: (_x, _z, _r, color) => void calls.push({ kind: 'disc', color }),
      line: (_x1, z1, _x2, z2, width, color) => void calls.push({ kind: 'line', color, width, z1, z2 }),
      poly: (_pts, color) => void calls.push({ kind: 'poly', color }),
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    draw(brush, view);
    return calls;
  };
  const overCalls = recorded(look.over!, moment({ step: 1 }));
  expect(overCalls.some(({ kind, color }) => kind === 'poly' && same(color, KAA_GOLD))).toBe(true);
  // Kaa's painted climb (width 1.18, KAA_OLIVE) stops at WAY_IN[3] (z = 4), never bending onto the left fork (z = 2.2).
  const climbLines = overCalls.filter(({ kind, width, color }) => kind === 'line' && width === 1.18 && same(color, KAA_OLIVE));
  expect(climbLines.length).toBeGreaterThan(5);
  expect(Math.min(...climbLines.map(({ z1, z2 }) => Math.min(z1!, z2!)))).toBeGreaterThanOrEqual(3.99);
  expect(recorded(look.roofs!, moment({ step: 3, told: -1 }))).toHaveLength(0);
  const leapCalls = recorded(look.roofs!, moment({ step: 3, told: 0.35 }));
  expect(leapCalls.some(({ kind, color }) => kind === 'poly' && same(color, TIGER_FUR))).toBe(true);
});

it('draws large wanted-target beacons inside the 2D viewport for wolves, lairs, Kaa’s live exit and the tiger plate (upright and wide)', () => {
  const look = jungleBookFlat(FLAT_TOOLS);
  const measure = (step: number, wanted: string, kaaLeftOn: boolean, wide: boolean) => {
    const discs: { x: number; y: number; r: number; color: Color }[] = [];
    const polys: { color: Color }[] = [];
    const brush: Brush = {
      disc: (x, z, r, color) => void discs.push({ x: ORIGIN.x + UNIT * x, y: ORIGIN.y + UNIT * z, r: UNIT * r, color }),
      line() {},
      poly: (_pts, color) => void polys.push({ color }),
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    // Over a wire, or under the ball on the floor. It is the last thing of its layer: three discs and two shapes.
    const layer = wanted === 'kaaL' ? look.carriers! : look.things!;
    layer(brush, moment({ step, wide, on: (id) => (id === 'kaaL' ? kaaLeftOn : !kaaLeftOn), left: (id) => (id === wanted ? 1 : 0) }));
    return { discs: discs.slice(-3), polys: polys.slice(-2) };
  };
  for (const wide of [false, true]) {
    const wolfCue = measure(0, 'wolf2', true, wide);
    const lairsCue = measure(1, 'lairs', true, wide);
    const kaaLeftCue = measure(1, 'kaaL', true, wide);
    const kaaRightCue = measure(1, 'kaaL', false, wide);
    const tigerCue = measure(3, 'tiger', true, wide);
    for (const [label, cue, expected] of [
      ['wolf2', wolfCue, WOLF_PLACES[1]],
      ['lairs', lairsCue, null],
      ['kaaL', kaaLeftCue, null],
      ['kaaR', kaaRightCue, null],
      ['tiger', tigerCue, TIGER],
    ] as const) {
      const ring = cue.discs.find(({ color }) => same(color, AMBER));
      expect(ring, `${label} wide=${wide}`).toBeDefined();
      expect(ring!.x - ring!.r, label).toBeGreaterThan(0);
      expect(ring!.x + ring!.r, label).toBeLessThan(size.width);
      expect(ring!.y - ring!.r, label).toBeGreaterThan(0);
      expect(ring!.y + ring!.r, label).toBeLessThan(size.height);
      expect(ring!.r * 2, label).toBeGreaterThan(40);
      expect(cue.polys.filter(({ color }) => same(color, AMBER))).toHaveLength(2);
      if (expected) {
        expect(ring!.x).toBeCloseTo(ORIGIN.x + UNIT * expected[0], 1);
        expect(ring!.y).toBeCloseTo(ORIGIN.y + UNIT * expected[1], 1);
      }
    }
    expect(kaaLeftCue.discs[0].x).toBeLessThan(lairsCue.discs[0].x - 100);
    expect(kaaRightCue.discs[0].x).toBeGreaterThan(kaaLeftCue.discs[0].x + 60);
  }
});

it('draws every Red Flower torch ring, lit flame and unlit smoke directly on TORCH_PLACES in 2D', () => {
  const look = jungleBookFlat(FLAT_TOOLS);
  const discs: { x: number; z: number; color: Color; stroke?: number }[] = [];
  const brush: Brush = {
    disc: (x, z, _r, color, stroke) => void discs.push({ x, z, color, stroke }),
    line() {},
    poly() {},
    mix: (from) => from,
    withAlpha: (color) => color,
  };
  look.things!(brush, moment({ step: 2, left: (id) => (id === 'torch2' || id === 'torch3' ? 1 : 0) }));
  const rings = discs.filter(({ color, stroke }) => stroke !== undefined && same(color, BAMBOO));
  expect(rings).toHaveLength(3);
  TORCH_PLACES.forEach(([tx, tz], i) => {
    expect(Math.hypot(rings[i].x - tx, rings[i].z - tz)).toBeLessThan(0.02);
  });
  const flames = discs.filter(({ x, color }) => same(color, EMBER) && x > -3);
  expect(flames.length).toBeGreaterThanOrEqual(2);
  for (const f of flames) expect(Math.hypot(f.x - TORCH_PLACES[0][0], f.z - TORCH_PLACES[0][1])).toBeLessThan(0.02);
  const smoke = discs.filter(({ color }) => same(color, CREAM));
  expect(smoke).toHaveLength(2);
  expect(Math.hypot(smoke[0].x - TORCH_PLACES[1][0], smoke[0].z - TORCH_PLACES[1][1])).toBeLessThan(0.02);
  expect(Math.hypot(smoke[1].x - TORCH_PLACES[2][0], smoke[1].z - TORCH_PLACES[2][1])).toBeLessThan(0.02);
});

it('makes no colour and no shape in a frame', () => {
  const look = jungleBookFlat(FLAT_TOOLS);
  const ink = hex('000000');
  const tossed = { s: 3, rail: { len: 10 } } as never;
  for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 0.35]] as const) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({
        step, told, time: (time += STEP), since: 1 + time, age: () => time,
        left: (id) => (step === 1 && id === 'kaaL' ? 1 : step === 2 && id === 'torch2' ? 1 : step === 3 && id === 'tiger' ? 2 : 0),
        riding: (rail) => (step === 1 && rail === 'toss' ? tossed : undefined),
      });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
      look.roofs!(b, view);
    }), `step ${step} told ${told}`).toEqual([]);
  }
});
