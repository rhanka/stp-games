import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile, type LevelName } from '../physics';
import { createRound } from '../rules';
import table from '../tables/theseus';
import { PARTS, solidView } from '../testing/parts';
import { lostOn, seats, UNDER } from '../testing/steel';
import { DRAWN, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { createView3D } from '../view3d';
import {
  asleep, atSea, BACK, createTail, CUES, FLIGHTS, INWARD, laid, type Maze, OARS, OUTWARD, rest, sailOpen, STAIR_WIDE, STAIRS, STUB, STUBS, TIERS, TORCHES, WALK, walked, wanted,
} from './theseus.journey';

const open = (reducedMotion = false, level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3, true);
  const scenery = PARTS[table.id].scene(round.sim.world);
  const view = createView3D(round, () => scenery);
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
    for (const id of (table.story[to] as { on?: string[] }).on ?? []) round.sim.set(id, true);
    for (const id of (table.story[to] as { off?: string[] }).off ?? []) round.sim.set(id, false);
    say({ type: 'step', step: to });
  };
  const tellIt = () => {
    round.told = true;
    say({ type: 'step', step: 3 }, { type: 'told' });
  };
  const count = (id: string) => round.left.find((goal) => goal.id === id)?.count;
  /** A ball through a mark, up the table or down. */
  const cross = ([x, z]: readonly number[], up = true, speed = 22) => {
    round.sim.balls.length = 0;
    round.sim.add({ x, z: z + (up ? 0.5 : -0.5), vx: 0, vz: up ? -speed : speed });
    step(5);
  };
  return { round, sim: round.sim, view, step, mood, go, tellIt, count, cross, floorRGB: scenery.floorRGB };
};

const maze = (more: Partial<Maze> = {}): Maze => ({ time: 1, step: 0, since: 1e9, told: -1, age: () => 1e9, left: () => 1, ...more });

describe('the light of each step', () => {
  it('goes from the morning through the dusk of the maze to the day of the departure, and settles there', () => {
    const { view, go, mood, tellIt } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        view.update(STEP);
        if (i % 6 === 0) seen.add(mood().key.color[2]);
      }
      expect(seen.size, `step ${step}`).toBeGreaterThan(8);
      lights.push(mood());
      for (let i = 0; i < 60; i++) view.update(STEP);
      expect(mood()).toEqual(lights.at(-1));
    }
    const [morning, , dusk, dawn, day] = lights.map(({ key }) => key);
    expect(dusk.color[1]).toBeLessThan(morning.color[1]);
    expect(dawn.color[1]).toBeGreaterThan(dusk.color[1]);
    expect(day.color[1]).toBeGreaterThan(dawn.color[1]);
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood, tellIt } = open(true);
    const seen = new Set([mood().key.color[2]]);
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[2]);
      }
    }
    expect(seen.size).toBe(5);
  });

  it('keeps the ball of steel brighter or darker than what it rolls on, in each step, from every seat', () => {
    const { view, go, mood, floorRGB } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      expect(lostOn(mood(), table.id, UNDER['thesee-et-le-minotaure'], seats(view), undefined, floorRGB), `${step}`).toEqual([]);
    }
  });
});

