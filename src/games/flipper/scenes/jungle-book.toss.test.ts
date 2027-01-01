/** The toss of the monkeys: a ball with a weight, hands that hold it, and a shadow on what is really below. Against the path, then against what is drawn. */
import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { type Batch, INSTANCE_FLOATS, type Scene } from '../../../gl3d/scene';
import { BALL, compile } from '../physics';
import { ORIGIN, UNIT } from '../place';
import { createRound } from '../rules';
import table from '../tables/jungle-book';
import { flatView, solidView } from '../testing/parts';
import { apart, DRAWN, drawn, openScene, placed, steelAt } from '../testing/space';
import { MONKEYS } from './jungle-book.journey';
import { MONKEY_FUR } from './jungle-book.paint';

const path = table.parts.toss.path;
type Three = readonly [number, number, number];
const minus = (a: readonly number[], b: readonly number[]) => a.map((k, i) => k - b[i]) as unknown as Three;
const long = (a: readonly number[]) => Math.hypot(...a);
/** From one beat to the next: the way, then its change. */
const way = path.slice(1).map((p, k) => minus(p, path[k]));
const push = way.slice(1).map((w, k) => minus(w, way[k]));
/** Seconds between samples and the acceleration in free flight. */
const END = path.length - 1;
const BEAT = table.parts.toss.ride / END;
const GRAVITY = 24;
const acceleration = push.map((p) => p.map((value) => value / BEAT ** 2));

/** Group adjacent samples so that the assertions can check durations instead of sample counts. */
function spans(samples: readonly (readonly number[])[], matches: (sample: readonly number[]) => boolean) {
  const runs: { from: number; to: number }[] = [];
  samples.forEach((sample, i) => {
    if (!matches(sample)) return;
    const last = runs.at(-1);
    if (last?.to === i) last.to++;
    else runs.push({ from: i, to: i + 1 });
  });
  return runs;
}

/** A free flight has constant horizontal velocity and accelerates downward. The final short bounce is separate. */
const flights = spans(acceleration, ([x, y, z]) => Math.hypot(x, y + GRAVITY, z) < 0.05)
  .filter(({ from, to }) => (to - from) * BEAT > 0.2)
  .map(({ from, to }) => ({ from, to: to + 1 }));
const rests = spans(way, (movement) => long(movement) / BEAT < 0.001);
const catches = flights.slice(0, -1).map(({ to }, i) => ({ from: to, to: flights[i + 1].from }));
const landing = flights.at(-1)?.to ?? END;

describe('the way of the ball', () => {
  it('flies between each pair of hands under the same gravity', () => {
    expect(flights, 'continuous arcs with a constant downward acceleration').toHaveLength(MONKEYS.length + 1);
    const turns = flights.filter(({ from, to }) => way[from][1] > 0 && way[to - 1][1] < 0);
    expect(turns.length).toBeGreaterThanOrEqual(MONKEYS.length);
    for (const { from, to } of flights) {
      const speeds = way.slice(from, to).map(long);
      expect(Math.max(speeds[0], speeds.at(-1)!), `flight at ${from * BEAT}s`).toBeGreaterThan(1.15 * Math.min(...speeds));
    }
  });

  it('slows into each catch, rests in the hands and throws again without a leap in speed', () => {
    const holds = rests.filter(({ from }) => from > 0);
    expect(holds).toHaveLength(MONKEYS.length);
    expect(catches).toHaveLength(holds.length);
    catches.forEach(({ from, to }, i) => {
      const { from: rest, to: throwAt } = holds[i];
      const label = `monkey ${i + 1}`;
      expect((rest - from) * BEAT, label).toBeGreaterThan(0.12);
      expect(long(minus(path[from], path[rest])), label).toBeGreaterThan(0.2);
      expect(throwAt, label).toBeLessThan(to);
      const [dx, , dz] = minus(path[to], path[rest]);
      const [tx, , tz] = minus(path[holds[i + 1]?.from ?? landing], path[rest]);
      expect((dx * tx + dz * tz) / (Math.hypot(dx, dz) * Math.hypot(tx, tz)), label).toBeGreaterThan(0.999);
    });
    acceleration.slice(0, landing - 1).forEach((a, i) => expect(long(a), `at ${(i + 1) * BEAT}s`).toBeLessThan(5 * GRAVITY));
  });

  it('keeps the duration, exit and roll of the ride', () => {
    const { rail } = compile(table).byId.toss;
    expect(rail!.ride).toBeCloseTo(4.2, 2);
    expect(rail!.out).toBeCloseTo(4, 2);
    const [x, y, z] = path[END];
    expect(x).toBeCloseTo(-1, 1);
    expect(y).toBeCloseTo(0, 1);
    expect(z).toBeCloseTo(4.6, 1);
    const [dx, , dz] = way.at(-1)!;
    expect(Math.atan2(dx, dz)).toBeCloseTo(0.39, 1);
    // A ball rolling after a bounce keeps five sevenths of its speed across the floor.
    const [vx, , vz] = way[landing - 1];
    const roll = (5 / 7) * Math.hypot(vx, vz) / BEAT;
    expect(roll).toBeGreaterThan(0.8 * rail!.out);
    expect(roll).toBeLessThan(1.25 * rail!.out);
  });
});

