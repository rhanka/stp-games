import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { waits } from './hands';
import { type Ball, compile, createSim, type SimEventType } from './physics';
import { createRound, FILM, MULTIBALL_UPDATES, POINTS, type Round, type RoundEvent } from './rules';
import { createShow } from './show';
import { TABLES } from './tables';
import type { PartDef, Table } from './tables/types';
import { playTime } from './testing/playTime';
import { createRobot, PLAYERS, type Player } from './testing/robot';

const ONLINE = ['treasure-island', 'twenty-thousand-leagues', 'eighty-days', 'odyssey', 'norse-myths', 'arabian-nights', 'jungle-book', 'hansel-and-gretel', 'sleeping-beauty', 'theseus', 'momotaro', 'jack-et-le-haricot', 'magicien-d-oz'] as const;
const LEVELS = [['calm', 'child', 1, 2, 16], ['classic', 'adult', 2, 2, 12], ['quick', 'fan', 3, 3, 10]] as const;
const FINAL_LEVELS = [['calm', 1, 2, 30, 3], ['classic', 2, 3, 12, 0], ['quick', 3, 3, 10, 0]] as const;
const referenceFiles = import.meta.glob('../../../docs/design/pinball/{physics,rules}.mjs', { eager: true });
const reference = Object.assign({}, ...Object.values(referenceFiles)) as { compile: typeof compile; createRound: typeof createRound };
const meterModes = ['live', 'plain', 'reference'] as const;

function meterRound(mode: (typeof meterModes)[number], table: Table) {
  return mode === 'reference' ? reference.createRound(reference.compile(table, 'classic'), 1)
    : createRound(compile(table, 'classic'), 1, mode === 'plain');
}

function finalTable() {
  return {
    id: 'final',
    sides: { left: 'left', right: 'right' },
    parts: {
      release: { kind: 'rail', mouth: [[-3.3, 9], [-1.7, 9]], path: [[-2.5, 0, 9], [-2.5, 1, 8], [-2.5, 0, 7]] },
      hole: { kind: 'hole', at: [0, 5], r: 0.5, out: [0, 1], speed: 8 },
      spin: { kind: 'spinner', p: [[-1, 6], [1, 6]] },
      bumper: { kind: 'bumper', at: [3, 7] },
      goal: { kind: 'target', p: [[-0.5, 7], [0.5, 7]] },
    },
    story: [{ id: 'one', goals: [{ id: 'goal' }] }],
  } satisfies Table;
}

it.each(meterModes)('counts a turn or rollback only for a lit meter (%s)', (mode) => {
  const plain = mode !== 'live';
  const round = meterRound(mode, {
    ...finalTable(),
    story: [
      { id: 'meters', inOrder: true, goals: [{ id: 'spin', meter: 'turn', count: 2 }, { id: 'release', meter: 'echo', count: 3 }] },
      { id: 'next', goals: [{ id: 'goal' }], off: ['release'] },
    ],
  });
  const { sim } = round;
  const event = (type: SimEventType, id: string, speed = 0) => {
    const before = round.score;
    sim.step = () => sim.events.splice(0, sim.events.length, { type, id, x: 0, z: 0, speed, ball: null });
    round.update();
    return round.score - before;
  };
  const goals = () => round.events.filter(({ type }) => type === 'goal');

  expect(event('back', 'release')).toBe(0);
  expect(event('pass', 'spin', -9)).toBe(plain ? 1 : 0);
  expect(goals()).toEqual([]);
  expect(event('pass', 'spin', 9)).toBe(plain ? 11 : 3000);
  expect(goals()).toEqual([{ type: 'goal', id: 'spin', left: 1 }]);
  expect(event('spin', 'spin')).toBe(plain ? 11 : 2200);
  expect(goals()).toEqual([{ type: 'goal', id: 'spin', left: 0 }]);
  expect(event('spin', 'spin')).toBe(plain ? 1 : 200);
  expect(round.wants('release')).toBe(true);

  sim.set('release', false);
  expect(event('back', 'release')).toBe(0);
  sim.set('release', true);
  expect(event('back', 'release')).toBe(plain ? 10 : 2000);
  expect(goals()).toEqual([{ type: 'goal', id: 'release', left: 1 }]);
  expect(event('back', 'release')).toBe(plain ? 60 : 12000);
  expect(goals()).toEqual([{ type: 'goal', id: 'release', left: 0 }]);
  expect(round.events.filter(({ type }) => type === 'step')).toEqual([{ type: 'step', step: 0 }]);
  expect(round.step).toBe(1);
  expect(round.wants('goal')).toBe(true);
  if (mode !== 'reference') expect(round.chain).toBe(1);
  expect(event('back', 'release')).toBe(0);
});