describe('the marks of the maze', () => {
  const at = (id: string) => [...INWARD, ...OUTWARD].find((mark) => mark.id === id)!.at;

  it('count on the way up alone, one after the other', () => {
    const { round, go, count, cross } = open();
    go(1);
    cross(at('s2'));
    expect([count('s1'), count('s2')]).toEqual([1, 1]);
    cross(at('s1'), false);
    expect(count('s1')).toBe(1);
    cross(at('s1'));
    expect([count('s1'), count('s2'), count('s3')]).toEqual([0, 1, 1]);
    cross(at('s3'));
    expect(count('s3')).toBe(1);
    cross(at('s2'));
    expect([count('s2'), count('s3')]).toEqual([0, 1]);
    cross(at('s3'));
    expect(round.step).toBe(2);
    // The ball is over the last mark of the way in, which is near the last one of the way out: nothing is given.
    expect(['t1', 't2', 't3'].map(count)).toEqual([1, 1, 1]);
    for (const id of ['t1', 't2', 't3']) {
      expect(round.step).toBe(2);
      cross(at(id));
    }
    expect(round.step).toBe(3);
  });

  it('draws the thread, the walk and the sleep without a jump, whatever the time between two marks', () => {
    for (const gap of [1, 7, 15, 40]) {
      const passed: Record<string, number> = {};
      let frame = 0;
      let [step, since, told] = [0, -1e9, -1];
      const seconds = (from: number | undefined) => (from === undefined ? 1e9 : (frame - from) * STEP);
      const view = (): Maze => maze({ step, since: seconds(since), told: told < 0 ? -1 : seconds(told), left: (id) => (id in passed ? 0 : 1), reached: (id) => seconds(passed[id]) });
      const values = () => [walked(view()), asleep(view()), sailOpen(view()), atSea(view())];
      let before = values();
      const check = (what: string) => {
        const now = values();
        now.forEach((value, i) => {
          expect(value, what).toBeGreaterThanOrEqual(-1e-9);
          expect(value, what).toBeLessThanOrEqual(1 + 1e-9);
          expect(Math.abs(value - before[i]), `${what}, value ${i}, gap ${gap}`).toBeLessThan(0.05);
        });
        before = now;
      };
      const enter = (to: number) => { step = to; since = frame; check(`step ${to}`); };
      enter(1);
      for (const [marks, next] of [[INWARD, 2], [OUTWARD, 3]] as const) {
        marks.forEach(({ id }) => {
          for (let i = 0; i < gap; i++) { frame++; check(id); }
          passed[id] = frame;
          check(id);
        });
        enter(next);
      }
      told = frame;
      for (let i = 0; i < 500; i++) { frame++; check('told'); }
      expect(before).toEqual([0, 1, 1, 1]);
      // The next story: he wakes up, and the ship comes back.
      for (const id of Object.keys(passed)) delete passed[id];
      told = -1;
      step = 0;
      since = frame;
      check('again');
      for (let i = 0; i < 200; i++) { frame++; check('again'); }
      expect(before).toEqual([0, 0, 0, 0]);
    }
  });

  it('lays the thread of a mark when it is passed, and winds up what lay on the way out', () => {
    const one = maze({ step: 1, left: (id) => (id === 's1' ? 0 : 1), reached: (id) => (id === 's1' ? 1 : 1e9) });
    expect([0, 1, 2].map((i) => laid(one, i))).toEqual([1, 0, 0]);
    expect([0, 1, 2].map((i) => rest(one, i))).toEqual([0, 0, 0]);
    const two = maze({ step: 2, since: 3, left: (id) => (id === 't1' ? 0 : 1), reached: (id) => (id === 't1' ? 1 : 1e9) });
    expect([0, 1, 2].map((i) => rest(two, i))).toEqual([0, 1, 1]);
  });

  it('draws the thread behind the ball that rolls, never across a jump nor behind a ball on a rail', () => {
    const tail = createTail();
    const ball = { live: true, x: 0, z: 14 } as never as { x: number; z: number; rail?: object };
    const view = { step: 1, told: -1, ball: () => ball } as never;
    for (let i = 0; i < 12; i++) {
      ball.z -= 0.4;
      tail.see(view);
    }
    expect(tail.see(view)).toBe(12);
    expect(tail.places[0].z).toBeLessThan(tail.places[5].z);
    ball.x = -4;
    expect(tail.see(view)).toBe(1);
    ball.rail = {};
    expect(tail.see(view)).toBe(0);
  });

  it('walks on the ground and on the steps, with both feet clear of every wall, edge and torch', () => {
    const FOOT = 0.156; // half of the legs of the doll, at its size
    type Solid = readonly [x0: number, x1: number, z0: number, z1: number, top: number];
    const [, second, third] = TIERS;
    const quay: Solid = [1.9, 3.4, -2.6, -0.9, 0.45];
    const treads = FLIGHTS.flatMap(({ x0, x1, y0, y1, z }) => Array.from({ length: STAIRS }, (_, i): Solid => {
      const ends = [i, i + 1].map((k) => x0 + ((x1 - x0) * k) / STAIRS).sort((a, b) => a - b);
      return [ends[0], ends[1], z - STAIR_WIDE / 2, z + STAIR_WIDE / 2, y0 + ((y1 - y0) * (i + 1)) / STAIRS];
    }));
    const ground: Solid[] = [quay, ...TIERS.map(({ x0, x1, y, z }): Solid => [x0, x1, BACK, z, y]), ...treads];
    const gap = FLIGHTS[0].z;
    const walls: Solid[] = [
      ...STUBS.map(({ tier, x, z }): Solid => [x - STUB[0] / 2, x + STUB[0] / 2, z - STUB[2] / 2, z + STUB[2] / 2, TIERS[tier].y + STUB[1]]),
      ...TIERS.map(({ x0, x1, y, z }): Solid => [x0, x1, z - 0.15, z + 0.01, y + 0.16]),
      [TIERS[0].x0 - 0.03, TIERS[0].x0 + 0.13, BACK, TIERS[0].z, 0.61],
      [second.x0 - 0.03, second.x0 + 0.13, BACK, gap - STAIR_WIDE / 2, 1.21], [second.x0 - 0.03, second.x0 + 0.13, gap + STAIR_WIDE / 2, second.z, 1.21],
      // The terraces above, with their columns.
      [second.x0, second.x1, BACK, second.z + 0.1, second.y], [third.x0, third.x1, BACK, third.z + 0.1, third.y],
      ...TORCHES.map(([x, y, z]): Solid => [x - 0.2, x + 0.2, z - 0.2, z + 0.2, y + 0.3]),
    ];
    const within = ([x0, x1, z0, z1]: Solid, x: number, z: number) => x > x0 - 1e-6 && x < x1 + 1e-6 && z > z0 && z < z1;
    for (let i = 0; i + 1 < WALK.length; i++) {
      const [a, b] = [WALK[i], WALK[i + 1]];
      const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
      expect(long).toBeGreaterThan(0.01);
      for (let k = 0; k < 8; k++) {
        const [x, y, z] = a.map((value, axis) => value + ((b[axis] - value) * k) / 8);
        const where = [x, y, z].map((value) => value.toFixed(2)).join(' ');
        for (const side of [-1, 1]) {
          const [fx, fz] = [x - (side * FOOT * (b[2] - a[2])) / long, z + (side * FOOT * (b[0] - a[0])) / long];
          const floor = Math.max(...ground.filter((one) => within(one, fx, fz) && one[4] < y + 0.3).map((one) => one[4]));
          expect(y - floor, `over the ground at ${where}`).toBeGreaterThan(-0.005);
          expect(y - floor, `over the ground at ${where}`).toBeLessThan(0.105);
          for (const wall of walls) if (wall[4] > y + 0.02) expect(within(wall, fx, fz), `in ${wall} at ${where}`).toBe(false);
        }
      }
    }
    const jumps = WALK.slice(1).map((place, i) => Math.hypot(...place.map((value, axis) => value - WALK[i][axis])));
    expect(Math.max(...jumps)).toBeLessThan(0.75);
  });
});

