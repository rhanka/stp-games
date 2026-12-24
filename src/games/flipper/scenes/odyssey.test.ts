import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { contrast } from '../../../gl/color';
import { moodOf, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { compile, type LevelName } from '../physics';
import { createRound, riding } from '../rules';
import { hour, stands } from '../motion';
import table from '../tables/odyssey';
import { solidView } from '../testing/parts';
import { apart, DRAWN, drawn, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { faceOf, flip, type Trip, wind, woven } from './odyssey.journey';
import { AXES, FIGURES } from './odyssey.paint';

/** The figures as they were drawn, and how they become letters. */
const [drawnByHand] = Object.values(import.meta.glob<{ FIGURES: Record<string, unknown[]>; coded(shape: unknown): string }>('../../../../docs/design/pinball/figures.mjs', { eager: true }));

const open = (reducedMotion = false, level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3);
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
  const tellIt = () => {
    round.told = true;
    round.events.push({ type: 'step', step: 3 }, { type: 'told' }); // as the rules say it
    view.see();
    round.events.length = 0;
  };
  return { round, sim: round.sim, view, step, mood, go, tellIt };
};
const trip = (more: Partial<Trip> = {}): Trip => ({ time: 1, pace: 1, step: 3, since: 0, told: -1, age: () => 1e9, left: () => 0, riding: () => undefined, on: () => false, ball: () => undefined, ...more });

describe('the light of each step', () => {
  it('turns little by little to the next one, then to the dawn, and stays there', () => {
    const { view, go, mood, tellIt } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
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
    const [day, cave, strait, evening, dawn] = lights.map(({ key }) => key);
    expect(cave.color[0]).toBeLessThan(day.color[0] * 0.7); // the fire of the cave
    expect(strait.color[2]).toBeGreaterThan(strait.color[0]); // green water
    expect(evening.color[0]).toBeGreaterThan(2 * evening.color[2]); // gold, from the west
    expect(evening.direction[0]).toBeLessThan(-0.5);
    expect(dawn.direction[0]).toBeGreaterThan(0.5); // from the east
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood, tellIt } = open(true);
    const seen = new Set([mood().key.color[0]]);
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[0]);
      }
    }
    expect(seen.size).toBe(5);
  });

  it('keeps the ball brighter or darker than what it rolls on, in each of them', () => {
    const { view, go, mood } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      const ball = shade(now, [0, 1, 0], hex('c4cad4'), { lit: 1, air: 1, material: 'steel' });
      const edge = shade(now, [0, -0.5, 0.87], hex('c4cad4'), { lit: 0, air: 0.5, material: 'steel' });
      for (const [what, floor] of Object.entries({ clay: 'ab582a', glaze: '1f1714', cloth: 'eed9b0', wine: '7e1c2c', sea: '123f66', wave: '1f6b98' })) {
        const under = shade(now, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
        expect(Math.max(contrast(ball, under), contrast(edge, under)), `${step} ${what}`).toBeGreaterThan(1.8);
      }
    }
  });
});

describe('the great cup', () => {
  it('turns over by half a turn at each step: another face each time, and never a jump of its edge', () => {
    let last = 0;
    for (let now = 0; now <= 4; now += 0.01) {
      const angle = faceOf(now) * Math.PI + flip(now);
      expect(angle - last).toBeLessThan(0.05);
      expect(angle).toBeGreaterThanOrEqual(last - 1e-9);
      expect(Math.abs(flip(now))).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
      last = angle;
    }
    expect([0, 1, 2, 3, 4].map((now) => [faceOf(now), flip(now)])).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]]);
  });

  it('changes the scenery while its edge is seen: one stands at a time, the other is under the sea', () => {
    for (let now = 0; now <= 4; now += 0.01) expect([0, 1, 2, 3].filter((step) => stands(now, step) > 0.01).length, `${now}`).toBeLessThanOrEqual(1);
    for (const step of [0, 1, 2, 3]) expect(stands(step, step)).toBe(1);
    expect(stands(4, 3)).toBe(1);
  });

  it('goes on from where it is when the story ends inside the last turn, without a jump, and the cloth with it', () => {
    for (const began of [0, 0.3, 1, 2, 2.4, 40]) {
      let last = hour(trip({ since: began }));
      for (let told = 0; told < 3.5; told += STEP) {
        const now = hour(trip({ since: began + told, told }));
        expect(now).toBeGreaterThanOrEqual(last);
        expect(now - last, `${began} ${told}`).toBeLessThan(0.06);
        expect(woven(now)).toBeGreaterThanOrEqual(woven(last));
        if (told > 0.5) expect(now).toBeGreaterThanOrEqual(3); // the evening is there before the dawn
        last = now;
      }
      expect([last, woven(last)]).toEqual([4, 28]);
    }
    expect(hour(trip({ time: 0, since: 1e9, told: 1e9 }))).toBe(4);
  });
});

