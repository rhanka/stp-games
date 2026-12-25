import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { curve, compile } from '../physics';
import { createRound } from '../rules';
import { drawn, DRAWN, openScene, type Triangle } from '../testing/space';
import table from '../tables/treasure-island';
import { moodOf } from '../../../gl3d/moods';
import { solidView } from '../testing/parts';
import { lostOn, seats } from '../testing/steel';
import { crossed, hidden } from '../testing/ways';

const open = (seed = 3) => {
  const round = createRound(compile(table, 'classic'), seed);
  const view = solidView(round);
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  return { round, sim: round.sim, view, step };
};
/** Height of what is drawn right under a place, or -9. */
const under = (triangles: readonly Triangle[], x: number, z: number, below: number) => {
  let best = -9;
  for (const [ax, ay, az, bx, by, bz, cx, cy, cz] of triangles) {
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(d) < 1e-9) continue;
    const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d;
    const v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d;
    if (u < 0 || v < 0 || u + v > 1) continue;
    const y = ay + u * (by - ay) + v * (cy - ay);
    if (y <= below && y > best) best = y;
  }
  return best;
};

/** The ball at the start of a rail, on its way. */
function ride(rail: string) {
  const { round, sim, view, step } = open();
  const to = sim.world.rails.find(({ part }) => part.id === rail)!;
  sim.balls.length = 0;
  const ball = sim.add({ x: to.pts[0][0], y: to.pts[0][1], z: to.pts[0][2], rail: to, v: 14 });
  round.save = 99;
  return { round, sim, view, step, ball };
}

describe('the ship that carries the ball', () => {
  it.each(DRAWN)('keeps her deck under the ball, less than 0.05 away, during the whole crossing: %s', (level) => {
    const scene = openScene(level);
    const { view, step, ball } = ride('crossing');
    let frames = 0;
    for (let i = 0; i < 12 && ball.rail?.part.id === 'crossing'; i++) {
      const all = drawn(view, scene).filter((t) => Math.max(t[1], t[4], t[7]) > 1.3 && Math.min(t[2], t[5], t[8]) < -0.5);
      expect(Math.abs(under(all, ball.x, ball.z, ball.y + 0.2) - ball.y), `at ${ball.x.toFixed(2)}`).toBeLessThan(0.05);
      frames++;
      step(16);
    }
    expect(frames).toBeGreaterThan(8);
  });

  it('comes back in four seconds, and only then stands still', () => {
    const { view, step, ball } = ride('crossing');
    const masts = () => Math.max(...drawn(view).filter((t) => t[1] > 4.4).map(([x]) => x));
    const rest = masts();
    while (ball.rail?.part.id === 'crossing') step();
    expect(masts()).toBeGreaterThan(rest + 3.5);
    step(250);
    expect(masts()).toBeCloseTo(rest, 0);
  });
});

it.each(DRAWN)('lays the gangplank on the floor at its mouth, and under the ball up to the ship: %s', (level) => {
  const { view } = open();
  const all = drawn(view, openScene(level)).filter((t) => Math.max(t[0], t[3], t[6]) < -1.5 && Math.min(t[2], t[5], t[8]) < 9.5);
  const path = curve(table.parts.plank.path, 0.4);
  expect(under(all.filter((t) => t[1] < 0.2), -2.64, 8.8, 0.3)).toBeLessThan(0.08);
  // The planks have a gap between them: one of two places close to each other is on one.
  for (const [x, y, z] of path.slice(1, -1)) expect(Math.min(...[-0.04, 0.04].map((dz) => Math.abs(under(all, x, z + dz, y + 0.12) - y))), `z ${z.toFixed(1)}`).toBeLessThan(0.1);
});

it.each(DRAWN)('stands the four stakes exactly where the targets are, and lays them down: %s', (level) => {
  const scene = openScene(level);
  const { view, sim, step } = open();
  const ids = ['stake1', 'stake2', 'stake3', 'stake4'] as const;
  const tops = () => {
    const all = drawn(view, scene).filter((t) => Math.min(t[1], t[4], t[7]) > 0.55 && Math.max(t[1], t[4], t[7]) < 1.1);
    return ids.map((id) => {
      const [a, b] = table.parts[id].p;
      return [0.18, 0.5, 0.82].every((k) => all.some((t) => Math.hypot(t[0] - a[0] - (b[0] - a[0]) * k, t[2] - a[1] - (b[1] - a[1]) * k) < 0.13));
    });
  };
  for (const id of ids) sim.set(id, true);
  view.see();
  for (let i = 0; i < 30; i++) view.update(STEP);
  expect(tops()).toEqual([true, true, true, true]);
  sim.set('stake2', false);
  step(12);
  expect(tops()).toEqual([true, false, true, true]);
});

