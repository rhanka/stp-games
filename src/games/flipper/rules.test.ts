import { describe, expect, it } from 'vitest';
import { BALL, compile, type Ball, type LevelName } from './physics';
import { createRound, middle, POINTS, type Round, type RoundEvent } from './rules';
import { TABLES } from './tables';
import type { PartDef, StepDef, Table } from './tables/types';

function start(parts: Record<string, PartDef>, story: StepDef[], more: Partial<Table> = {}, level: LevelName = 'classic'): Round {
  return createRound(compile({ id: 'small', sides: { left: 'left', right: 'right' }, ...more, parts, story }, level), 3);
}
/** Runs so many updates, or up to the first event when `first`. */
function run(round: Round, updates: number, first = false): RoundEvent[] {
  const seen: RoundEvent[] = [];
  for (let t = 0; t < updates && !(first && seen.length); t++) {
    round.update();
    seen.push(...round.events);
  }
  return seen;
}
/** One ball thrown at a part from the near side, then taken away. */
function shoot(round: Round, id: string, more: Partial<Ball> = {}) {
  const { x, z } = middle(round.sim.world, id);
  const ball = round.sim.add({ x, z: z + 0.9, vz: -20, ...more });
  const seen = run(round, 8);
  round.sim.balls.splice(round.sim.balls.indexOf(ball), 1);
  return seen;
}
const plate = (x: number, z = 7): PartDef => ({ kind: 'target', p: [[x - 0.5, z], [x + 0.5, z]] });
const drop = (x: number): PartDef => ({ kind: 'drop', p: [[x - 0.5, 7], [x + 0.5, 7]] });

it('starts with a ball on the launcher and the first goals lit', () => {
  const round = createRound(compile(TABLES['treasure-island']), 1);
  expect(round).toMatchObject({ step: 0, score: 0, balls: 3, save: 10, told: false, over: false, total: 3, left: [{ id: 'chest', count: 3 }] });
  expect(round.events).toEqual([{ type: 'served' }]);
  expect(round.sim.goals).toEqual([{ x: -3.8, z: 11.7 }]);
  expect([round.wants('chest'), round.wants('plank')]).toEqual([true, false]);
});

it('tells a story: goals, steps, points, then the end', () => {
  const round = start({ a: plate(-2), b: plate(0), c: plate(2) }, [
    { id: 'one', goals: [{ id: 'a', count: 2 }, { id: 'b' }] }, { id: 'two', goals: [{ id: 'c' }] },
  ]);
  expect(shoot(round, 'a')).toEqual([{ type: 'goal', id: 'a', left: 1 }]);
  expect(round.total).toBe(3); // it does not go down with what is left
  expect(shoot(round, 'a')).toEqual([{ type: 'goal', id: 'a', left: 0 }]);
  expect(shoot(round, 'a')).toEqual([]);
  expect([round.wants('a'), round.wants('b'), round.wants('c')]).toEqual([false, true, false]);
  expect(shoot(round, 'b')).toEqual([{ type: 'goal', id: 'b', left: 0 }, { type: 'step', step: 0 }]);
  expect([round.step, round.total, round.wants('c')]).toEqual([1, 1, true]);
  expect(shoot(round, 'c')).toEqual([{ type: 'goal', id: 'c', left: 0 }, { type: 'step', step: 1 }, { type: 'told' }]);
  expect(round.told).toBe(true);
  expect(round.score).toBe(5 * POINTS.target + 4 * POINTS.goal + 2 * POINTS.step + POINTS.story + 2 * POINTS.spare);
  // Nothing can be lost any more.
  round.sim.balls.length = 0;
  round.sim.add({ x: -0.4, z: 19 });
  round.save = 0;
  expect(run(round, 120)).toEqual([]);
  expect([round.balls, round.over]).toEqual([3, false]);
});

it('lights one goal after the other when they come in order', () => {
  const round = start({ a: plate(-2), b: plate(2) }, [{ id: 'one', goals: [{ id: 'a' }, { id: 'b' }], inOrder: true }]);
  expect([round.wants('a'), round.wants('b')]).toEqual([true, false]);
  expect(shoot(round, 'b')).toEqual([]);
  expect(shoot(round, 'a')).toHaveLength(1);
  expect(round.wants('b')).toBe(true);
  expect(round.sim.goals).toEqual([{ x: 2, z: 7 }]);
});