it.each(meterModes.flatMap((mode) => [[mode, 'release'], [mode, 'otherMouth']] as const))(
  'spends a rollback on the first matching goal and discards excess (%s, %s)', (mode, first) => {
    const table = finalTable();
    const round = meterRound(mode, {
      ...table,
      parts: {
        ...table.parts,
        release: { ...table.parts.release, swap: 'otherMouth' },
        otherMouth: { ...table.parts.release, swap: 'release', off: true },
      },
      story: [{ id: 'meters', goals: [{ id: first, meter: 'echo' }, { id: 'release', meter: 'echo', count: 3 }] }],
    });
    const { sim } = round;
    const event = (type: SimEventType) => {
      sim.step = () => sim.events.splice(0, sim.events.length, { type, id: 'release', x: 0, z: 0, speed: 0, ball: null });
      round.update();
    };
    event('back');
    expect(round.left.map(({ count }) => count)).toEqual([0, 3]);
    expect(round.events.filter(({ type }) => type === 'goal')).toEqual([{ type: 'goal', id: first, left: 0 }]);
    expect(sim.on[sim.world.byId.release.index]).toBe(true);
    event('back');
    expect(round.left.map(({ count }) => count)).toEqual([0, 1]);
    event('arrive');
    expect(round.left.map(({ count }) => count)).toEqual([0, 0]);
    expect(round.told).toBe(true);
  },
);

it.each(meterModes.flatMap((mode) => [[mode, -25], [mode, 25]] as const))(
  'counts a real spinner crossing and its turns (%s, vz %s)', (mode, vz) => {
    const round = meterRound(mode, {
      ...finalTable(),
      story: [{ id: 'meters', goals: [{ id: 'spin', meter: 'turn', count: 6 }] }],
    });
    const { sim } = round;
    const uphill = vz < 0;
    const ball = sim.add({ x: 0, z: uphill ? 6.25 : 5.75, vz });
    const waitFor = (type: SimEventType) => {
      for (let t = 0; t < 60; t++) {
        round.update();
        const events = sim.events.filter(({ id }) => id === 'spin').map((event) => event.type);
        if (events.length) {
          expect(events).toEqual([type]);
          return;
        }
      }
      throw new Error(`No spinner ${type}`);
    };
    const left = uphill ? 5 : 6;
    waitFor('pass');
    expect(round.left[0].count).toBe(left);
    sim.balls.splice(sim.balls.indexOf(ball), 1);
    waitFor('spin');
    expect(round.left[0].count).toBe(left - 1);

    sim.set('spin', false);
    const before = round.score;
    waitFor('spin');
    expect(round.left[0].count).toBe(left - 1);
    expect(round.score - before).toBe(mode === 'live' ? 200 : 1);
  },
);

/** Runs up to `updates` updates, stopping on the first event when `first` is true. */
function run(round: Round, updates: number, first = false): RoundEvent[] {
  const seen: RoundEvent[] = [];
  for (let t = 0; t < updates && !(first && seen.length); t++) {
    round.update();
    seen.push(...round.events);
  }
  return seen;
}

/** Fires a temporary ball, collects events, and removes the ball if still present. */
function shoot(round: Round, more: Partial<Ball>, updates = 6): RoundEvent[] {
  const ball = round.sim.add(more);
  const seen = run(round, updates);
  const idx = round.sim.balls.indexOf(ball);
  if (idx >= 0) round.sim.balls.splice(idx, 1);
  return seen;
}

/** Finds the distance and segment index where a ball waits on `rail`. */
function waitSpot(round: Round, id = round.ramp!) {
  const rail = round.sim.world.byId[id].rail!;
  const top = Math.min(rail.crest, rail.len - 0.6);
  let i = 0;
  while (i < rail.s.length - 2 && top > rail.s[i + 1]) i++;
  return { rail, top, i };
}

/** Knocks the waiting ball loose with a ball placed just behind it on the ramp. */
function knock(round: Round, id = round.ramp!, speed = 12): RoundEvent[] {
  const { rail, top, i } = waitSpot(round, id);
  round.sim.add({ rail, s: top - 0.7, i, v: speed });
  return run(round, 10, true);
}

/** Checks whether any two balls share a hole or a carrier rail. */
function sharesPlace(balls: readonly Ball[]): boolean {
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if ((a.hole && a.hole === b.hole) || (a.rail?.ride && a.rail === b.rail)) return true;
    }
  }
  return false;
}

