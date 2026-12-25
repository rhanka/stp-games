import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, STEP } from '../../../core/testing';
import type { Color } from '../../../gl/types';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { type Brush, FLAT_TOOLS, type FlatView } from '../flat';
import { hex, Painter } from '../kit';
import table from '../tables/odyssey';
import { flatView, solidView } from '../testing/parts';
import { screenOf } from '../testing/screen';
import { placed } from '../testing/space';
import { tell } from '../testing/story';
import { ORIGIN, UNIT } from '../place';
import type { View2D } from '../view2d';
import { odysseyFlat } from './odyssey.flat';
import { faceOf, flip, SKIES } from './odyssey.journey';
import { AXES, BLACK, BLUES, CREAM, FACES, WINE } from './odyssey.paint';

const size = { width: 360, height: 592 };
const same = (a: ArrayLike<number>, b: Color) => [0, 1, 2].every((i) => Math.abs(a[i] - b[i]) < 1e-5);
const [STONE, WOOD, COAT] = ['cfc2a6', '7a4a2c', 'dcc7a2'].map(hex);
type Pair = readonly [number, number];

/** What each view shows of the journey through a whole story: the ship, the ram, the rock, the head of the dog, the wind, the axes that are up. */
function story(reducedMotion: boolean, last?: number) {
  let flat!: View2D;
  const [r2, r3] = [createRecordingRenderer({ ...size, reducedMotion }), new RecordingRenderer3D({ ...size, reducedMotion })];
  const seen: { step: number; told: boolean; ride: string; flat: Pair[]; solid: Pair[]; wind: Pair; axes: Pair; rows: number }[] = [];
  let updates = 0;
  tell(table, (round) => {
    flat = flatView(round);
    const solid = solidView(round);
    return { ...solid, see: () => { flat.see(); solid.see(); }, update: (dt) => { flat.update(dt); solid.update(dt); } };
  }, (view, { step, told }, { sim }) => {
    if (updates++ % 4) return;
    r2.reset();
    flat.render(r2, null);
    const back = (x: number, z: number): Pair => [(x - ORIGIN.x) / UNIT, (z - ORIGIN.y) / UNIT];
    const discs = r2.calls.flatMap(({ method, args }) => (method === 'circle' ? [{ at: back(args[0], args[1]), r: args[2] / UNIT, color: args[3] as Color }] : []));
    const lines = r2.calls.flatMap(({ method, args }) => (method === 'line' ? [{ from: back(args[0], args[1]), to: back(args[2], args[3]), wide: args[4] / UNIT, color: args[5] as Color }] : []));
    const disc = (r: number, color: Color) => discs.filter((one) => Math.abs(one.r - r) < 1e-6 && same(one.color, color));
    const line = (wide: number, color: Color) => lines.filter((one) => Math.abs(one.wide - wide) < 1e-6 && same(one.color, color));
    const put = placed(view, r3);
    const place = (at: Float32Array): Pair => [at[3], at[11]];
    const [horn] = line(0.08, WINE); //                  the first piece of its horn
    const [eye] = disc(0.1, CREAM).slice(-1);
    const strokes = line(0.05, CREAM).filter(({ from, to }) => from[1] === to[1] && from[1] >= 5.39 && from[1] < 15.1 && to[0] - from[0] <= 1.001);
    const gusts = put.gust ?? [];
    const width = (m: Float32Array) => Math.hypot(m[0], m[4], m[8]);
    const rock = discs.filter(({ r, color, at }) => same(color, STONE) && r <= 0.7201 && r >= 0.56 && at[0] > -0.1 && at[0] < 0.62 && at[1] < 5.7);
    seen.push({
      step, told, ride: sim.balls.filter(({ rail }) => rail?.ride).map(({ rail }) => rail!.part.id).join(),
      flat: [[eye.at[0] - 1.35, eye.at[1] - 0.4], [horn.from[0] + 0.8 - 0.62 * 0.38, horn.from[1] + 0.55], [rock.at(-1)!.at[0], 0]],
      solid: [place(put.ship[0]), place(put.ram[0]), [put.boulder[0][3], 0]],
      wind: [strokes.length ? Math.max(...strokes.map(({ from, to }) => to[0] - from[0])) : 0, step > 0 && gusts.length ? Math.max(...gusts.map(width)) : 0],
      axes: [AXES.filter(([x, z]) => discs.some(({ at, color }) => same(color, WOOD) && Math.hypot(at[0] - x, at[1] - z) < 0.001)).length, put.axe?.length ?? 0],
      rows: put.cloth ? 1 : 0,
    });
    expect(disc(0.27, COAT)).toHaveLength(1);
  }, 'calm', last);
  return seen;
}
/** Told once for all the tests. The third one ends inside its last turn. */
const [lively, calm, early] = [story(false), story(true), story(false, 40)];
const alike = (seen: typeof lively) => {
  for (const { flat, solid, step, told, ride, axes } of seen) {
    // The ram lifts a little at each of its steps, up in 3D, towards the top of the picture in 2D.
    flat.forEach((pair, i) => expect(Math.hypot(pair[0] - solid[i][0], pair[1] - solid[i][1]), `${['ship', 'ram', 'rock'][i]}, step ${step} ${told} ${ride}: ${pair} ${solid[i]}`).toBeLessThan(i === 1 ? 0.052 : 0.002));
    expect(axes[0]).toBe(axes[1]);
  }
};

