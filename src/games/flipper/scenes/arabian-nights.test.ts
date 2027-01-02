import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, LEVELS, type LevelName } from '../physics';
import { createRound, riding } from '../rules';
import { through } from '../show';
import table from '../tables/arabian-nights';
import { solidView } from '../testing/parts';
import { lostOn, seats, UNDER } from '../testing/steel';
import { DRAWN, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { blink, cracks, hatched, type Night, opened, shiver, signs, smoke, TOWERS, wantedTower, wing } from './arabian-nights.journey';

const open = (reducedMotion = false, level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3, true);
  const view = solidView(round);
  round.save = 99;
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  const recorder = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion });
  const mood = () => moodOf(recorder.record({ render3d: (r3) => view.render(r3, null) }).look!);
  const say = (...events: object[]) => {
    round.events.push(...(events as never[]));
    view.see();
    round.events.length = 0;
  };
  const go = (to: number) => {
    round.step = to;
    round.left = table.story[to].goals.map(({ id }) => ({ id, count: 1 }));
    say({ type: 'step', step: to });
  };
  const tellIt = () => {
    round.told = true;
    say({ type: 'step', step: 3 }, { type: 'told' });
  };
  return { round, sim: round.sim, view, step, mood, go, tellIt };
};

const night = (more: Partial<Night> = {}): Night => ({
  time: 1, pace: LEVELS.classic.pace, step: 0, since: 1e9, told: -1, age: () => 1e9, on: () => true, left: () => 0, riding: () => undefined, ...more,
});

