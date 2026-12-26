import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { type Ball, compile, createSim, type LevelName } from './physics';
import { createRound, FILM, POINTS, type Round, type RoundEvent } from './rules';
import { createShow } from './show';
import { TABLES } from './tables';
import type { PartDef, Table } from './tables/types';
import { createRobot, PLAYERS, type Player } from './testing/robot';

const TWO = ['treasure-island', 'norse-myths'] as const;
const ONLINE = ['treasure-island', 'twenty-thousand-leagues', 'eighty-days', 'odyssey', 'norse-myths'] as const;
const LEVELS = [['calm', 'child', 1, 2, 16], ['classic', 'adult', 2, 2, 12], ['quick', 'fan', 3, 3, 10]] as const;
const MEANS = [['calm', 'child', 192_000], ['classic', 'adult', 358_000], ['quick', 'fan', 493_000]] as const;
const FINAL_LEVELS = [['calm', 1, 2, 30, 3], ['classic', 2, 3, 12, 0], ['quick', 3, 3, 10, 0]] as const;

function finalTable(): Table {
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
  };
}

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

/** Plays `perTable` robot rounds across `tables`, returning completion, overlap, multiball share, and median mean. */
function playSeries(tables: readonly (typeof ONLINE)[number][], level: LevelName, who: Player, perTable: number) {
  let shared = 0;
  let multi = 0;
  let ended = 0;
  let mean = 0;
  for (const name of tables) {
    const world = compile(TABLES[name], level);
    const scores: number[] = [];
    for (let seed = 1; seed <= perTable; seed++) {
      const round = createRound(world, seed);
      const { sim } = round;
      const act = createRobot(sim, PLAYERS[who], seed + 1000, (id) => round.wants(id) || round.pays(id) || (round.aboard && id === round.ramp));
      let sawLoose = false;
      let t = 0;
      for (; t < 60 * 400 && !round.over; t++) {
        act();
        round.update();
        if (round.loose) sawLoose = true;
        if (sim.balls.length > 1 && sharesPlace(sim.balls)) shared++;
      }
      if (round.over) ended++;
      if (sawLoose) multi++;
      scores.push(round.score);
    }
    scores.sort((a, b) => a - b);
    const mid = scores.length >> 1;
    mean += (scores.length % 2 ? scores[mid] : (scores[mid - 1] + scores[mid]) / 2) / tables.length;
  }
  return { total: tables.length * perTable, ended, shared, multi, mean };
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

it('cancels queued serves and stops scoring once the final is over', () => {
  const release: PartDef = { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]] };
  const round = createRound(compile({
    id: 'end',
    sides: { left: 'left', right: 'right' },
    parts: {
      release,
      spin: { kind: 'spinner', p: [[-1, 6], [1, 6]] },
      goal: { kind: 'target', p: [[-0.5, 7], [0.5, 7]] },
    },
    story: [{ id: 'one', goals: [{ id: 'goal' }] }],
  }, 'classic'), 1);
  round.sim.balls.length = 0;
  knock(round);
  round.sim.balls.length = 0;
  round.sim.add(); // keep the launcher busy so the saved ball stays queued
  round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
  expect(run(round, 10, true)).toEqual([{ type: 'saved' }]);

  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  run(round, 1);
  expect([round.told, round.over, round.loose, round.final, round.double]).toEqual([true, false, true, FILM.final, FILM.final]);
  expect(round.treasure).not.toBeNull();
  round.save = 99;
  const total = Math.ceil((FILM.final * 60) / round.sim.world.level.pace);
  for (let t = 0; t < total; t++) {
    round.sim.balls.length = 0;
    round.sim.add(); // keep the launcher busy so queued balls stay queued
    round.update();
  }
  expect([round.over, round.loose, round.treasure, round.final, round.double]).toEqual([true, false, null, 0, 0]);
  const finalScore = round.score;
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 6.4, vz: -20 });
  expect(run(round, 60)).toEqual([]);
  expect(round.score).toBe(finalScore);
  expect(round.sim.balls).toHaveLength(1);
});

it.each(FINAL_LEVELS)('starts the final on told with balls, spare payout, return window and double points at %s', (level, mult, maxBalls, save, sparePaid) => {
  const round = createRound(compile(finalTable(), level), 1);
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
  expect(launched.balls).toBe(1);
});