function playSeries(name: (typeof ONLINE)[number], who: Player, rounds: number, level: (typeof LEVELS)[number][0] = 'classic', aimForRamp = false) {
  const world = compile(TABLES[name], level);
  const inputTicks = 60 * 180;
  let ended = 0;
  let multiball = 0;
  let reachedGate = 0;
  let drainedBeforeGate = 0;
  let toldBeforeGate = 0;
  let early = 0;
  let shared = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const round = createRound(world, seed);
    const { sim } = round;
    const act = createRobot(sim, PLAYERS[who], seed + 1000, (id) => {
      if (aimForRamp && round.aboard) return id === round.ramp;
      return round.wants(id) || round.pays(id) || (round.aboard && id === round.ramp);
    });
    let firstMultiball: number | undefined;
    let active = 0;
    let toldEarly = false;
    for (let tick = 1; tick <= 60 * 600 && !round.over; tick++) {
      // After three minutes of active input, serve any reserves and let physics drain them.
      if (tick <= inputTicks) act();
      else {
        sim.hold(0, false);
        if (waits(sim)) sim.launch(0.8);
      }
      if (!waits(sim) && sim.balls.some(({ live }) => live)) {
        active++;
        if (active === MULTIBALL_UPDATES && tick <= inputTicks) reachedGate++;
      }
      round.update();
      if (round.loose && firstMultiball === undefined) {
        firstMultiball = tick;
        if (active < MULTIBALL_UPDATES) early++;
      }
      if (round.told && active < MULTIBALL_UPDATES) toldEarly = true;
      if (sharesPlace(sim.balls)) shared++;
    }
    if (round.over) ended++;
    if (firstMultiball !== undefined && firstMultiball <= inputTicks) multiball++;
    else if (active < MULTIBALL_UPDATES) drainedBeforeGate++;
    else if (toldEarly) toldBeforeGate++;
  }
  return { ended, multiball, early, shared, reachedGate, drainedBeforeGate, toldBeforeGate };
}

it('keeps no ball waiting in plain mode and on a table without a ramp', () => {
  for (const [name, x, z] of [['treasure-island', -2.64, 9.2], ['norse-myths', 2.17, 9.2]] as const) {
    const round = createRound(compile(TABLES[name], 'classic'), 1, true);
    expect([round.aboard, round.waitAt, round.loose, round.treasure]).toEqual([false, null, false, null]);
    round.sim.add({ x, z, vz: -40 });
    const seen = run(round, 80);
    expect(seen.some((e) => e.type === 'loose')).toBe(false);
    expect([round.loose, round.aboard, round.waitAt, round.sim.balls.length]).toEqual([false, false, null, 2]);
  }
  const moon = createRound(compile(TABLES['earth-to-moon'], 'classic'), 1);
  expect([moon.ramp, moon.aboard, moon.waitAt]).toEqual([undefined, false, null]);
});

it.each(LEVELS)('pays 3 × 2,500 × level at ×3 when freeing a ball at %s', (level, _who, mult, many) => {
  const round = createRound(compile(TABLES['treasure-island'], level), 1);
  playTime(round);
  expect(round.ramp).toBe('plank');
  expect(round.aboard).toBe(true);
  expect(round.waitAt).not.toBeNull();
  expect(round.sim.balls).toHaveLength(1); // the waiting ball is not simulated before the knock

  // Build a ×2 chain on pier then helm so the ramp knock is the third shot (×3).
  shoot(round, { x: 3.7, z: 6.9, vz: -20 });
  shoot(round, { x: -4.5, z: 6.9, vz: -20 });
  round.sim.spin.fill(0);
  expect([round.chain, round.window > 0]).toEqual([2, true]);

  const before = round.score;
  const ball = round.sim.add({ x: -2.64, z: 9.2, vz: -40 });
  const seen: RoundEvent[] = [];
  let arrived = false;
  for (let t = 0; t < 120 && !seen.some((e) => e.type === 'loose'); t++) {
    round.update();
    seen.push(...round.events);
  }
  expect(seen).toContainEqual({ type: 'loose', balls: many });
  expect(seen).toContainEqual({ type: 'gain', id: 'plank', points: 3 * POINTS.rail * mult, chain: 3 });
  expect(round.score - before).toBe(3 * POINTS.rail * mult);
  expect([round.loose, round.aboard, round.waitAt]).toEqual([true, false, null]);
  expect(round.treasure).not.toBeNull();
  expect(round.sim.balls.length).toBeGreaterThanOrEqual(many);

  // The freed ball finishing the ramp pays nothing more when the ramp is not a goal.
  const after: RoundEvent[] = [];
  for (let t = 0; t < 120 && !arrived; t++) {
    round.update();
    after.push(...round.events);
    if (round.sim.events.some((e) => e.type === 'arrive' && e.id === 'plank')) arrived = true;
  }
  const idx = round.sim.balls.indexOf(ball);
  if (idx >= 0) round.sim.balls.splice(idx, 1);
  expect(arrived).toBe(true);
  expect(after.some((e) => e.type === 'gain' && e.id === 'plank')).toBe(false);
});

it('launches the freed ball at 6 units/s at least even after a slow knock', () => {
  const round = createRound(compile(TABLES['treasure-island'], 'classic'), 1);
  playTime(round);
  const { rail, top, i } = waitSpot(round);
  const incoming = round.sim.add({ rail, s: top - 0.7, i, v: 2 });
  const seen = run(round, 10, true);
  expect(seen.some((e) => e.type === 'loose')).toBe(true);
  const freed = round.sim.balls.find((b) => b !== incoming && b.rail === rail);
  expect(freed).toBeDefined();
  expect(freed!.v).toBeGreaterThanOrEqual(6);
});