describe('the light of each step', () => {
  it('turns little by little to the next one, then to the dawn of night 1002, and stays there', () => {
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
    const [twilight, cave, carpet, moon, dawn] = lights.map(({ key }) => key);
    expect(twilight.color[2]).toBeGreaterThan(twilight.color[0]); // indigo twilight
    expect(cave.color[0]).toBeGreaterThan(twilight.color[0]); // warmer gold of the cave
    expect(carpet.color[2]).toBeGreaterThan(cave.color[2]); // cool starlit carpet night
    expect(moon.color[1]).toBeGreaterThan(twilight.color[1]); // silver moonrise
    expect(dawn.color[0]).toBeGreaterThan(dawn.color[2]); // warm rose-gold dawn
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

  it('keeps the ball of steel brighter or darker than what it rolls on, in each of them, from every seat', () => {
    const { view, go, mood } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      expect(lostOn(now, 'mille-et-une-nuits', UNDER['mille-et-une-nuits'], seats(view)), `${step}`).toEqual([]);
    }
  });
});

describe('the three signs in order and the rock of the cave', () => {
  it('lights the three signs in strict moon-star-sun order and raises the rock when the cave opens', () => {
    const { round, sim, view, step } = open();
    const scene = openScene();
    expect(signs(night({ step: 0, left: (id) => (id === 'moon' || id === 'star' || id === 'sun' ? 1 : 0) }))).toBe(0);
    expect(signs(night({ step: 0, left: (id) => (id === 'star' || id === 'sun' ? 1 : 0) }))).toBe(1);
    expect(signs(night({ step: 0, left: (id) => (id === 'sun' ? 1 : 0) }))).toBe(2);
    expect(signs(night({ step: 1 }))).toBe(3);

    // At step 0, arches start low and star disc is hidden.
    step(5);
    let shown = placed(view, scene);
    expect(shown.moonArch[0][7]).toBeCloseTo(1.05, 2);
    expect(shown.sunArch[0][7]).toBeCloseTo(1.05, 2);
    expect(shown.starDisc).toBeUndefined();
    expect(shown.rock[0][7]).toBeCloseTo(0.01, 2);

    // Completing step 1: all three signs lit, arches rise and star disc appears; rock shivers briefly.
    round.step = 1;
    round.left = table.story[1].goals.map(({ id }) => ({ id, count: 1 }));
    round.events.push({ type: 'step', step: 1 } as never);
    view.see();
    round.events.length = 0;
    step(5);
    shown = placed(view, scene);
    expect(shown.moonArch[0][7]).toBeCloseTo(1.12, 2);
    expect(shown.sunArch[0][7]).toBeCloseTo(1.12, 2);
    expect(shown.starDisc).toHaveLength(1);
    expect(Math.abs(shiver(night({ step: 1, since: 0.1 })))).toBeGreaterThan(0.1);
    expect(shiver(night({ step: 1, since: 0.5 }))).toBe(0);

    // Opening the rock slides the slab smoothly up by 0.95.
    expect(opened(night({ on: () => true, age: () => 0 }))).toBe(0);
    expect(opened(night({ on: () => false, age: () => 0.9 }))).toBe(1);
    sim.set('rock', false);
    sim.events.push({ type: 'hit', id: 'rock', x: -1.35, z: 5.05, speed: 9, ball: null });
    step(60);
    expect(placed(view, scene).rock[0][7]).toBeCloseTo(0.96, 2);
  });
});

describe('the flying carpet and its three towers', () => {
  it.each(['calm', 'classic', 'quick'] as const)('returns the middle-tower shot to the flippers at %s', (level) => {
    const { sim } = open(false, level);
    sim.balls.length = 0;
    const ball = sim.add({ x: 1.32, z: 9, vx: 0, vz: -28 });
    const ways = new Set<string>();
    for (let i = 0; i < 600 && ball.live && ball.z < 17.4; i++) {
      sim.step();
      if (ball.rail) ways.add(ball.rail.part.id);
      if (ball.hole || sim.stuck) break;
    }
    expect([...ways]).toEqual(['terrace', 'carpet', 'tower2']);
    expect(ball.live && !ball.rail && !ball.hole && !sim.stuck).toBe(true);
    expect(ball.z).toBeGreaterThanOrEqual(17.4);
    expect(ball.x).toBeGreaterThan(0.45);
    expect(ball.x).toBeLessThan(2.75);
  });

  it.each([['calm', false], ['classic', false], ['quick', false], ['classic', true]] as const)('carries the ball on its back from the terrace to the towers, then flies back without a jump: %s, reduced motion %s', (level, reducedMotion) => {
    const { sim, view, step } = open(reducedMotion, level);
    const scene = openScene();
    scene.reducedMotion = reducedMotion;
    const rail = sim.world.byId.carpet.rail!;
    const [[x, y, z]] = rail.pts;
    sim.balls.length = 0;
    const ball = sim.add({ x, y, z, rail, v: 4 })!;
    let [rides, last]: [number, Float32Array | null] = [0, null];
    for (let i = 0; i < 520; i++) {
      step();
      const { carpet: [carpet] } = placed(view, scene);
      if (ball.rail === rail) {
        rides++;
        expect(Math.hypot(carpet[3] - ball.x, carpet[11] - ball.z), `${rides}`).toBeLessThan(0.001);
        expect(Math.abs(carpet[7] - (ball.y + 0.08))).toBeLessThan(0.01);
      }
      if (last && !reducedMotion) expect(Math.hypot(carpet[3] - last[3], carpet[11] - last[11]), `${i}`).toBeLessThan(0.2);
      last = carpet;
    }
    expect(rides).toBeGreaterThan(150);
    expect(ball.rail).not.toBe(rail);
    expect(Math.hypot(last![3] - x, last![11] - z)).toBeLessThan(0.02);
  });

  it.each([
    [-1, 'tower1'],
    [0, 'tower2'],
    [1, 'tower3'],
  ] as const)('steers the fork at the end of the carpet ride (%i -> %s)', (hold, expected) => {
    const { sim, step } = open();
    const rail = sim.world.byId.carpet.rail!;
    const [[x, y, z]] = rail.pts;
    sim.balls.length = 0;
    const ball = sim.add({ x, y, z, rail, v: 4 })!;
    if (hold !== 0) sim.hold(hold, true);
    let landed: string | null = null;
    for (let i = 0; i < 320 && !landed; i++) {
      step();
      if (ball.rail && ball.rail !== rail) landed = ball.rail.part.id;
    }
    expect(landed).toBe(expected);
  });

  it('marks the wanted tower during the carpet ride, legible on a wide low 3D screen', () => {
    expect(wantedTower(night({ step: 1, left: () => 1 }))).toBe(-1);
    expect(wantedTower(night({ step: 2, left: (id) => (id === 'tower2' || id === 'tower1' ? 1 : 0) }))).toBe(1);
    expect(wantedTower(night({ step: 2, left: (id) => (id === 'tower1' ? 1 : 0) }))).toBe(0);
    expect(wantedTower(night({ step: 2, told: 0.1, left: () => 1 }))).toBe(-1);

    const { round, sim, view, step } = open(false, 'quick');
    const rail = sim.world.byId.carpet.rail!;
    const [[x, y, z]] = rail.pts;
    round.step = 2;
    round.left = [{ id: 'tower2', by: 'terrace', count: 1 }, { id: 'tower1', by: 'terrace', count: 1 }];
    sim.balls.length = 0;
    sim.add({ x, y, z, rail, v: 4 });
    step(20);

    const wide = new RecordingRenderer3D({ width: 1280, height: 800 });
    Object.assign(wide.free, { x: 0, y: 0, width: 1280, height: 800, clear: true });
    for (const [remaining, index] of [[[1, 1], 1], [[0, 1], 0]] as const) {
      round.left[0].count = remaining[0];
      round.left[1].count = remaining[1];
      const shown = placed(view, wide);
      expect(shown.towerBeacon, `tower ${index}`).toHaveLength(1);
      const [bx, by, bz] = [shown.towerBeacon[0][3], shown.towerBeacon[0][7], shown.towerBeacon[0][11]];
      expect(bx).toBeCloseTo(TOWERS[index][0], 2);
      expect(bz).toBeCloseTo(TOWERS[index][2] + 0.2, 2);
      const [leftPt, rightPt, bottomPt, topPt]: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
      expect(through(view.eye)(bx - 0.88, by + 0.82, bz, leftPt)).toBe(true);
      expect(through(view.eye)(bx + 0.88, by + 0.82, bz, rightPt)).toBe(true);
      expect(through(view.eye)(bx, by, bz, bottomPt)).toBe(true);
      expect(through(view.eye)(bx, by + 1.44, bz, topPt)).toBe(true);
      expect(rightPt[0] - leftPt[0], `wide width tower ${index}`).toBeGreaterThan(20);
      expect(bottomPt[1] - topPt[1], `wide height tower ${index}`).toBeGreaterThan(20);
      expect(topPt[1]).toBeGreaterThanOrEqual(0);
      expect(bottomPt[1]).toBeLessThanOrEqual(592);
    }
  });
});

it('blinks the eyes in the middle oil jar and curls turquoise smoke from the lamp', () => {
  expect(blink(0, 1e9)).toBe(0);
  expect(blink(0, 0.05)).toBeGreaterThan(0.8);
  expect(blink(0.6, 1e9)).toBeGreaterThan(0.8);
  expect(blink(1.07, 1e9)).toBeLessThan(0.2); // quick mid-peek blink
  expect(blink(3.2, 1e9)).toBe(0);

  expect(smoke(night())).toBe(0);
  expect(smoke(night({ age: (id) => (id === 'lamp' ? 0.2 : 1e9) }))).toBeGreaterThan(0.7);
  expect(smoke(night({ step: 2, since: 0.4 }))).toBeGreaterThan(0.7);
  expect(smoke(night({ step: 2, since: 3 }))).toBe(0);
});

it('brings up the egg of the Roc at the last step only, cracks it with each hit, and hatches it with a wing shadow when told', () => {
  const { round, sim, view, go, step, tellIt } = open();
  const scene = openScene();
  for (const to of [0, 1, 2]) {
    if (to) go(to);
    step(30);
    expect(placed(view, scene).egg, `step ${to}`).toBeUndefined();
  }
  go(3);
  sim.set('egg', true);
  step(60);
  let shown = placed(view, scene);
  expect(shown.egg).toHaveLength(1);
  expect(shown.eggCap).toHaveLength(1);
  expect(shown.chick).toBeUndefined();
  expect([2, 1, 0].map((rem) => cracks(night({ pace: LEVELS.calm.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2]);
  expect([3, 2, 1, 0].map((rem) => cracks(night({ pace: LEVELS.classic.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2, 3]);
  expect([4, 3, 2, 1, 0].map((rem) => cracks(night({ pace: LEVELS.quick.pace, step: 3, left: () => rem })))).toEqual([0, 1, 2, 3, 3]);
  expect(cracks(night({ pace: LEVELS.calm.pace, step: 3, told: 0.1, left: () => 0 }))).toBe(3);
  expect(cracks(night({ pace: LEVELS.quick.pace, step: 2, left: () => 0 }))).toBe(0);
  for (const [level, total] of [['calm', 2], ['classic', 3], ['quick', 4]] as const) {
    const { sim } = open(false, level);
    expect(cracks(night({ pace: sim.world.level.pace, step: 3, left: () => total })), `${level} start`).toBe(0);
    expect(cracks(night({ pace: sim.world.level.pace, step: 3, left: () => total - 1 })), `${level} first knock`).toBe(1);
  }
  expect(wing(night({ step: 3, told: -1 }))).toBe(-1);

  round.left = [{ id: 'egg', count: 0 }];
  tellIt();
  expect(wing(night({ step: 3, told: 0.35 }))).toBeCloseTo(0.5, 4);
  expect(wing(night({ step: 3, told: 0.8 }))).toBe(-1);
  step(60);
  shown = placed(view, scene);
  expect(shown.chick).toHaveLength(1);
  expect(hatched(night({ told: 0.7 }))).toBe(1);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers: %s', (level) => {
  const { places, behind, lost } = hidden(table, level);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the terrace and towers pass over the floor').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: carpet ride, smoke, sparks, lamps, egg and told: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { carpet: 0, egg: 0, told: 0 };
  let most = 0;
  for (const last of [290, 350, 410]) tell(table, solidView, (view, { step, told, since, seconds }, { sim }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 4 || sparks < 20 || discs < 4) return;
    if (riding(sim, 'carpet')) full.carpet++;
    if (step === 3 && seconds > 1.2) full.egg++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(2);
  expect(most).toBeLessThanOrEqual(38);
});