it('has the ship, the ram, the rock and the axes at the same place in both views, at every moment of the story', () => {
  alike(lively);
  alike(early);
  const goes = (i: number) => new Set(lively.map(({ solid }) => solid[i].map((n) => n.toFixed(2)).join())).size;
  for (const i of [0, 1, 2]) expect(goes(i)).toBeGreaterThan([20, 20, 4][i]); // and they do move, the rock for less than a second
  expect(new Set(lively.map(({ axes }) => axes[0])).size).toBeGreaterThan(4); // two by two
});

it('blows the same wind in both views, during the second step only', () => {
  // The bag opens in 3D before the first wind: strokes that turn, which the flat view leaves out.
  const blown = lively.filter(({ step, wind }) => step === 1 && wind[0] > 0.02);
  expect(blown.length).toBeGreaterThan(30);
  for (const { wind: [flat, solid] } of blown.slice(40)) expect(Math.abs(flat - solid)).toBeLessThan(0.03);
  for (const { step, wind } of lively) if (step !== 1) expect(wind[0]).toBe(0);
});

it('has no middle in the journey with reduced motion, in both views', () => {
  alike(calm);
  expect(new Set(calm.map(({ axes }) => axes[0]))).toEqual(new Set([0, 12]));
});

it('ends inside the last turn with a short movement, never a jump', () => {
  const at = early.findIndex(({ told }) => told);
  expect(early[at - 1].axes[0]).toBeLessThan(12); // the axes are still to come
  for (let i = at; i < early.length; i++) expect(early[i].axes[0] - early[i - 1].axes[0]).toBeGreaterThanOrEqual(0);
  expect(early.at(-1)!.axes).toEqual([12, 12]);
});

/** A moment of the journey, with nothing on its way. */
const moment = (more: Partial<FlatView> = {}): FlatView => ({ time: 1.7, pace: 1, ball: () => undefined, balls: [], step: 0, since: 1e9, told: -1, carrier: 0, on: () => true, age: () => 1e9, left: () => 0, riding: () => undefined, wide: false, hit: () => 0, ...more });
const brushTo = (polys: { points: number[]; color: Color }[]): Brush => {
  const none = () => {};
  return { disc: none, line: none, poly: (points, color) => void polys.push({ points: [...points], color }), mix: (from) => from, withAlpha: (color) => color };
};

const inside = ({ points }: { points: number[] }, x: number, z: number) => {
  const sides = points.flatMap((_, i) => (i % 2 ? [] : [(points[(i + 2) % points.length] - points[i]) * (z - points[i + 1]) - (points[(i + 3) % points.length] - points[i + 1]) * (x - points[i])]));
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
};