it.each([['calm', 1], ['classic', 2], ['quick', 3]] as const)('asks at %s for its own number of times', (level, count) => {
  const round = start({ a: plate(0) }, [{ id: 'one', goals: [{ id: 'a', count: [1, 2, 3] }] }], {}, level);
  expect(round.left).toEqual([{ id: 'a', count }]);
});

it('counts a lane upwards only, or both ways when it says so', () => {
  const score = (both: boolean, vz: number) => {
    const round = start({ way: { kind: 'lane', p: [[-1, 7], [1, 7]], both } }, [{ id: 'one', goals: [{ id: 'left' }] }]);
    shoot(round, 'way', vz > 0 ? { z: 6.2, vz } : { vz });
    return round.score;
  };
  expect([score(false, -20), score(false, 20), score(true, 20)]).toEqual([1, 0, 1]);
});

describe('balls', () => {
  const lose = (round: Round) => {
    round.sim.balls.length = 0;
    round.sim.add({ x: -0.4, z: 19 });
    return run(round, 120, true);
  };
  it('gives back a ball lost too early, then counts the others, then ends', () => {
    const round = createRound(compile(TABLES.tales), 1);
    run(round, 60);
    expect(round.save).toBe(10); // it waits on the launcher
    expect(lose(round)).toEqual([{ type: 'saved' }]);
    expect(round.balls).toBe(3);
    for (const left of [2, 1]) {
      round.save = 0;
      expect(lose(round)).toEqual([{ type: 'lost' }, { type: 'served' }]);
      expect([round.balls, round.save, round.sim.balls.length]).toEqual([left, 10, 1]);
    }
    round.save = 0;
    expect(lose(round)).toEqual([{ type: 'lost' }, { type: 'over' }]);
    expect([round.balls, round.over, round.sim.balls.length]).toEqual([0, true, 0]);
  });
  it('waits for the last ball that plays', () => {
    const round = createRound(compile(TABLES.tales), 1);
    round.save = 0;
    round.sim.add({ x: -0.4, z: 19 });
    expect(run(round, 60)).toEqual([]);
    expect(round.sim.balls).toHaveLength(1);
  });
});

