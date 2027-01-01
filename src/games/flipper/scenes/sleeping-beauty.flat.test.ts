import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { ORIGIN, UNIT } from '../place';
import table from '../tables/sleeping-beauty';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import {
  CASTLE_AT, COURT_MARKS, DOVE, HEDGE_ROSES, HORSE, HOUND, KEY, SPINDLE, THORN_L_MID, THORN_R_MID, TOWER_MOUTH, WEST_LANE,
} from './sleeping-beauty.journey';
import { sleepingBeautyFlat } from './sleeping-beauty.flat';
import { BRIAR, GOLD, ROSE, SHUTTER, STONE, STONE_LIGHT } from './sleeping-beauty.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);

const moment = (more: Partial<FlatView> = {}): FlatView => ({
  time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0,
  on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more,
});

it('keeps the shutters, briar roses and gates synchronized in both 3D and 2D across a whole story', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  let [checked, updates, sawBlooming, sawAwake] = [0, 0, false, false];
  const hedgeZ2 = ORIGIN.y + UNIT * (CASTLE_AT[1] + 1.05 + 0.48 * 1.05);
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view) => {
    if (updates++ % 12) return;
    r2.reset();
    flat.render(r2, null);
    const shown3 = placed(view, r3);
    expect(shown3.rose).toHaveLength(7);
    expect(shown3.shutter).toHaveLength(6);
    expect(shown3.doveHead).toHaveLength(2);

    // 1. Compare all 7 briar hedge rose bloom fractions directly between 3D scale and 2D radius!
    const blooms3 = shown3.rose.map((m) => (Math.hypot(m[0], m[4], m[8]) - 0.34) / (1.48 - 0.34));
    const roseDiscs2 = r2.calls
      .filter(({ method, args }) => method === 'circle' && same(args[3] as Color, ROSE) && Math.abs((args[1] as number) - hedgeZ2) < 2)
      .sort((a, b) => (a.args[0] as number) - (b.args[0] as number));
    expect(roseDiscs2).toHaveLength(7);
    const blooms2 = roseDiscs2.map(({ args }) => ((args[2] as number) / (UNIT * 1.05) - 0.12) / 0.24);
    for (let i = 0; i < HEDGE_ROSES.length; i++) {
      expect(blooms2[i], `rose ${i}`).toBeCloseTo(blooms3[i], 2);
      if (blooms3[i] > 0.2 && blooms3[i] < 0.95) sawBlooming = true;
    }

    // 2. Compare shutter wake progress directly between 3D swing angle and 2D slide distance!
    const swing3 = Math.acos(Math.min(1, Math.max(-1, shown3.shutter[0][0])));
    const wake3 = swing3 / 1.31;
    const shutterPolys2 = r2.calls.filter(({ method, args }) => method === 'poly' && same(args[1] as Color, SHUTTER));
    expect(shutterPolys2).toHaveLength(6);
    const leftShutterPts = shutterPolys2[0].args[0] as readonly number[];
    const leftShutterCenterX = (leftShutterPts[0] + leftShutterPts[2] + leftShutterPts[4] + leftShutterPts[6]) / 4;
    const closedCenterX = ORIGIN.x + UNIT * (-2.3 * 1.05 - 0.18 * 1.05);
    const wake2 = (closedCenterX - leftShutterCenterX) / (UNIT * 0.3 * 1.05);
    expect(wake2).toBeCloseTo(wake3, 2);
    if (wake3 > 0.9) sawAwake = true;

    checked++;
  });
  expect(checked).toBeGreaterThan(15);
  expect(sawBlooming).toBe(true);
  expect(sawAwake).toBe(true);
});

it('draws both full-segment rose gates with large gold uphill arrows, tower stairs and wire in over, and court sockets when found', () => {
  const look = sleepingBeautyFlat(FLAT_TOOLS);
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
  const gateCalls = recorded(look.things!, moment({ step: 1, on: (id) => id === 'thornL' || id === 'thornR' }));
  expect(gateCalls.filter(({ kind, color }) => kind === 'poly' && same(color, BRIAR))).toHaveLength(2);
  expect(gateCalls.filter(({ kind, color }) => kind === 'poly' && same(color, GOLD))).toHaveLength(2);

  const overCalls = recorded(look.over!, moment({ step: 3 }));
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, STONE))).toBe(true);
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, STONE_LIGHT))).toBe(true);
  expect(overCalls.some(({ kind, color }) => kind === 'line' && same(color, GOLD))).toBe(true);

  const twoFound = recorded(look.things!, moment({ step: 2, on: () => false, left: (id) => (id === 'dove' ? 1 : 0) }));
  const markDiscs = twoFound.filter(({ kind, color, x, z }) => kind === 'disc' && same(color, GOLD)
    && COURT_MARKS.some(([mx, mz]) => x !== undefined && z !== undefined && Math.hypot(x - mx, z - mz) < 0.02));
  expect(markDiscs).toHaveLength(2);
});

it('draws the active goal beacon inside the 2D viewport for every chapter target', () => {
  const look = sleepingBeautyFlat(FLAT_TOOLS);
  for (const [step, wanted, expected] of [
    [0, 'key', [KEY[0] + 0.52, KEY[1]]],
    [0, 'spindle', SPINDLE],
    [1, 'roseL', THORN_L_MID],
    [1, 'roseR', THORN_R_MID],
    [2, 'horse', HORSE],
    [2, 'hound', HOUND],
    [2, 'dove', DOVE],
    [3, 'west', WEST_LANE],
    [3, 'tower', TOWER_MOUTH],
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
    const ring = discs.find(({ color }) => same(color, GOLD));
    expect(ring, wanted).toBeDefined();
    expect(ring!.x).toBeCloseTo(ORIGIN.x + UNIT * expected[0], 1);
    expect(ring!.y).toBeCloseTo(ORIGIN.y + UNIT * expected[1], 1);
  }
});

it('makes no colour and no shape in a frame', () => {
  const look = sleepingBeautyFlat(FLAT_TOOLS);
  const ink = hex('000000');
  const riding = { s: 4, rail: { len: 10 } } as never;
  for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 0.4]] as const) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({
        step, told, time: (time += STEP), since: 0.2 + time, age: () => time,
        left: (id) => (step === 1 && id === 'roseL' ? 1 : step === 2 && id === 'horse' ? 1 : step === 3 && id === 'tower' ? 1 : 0),
        riding: (rail) => (step === 3 && rail === 'tower' ? riding : undefined),
      });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.over!(b, view);
      look.roofs!(b, view);
    }), `step ${step} told ${told}`).toEqual([]);
  }
});