it('requires one more trip up the ramp for each next multi-ball', () => {
  const round = createRound(compile(TABLES['treasure-island'], 'classic'), 1);
  playTime(round);
  const { rail } = waitSpot(round);
  const trip = () => {
    round.sim.balls.length = 0;
    round.sim.add({ rail, s: rail.len - 0.1, i: rail.s.length - 2, v: 8 });
    run(round, 10);
  };
  const drainOne = () => {
    round.save = 0;
    round.sim.balls.length = 0;
    const crossing = round.sim.world.byId.crossing.rail!;
    const safe = round.sim.add({ rail: crossing, wait: 0 });
    round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
    const seen: RoundEvent[] = [];
    for (let t = 0; t < 20 && !seen.length; t++) {
      safe.wait = 0;
      round.update();
      seen.push(...round.events);
    }
    return seen;
  };

  expect(round.aboard).toBe(true);
  knock(round);
  // The freed ball reaches the end of the ramp.
  run(round, 8);
  expect(round.loose).toBe(true);
  expect(drainOne()).toEqual([{ type: 'alone' }]);
  expect([round.loose, round.balls, round.aboard, round.waitAt]).toEqual([false, 3, false, null]);

  trip();
  expect(round.aboard).toBe(true);
  expect(round.waitAt).not.toBeNull();
  knock(round);
  // The freed ball reaches the end of the ramp.
  run(round, 8);
  expect(round.loose).toBe(true);
  expect(drainOne()).toEqual([{ type: 'alone' }]);
  expect([round.loose, round.balls, round.aboard]).toEqual([false, 3, false]);

  trip();
  expect(round.aboard).toBe(false);
  trip();
  expect(round.aboard).toBe(true);
});

it.each(LEVELS)('returns lost balls during the return window and not after at %s', (level, _who, _mult, many, saver) => {
  const world = compile(TABLES['treasure-island'], level);
  const round = createRound(world, 1);
  const dt = world.level.pace / 60;
  playTime(round);
  round.save = 0;
  knock(round);
  expect([round.loose, round.save]).toEqual([true, saver]);

  // Drain one ball while the return window is open: it comes back automatically without losing a life.
  const crossing = world.byId.crossing.rail!;
  const cave = world.holes.find((h) => h.part.id === 'cave')!;
  round.sim.balls.length = 0;
  const rider = round.sim.add({ rail: crossing, wait: 0 });
  const held = many > 2 ? round.sim.add({ x: cave.x, z: cave.z, hole: cave, wait: 1 }) : null;
  round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
  const saved: RoundEvent[] = [];
  for (let t = 0; t < 20 && !saved.length; t++) {
    rider.wait = 0;
    if (held) held.wait = 1;
    round.update();
    saved.push(...round.events);
  }
  expect(saved).toEqual([{ type: 'saved' }]);
  expect(round.balls).toBe(world.level.balls);
  for (let t = 0; t < Math.ceil(FILM.apart / dt) + 5; t++) {
    rider.wait = 0;
    if (held) held.wait = 1;
    round.update();
  }
  expect(round.sim.balls).toHaveLength(many);

  // Once the return window expires, drained balls do not return and the mode ends at one ball left.
  for (let t = 0; t < Math.ceil(saver / dt) + 5 && round.save > 0; t++) {
    rider.wait = 0;
    if (held) held.wait = 1;
    round.update();
  }
  expect(round.save).toBe(0);
  round.sim.balls.length = 0;
  const safe = round.sim.add({ rail: crossing, wait: 0 });
  if (many > 2) {
    round.sim.add({ x: cave.x, z: cave.z, hole: cave, wait: 1 });
    round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
    const mid: RoundEvent[] = [];
    for (let t = 0; t < 20 && !mid.length; t++) {
      safe.wait = 0;
      round.sim.balls[1].wait = 1;
      round.update();
      mid.push(...round.events);
    }
    expect(mid).toEqual([]);
    expect([round.loose, round.balls]).toEqual([true, world.level.balls]);
  }
  round.sim.balls.length = 0;
  round.sim.balls.push(safe);
  round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
  const alone: RoundEvent[] = [];
  for (let t = 0; t < 20 && !alone.length; t++) {
    safe.wait = 0;
    round.update();
    alone.push(...round.events);
  }
  expect(alone).toEqual([{ type: 'alone' }]);
  expect([round.loose, round.balls]).toEqual([false, world.level.balls]);
  round.sim.balls.length = 0;
  round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
  const lost = run(round, 20, true);
  expect(lost).toEqual([{ type: 'lost' }, { type: 'served' }]);
  expect(round.balls).toBe(world.level.balls - 1);
});

