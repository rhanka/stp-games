import { describe, expect, it } from 'vitest';
import { createRandom } from '../../../core/random';
import { STEP } from '../../../core/testing';
import { contrast } from '../../../gl/color';
import { moodOf, shade } from '../../../gl3d/moods';
import { lensFor } from '../../../gl3d/stage';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { compile } from '../physics';
import { createRound } from '../rules';
import { apart, drawn, DRAWN, onFloor, openScene } from '../testing/space';
import table from '../tables/twenty-thousand-leagues';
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
/** The ball at the start of a rail, on its way. */
function ride(rail: string, reducedMotion = false) {
  const { round, sim, view, step } = open();
  const to = sim.world.rails.find(({ part }) => part.id === rail)!;
  sim.balls.length = 0;
  const ball = sim.add({ x: to.pts[0][0], y: to.pts[0][1], z: to.pts[0][2], rail: to, v: 14 });
  round.save = 99;
  const look = () => new RecordingRenderer3D({ width: 360, height: 592, reducedMotion }).record({ render3d: (r3) => view.render(r3, null) }).look!;
  return { round, sim, view, step, ball, look };
}
const light = (look: { mood?: unknown }) => moodOf(look as Parameters<typeof moodOf>[0]).key.color[0];

describe('the dive', () => {
  it('begins with the ball in the ship, only when the monster was found, and stays for the next steps', () => {
    const { round, step, ball, look } = ride('salon');
    const day = light(look());
    step(100);
    expect(ball.rail?.part.id).toBe('salon');
    expect(light(look())).toBe(day); // nobody has knocked: a visit, and no dive
    const again = ride('salon');
    again.round.left[0].count = 0;
    const seen = new Set<number>();
    while (again.ball.rail?.part.id === 'salon') {
      again.step(6);
      seen.add(light(again.look()));
    }
    expect(seen.size).toBeGreaterThan(10); // little by little
    round.step = 2;
    expect(light(look())).toBeLessThan(day / 2);
    expect(Math.min(...seen)).toBeLessThan(day / 2);
  });

  it('comes back to the light once the story is told', () => {
    const { round, step, view, look } = ride('lock');
    round.step = 3;
    const deep = light(look());
    round.told = true;
    round.events.push({ type: 'told' });
    view.see();
    round.events.length = 0;
    step(110);
    expect(light(look())).toBeGreaterThan(2 * deep);
  });

  it('shows only its ends with reduced motion', () => {
    const { round, step, look } = ride('salon', true);
    const day = light(look());
    round.left[0].count = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 12; i++) {
      step(6);
      seen.add(light(look()));
    }
    expect(seen.size).toBeLessThanOrEqual(2);
    expect([...seen].every((value) => value === day || value < day / 2)).toBe(true);
  });
});

it('keeps the ball brighter or darker than what it rolls on, in the lagoon and in the deep', () => {
  for (const step of [0, 2]) {
    const { round, look } = ride('lock');
    round.step = step;
    const mood = moodOf(look());
    const ball = shade(mood, [0, 1, 0], hex('f4f4ff'), { lit: 1, air: 1, material: 'ceramic' });
    const edge = shade(mood, [0, -0.5, 0.87], hex('f4f4ff'), { lit: 0, air: 0.5, material: 'ceramic' });
    for (const floor of ['2a9296', '14697f', '0a2a50']) {
      const under = shade(mood, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
      expect(Math.max(contrast(ball, under), contrast(edge, under)), `${step} ${floor}`).toBeGreaterThan(1.8);
    }
  }
});

it.each(DRAWN)('stands the four arms exactly where the targets are, and lays them down: %s', (level) => {
  const scene = openScene(level);
  const { view, sim, step } = open();
  const ids = ['arm1', 'arm2', 'arm3', 'arm4'] as const;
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
  sim.set('arm2', false);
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
      // The flippers and the ropes of the slings come to the ball.
      if (rail || hole || z > 14 || seen.has(key) || sim.on.some((on, at) => on !== first[at])) continue;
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
    if (!(rail || z < 12) || hidden(seen(x, y, z, 6))) bad.push(`${x.toFixed(1)} ${y.toFixed(1)} ${z.toFixed(1)}${rail ? ' rail' : ''}`);
  }
  expect(places.length).toBeGreaterThan(1000);
  expect(behind, 'the tube and the ramp do pass over the lanes').toBeGreaterThan(5);
  expect(bad).toEqual([]);
});

it('hides the squid in the first step, shows it far away in the second, near in the third, and gone in the last', () => {
  const { view, round, step } = open();
  const count = (n: number) => {
    round.step = n;
    round.events.push({ type: 'step', step: n } as never);
    view.see();
    round.events.length = 0;
    for (let i = 0; i < 240; i++) view.update(STEP);
    return drawn(view).filter((t) => t[1] > 0.5 && t[2] < -2 && t[0] > -3 && t[0] < -0.4).length; // where the ship does not reach, nor the shoal
  };
  step(1);
  const [none, far, near, gone] = [0, 1, 2, 3].map(count);
  expect(none).toBeLessThan(20);
  expect(far).toBeGreaterThan(100);
  expect(near).toBeGreaterThan(100);
  expect(gone).toBeLessThan(20);
});
