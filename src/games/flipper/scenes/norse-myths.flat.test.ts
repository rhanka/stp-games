import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex } from '../kit';
import { ORIGIN, UNIT } from '../place';
import { riding } from '../rules';
import table from '../tables/norse-myths';
import { flatView, solidView } from '../testing/parts';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import type { View2D } from '../view2d';
import { COILS, GLOBES, lit } from './norse-myths.journey';
import { norseMythsFlat } from './norse-myths.flat';
import { GOLD, GREEN, IRON, LIGHTS } from './norse-myths.paint';

const size = { width: 360, height: 592 };
const same = (a: Color, b: Color) => a.every((part, i) => Math.abs(part - b[i]) < 1e-6);

/** A moment of the story, with nothing on its way. */
const moment = (more: Partial<FlatView> = {}): FlatView => ({ time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0, on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more });
interface Shape { points: number[]; color: Color }
const shapesOf = (view: FlatView) => {
  const polys: Shape[] = [];
  const lines: Shape[] = [];
  const brush: Brush = {
    disc() {}, mix: (from) => from, withAlpha: (color) => color,
    line: (a, b, c, d, wide, color) => void lines.push({ points: [a, b, c, d, wide], color }),
    poly: (points, color) => void polys.push({ points: [...points], color }),
  };
  norseMythsFlat(FLAT_TOOLS).behind!(brush, view);
  return { polys, lines };
};

it('lights as many worlds in the crown as in 3D, over the arch or beside the table on a wide screen', () => {
  for (const wide of [false, true]) for (const [step, told] of [[0, -1], [1, -1], [2, -1], [3, -1], [3, 1e9]] as const) {
    const now = told < 0 ? step : 4;
    // The discs of the lit globes: twenty corners at most, one of the nine colours.
    const seen = shapesOf(moment({ step, told, wide })).polys.filter(({ points, color }) => points.length > 11 && LIGHTS.some((light) => same(light, color)) && points.every((at, i) => i % 2 || Math.abs(at - (wide ? 10.8 : 0)) < 3.4));
    expect(seen.length, `${step} ${told} ${wide}`).toBe(lit(now));
  }
  expect(GLOBES).toHaveLength(9);
});

it('puts the coils of the serpent at the same places in both views, at its step only, and the hammer as well', () => {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion: false }), new RecordingRenderer3D({ ...size, reducedMotion: false })];
  const steps = new Set<number>();
  let updates = 0;
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step, seconds }, { sim }) => {
    if (updates++ % 10) return;
    r2.reset();
    flat.render(r2, null);
    const back = (x: number, z: number) => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT] as const;
    const lines = r2.calls.flatMap(({ method, args }) => (method === 'line' ? [{ from: back(args[0], args[1]), to: back(args[2], args[3]), wide: args[4] / UNIT, color: args[5] as Color }] : []));
    const { loop = [], [`flipper 1.7`]: [hammer] } = placed(view, r3);
    const rings = lines.filter(({ wide, color }) => Math.abs(wide - 0.8) < 1e-6 && same(color, GREEN));
    expect(rings.length).toBe(loop.length);
    rings.forEach(({ from, to }, i) => {
      expect([from[0], (from[1] + to[1]) / 2].map((n) => +n.toFixed(3))).toEqual([...COILS[i]]);
      expect([loop[i][3], loop[i][11]].map((n) => +n.toFixed(3))).toEqual([...COILS[i]]);
    });
    if (rings.length) steps.add(step);
    if (step === 2 && seconds > 2.4) expect(rings.length).toBe(COILS.length);
    // The head of the hammer, along the third flipper.
    const { x, z, ux, uz } = sim.flippers[2];
    const head = r2.calls.flatMap(({ method, args }) => (method === 'poly' && args[0].length === 8 && same(args[1] as Color, IRON) ? [args[0] as number[]] : []))[0];
    const middle = back((head[0] + head[4]) / 2, (head[1] + head[5]) / 2);
    expect(Math.hypot(middle[0] - x - 1.63 * ux, middle[1] - z - 1.63 * uz)).toBeLessThan(1e-6);
    expect(Math.hypot(hammer[3] - x, hammer[11] - z)).toBeLessThan(1e-3);
  });
  expect([...steps].every((step) => step === 2 || step === 1 || step === 3)).toBe(true);
  expect(steps).toContain(2);
});

it('carves its bridge in seven colours, brighter once the runes are struck', () => {
  const { stripes } = norseMythsFlat(FLAT_TOOLS);
  expect(stripes!.colors).toHaveLength(7);
  const lights = (view: FlatView) => stripes!.colors.filter((_, i) => stripes!.share(view, i) > 0.75).length;
  expect([0, 0.9, 9].map((since) => lights(moment({ step: 1, since })))).toEqual([0, 2, 7]);
  expect(lights(moment())).toBe(0);
  expect(stripes!.share(moment({ step: 3, age: () => 0 }), 0)).toBeLessThanOrEqual(1);
  expect(same(GOLD, hex('d3a94a'))).toBe(true);
});

it('draws the gate of the bridge over the ball that comes down, and up before it is there', () => {
  let flat!: View2D;
  const r = createRecordingRenderer({ ...size, reducedMotion: false });
  let seen = 0;
  tell(table, (round) => (flat = flatView(round), { ...solidView(round), see: () => flat.see(), update: (dt) => flat.update(dt) }), (_view, _at, { sim }) => {
    const q = riding(sim, 'bifrost');
    if (!q || q.x > 0 || q.z + q.r < 7.24) return; // not the foot where it climbs
    seen++;
    r.reset();
    flat.render(r, null);
    const at = (x: number, z: number) => [ORIGIN.x + x * UNIT, ORIGIN.y + z * UNIT];
    const boards = r.calls.flatMap(({ method, args }, i) => (method === 'line' && same(args[5] as Color, hex('7a3a24')) && Math.abs(args[1] - at(0, 7.32)[1]) < 1e-3 ? [{ i, long: Math.abs(args[3] - args[1]) / UNIT }] : []));
    const [bx, bz] = at(q.x, q.z);
    const ball = r.calls.findLastIndex(({ method, args }) => method === 'circle' && Math.hypot(args[0] - bx, args[1] - bz) < 0.2 * UNIT);
    expect(ball).toBeGreaterThan(0);
    expect(boards).toHaveLength(3);
    for (const { i, long } of boards) {
      expect(i).toBeGreaterThan(ball);
      expect(long).toBeLessThan(0.05);
    }
  });
  expect(seen).toBeGreaterThan(5);
});

it('makes no colour and no shape in a frame', () => {
  const look = norseMythsFlat(FLAT_TOOLS);
  const ink = hex('000000');
  for (const step of [0, 1, 2, 3]) {
    const brush = { disc() {}, line() {}, poly() {}, mix: () => ink, withAlpha: () => ink };
    let time = 0;
    expect(freshObjects(brush, (b) => {
      const view = moment({ step, time: (time += STEP), since: 1 + time, age: () => time });
      look.behind!(b, view);
      look.ground!(b);
      look.things!(b, view);
      look.roofs!(b, view);
    }), `step ${step}`).toEqual([]);
  }
});