it.each(['calm', 'classic', 'quick'] as const)('moves the treasure after at most 10 s of film at %s', (level) => {
  const world = compile(TABLES['treasure-island'], level);
  const round = createRound(world, 1);
  playTime(round);
  knock(round);
  const crossing = world.byId.crossing.rail!;
  const cave = world.holes.find((h) => h.part.id === 'cave')!;
  round.sim.balls.length = 0;
  const rider = round.sim.add({ rail: crossing, wait: 0 });
  const held = round.sim.add({ x: cave.x, z: cave.z, hole: cave, wait: 1 });
  round.save = 99;
  const dt = world.level.pace / 60;
  let current = round.treasure;
  expect(current).not.toBeNull();
  let stay = 0;
  let maxStay = 0;
  let changes = 0;
  for (let t = 0; t < Math.ceil(35 / dt); t++) {
    rider.wait = 0;
    held.wait = 1;
    round.update();
    if (round.treasure === current) stay += dt;
    else {
      maxStay = Math.max(maxStay, stay);
      current = round.treasure;
      stay = 0;
      changes++;
    }
  }
  expect(changes).toBeGreaterThanOrEqual(3);
  expect(maxStay).toBeLessThanOrEqual(FILM.stay + dt);
});

it('pays +5,000 chained when the treasure is taken, and moves it at once', () => {
  const round = createRound(compile(TABLES['treasure-island'], 'classic'), 1);
  playTime(round);
  knock(round);
  for (let t = 0; t < 60; t++) {
    round.update();
    if (round.sim.events.some((e) => e.type === 'arrive' && e.id === 'plank')) break;
  }
  // A second ball stays in the hole: on the carrier, it would close the ramp.
  const cave = round.sim.world.holes.find((h) => h.part.id === 'cave')!;
  round.sim.balls.length = 0;
  const rider = round.sim.add({ x: cave.x, z: cave.z, hole: cave, wait: 1 });
  round.save = 99;
  expect(round.treasure).toBe('pier');
  const before = round.score;
  const ball1 = round.sim.add({ x: 3.7, z: 6.9, vz: -20 });
  const first: RoundEvent[] = [];
  for (let t = 0; t < 8; t++) {
    rider.wait = 1;
    round.update();
    first.push(...round.events);
  }
  const i1 = round.sim.balls.indexOf(ball1);
  if (i1 >= 0) round.sim.balls.splice(i1, 1);
  expect(first).toContainEqual({ type: 'treasure', id: 'pier' });
  expect(round.treasure).toBe('plank');
  expect(round.chain).toBe(1);
  expect(round.score - before).toBe((POINTS.lane + POINTS.treasure) * 2);

  const mid = round.score;
  const ball2 = round.sim.add({ x: -2.64, z: 9.2, vz: -40 });
  const second: RoundEvent[] = [];
  for (let t = 0; t < 120 && !second.some((e) => e.type === 'treasure'); t++) {
    rider.wait = 1;
    round.update();
    second.push(...round.events);
  }
  const i2 = round.sim.balls.indexOf(ball2);
  if (i2 >= 0) round.sim.balls.splice(i2, 1);
  expect(second).toContainEqual({ type: 'treasure', id: 'plank' });
  expect(round.treasure).toBe('cave');
  expect(round.chain).toBe(2);
  expect(round.score - mid).toBe((POINTS.rail + POINTS.treasure) * 2 * 2);
});

it('frees two balls left at rest at the foot of the hammer on norse-myths within 5 s', () => {
  const round = createRound(compile(TABLES['norse-myths'], 'classic'), 1);
  round.sim.balls.length = 0;
  const a = round.sim.add({ x: -3.47, z: 8.1 });
  const b = round.sim.add({ x: -3.14, z: 7.46 });
  run(round, 5 * 60);
  for (const [ball, x, z] of [[a, -3.47, 8.1], [b, -3.14, 7.46]] as const) {
    expect(!ball.live || Math.hypot(ball.x - x, ball.z - z) > 1).toBe(true);
  }
});

it('ignores time waiting at the launcher, and allows an early story bonus without multiball', () => {
  const round = createRound(compile(finalTable()));
  run(round, MULTIBALL_UPDATES);
  expect(round.aboard).toBe(false);
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  const seen = run(round, 1);
  expect(seen).toContainEqual({ type: 'story-bonus', points: 40_000 });
  expect(seen.some(({ type }) => type === 'loose')).toBe(false);
  expect(round.balls).toBe(3);
  expect(round.over).toBe(false);
});

it.each(ONLINE)('lights the ramp after 90 seconds of play on %s', (name) => {
  const round = createRound(compile(TABLES[name]));
  expect(round.ramp).toBeDefined();
  playTime(round, MULTIBALL_UPDATES - 1);
  expect(round.aboard).toBe(false);
  playTime(round, 1);
  expect(round.aboard).toBe(true);
});

