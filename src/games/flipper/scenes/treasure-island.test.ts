import { describe, expect, it } from 'vitest';
import { createRandom } from '../../../core/random';
import { STEP } from '../../../core/testing';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { curve, compile } from '../physics';
import { createRound } from '../rules';
import { apart, drawn, DRAWN, onFloor, openScene, type Triangle } from '../testing/space';
import table from '../tables/treasure-island';
import { lensFor } from '../../../gl3d/stage';
import { solidView } from '../testing/parts';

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

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { view, sim, round } = open(11);
  const near = onFloor(drawn(view, openScene(level)), 0.12, 0.6, 0.4);
  const first = [...sim.on];
  const random = createRandom(5);
  const seen = new Set<string>();
  const wrong: string[] = [];
  for (let i = 0; i < 24_000; i++) {
    if (i % 20 === 0) sim.hold(random() < 0.5 ? -1 : 1, random() < 0.5);
    if (sim.balls.length === 0) sim.add();
    if (i % 40 === 0) sim.launch(0.6 + 0.4 * random());
    sim.step();
    for (const { x, z, rail, hole, r } of sim.balls) {
      const key = `${Math.round(x * 5)} ${Math.round(z * 5)}`;
      // The flippers and the ropes of the slings come to the ball, and the helm is there to be turned by it.
      if (rail || hole || z > 14 || (x < -4 && Math.abs(z - 6.4) < 0.8) || seen.has(key) || sim.on.some((on, at) => on !== first[at])) continue;
      seen.add(key);
      const gap = Math.min(...near(x, z).map((t) => apart(t, x, r, z)), 9);
      if (gap < r - 0.13) wrong.push(`${x.toFixed(2)} ${z.toFixed(2)}: ${gap.toFixed(2)}`);
    }
  }
  expect(round.over).toBe(false);
  expect(seen.size).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('lets the ball be seen wherever it goes: nothing before it, or its picture nearer to the eye: %s', (level) => {
  const { view, sim } = open(11);
  // As the camera of view3d.ts sees them: across, up, and one over the distance, that grows towards the eye.
  const [pitch, turned] = [(52 * Math.PI) / 180, 11];
  const lens = lensFor(0.66, 22, pitch);
  const seen = (x: number, y: number, z: number, nearer = 0) => {
    const back = (z - turned) * Math.cos(pitch) + y * Math.sin(pitch);
    const near = 1 / (1 - lens * back);
    return [x * near, (y * Math.cos(pitch) - (z - turned) * Math.sin(pitch)) * near, 1 / (1 / near - lens * nearer)];
  };
  const cells = new Map<string, number[][]>();
  for (const t of drawn(view, openScene(level))) {
    const s = [seen(t[0], t[1], t[2]), seen(t[3], t[4], t[5]), seen(t[6], t[7], t[8])];
    const [x0, x1, y0, y1] = [0, 1].flatMap((axis) => [Math.min(...s.map((p) => p[axis])), Math.max(...s.map((p) => p[axis]))]).map(Math.floor);
    if (x1 < -7 || x0 > 7) continue;
    for (let i = Math.max(-7, x0); i <= Math.min(7, x1); i++) for (let j = y0; j <= y1; j++) {
      const list = cells.get(`${i} ${j}`);
      if (list) list.push(s.flat());
      else cells.set(`${i} ${j}`, [s.flat()]);
    }
  }
  const hidden = ([x, y, near]: number[]) => (cells.get(`${Math.floor(x)} ${Math.floor(y)}`) ?? []).some(([ax, ay, an, bx, by, bn, cx, cy, cn]) => {
    const d = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    const u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / d;
    const v = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / d;
    return u >= 0 && v >= 0 && u + v <= 1 && an + u * (bn - an) + v * (cn - an) > near;
  });
  const places: { x: number; y: number; z: number; rail: boolean }[] = [];
  for (const { part, pts } of sim.world.rails) if (!part.def.ride) for (const [x, y, z] of pts) places.push({ x, y: y + 0.3, z, rail: true });
  const random = createRandom(5);
  sim.balls.length = 0;
  for (let i = 0; i < 12_000; i++) {
    if (i % 20 === 0) sim.hold(random() < 0.5 ? -1 : 1, random() < 0.5);
    if (sim.balls.length === 0) sim.add();
    if (i % 40 === 0) sim.launch(0.6 + 0.4 * random());
    sim.step();
    // From 19.2 on, a lost ball rolls under the apron.
    if (i % 6 === 0) for (const { x, z, r, rail, hole } of sim.balls) if (!rail && !hole && z < 19.2) places.push({ x, y: r, z, rail: false });
  }
  const bad: string[] = [];
  let behind = 0;
  for (const { x, y, z, rail } of places) {
    if (!hidden(seen(x, y, z, 0.35))) continue; // 0.35: the front of the ball
    behind++;
    if (!(rail || z < 13) || hidden(seen(x, y, z, 6))) bad.push(`${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}${rail ? ' rail' : ''}`);
  }
  expect(places.length).toBeGreaterThan(1000);
  expect(behind, 'the leaves of the palms do hide the wire').toBeGreaterThan(5);
  expect(bad).toEqual([]);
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
