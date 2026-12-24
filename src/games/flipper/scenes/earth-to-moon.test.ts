import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, STEP } from '../../../core/testing';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, type LevelName } from '../physics';
import { UNIT } from '../place';
import { createRound } from '../rules';
import table from '../tables/earth-to-moon';
import { flatView, solidView } from '../testing/parts';
import { DRAWN, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { MOON, moonDown, rings } from './earth-to-moon.journey';

const open = (level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3);
  const view = solidView(round);
  round.save = 99;
  const step = () => {
    round.update();
    view.see();
    view.update(STEP);
  };
  return { round, sim: round.sim, view, step };
};
/** A ball in the gun, then all its voyage. */
function fire(see: (o: ReturnType<typeof open>) => void) {
  const all = open();
  const { sim, round } = all;
  round.step = 1;
  sim.set('gun', true);
  sim.launch(1);
  const [ball] = sim.balls;
  Object.assign(ball, { x: -0.4, z: 6.5, vx: 0, vz: -3 });
  let been = false;
  for (let i = 0; i < 6000; i++) {
    all.step();
    see(all);
    been ||= ball.floor === 1 && !ball.rail;
    if (been && ball.floor === 0 && !ball.rail) return all;
  }
  throw new Error('the ball has not come back');
}

describe('the voyage of the ball', () => {
  it('lights three rings, then brings the Moon down before the ball lands, and takes it up again behind the ball', () => {
    const lit = new Set<number>();
    const shares: number[] = [];
    fire(({ sim, view: _ }) => {
      const [ball] = sim.balls;
      const at = { time: 1, step: 1, since: 9, told: -1, on: () => true, age: () => 9, left: () => 1, ball: () => ball, riding: (id: string) => (ball.rail?.part.id === id ? ball : undefined) };
      lit.add(rings(at));
      const down = moonDown(at);
      if (ball.floor === 1 && !ball.rail) expect(down).toBe(1);
      if (down !== shares.at(-1)) shares.push(down);
    });
    expect([...lit].sort()).toEqual([0, 1, 2, 3]);
    expect(shares.at(-1)).toBe(0);
    for (let i = 1; i < shares.length; i++) expect(Math.abs(shares[i] - shares[i - 1]), `${i}`).toBeLessThan(0.15); // no jump
  });

  it('draws the Moon under the ball and its two small flippers there, and only there', () => {
    const scene = openScene();
    let seen = 0;
    let i = 0;
    fire(({ sim, view }) => {
      const [ball] = sim.balls;
      const there = ball.floor === 1 && !ball.rail;
      if (i++ % (there ? 10 : 60)) return;
      const { moon: [m], 'flipper 1.25': small = [] } = placed(view, scene);
      expect(small, 'the flippers come once it is down').toHaveLength(m[7] === Math.fround(MOON.y) && (there || ball.rail?.part.id === 'flight') ? 2 : 0);
      if (!there) return;
      seen++;
      expect([m[3], m[7], m[11]].map((n) => +n.toFixed(3))).toEqual([MOON.x, MOON.y, MOON.z]);
      for (const f of small) expect(f[7]).toBeCloseTo(MOON.y);
      expect(Math.hypot(ball.x - MOON.x, ball.z - MOON.z)).toBeLessThan(MOON.r + 0.5);
    });
    expect(seen).toBeGreaterThan(5);
  });

  it('goes back to Earth without a jump when it leaves the Moon between its flippers', () => {
    let last: number[] | null = null;
    let most = 0;
    fire(({ sim }) => {
      const [ball] = sim.balls;
      if (ball.rail?.part.id === 'fall' && last) most = Math.max(most, Math.hypot(ball.x - last[0], ball.z - last[1]));
      last = [ball.x, ball.z];
    });
    expect(most).toBeLessThan(1.6);
  });
});

it('lets a ball on the floor pass under the way back, high enough for it', () => {
  const world = compile(table, 'classic');
  const { pts } = world.byId.fall.rail!;
  for (const [x, y, z] of pts) if (x > 3.2 && z < 11.4) expect(y - 0.1, `${x} ${z}`).toBeGreaterThan(2 * 0.36 + 0.3);
  const round = createRound(world, 2);
  let under = 0;
  for (let t = 0; t < 20_000; t++) {
    round.save = 99;
    if (t % 120 === 0) round.sim.launch(1);
    for (const side of [-1, 1] as const) round.sim.hold(side, (t + 13 * side + 900) % 50 < 12);
    round.update();
    for (const { x, z, live, rail, hole, floor } of round.sim.balls) if (live && !rail && !hole && !floor && pts.some(([px, y, pz]) => y > 1 && Math.hypot(px - x, pz - z) < 0.3)) under++;
  }
  expect(under).toBeGreaterThan(50);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('lets the ball be seen wherever it goes: %s', (level) => {
  for (const low of [false, true]) {
    const { places, lost } = hidden(table, level, 10.6, low ? 19.7 : 20.2, low);
    expect(places).toBeGreaterThan(1000);
    expect(lost, `low ${low}`).toEqual([]);
  }
});

it.each(DRAWN)('costs 38 calls at most through a whole story, and through the voyage: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  let most = 0;
  tell(table, solidView, (view) => {
    most = Math.max(most, r.record({ render3d: (r3) => view.render(r3, null) }).stats().drawCalls);
  }, 'calm', 400);
  let i = 0;
  fire(({ view }) => {
    if (i++ % 4 === 0) most = Math.max(most, r.record({ render3d: (r3) => view.render(r3, null) }).stats().drawCalls);
  });
  expect(most).toBeGreaterThan(15);
  expect(most).toBeLessThanOrEqual(38);
});

it('shows the same Moon in 2D while the ball is on it, then under the ball, and no number that is none', () => {
  const r = createRecordingRenderer({ width: 360, height: 592, reducedMotion: false });
  let flat: ReturnType<typeof flatView> | undefined;
  let [there, i] = [0, 0];
  fire(({ round, sim }) => {
    flat ??= flatView(round);
    flat.see();
    flat.update(STEP);
    if (i++ % 6) return;
    r.reset();
    flat.render(r, null);
    for (const { args } of r.calls) for (const n of args.flat(2)) if (typeof n === 'number' && !Number.isFinite(n)) throw new Error('not a number');
    const [ball] = sim.balls;
    if (ball.floor !== 1 || ball.rail) return;
    there++;
    // The disc of the Moon, forty corners wide, around the middle that the physics has.
    const faces = r.calls.flatMap(({ method, args }) => (method === 'poly' && (args[0] as number[]).length >= 80 ? [args[0] as number[]] : []));
    const wide = (points: number[]) => (Math.max(...points.filter((_, k) => k % 2 === 0)) - Math.min(...points.filter((_, k) => k % 2 === 0))) / UNIT;
    expect(faces.some((points) => Math.abs(wide(points) - 2 * MOON.r) < 0.05)).toBe(true);
  });
  expect(there).toBeGreaterThan(5);
});