it.each(FINAL_LEVELS)('starts the final on told with balls, spare payout, return window and double points at %s', (level, mult, maxBalls, save, sparePaid) => {
  const round = createRound(compile(finalTable(), level), 1);
  playTime(round);
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  const seen = run(round, 1);
  expect(seen).toContainEqual({ type: 'told' });
  expect(seen).toContainEqual({ type: 'loose', balls: maxBalls });
  expect([round.told, round.over, round.loose, round.final, round.double, round.save]).toEqual([true, false, true, FILM.final, FILM.final, save]);
  expect(round.treasure).toBe('hole');
  const expectedStart = (POINTS.other + POINTS.goal + POINTS.step + POINTS.story + sparePaid * POINTS.spare) * mult;
  expect(round.score).toBe(expectedStart);

  // Bumper (non-way) pays double during the final.
  const beforeBumper = round.score;
  round.sim.balls.length = 0;
  round.sim.add({ x: 3, z: 7.9, vz: -20 });
  run(round, 1);
  expect(round.score - beforeBumper).toBe(POINTS.bumper * 2 * mult);

  // Treasure in the hole pays double and starts the chain.
  const beforeHole = round.score;
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 5 });
  const holeEvents = run(round, 1);
  expect(holeEvents).toContainEqual({ type: 'treasure', id: 'hole' });
  expect(holeEvents).toContainEqual({ type: 'gain', id: 'hole', points: (POINTS.hole + POINTS.treasure) * 2 * mult, chain: 1 });
  expect(round.score - beforeHole).toBe((POINTS.hole + POINTS.treasure) * 2 * mult);
  expect(round.treasure).toBe('spin');

  // Second treasure on the spinner chains to ×2 and doubles too.
  round.sim.balls.length = 0;
  const held = round.sim.add({ x: 0, z: 5 });
  round.sim.add({ x: 0, z: 6.4, vz: -20 });
  const spinEvents: RoundEvent[] = [];
  for (let t = 0; t < 4 && !spinEvents.some((e) => e.type === 'treasure'); t++) {
    held.wait = 1;
    spinEvents.push(...run(round, 1));
  }
  expect(spinEvents).toContainEqual({ type: 'treasure', id: 'spin' });
  expect(spinEvents).toContainEqual({ type: 'gain', id: 'spin', points: (POINTS.spinner + POINTS.treasure) * 2 * 2 * mult, chain: 2 });

  // Spinner turns also double.
  const spinIndex = round.sim.world.byId.spin.index;
  round.sim.spin[spinIndex] = 50;
  round.sim.turns[spinIndex] = 0;
  const beforeTurns = round.score;
  run(round, 10);
  const turns = Math.floor(round.sim.turns[spinIndex]);
  expect(turns).toBeGreaterThan(0);
  expect(round.score - beforeTurns).toBe(turns * POINTS.turn * 2 * mult);

  // All expected balls enter play via automatic launches.
  const launched = createRound(compile(finalTable(), level), 1);
  playTime(launched);
  const hole = launched.sim.world.holes[0];
  launched.sim.balls.length = 0;
  launched.sim.add({ x: 0, z: 7.45, vz: -20 });
  run(launched, 1);
  launched.sim.balls.shift();
  const anchor = launched.sim.add({ x: hole.x, z: hole.z, hole, wait: 99 });
  for (let t = 0; t < 200 && launched.sim.balls.length < maxBalls; t++) {
    anchor.wait = 99;
    launched.update();
  }
  expect(launched.sim.balls).toHaveLength(maxBalls);
  expect(launched.balls).toBe(launched.sim.world.level.balls);
});

it.each(['classic', 'quick'] as const)('plays at least 2 balls in the final when only 1 ball is left at %s', (level) => {
  const round = createRound(compile(finalTable(), level), 1);
  playTime(round);
  const hole = round.sim.world.holes[0];
  round.balls = 1;
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  const seen = run(round, 1);
  expect(seen).toContainEqual({ type: 'loose', balls: 2 });
  round.sim.balls.shift(); // the second ball has left already;
  const anchor = round.sim.add({ x: hole.x, z: hole.z, hole, wait: 99 });
  for (let t = 0; t < 100 && round.sim.balls.length < 2; t++) {
    anchor.wait = 99;
    round.update();
  }
  expect(round.sim.balls).toHaveLength(2);
  expect(round.balls).toBe(1);
});

it('restarts the story when the double-score bonus expires, with the same ball and a bigger bonus on replay', () => {
  const table = finalTable();
  const world = compile({
    ...table,
    parts: {
      ...table.parts,
      goal: { ...table.parts.goal, kind: 'door', opens: 'hole' },
      hole: { ...table.parts.hole, off: true },
    },
  });
  const round = createRound(world);
  const hitDoor = () => {
    round.sim.balls.length = 0;
    round.sim.add({ x: 0, z: 7.45, vz: -20 });
    return run(round, 1);
  };
  expect(hitDoor()).toContainEqual({ type: 'story-bonus', points: 40_000 });
  expect(round.sim.on[world.byId.goal.index]).toBe(false);
  expect(round.sim.on[world.byId.hole.index]).toBe(true);
  round.sim.balls.length = 0;
  const ball = round.sim.add();
  const total = Math.ceil(FILM.final * 60 / world.level.pace);
  run(round, total - 1);
  expect(round.final).toBeGreaterThan(0);
  const score = round.score;
  expect(run(round, 1)).toEqual([{ type: 'restart' }]);
  expect(round).toMatchObject({ over: false, told: false, stories: 1, score, step: 0, balls: 3, final: 0, double: 0 });
  expect(round.sim.balls).toEqual([ball]);
  expect(round.sim.on[world.byId.goal.index]).toBe(true);
  expect(round.sim.on[world.byId.hole.index]).toBe(false);
  expect(hitDoor()).toContainEqual({ type: 'story-bonus', points: 80_000 });
  expect(round.stories).toBe(2);
});