it.each(['classic', 'quick'] as const)('plays at least 2 balls in the final when only 1 ball is left at %s', (level) => {
  const round = createRound(compile(finalTable(), level), 1);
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

it.each(FINAL_LEVELS)('ends the final in exactly 30 s of film, not one update more, at %s', (level, mult) => {
  const round = createRound(compile(finalTable(), level), 1);
  const hole = round.sim.world.holes[0];
  round.sim.balls.length = 0;
  round.sim.add({ x: 0, z: 7.45, vz: -20 });
  run(round, 1);
  const total = Math.ceil((FILM.final * 60) / round.sim.world.level.pace);
  round.sim.balls.length = 0;
  const anchor = round.sim.add({ x: hole.x, z: hole.z, hole, wait: 99 });
  for (let t = 1; t < total; t++) {
    anchor.wait = 99;
    round.update();
    expect(round.over, `update ${t}`).toBe(false);
    expect(round.final, `update ${t}`).toBeGreaterThan(0);
  }
  const beforeEnd = round.score;
  anchor.wait = 99;
  round.update();
  expect([round.over, round.final, round.double, round.loose]).toEqual([true, 0, 0, false]);
  expect(round.events).toEqual([{ type: 'over' }]);
  expect(round.score - beforeEnd).toBe(POINTS.lane * 2 * mult);
});

it('never loses a ball before the end of the final at Facile, and ends cleanly when all drain after save at Moyen and Difficile', () => {
  const easy = createRound(compile(finalTable(), 'calm'), 1);
  const easyHole = easy.sim.world.holes[0];
  easy.sim.balls.length = 0;
  easy.sim.add({ x: 0, z: 7.45, vz: -20 });
  run(easy, 1);
  const total = Math.ceil((FILM.final * 60) / easy.sim.world.level.pace);
  easy.sim.balls.length = 0;
  const safe = easy.sim.add({ x: easyHole.x, z: easyHole.z, hole: easyHole, wait: 99 });
  for (let t = 1; t <= total; t++) {
    safe.wait = 99;
    if (t % 60 === 0 || t === total) {
      easy.sim.balls.length = 1;
      easy.sim.add({ x: -0.4, z: 20.5, vz: 12 });
    }
    expect(easy.save, `update ${t}`).toBeGreaterThan(0);
    easy.update();
    expect(easy.events.some((e) => e.type === 'lost'), `update ${t}`).toBe(false);
    if (t < total) expect(easy.over, `update ${t}`).toBe(false);
    else expect([easy.over, easy.events.some((e) => e.type === 'over')]).toEqual([true, true]);
  }

  for (const level of ['classic', 'quick'] as const) {
    const round = createRound(compile(finalTable(), level), 1);
    const hole = round.sim.world.holes[0];
    round.sim.balls.length = 0;
    round.sim.add({ x: 0, z: 7.45, vz: -20 });
    run(round, 1);
    round.save = 0;
    // Losing one of two balls after save keeps the final active with treasure lit.
    round.sim.balls.length = 0;
    const last = round.sim.add({ x: hole.x, z: hole.z, hole, wait: 99 });
    round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
    const mid = run(round, 1);
    expect([mid, round.loose, round.over, round.treasure !== null]).toEqual([[], true, false, true]);
    // Losing the last ball ends the final cleanly while told remains true.
    let end: RoundEvent[] = [];
    for (let t = 0; t < 300 && !round.over; t++) { // the balls that were still to come leave, and are lost too
      round.sim.balls.length = 0;
      round.sim.add({ x: -0.4, z: 20.5, vz: 12 });
      end = run(round, 6, true);
    }
    expect(end).toEqual([{ type: 'over' }]);
    expect([round.told, round.over, round.loose, round.final, round.double]).toEqual([true, true, false, 0, 0]);
    expect(last.live).toBe(true);
  }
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

it.each(LEVELS)('ends all 40 robot rounds at %s on two tables without sharing a carrier or hole', (level, who) => {
  const seen = playSeries(TWO, level, who, 20);
  expect(seen.ended).toBe(seen.total);
  expect(seen.shared).toBe(0);
  if (level !== 'quick') expect(seen.multi / seen.total).toBeGreaterThanOrEqual(0.95);
}, 30_000);

it.runIf(process.env.WHOLE)('gives the designed medians of points, over 600 rounds on five tables', () => {
  for (const [level, who, mean] of MEANS) {
    const seen = playSeries(ONLINE, level, who, 40);
    expect(seen.ended).toBe(seen.total);
    expect(seen.shared).toBe(0);
    if (level !== 'quick') expect(seen.multi / seen.total).toBeGreaterThanOrEqual(0.95);
    expect(Math.abs(seen.mean / mean - 1), `${level}: ${seen.mean}`).toBeLessThan(0.15);
  }
  const child = playSeries(ONLINE, 'classic', 'child', 40);
  const fan = playSeries(ONLINE, 'classic', 'fan', 40);
  expect(fan.ended).toBe(fan.total);
  expect(fan.shared).toBe(0);
  expect(fan.mean / child.mean).toBeGreaterThanOrEqual(1.3);
}, 300_000);

it('caps final replacements on a same-tick drain, drops expired chain label, and doubles the drain end bonus', () => {
  // B1: finish the story on calm on the same tick another ball drains.
  const easy = createRound(compile(finalTable(), 'calm'), 1);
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