it('shows on its cup the face of the same hour as in 3D, as narrow when it turns', () => {
  const look = odysseyFlat(FLAT_TOOLS);
  /** The colours of each face, in the order they are painted, and how wide it is. */
  const faces = FACES.map((draw) => {
    const p = new Painter(2) as Painter & { fill(points: readonly Pair[], color: Color): void };
    const shapes: { points: readonly Pair[]; color: Color }[] = [];
    p.fill = (points, color) => void shapes.push({ points, color });
    draw(p);
    return shapes;
  });
  for (const [step, since] of [[0, 9], [1, 0.4], [1, 0.9], [1, 9], [2, 0.8], [2, 1.7], [2, 9], [3, 1], [3, 9]] as const) {
    const polys: { points: number[]; color: Color }[] = [];
    look.behind!(brushTo(polys), moment({ step, since, time: 0 }));
    const s = Math.min(1, since / 2.4);
    const now = step === 0 ? 0 : step - 1 + s * s * (3 - 2 * s);
    const face = faces[faceOf(now)];
    const from = polys.findIndex((_, i) => face.every(({ color, points }, k) => polys[i + k] && same(polys[i + k].color, color) && polys[i + k].points.length === points.length * 2));
    expect(from, `step ${step}, ${since} s`).toBeGreaterThan(0);
    const wide = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
    const flat = wide(face.flatMap((_, k) => polys[from + k].points.filter((_, i) => i % 2 === 0)));
    const full = wide(face.flatMap(({ points }) => points.map(([x]) => x)));
    expect(flat / full / 2.7, `step ${step}, ${since} s`).toBeCloseTo(Math.max(0.02, Math.cos(flip(now))), 2);
  }
});

it('has one cup, that is seen: over the arch, or beside the table on a wide screen', () => {
  const look = odysseyFlat(FLAT_TOOLS);
  for (const [width, height, side] of [[390, 844, 0], [360, 640, 0], [320, 568, 0], [600, 700, 0], [800, 1280, 0], [700, 600, 0], [720, 600, 1], [1280, 800, 1], [1024, 768, 1], [740, 360, 1]] as const) {
    const { left, top, scale, free } = screenOf(width, height);
    const wide = !!free.clear && free.width > free.height; // as setFree of the renderer
    expect(wide, `${width}x${height}`).toBe(side === 1);
    const edges = { left: (-left / scale - ORIGIN.x) / UNIT, right: ((width - left) / scale - ORIGIN.x) / UNIT, top: (-top / scale - ORIGIN.y) / UNIT };
    const [x, z, r] = side ? [11.4, 4.5, 1.6] : [0, -1.9, 2.7];
    for (const step of [0, 1, 2, 3]) {
      const polys: { points: number[]; color: Color }[] = [];
      look.behind!(brushTo(polys), moment({ step, wide }));
      const face = polys.flatMap((poly, i) => (poly.points.length > 60 && same(poly.color, BLACK) && Math.max(...poly.points) - Math.min(...poly.points) > 3 ? [i] : [])); // the rim, its largest black disc
      expect(face).toHaveLength(1);
      const middle = polys[face[0]].points.reduce((sum, at, i) => sum + (i % 2 ? 0 : (2 * at) / polys[face[0]].points.length), 0);
      expect(middle).toBeCloseTo(x, 5);
      // From the top of its rim to its foot: the part that is on the screen, and not under what is painted after the cup.
      const sea = polys.findIndex(({ points, color }) => points.length === 8 && points[0] === -40 && points[1] === -1 && same(color, BLUES[0]));
      const seen = Array.from({ length: 100 }, (_, k) => z + r * 1.3 * (k / 50 - 1)).filter((at) => at > edges.top && x - 1.85 * r > edges.left && x + r * 1.33 < edges.right && (face[0] > sea || at < -1));
      expect(seen.length, `${width}x${height} ${step}`).toBeGreaterThan(side ? 99 : width === 800 ? 12 : 25);
    }
  }
});

it('shows the three bands of the sky beside the cup', () => {
  const look = odysseyFlat(FLAT_TOOLS);
  SKIES.slice(0, 4).forEach((tones, step) => {
    const polys: { points: number[]; color: Color }[] = [];
    look.behind!(brushTo(polys), moment({ step, since: step === 3 ? 0 : 1e9 }));
    // From the top of a tall screen down to the sea.
    const seen = Array.from({ length: 80 }, (_, i) => polys.filter((poly) => inside(poly, 9.03, -9 + i * 0.1)).at(-1)!.color);
    const mine = step === 3 ? SKIES[2] : tones;
    for (const tone of mine) expect(seen.filter((color) => same(color, hex(tone))).length, `${step} ${tone}`).toBeGreaterThan(5);
    expect(polys.some(({ color }) => same(color, BLUES[1]))).toBe(true);
  });
});

it('makes no colour and no shape in a frame', () => {
  const look = odysseyFlat(FLAT_TOOLS);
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
