import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { ORIGIN, UNIT } from '../place';
import table from '../tables/hansel-and-gretel';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import { BOLT_MID, CRUST_MID, DUCK_MOUTH, EAST_LANE, HOUSE, STALL, STREAM_MARKS, WEST_LANE } from './hansel-and-gretel.journey';
import { hanselAndGretelFlat } from './hansel-and-gretel.flat';
import { BARK, DUCK_WHITE, HONEY, IRON, PATH, WAFER } from './hansel-and-gretel.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);

const moment = (more: Partial<FlatView> = {}): FlatView => ({
  time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0,
  on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more,
});

it('keeps the white duck in the same position in both 3D and 2D across a whole story', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  let [ducks, updates] = [0, 0];
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view) => {
    if (updates++ % 10) return;
    r2.reset();
    flat.render(r2, null);
    const back = (x: number, z: number) => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT] as const;
    const { duck: [duck3] } = placed(view, r3);
    const duck2 = r2.calls.find(({ method, args }) => method === 'poly' && (args[0] as number[]).length === 8 && same(args[1] as Color, DUCK_WHITE));
    expect(duck2).toBeDefined();
    const pts = duck2!.args[0] as number[];
    const [dx, dz] = back((pts[0] + pts[2] + pts[4] + pts[6]) / 4, (pts[1] + pts[3] + pts[5] + pts[7]) / 4);
    expect(Math.hypot(dx - duck3[3], dz - duck3[11])).toBeLessThan(0.05);
    ducks++;
  });
  expect(ducks).toBeGreaterThan(20);
});

it('draws both stacked locks with near-edge notches, duck bridge and wire in over, and stream notches when crossed', () => {
  const look = hanselAndGretelFlat(FLAT_TOOLS);
  const recorded = (draw: (b: Brush, v: FlatView) => void, view: FlatView) => {
    const calls: { kind: string; color: Color; x?: number; z?: number; width?: number }[] = [];
    const brush: Brush = {
      disc: (x, z, _r, color) => void calls.push({ kind: 'disc', color, x, z }),
      line: (_x1, _z1, _x2, _z2, width, color) => void calls.push({ kind: 'line', color, width }),
      poly: (_pts, color) => void calls.push({ kind: 'poly', color }),
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    draw(brush, view);
    return calls;
  };
  const lockCalls = recorded(look.things!, moment({ step: 2, on: (id) => id === 'crust' || id === 'bolt' }));
  expect(lockCalls.some(({ kind, color }) => kind === 'poly' && same(color, WAFER))).toBe(true);
  expect(lockCalls.some(({ kind, color }) => kind === 'poly' && same(color, IRON))).toBe(true);
  expect(lockCalls.filter(({ kind, color }) => kind === 'poly' && same(color, HONEY))).toHaveLength(2);

  const overCalls = recorded(look.over!, moment({ step: 3 }));
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, BARK))).toBe(true);
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, PATH))).toBe(true);
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, HONEY))).toBe(true);

  const oneDone = recorded(look.things!, moment({ step: 3, on: () => false, left: (id) => (id === 'west' ? 0 : 1) }));
  const markDiscs = oneDone.filter(({ kind, color, z }) => kind === 'disc' && same(color, HONEY) && z !== undefined && Math.abs(z - STREAM_MARKS[0][1]) < 0.02);
  expect(markDiscs).toHaveLength(1);
});

it('draws the active goal beacon inside the 2D viewport for every chapter target', () => {
  const look = hanselAndGretelFlat(FLAT_TOOLS);
  for (const [step, wanted, expected] of [
    [0, 'east', EAST_LANE],
    [1, 'crust', CRUST_MID],
    [1, 'house', HOUSE],
    [2, 'bolt', BOLT_MID],
    [2, 'stall', STALL],
    [3, 'west', WEST_LANE],
    [3, 'duck', DUCK_MOUTH],
  ] as const) {
    const discs: { x: number; y: number; r: number; color: Color }[] = [];
    const brush: Brush = {
      disc: (x, z, r, color) => void discs.push({ x: ORIGIN.x + UNIT * x, y: ORIGIN.y + UNIT * z, r: UNIT * r, color }),
      line() {},
      poly() {},
      mix: (from) => from,
      withAlpha: (color) => color,
    };
    look.roofs!(brush, moment({ step, left: (id) => (id === wanted ? 1 : 0) }));
    const ring = discs.find(({ color }) => same(color, HONEY));
    expect(ring, wanted).toBeDefined();
    expect(ring!.x).toBeCloseTo(ORIGIN.x + UNIT * expected[0], 1);
    expect(ring!.y).toBeCloseTo(ORIGIN.y + UNIT * expected[1], 1);
  }
});

it('makes no colour and no shape in a frame', () => {
  const look = hanselAndGretelFlat(FLAT_TOOLS);
  const ink = hex('000000');
  const riding = { s: 4, rail: { len: 10 } } as never;
  for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 0.4]] as const) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({
        step, told, time: (time += STEP), since: 1 + time, age: () => time,
        left: (id) => (step === 1 && id === 'house' ? 1 : step === 2 && id === 'stall' ? 1 : step === 3 && id === 'duck' ? 1 : 0),
        riding: (rail) => (step === 3 && rail === 'duck' ? riding : undefined),
      });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
      look.roofs!(b, view);
    }), `step ${step} told ${told}`).toEqual([]);
  }
});