it('serves the reserve balls after a story and ends only on the last drain', () => {
  const round = createRound(compile(finalTable()));
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  run(round, 1);
  for (let balls = 2; balls >= 0; balls--) {
    round.save = 0;
    round.sim.balls.length = 0;
    round.sim.add({ x: -0.4, z: 20.85, vz: 12 });
    expect(run(round, 1)).toEqual([{ type: 'lost' }, { type: balls ? 'served' : 'over' }]);
    expect(round.balls).toBe(balls);
    expect(round.over).toBe(balls === 0);
  }
  const score = round.score;
  expect(run(round, 60)).toEqual([]);
  expect(round.score).toBe(score);
});

it('keeps plain mode unchanged at told with legacy points and no final', () => {
  const round = createRound(compile(finalTable(), 'classic'), 1, true);
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  const seen = run(round, 1);
  expect(seen).toContainEqual({ type: 'told' });
  expect(seen.some((e) => e.type === 'loose')).toBe(false);
  expect([round.told, round.over, round.loose, round.final, round.double, round.treasure]).toEqual([true, false, false, 0, 0, null]);
  expect(round.score).toBe(2 + 10 + 50 + 200 + 2 * 50);
  round.save = 0;
  round.sim.balls.length = 0;
  round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
  expect(run(round, 120)).toEqual([]);
  expect([round.balls, round.over, round.score]).toEqual([3, false, 362]);
});

it('collides a moving ball with a resting ball past two seconds of stillness', () => {
  const sim = createSim(compile({
    id: 'flat',
    sides: { left: 'left', right: 'right' },
    floors: [{ pull: 0 }],
    parts: {},
    story: [{ id: 'one', goals: [{ id: 'left' }] }],
  }, 'classic'), 1);
  const rest = sim.add({ x: 0, z: 10, mx: 0, mz: 10 });
  for (let t = 0; t < 150; t++) sim.step();
  expect(sim.stuck).toBe(0);
  expect(rest.still).toBeGreaterThan(2);
  expect(rest.still).toBeLessThan(3);

  const shot = sim.add({ x: 0, z: 12, vz: -25 });
  for (let t = 0; t < 20; t++) sim.step();
  expect(rest.z).toBeLessThan(8);
  expect(shot.vz).toBeGreaterThan(-5);
});

it('moves the treasure immediately when a step change or mouth swap closes its way', () => {
  const swapRamp = (swap: string, off?: boolean): PartDef => ({
    kind: 'rail',
    mouth: [[-0.8, 9], [0.8, 9]],
    ride: 0.2,
    path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]],
    swap,
    off,
  });
  const release: PartDef = { kind: 'rail', mouth: [[-3.3, 9], [-1.7, 9]], path: [[-2.5, 0, 9], [-2.5, 1, 8], [-2.5, 0, 7]] };
  const table: Table = {
    id: 'close',
    sides: { left: 'left', right: 'right' },
    parts: {
      release,
      holeA: { kind: 'hole', at: [0, 5], r: 0.5, out: [0, 1], speed: 8 },
      holeB: { kind: 'hole', at: [2, 5], r: 0.5, out: [0, 1], speed: 8 },
      west: swapRamp('east', true),
      east: swapRamp('west', true),
      t1: { kind: 'target', p: [[-0.5, 7], [0.5, 7]] },
      t2: { kind: 'target', p: [[-0.5, 11], [0.5, 11]] },
      t3: { kind: 'target', p: [[2.5, 11], [3.5, 11]] },
    },
    story: [
      { id: 'one', goals: [{ id: 't1' }] },
      { id: 'two', goals: [{ id: 't2' }], off: ['holeA'] },
      { id: 'three', goals: [{ id: 't3' }], off: ['release', 'holeB'], on: ['west'] },
    ],
  };
  const round = createRound(compile(table, 'classic'), 1);
  playTime(round);
  round.save = 99;
  round.sim.balls.length = 0;
  knock(round);
  expect(round.treasure).toBe('holeA');

  const hit = (x: number, z: number) => {
    round.sim.balls.length = 0;
    round.sim.add({ x, z: z + 0.45, vz: -20 });
    run(round, 1);
  };
  hit(0, 7);
  expect(round.step).toBe(1);
  expect(round.treasure).toBe('holeB');
  expect(round.sim.goals).toContainEqual({ x: 2, z: 5 });

  hit(0, 11);
  expect(round.step).toBe(2);
  expect(round.treasure).toBe('west');
  expect(round.sim.goals).toContainEqual({ x: 0, z: 9 });

  round.sim.balls.length = 0;
  const rail = round.sim.world.byId.west.rail!;
  round.sim.add({ rail, wait: rail.ride, i: 0, s: rail.len });
  run(round, 1);
  expect(round.treasure).toBe('east');
  expect(round.sim.goals).toContainEqual({ x: 0, z: 9 });
});