describe('what appears and what goes away', () => {
  it('keeps a target down while a ball lies on it, or nearer than one unit', () => {
    const round = start({ a: plate(0), b: { ...plate(0, 10), off: true } }, [{ id: 'one', goals: [{ id: 'a' }] }, { id: 'two', goals: [{ id: 'b' }], on: ['b'] }]);
    const { sim } = round;
    const on = () => sim.on[sim.world.byId.b.index];
    const lies = sim.add({ x: 0, z: 10 });
    const stay = (z: number) => {
      Object.assign(lies, { x: 0, z, vx: 0, vz: 0 });
      round.update();
    };
    const thrown = sim.add({ x: 0, z: 7.9, vz: -20 });
    for (let i = 0; i < 8; i++) stay(10);
    sim.balls.splice(sim.balls.indexOf(thrown), 1);
    expect([round.step, on(), sim.clear('b')]).toEqual([1, false, false]);
    stay(11.2);
    expect([on(), sim.clear('b')]).toEqual([false, false]);
    stay(12);
    expect([on(), sim.clear('b')]).toEqual([true, true]);
    stay(10.2);
    expect(on()).toBe(true); // what is there does not go away
  });

  it('lays a group down one by one, and stands it up again together, unless the step keeps it', () => {
    const groups = [{ id: 'row', ids: ['a', 'b'], back: 2 }];
    const goals = [{ id: 'left' }];
    const there = (round: Round) => ['a', 'b'].map((id) => round.sim.on[round.sim.world.byId[id].index]);
    const round = start({ a: drop(-1), b: drop(1) }, [{ id: 'one', goals }], { groups });
    shoot(round, 'a');
    expect(there(round)).toEqual([false, true]);
    shoot(round, 'b');
    expect(there(round)).toEqual([false, false]);
    run(round, 100);
    expect(there(round)).toEqual([false, false]);
    run(round, 40); // 2 s at classic, whose film is slower
    expect(there(round)).toEqual([true, true]);
    const kept = start({ a: drop(-1), b: drop(1) }, [{ id: 'one', goals, keep: ['row'] }], { groups });
    shoot(kept, 'a');
    shoot(kept, 'b');
    run(kept, 300);
    expect(there(kept)).toEqual([false, false]);
  });

  it('opens a door when its goal is done, not before', () => {
    const parts: Record<string, PartDef> = {
      rock: { kind: 'door', p: [[-1, 7], [1, 7]], opens: 'cave' },
      cave: { kind: 'hole', at: [0, 6], r: 0.5, out: [0, 1], speed: 8, off: true },
    };
    const round = start(parts, [{ id: 'one', goals: [{ id: 'left' }] }, { id: 'two', goals: [{ id: 'rock' }, { id: 'cave' }] }]);
    const there = () => ['rock', 'cave'].map((id) => round.sim.on[round.sim.world.byId[id].index]);
    expect(shoot(round, 'rock')).toEqual([]);
    expect(there()).toEqual([true, false]);
    shoot(round, 'left', { x: -4.0, z: 12, vx: -8, vz: 8 });
    expect(round.step).toBe(1);
    expect(shoot(round, 'rock')).toEqual([{ type: 'goal', id: 'rock', left: 0 }]);
    expect(there()).toEqual([false, true]);
  });

  it('changes a ramp for the other one after each ride', () => {
    const ramp = (swap: string, off?: boolean): PartDef => ({ kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], ride: 0.2, path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]], swap, off });
    const round = start({ west: ramp('east'), east: ramp('west', true) }, [{ id: 'one', goals: [{ id: 'left' }] }]);
    round.sim.add({ x: 0, z: 9.3, vz: -10 });
    run(round, 30);
    expect(['west', 'east'].map((id) => round.sim.on[round.sim.world.byId[id].index])).toEqual([false, true]);
    expect(round.score).toBe(POINTS.rail);
  });

  it('changes the ball: its size on a spot, its weight in a step', () => {
    const round = start({ cake: { kind: 'spot', at: [0, 7], r: 0.6, size: 0.44 }, a: plate(3) }, [
      { id: 'one', goals: [{ id: 'cake' }] }, { id: 'two', goals: [{ id: 'a' }], size: BALL, feel: { pull: 0.5 } },
    ]);
    const ball = round.sim.add({ x: 0, z: 7.4, vz: -2 });
    round.update();
    expect(round.sim.size).toBe(BALL); // the step that begins has the last word
    expect(round.sim.feel).toEqual({ pull: 0.5, drag: 0 });
    round.sim.size = 0.44;
    run(round, 30);
    expect(ball.r).toBeCloseTo(0.44, 9);
  });

  it('makes the winds take turns, and drops them with their step', () => {
    const wind = (x: number): PartDef => ({ kind: 'zone', at: [0, 8], r: 6, wind: [x, 0], off: true });
    const round = start({ west: wind(4), east: wind(-4), a: plate(0) }, [
      { id: 'one', goals: [{ id: 'a' }], gust: { ids: ['west', 'east'], every: 1 } }, { id: 'two', goals: [{ id: 'left' }] },
    ]);
    const blows = () => ['west', 'east'].filter((id) => round.sim.on[round.sim.world.byId[id].index]);
    round.update();
    expect(blows()).toEqual(['west']);
    run(round, 70);
    expect(blows()).toEqual(['east']);
    run(round, 70);
    expect(blows()).toEqual(['west']);
    shoot(round, 'a');
    expect([round.step, blows()]).toEqual([1, []]);
  });
});

it('nothing of the tests is in the game', () => {
  const code = import.meta.glob<string>(['./**/*.ts', '!./testing/**', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
  expect(Object.keys(code).length).toBeGreaterThan(10);
  for (const [path, text] of Object.entries(code)) expect(text, path).not.toMatch(/from '[^']*(testing|docs)\//);
});