const play = () => {
  const round = createRound(compile(table, 'classic'), 5, true);
  const { sim } = round;
  const view = solidView(round);
  const scene = openScene();
  sim.balls.length = 0;
  const rail = sim.world.byId.toss.rail!;
  for (let i = 0; i < 60; i++) view.update(STEP);
  const [x, y, z] = path[0];
  const ball = sim.add({ rail, x, y, z });
  view.before();
  return {
    round, sim, view, scene, rail, ball,
    step() {
      view.before();
      sim.step();
      view.see();
      view.update(STEP);
    },
    /** The ball at a beat, or between two of them. */
    put(beat: number): Three {
      const i = Math.min(END - 1, Math.floor(beat));
      const [x, y, z] = path[i].map((k, axis) => k + (beat - i) * (path[i + 1][axis] - k));
      Object.assign(ball, { x, y, z, s: beat, i, rail, wait: beat * BEAT });
      return [x, y, z];
    },
  };
};
/** The ends of the eight forearms of a picture: two for each monkey. */
const handsOf = (limbs: Float32Array[]) => limbs.filter((_, i) => i % 2).map((m): Three => [m[3] + m[2], m[7] + m[6], m[11] + m[10]]);

describe('the monkeys', () => {
  it('have both hands on the ball from the catch to the throw, and open where it comes before', () => {
    const { view, scene, put } = play();
    for (let beat = 0; beat < END; beat += STEP / (2 * BEAT)) {
      const [x, y, z] = put(beat);
      const shown = placed(view, scene);
      const hands = handsOf(shown.monkeyLimb);
      expect(hands).toHaveLength(8);
      const middle: Three = [x, y + BALL, z];
      catches.forEach(({ from, to }, m) => {
        const [a, b] = [hands[2 * m], hands[2 * m + 1]];
        if (beat >= from && beat <= to) {
          for (const hand of [a, b]) expect(Math.abs(long(minus(hand, middle)) - BALL), `beat ${beat}, monkey ${m}`).toBeLessThan(0.1);
          // One on each side.
          expect(long(minus(a, b)), `beat ${beat}, monkey ${m}`).toBeGreaterThan(1.7 * BALL);
        }
        if (beat >= from - 0.08 / BEAT && beat < from) {
          const comes = [path[from][0], path[from][1] + BALL, path[from][2]];
          expect(long(minus(a.map((k, axis) => (k + b[axis]) / 2), comes)), `beat ${beat}, monkey ${m}`).toBeLessThan(0.25);
        }
      });
      // No arm is ever longer than it is.
      for (const m of shown.monkeyLimb) expect(Math.hypot(m[2], m[6], m[10])).toBeLessThan(0.63);
    }
    expect(catches).toHaveLength(MONKEYS.length);
  });

  it('hold the ball where it is drawn, between two updates too', () => {
    const { view, scene, rail, ball, step } = play();
    let held = 0;
    for (let n = 0; n * STEP < rail.ride! + 0.5; n++) {
      step();
      if (!ball.rail) break;
      const m = catches.findIndex(({ from, to }) => ball.s > from + 2 * STEP / BEAT && ball.s < to - 2 * STEP / BEAT);
      if (m < 0) continue;
      for (const share of [0.25, 0.5, 0.75, 1]) {
        view.between(share * STEP);
        const hands = handsOf(placed(view, scene).monkeyLimb).slice(2 * m, 2 * m + 2);
        const [drawn] = steelAt(scene);
        const between = hands[0].map((k, i) => (k + hands[1][i]) / 2);
        expect(long(minus(between, [drawn[0], drawn[1] - 0.08, drawn[2]])), `beat ${ball.s}, ${share}`).toBeLessThan(0.02);
        held++;
      }
    }
    expect((held * STEP) / 4).toBeGreaterThan(0.8);
  });

  it.each(DRAWN)('are under the ball and never in it: %s', (level) => {
    const { view, put } = play();
    const scene = openScene(level);
    const names = ['monkey', 'monkeyLimb'];
    for (let beat = STEP / BEAT; beat < END; beat += STEP / BEAT) {
      const [x, y, z] = put(beat);
      const own = new Set<Batch>();
      const { still } = scene;
      scene.still = (id, ...rest) => {
        const counts = new Map(scene.batches.map((one) => [one, one.count]));
        still.call(scene, id, ...rest);
        if (names.includes(id)) for (const one of scene.batches) if (one.count > (counts.get(one) ?? 0)) own.add(one);
      };
      const all = drawn(view, scene, { keep: (batch) => own.has(batch) });
      scene.still = still;
      const gap = Math.min(...all.filter((t) => Math.abs(t[0] - x) < 1.5 && Math.abs(t[2] - z) < 1.5).map((t) => apart(t, x, y + BALL, z)), 9);
      // A hand presses on it by a tenth of its size at most; the body stays clear.
      expect(gap, `beat ${beat}`).toBeGreaterThan(BALL - 0.07);
    }
  });
});