// In these seeds, four rounds drain before unlocking or reaching multiball. Two are on Eighty Days.
it.each([
  ['treasure-island', 20], ['twenty-thousand-leagues', 19], ['eighty-days', 18], ['odyssey', 19], ['norse-myths', 20], ['arabian-nights', 18], ['jungle-book', 18], ['sleeping-beauty', 18], ['theseus', 18],
] as const)('reaches late multiball and drains naturally on %s without sharing a carrier or hole', (name, minimum) => {
  const rounds = 20;
  const seen = playSeries(name, 'adult', rounds);
  expect(seen.multiball).toBeGreaterThanOrEqual(minimum);
  expect(seen.ended).toBe(rounds);
  expect(seen.shared).toBe(0);
  expect(seen.early).toBe(0);
}, 40_000);

it.each(['hansel-and-gretel', 'momotaro'] as const)('reaches late multiball in at least five of six %s rounds', (name) => {
  const seen = playSeries(name, 'adult', 96);
  // A short story often starts its 30-second final before the active-play gate opens.
  // The robot then needs another ramp shot or story after the final, within its three minutes of input.
  expect(seen.multiball, JSON.stringify(seen)).toBeGreaterThanOrEqual(80);
  expect(seen).toMatchObject({ ended: 96, shared: 0, early: 0 });
}, 60_000);

it.each((['jack-et-le-haricot', 'magicien-d-oz'] as const).flatMap((name) =>
  LEVELS.map(([level, who]) => [name, level, who] as const)))('reaches late multiball on %s at %s', (name, level, who) => {
  const rounds = 96;
  // Play the story until the ramp is ready, then aim for the waiting ball.
  const seen = playSeries(name, who, rounds, level, true);
  // A round lost before the gate never had a shot at multiball. Guard both rates.
  expect(seen.reachedGate, JSON.stringify(seen)).toBeGreaterThanOrEqual(80);
  expect(seen.multiball, JSON.stringify(seen)).toBeGreaterThanOrEqual(Math.ceil(seen.reachedGate * 5 / 6));
  expect(seen).toMatchObject({ ended: rounds, shared: 0, early: 0 });
}, 60_000);

it('caps final replacements on a same-tick drain, drops expired chain label, and doubles the drain end bonus', () => {
  // B1: finish the story on calm on the same tick another ball drains.
  const easy = createRound(compile(finalTable(), 'calm'), 1);
  playTime(easy);
  knock(easy);
  easy.sim.balls.length = 0;
  easy.sim.add({ x: 0, z: 7.43, vz: -20 });
  easy.sim.add({ x: -0.4, z: 20.85, vz: 12 });
  run(easy, 1);
  expect(easy.told).toBe(true);
  const easyHole = easy.sim.world.holes[0];
  const anchor = easy.sim.add({ x: easyHole.x, z: easyHole.z, hole: easyHole, wait: 99 });
  easy.sim.balls.shift(); // keep the ball that just launched, pin the other in the hole
  let maxBalls = easy.sim.balls.length;
  for (let t = 0; t < 200; t++) {
    anchor.wait = 99;
    easy.update();
    if (easy.sim.balls.length > maxBalls) maxBalls = easy.sim.balls.length;
  }
  expect(maxBalls).toBe(2);

  // B2: an expired chain window during the final displays x2 instead of x4.
  const show = createShow(easy);
  easy.chain = 2;
  easy.window = 0;
  const rec = createRecordingRenderer();
  show.flat(rec, (_x, _y, _z, out) => {
    out[0] = 100;
    out[1] = 100;
    return true;
  });
  expect(rec.texts()).toContain('×2');
  expect(rec.texts()).not.toContain('×4');

  // B3: draining the last ball in the final after save expires pays double the end bonus.
  const classic = createRound(compile(finalTable(), 'classic'), 1);
  classic.balls = 1;
  classic.sim.balls.length = 0;
  classic.sim.add({ x: 0, z: 7.43, vz: -20 });
  run(classic, 1);
  classic.save = 0;
  classic.sim.balls.length = 0;
  classic.sim.add({ x: -0.4, z: 20.85, vz: 12 });
  const before = classic.score;
  classic.update();
  expect(classic.over).toBe(true);
  expect(classic.score - before).toBe(POINTS.lane * 2 * 2);
});