it('brings the ball from the end of the rods to the floor as a fall: as fast forward, and down faster and faster', () => {
  // From the ship, slowly then fast.
  for (const speed of [6, 12]) {
    const { sim } = open();
    const rail = sim.world.rails.find(({ part }) => part.id === 'wire')!;
    sim.balls.length = 0;
    const [x, y, z] = rail.pts[0];
    const ball = sim.add({ rail, v: speed, x, y, z });
    const end = rail.s[rail.pts.findLastIndex(([, high]) => high > 0.88)];
    const ways: { forward: number; down: number }[] = []; // once the rods are behind
    for (let step = 0; step < 900 && ball.rail; step++) {
      const from = { ...ball };
      sim.step();
      if (ball.rail && from.s > end) ways.push({ forward: Math.hypot(ball.x - from.x, ball.z - from.z) / STEP, down: (from.y - ball.y) / STEP });
    }
    expect(ways.length).toBeGreaterThan(4);
    for (const { forward } of ways) expect(Math.abs(forward / ways[0].forward - 1), JSON.stringify(ways)).toBeLessThan(0.35);
    // Each time further down than the time before.
    ways.slice(1).forEach(({ down }, n) => expect(down, JSON.stringify(ways)).toBeGreaterThan(ways[n].down));
  }
});

it('ends the rods where the ball falls, over a ball on the floor', () => {
  const { sim, view } = open();
  const { pts } = sim.world.rails.find(({ part }) => part.id === 'wire')!;
  // The last points of the way where there are rods right under the ball.
  const near = drawn(view).filter((t) => t[2] > 10 && t[2] < 14.6 && t[0] > 2 && t[0] < 3.9);
  const held = pts.map(([x, y, z]) => y > 0.05 && near.some((t) => [0, 3, 6].some((k) => Math.hypot(t[k] - x, t[k + 1] - y, t[k + 2] - z) < 0.35 && t[k + 1] > 0.7)));
  const lip = held.lastIndexOf(true);
  const [from, to] = [pts[lip], pts.at(-1)!];
  expect(lip).toBeGreaterThan(20);
  // It drops at least half as much as it goes: a fall, and not a slide on nothing.
  expect(from[1] - to[1]).toBeGreaterThan(0.5 * Math.hypot(to[0] - from[0], to[2] - from[2]));
  // The lowest of the rods and of the hoops: not the stone beside them, which is lower.
  const low = near.flatMap((t) => [0, 3, 6].filter((k) => pts.slice(0, lip + 1).some(([x, y, z]) => z > 11.5 && Math.hypot(t[k] - x, t[k + 2] - z) < 0.3 && Math.abs(t[k + 1] - y) < 0.22)).map((k) => t[k + 1]));
  expect(low.length).toBeGreaterThan(60);
  expect(Math.min(...low)).toBeGreaterThan(0.72);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN.flatMap((level) => [[level, false], [level, true]] as const))('hides the ball behind what is before it, and never at the flippers: %s, the low camera: %s', (level, low) => {
  const { places, behind, lost } = hidden(table, level, low);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the leaves of the palms do hide the wire').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it('opens the chest on the map, lights the cave after the crossing, and lets the hole appear only once it is dug', () => {
  const { view, round, sim } = open();
  const models = (step: number) => {
    round.step = step;
    const r = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion: true }).record({ render3d: (r3) => view.render(r3, null) });
    return { count: r.batches.filter(({ model, count }) => model && count > 0).length, cave: r.look!.lamps![0].color[0] };
  };
  const [closed, open3] = [models(0), models(1)];
  expect(open3.count).toBe(closed.count + 1); // the map
  expect(open3.cave).toBeCloseTo(closed.cave);
  expect(models(2).cave).toBeGreaterThan(2 * closed.cave);
  sim.set('pit', true);
  round.left = [{ id: 'pit', count: 1 }];
  const covered = models(3);
  round.left[0].count = 0;
  expect(models(3).count).toBe(covered.count + 1);
});

it('keeps the ball of steel brighter or darker than what it rolls on, from every seat', () => {
  const { view } = open();
  const mood = moodOf(new RecordingRenderer3D({ width: 360, height: 592 }).record({ render3d: (r3) => view.render(r3, null) }).look!);
  expect(lostOn(mood, 'ile-au-tresor', { land: 'e6c98f', wash: '86b0a3', sea: '74aaa4' }, seats(view))).toEqual([]);
});