it.each(['calm', 'classic', 'quick'] as const)('shows the wind that the physics blow, and lays it down before it turns: %s', (level) => {
  const round = createRound(compile(table, level), 3);
  const { sim } = round;
  round.save = 99;
  // Two hits open the bag, at every level.
  const real = sim.step;
  let hits = 0;
  sim.step = () => {
    real();
    if (round.step === 0) sim.events.push({ type: 'hit', id: 'bag', x: 0, z: 0, speed: 9, ball: null }), hits++;
  };
  while (round.step === 0) round.update();
  expect(hits).toBe(2);
  let [turns, before, since] = [0, 0, 0];
  const seen: number[] = [];
  for (let i = 0; i < 1500; i++) {
    round.update();
    since += STEP;
    round.save = 99;
    const force = sim.on[sim.world.byId.west.index] ? 1 : sim.on[sim.world.byId.east.index] ? -1 : 0;
    const shown = wind(trip({ step: 1, since, pace: sim.world.level.pace, on: (id) => sim.on[sim.world.byId[id].index] }));
    expect(force).not.toBe(0);
    if (force !== before) {
      if (before) {
        turns++;
        expect(Math.max(...seen.slice(-20).map(Math.abs)), `turn ${turns}`).toBeLessThan(0.1); // a third of a second: it stands straight
      }
      before = force;
    }
    if (Math.abs(shown) > 0.1) expect(Math.sign(shown)).toBe(force);
    seen.push(shown);
  }
  expect(turns).toBeGreaterThanOrEqual(3);
  expect(Math.max(...seen)).toBeCloseTo(1, 3);
  expect(Math.min(...seen)).toBeCloseTo(-1, 3);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('lets the ball be seen wherever it goes: nothing before it, or its picture nearer to the eye: %s', (level) => {
  const { places, behind, lost } = hidden(table, level, 10, 20.2);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the plank and the shore do pass over the lanes').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

describe('what carries the ball', () => {
  it.each([['calm', false], ['classic', false], ['quick', false], ['classic', true]] as const)('is the ram, over its ball in every picture from the cave to the floor: %s, reduced motion %s', (level, reducedMotion) => {
    const { sim, view, step } = open(reducedMotion, level);
    const scene = openScene();
    scene.reducedMotion = reducedMotion;
    sim.set('rock', false);
    sim.set('cave', true);
    let last: Float32Array | null = null;
    for (const times of [1, 2]) {
      sim.balls.length = 0;
      const ball = sim.add({ x: 0.05, z: 4.9 })!;
      let rides = 0;
      for (let i = 0; i < 640; i++) {
        step();
        const { ram: [ram], leg } = placed(view, scene);
        if (ball.rail) {
          rides++;
          expect(Math.hypot(ram[3] - ball.x, ram[11] - ball.z), `${rides}`).toBeLessThan(0.001);
          expect(Math.abs(ram[7] - ball.y)).toBeLessThan(0.11);
          expect(ram[5]).toBeCloseTo(1, 5); // upright
          for (const m of leg) expect(Math.hypot(m[3] - ball.x, m[11] - ball.z)).toBeLessThan(0.6);
        }
        // It goes home on its own feet: never at another place all at once.
        if (last && !reducedMotion) expect(Math.hypot(ram[3] - last[3], ram[11] - last[11]), `${times} ${i}`).toBeLessThan(0.2);
        last = ram;
      }
      expect(rides).toBeGreaterThan(160);
      expect(ball.rail).toBeNull();
    }
    expect(Math.hypot(last![3] - 0.05, last![11] - 4.9)).toBeLessThan(0.02);
  });

  it('is the ship, its deck under the ball in every picture of the crossing, then it comes back without a jump', () => {
    const { sim, view, step } = open();
    const scene = openScene();
    const rail = sim.world.byId.ship.rail!;
    const [[x, y, z]] = rail.pts;
    sim.balls.length = 0;
    const ball = sim.add({ x, y, z, rail, v: 4 })!;
    let [rides, last]: [number, Float32Array | null] = [0, null];
    for (let i = 0; i < 420; i++) {
      step();
      const { ship: [ship], sail: [sail] } = placed(view, scene);
      if (ball.rail === rail) {
        rides++;
        expect(Math.hypot(ship[3] - ball.x, ship[7] - ball.y, ship[11] - ball.z)).toBeLessThan(0.001);
        expect(sail[11]).toBeLessThan(ball.z - 0.2); // behind it: it never hides it
        if (i % 12 === 0) {
          // The sail swells above the ball, never through it: nothing over its middle, its own faces included, comes nearer than its skin.
          const [y, over] = [ball.y + ball.r, drawn(view, scene).filter((t) => Math.min(t[1], t[4], t[7]) > ball.y + ball.r)];
          expect(Math.min(...over.map((t) => apart(t, ball.x, y, ball.z))), `${i}`).toBeGreaterThan(0.95 * ball.r);
        }
      }
      if (last) expect(Math.hypot(ship[3] - last[3], ship[11] - last[11]), `${i}`).toBeLessThan(0.12);
      last = ship;
    }
    expect(rides).toBeGreaterThan(200);
    expect(Math.hypot(last![3] - x, last![11] - z)).toBeLessThan(0.01);
  });
});

it('brings up the twelve axes at the last step only, on the two walls of their row', () => {
  const { view, go } = open();
  const scene = openScene();
  for (const step of [0, 1, 2]) {
    if (step > 0) go(step);
    for (let i = 0; i < 200; i++) view.update(STEP);
    expect(placed(view, scene).axe, `step ${step}`).toBeUndefined();
  }
  go(3);
  for (let i = 0; i < 200; i++) view.update(STEP);
  const { axe } = placed(view, scene);
  expect(axe.length).toBe(12);
  AXES.forEach((at, i) => expect(Math.hypot(axe[i][3] - at[0], axe[i][11] - at[1])).toBeLessThan(0.001));
  for (const m of axe) expect(m[7]).toBeCloseTo(0, 5);
  const [left, right] = [table.walls[3].p, table.walls[4].p];
  AXES.forEach(([x, z], i) => {
    const [[ax, az], [bx, bz]] = i % 2 ? right : left;
    const t = (z - az) / (bz - az);
    expect(t).toBeGreaterThan(0);
    expect(t).toBeLessThan(1);
    expect(Math.abs(ax + (bx - ax) * t - x)).toBeLessThan(0.02);
  });
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures, those with all of it: a ball under the ram, another one on the ship, the trail, the sparks, the lamps, the wind, the singing rocks, the arrival: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { both: 0, wind: 0, axes: 0, told: 0 };
  let most = 0;
  for (const last of [290, 330, 370]) tell(table, solidView, (view, { step, told, since, seconds }, { sim }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs, lamps, balls, rings } = loose(r);
    if (since < 8 || sparks < 40 || discs < 8) return;
    // Three balls, each one with its rings: what covers them lets them be found.
    if (!riding(sim, 'ram') || balls < 3 || rings < 3 || lamps < 4) return;
    if (riding(sim, 'ship')) full.both++;
    if (step === 1 && seconds > 1.2 && seconds < 4) full.wind++;
    if (step === 3 && seconds > 1.5) full.axes++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(3);
  expect(most).toBeLessThanOrEqual(38);
});

it('keeps the figures that were drawn by hand', () => {
  expect(Object.fromEntries(Object.entries(drawnByHand.FIGURES).map(([name, shapes]) => [name, shapes.map(drawnByHand.coded).join(' ')]))).toEqual(FIGURES);
});