describe('the ship', () => {
  it('keeps a ride that comes before the last oar, and leaves once the oars are down too', () => {
    const { round, sim, step, go, count } = open();
    go(3);
    const rail = sim.world.byId.ship.rail!;
    sim.balls.length = 0;
    const [x, y, z] = rail.pts.at(-2)!;
    sim.add({ rail, i: rail.pts.length - 2, s: rail.len - 0.2, x, y, z, v: 12 });
    step(20);
    expect([count('ship'), count('oar1'), round.told]).toEqual([0, 1, false]);
    for (const { id, at: [ox, oz] } of OARS) {
      expect(round.told, id).toBe(false);
      sim.balls.length = 0;
      sim.add({ x: ox, z: oz + 0.7, vx: 0, vz: -20 });
      step(6);
      expect(count(id), id).toBe(0);
    }
    expect(round.told).toBe(true);
  });

  it('opens its sail when the story is told', () => {
    const { view, go, tellIt, step } = open();
    const scene = openScene();
    go(3);
    step(5);
    const height = () => { const [m] = placed(view, scene).sail; return Math.hypot(m[1], m[5], m[9]); };
    const furled = height();
    tellIt();
    for (let i = 0; i < 60; i++) view.update(STEP);
    expect(height()).toBeGreaterThan(furled * 5);
  });
});

it('shows one beacon, on the next target, upright and wide', () => {
  const { round, view, step } = open();
  step(4);
  const wide = new RecordingRenderer3D({ width: 1280, height: 800 });
  Object.assign(wide.free, { x: 0, y: 0, width: 1280, height: 800, clear: true });
  for (const scene of [openScene(), wide]) table.story.forEach(({ goals }, index) => goals.forEach(({ id }) => {
    round.step = index;
    round.left = goals.map((goal) => ({ id: goal.id, count: goals.findIndex((one) => one.id === goal.id) < goals.findIndex((one) => one.id === id) ? 0 : 1 }));
    const { beacon } = placed(view, scene);
    expect(beacon, id).toHaveLength(1);
    expect(beacon[0][3], id).toBeCloseTo(CUES[id][0], 3);
    expect(beacon[0][11], id).toBeCloseTo(CUES[id][2], 3);
  }));
  expect(wanted(maze({ told: 0.1 }))).toBeNull();
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers (upright and wide low): %s', (level) => {
  for (const low of [false, true]) {
    const { places, behind, lost } = hidden(table, level, low);
    expect(places).toBeGreaterThan(1000);
    expect(behind, 'the gangway and its wire pass over the floor').toBeGreaterThan(5);
    expect(low ? lost.filter((entry) => Number(entry.split(' ')[2]) < 19.2) : lost).toEqual([]);
  }
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { maze: 0, exit: 0, told: 0 };
  let most = 0;
  for (const last of [290, 350, 410]) tell(table, solidView, (view, { step, told, since, seconds }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 4 || sparks < 20 || discs < 4) return;
    if (step === 1 && seconds > 1.2) full.maze++;
    if (step === 2 && seconds > 1.2) full.exit++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(2);
  expect(most).toBeLessThanOrEqual(38);
});
