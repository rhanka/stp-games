import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { contrast } from '../../../gl/color';
import { moodOf, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { compile } from '../physics';
import { createRound } from '../rules';
import table from '../tables/eighty-days';
import { solidView } from '../testing/parts';
import { drawn, DRAWN, openScene, type Triangle } from '../testing/space';
import { crossed, hidden } from '../testing/ways';
import { COASTS, printAt } from './eighty-days.paint';

/** The places as they were drawn, and how they become letters. */
const [drawnByHand] = Object.values(import.meta.glob<{ COASTS: unknown[]; letters(land: unknown): unknown }>('../../../../docs/design/pinball/coasts.mjs', { eager: true }));

const open = (reducedMotion = false) => {
  const round = createRound(compile(table, 'classic'), 3);
  const view = solidView(round);
  round.save = 99;
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  const recorder = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion }); // one for all: the scenery is made once
  const mood = () => moodOf(recorder.record({ render3d: (r3) => view.render(r3, null) }).look!);
  /** The story goes to a step, as the rules say it. */
  const go = (to: number) => {
    round.step = to;
    round.left = table.story[to].goals.map(({ id }) => ({ id, count: 1 }));
    round.events.push({ type: 'step', step: to } as never);
    view.see();
    round.events.length = 0;
  };
  return { round, sim: round.sim, view, step, mood, go };
};
/** The ball at the start of a ride. */
function ride(rail: string) {
  const all = open();
  const to = all.sim.world.rails.find(({ part }) => part.id === rail)!;
  all.sim.balls.length = 0;
  return { ...all, ball: all.sim.add({ x: to.pts[0][0], y: to.pts[0][1], z: to.pts[0][2], rail: to, v: 14 })! };
}
const top = (t: Triangle) => Math.max(t[1], t[4], t[7]);

describe('the light goes round the world', () => {
  it('turns little by little to the light of each country, and stays there', () => {
    const { view, go, mood } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3]) {
      go(step);
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        view.update(STEP);
        if (i % 6 === 0) seen.add(mood().key.color[0]);
      }
      expect(seen.size, `step ${step}`).toBeGreaterThan(8);
      lights.push(mood());
      for (let i = 0; i < 60; i++) view.update(STEP);
      expect(mood()).toEqual(lights.at(-1));
    }
    const [dawn, noon, evening, night] = lights.map(({ key }) => key);
    expect(dawn.direction[0]).toBeGreaterThan(0.3); // from the east, at the right
    expect(noon.direction[1]).toBeGreaterThan(0.85); // from high
    expect(evening.direction[0]).toBeLessThan(-0.3); // from the west
    expect(night.color[0]).toBeLessThan(dawn.color[0] / 2);
    expect(night.color[2]).toBeGreaterThan(night.color[0]); // blue
    expect(evening.color[0]).toBeGreaterThan(2 * evening.color[2]); // gold
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood } = open(true);
    const seen = new Set([mood().key.color[0]]);
    for (const step of [1, 2, 3]) {
      go(step);
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[0]);
      }
    }
    expect(seen.size).toBe(4);
  });

  it('keeps the ball brighter or darker than what it rolls on, in each of them', () => {
    const { view, go, mood } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      const ball = shade(now, [0, 1, 0], hex('f4f4ff'), { lit: 1, air: 1, material: 'ceramic' });
      const edge = shade(now, [0, -0.5, 0.87], hex('f4f4ff'), { lit: 0, air: 0.5, material: 'ceramic' });
      for (const [what, floor] of Object.entries({ lining: '6b1e2c', sea: '1d6673', land: 'e3b45c', page: 'f3e6c8' })) {
        const under = shade(now, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
        expect(Math.max(contrast(ball, under), contrast(edge, under)), `${step} ${what}`).toBeGreaterThan(1.8);
      }
    }
  });
});

it.each(DRAWN)('stands the three stamps exactly where the targets are, and lays them down: %s', (level) => {
  const scene = openScene(level);
  const { view, sim, step } = open();
  const ids = ['stamp1', 'stamp2', 'stamp3'] as const;
  const tops = () => {
    const all = drawn(view, scene).filter((t) => Math.min(t[1], t[4], t[7]) > 0.35 && top(t) < 1.1);
    return ids.map((id) => {
      const [a, b] = table.parts[id].p;
      return [0.25, 0.5, 0.75].every((k) => all.some((t) => Math.hypot(t[0] - a[0] - (b[0] - a[0]) * k, t[2] - a[1] - (b[1] - a[1]) * k) < 0.16));
    });
  };
  for (const id of ids) sim.set(id, true);
  view.see();
  for (let i = 0; i < 30; i++) view.update(STEP);
  expect(tops()).toEqual([true, true, true]);
  sim.set('stamp2', false);
  step(12);
  expect(tops()).toEqual([true, false, true]);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('lets the ball be seen wherever it goes: nothing before it, or its picture nearer to the eye: %s', (level) => {
  const { places, behind, lost } = hidden(table, level, 12, 20.4);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the train and the quay do pass over the lanes').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it('takes the ball along in the wagon and on the deck: something of them is always right under it', () => {
  for (const [id, frames] of [['train', 10], ['steamer', 8]] as const) {
    const { view, step, ball } = ride(id);
    const scene = openScene();
    let seen = 0;
    for (; ball.rail?.part.id === id; step(16), seen++) {
      const near = drawn(view, scene).filter((t) => Math.hypot((t[0] + t[3] + t[6]) / 3 - ball.x, (t[2] + t[5] + t[8]) / 3 - ball.z) < 0.75 && top(t) > ball.y - 0.35 && top(t) < ball.y + 0.3);
      expect(near.length, `${id} at ${ball.x.toFixed(1)} ${ball.z.toFixed(1)}`).toBeGreaterThan(4);
    }
    expect(seen).toBeGreaterThan(frames);
  }
});

it('prints each stamp on the passport once it is down, and keeps it', () => {
  const { view, round } = open();
  const inked = () => {
    const scene = openScene();
    const all = drawn(view, scene);
    return [0, 1, 2].map((n) => all.filter((t) => top(t) > 0.055 && top(t) < 0.075 && Math.hypot(t[0] - printAt(n)[0], t[2] - printAt(n)[1]) < 0.36).length > 20);
  };
  expect(inked()).toEqual([false, false, false]);
  round.left.find(({ id }) => id === 'stamp2')!.count = 0;
  expect(inked()).toEqual([false, true, false]);
  round.step = 2;
  expect(inked()).toEqual([true, true, true]);
});

it('keeps the coasts that were drawn by hand', () => {
  expect(drawnByHand.COASTS.map(drawnByHand.letters)).toEqual(COASTS);
});