describe('the shadow of the ball', () => {
  /** The discs of a picture that darken what they lie on: place, size, strength. */
  const dark = ({ batches }: Scene) => batches.flatMap(({ shape, data, count, model }) => (model || shape !== 'shadow' ? [] : Array.from({ length: count }, (_, n) => data.slice(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS))))
    .filter((m) => m[23] === 1 && Math.max(m[16], m[17], m[18]) < 0.05);

  it('falls on what is really below, along the light, and comes to the ball as it lands', () => {
    const { view, scene, put } = play();
    put(END / 3);
    const solid = drawn(view, scene, { keep: (batch) => batch.fixed === true });
    /** The heights of what stands at a place. */
    const heights = (x: number, z: number) => solid.flatMap((t) => {
      const area = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2]);
      if (Math.abs(area) < 1e-9) return [];
      const p = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / area;
      const q = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / area;
      return p >= 0 && q >= 0 && p + q <= 1 ? [t[1] + p * (t[4] - t[1]) + q * (t[7] - t[1])] : [];
    });
    const grounds = new Set<number>();
    let far = Infinity;
    for (let beat = 0.17 / BEAT; beat < landing - STEP / BEAT; beat += 0.04 / BEAT) {
      const [x, y, z] = put(beat);
      scene.reset();
      view.render(scene, null);
      const discs = dark(scene);
      if (y < 0.1) continue;
      // Away from the sun, as the shadow of all that stands.
      const [kx, ky, kz] = scene.look!.mood!.key.direction;
      const falls = (ground: number) => [x - (kx / ky) * (y + BALL - ground), z - (kz / ky) * (y + BALL - ground)] as const;
      const out = (ground: number) => Math.hypot(falls(ground)[0], Math.min(0, falls(ground)[1] - 5));
      if (!discs.length) {
        // None while it is on the inner side of the wall, that stands between the floor and the frame.
        expect(out(0.05), `beat ${beat}`).toBeGreaterThan(5);
        expect(out(0.88), `beat ${beat}`).toBeLessThan(5.03);
        continue;
      }
      expect(discs, `beat ${beat}`).toHaveLength(1);
      const [[, , , sx, , , , sy, , , , sz]] = discs;
      grounds.add(+sy.toFixed(2));
      // Something is right under its middle. At the foot of the wall the floor ends in straight pieces, a little inside the round one.
      const under = [1, 0.985].flatMap((k) => heights(k * sx, 5 + k * (sz - 5)));
      expect(under.some((high) => sy - high > -0.005 && sy - high < 0.08), `beat ${beat}: ${[sx, sy, sz].map((k) => k.toFixed(2)).join(' ')}`).toBe(true);
      expect(sx).toBeCloseTo(falls(sy)[0], 3);
      expect(sz).toBeCloseTo(falls(sy)[1], 3);
      if ((landing - beat) * BEAT < 0.27) expect(Math.hypot(sx - x, sz - z)).toBeLessThan(far);
      far = Math.hypot(sx - x, sz - z);
    }
    expect(grounds.size).toBeGreaterThan(1);
  });
});

it('shows the same in the flat view: the monkeys under the ball and over the frame, and a shadow that goes away with the height', () => {
  const { round, put } = play();
  const flat = flatView(round);
  const r = createRecordingRenderer({ width: 360, height: 592 });
  let last = 0;
  for (const beat of [...rests.filter(({ from }) => from > 0).map(({ from }) => from), landing - 0.29 / BEAT, landing - 0.05 / BEAT]) {
    const [x, y, z] = put(beat);
    for (let i = 0; i < 3; i++) flat.update(STEP);
    r.reset();
    flat.render(r, null);
    const [px, pz] = [ORIGIN.x + UNIT * x, ORIGIN.y + UNIT * z];
    const discs = r.calls.flatMap(({ method, args }, i) => (method === 'circle' ? [{ i, x: args[0], z: args[1], size: args[2], color: args[3] as readonly number[] }] : []));
    const ball = discs.findLast((one) => Math.hypot(one.x - px, one.z - pz) < 0.01 && Math.abs(one.size - BALL * (1 + 0.06 * y) * UNIT) < 0.01)!;
    expect(ball, `beat ${beat}`).toBeDefined();
    const fur = discs.filter(({ color }) => color.every((part, i) => Math.abs(part - MONKEY_FUR[i]) < 1e-6));
    expect(fur.length).toBeGreaterThan(8);
    for (const one of fur) expect(one.i).toBeLessThan(ball.i);
    const shadow = discs.findLast(({ i }) => i < ball.i)!;
    const away = Math.hypot(shadow.x - px, shadow.z - pz) / UNIT;
    expect(away).toBeCloseTo(Math.hypot(0.22, 0.3) * (BALL * (1 + 0.06 * y) + y), 2);
    if (beat > landing - 0.25 / BEAT) expect(away).toBeLessThan(last);
    last = away;
  }
});
