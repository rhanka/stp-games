import { describe, expect, it } from 'vitest';
import { BALL, compile, type Ball, type LevelName } from './physics';
import { createRound, FILM, middle, POINTS, type Round, type RoundEvent } from './rules';
import { TABLES } from './tables';
import type { PartDef, StepDef, Table } from './tables/types';
import { createRobot, PLAYERS, type Player } from './testing/robot';

function start(parts: Record<string, PartDef>, story: StepDef[], more: Partial<Table> = {}, level: LevelName = 'classic', plain = false): Round {
  return createRound(compile({ id: 'small', sides: { left: 'left', right: 'right' }, ...more, parts, story }, level), 3, plain);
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
  ], {}, 'classic', true);
  expect(shoot(round, 'a')).toEqual([{ type: 'goal', id: 'a', left: 1 }]);
  expect(round.total).toBe(3); // it does not go down with what is left
  expect(shoot(round, 'a')).toEqual([{ type: 'goal', id: 'a', left: 0 }]);
  expect(shoot(round, 'a')).toEqual([]);
  expect([round.wants('a'), round.wants('b'), round.wants('c')]).toEqual([false, true, false]);
  expect(shoot(round, 'b')).toEqual([{ type: 'goal', id: 'b', left: 0 }, { type: 'step', step: 0 }]);
  expect([round.step, round.total, round.wants('c')]).toEqual([1, 1, true]);
  expect(shoot(round, 'c')).toEqual([{ type: 'goal', id: 'c', left: 0 }, { type: 'step', step: 1 }, { type: 'told' }]);
  expect(round.told).toBe(true);
  expect(round.score).toBe(5 * 2 + 4 * 10 + 2 * 50 + 200 + 2 * 50);
  // Nothing can be lost any more.
  round.sim.balls.length = 0;
  round.sim.add({ x: -0.4, z: 19 });
  round.save = 0;
  expect(run(round, 120)).toEqual([]);
  expect([round.balls, round.over]).toEqual([3, false]);
});

it('lights one goal after the other when they come in order', () => {
  const round = start({ a: plate(-2), b: plate(2) }, [{ id: 'one', goals: [{ id: 'a' }, { id: 'b' }], inOrder: true }], {}, 'classic', true);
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
  expect([score(false, -20), score(false, 20), score(true, 20)]).toEqual([2 * POINTS.lane, 0, 2 * POINTS.lane]);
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
    const round = start(parts, [{ id: 'one', goals: [{ id: 'left' }] }, { id: 'two', goals: [{ id: 'rock' }, { id: 'cave' }] }], {}, 'classic', true);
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
    expect(round.score).toBe(2 * POINTS.rail);
    round.sim.add({ x: 0, z: 9.3, vz: -10 });
    run(round, 30);
    expect(round.chain).toBe(1); // swapped mouths share one canonical id
    expect(round.score).toBe(4 * POINTS.rail);

    // Either side of a swapped mouth completes a goal naming its partner, and emits the goal's declared id.
    const swappedGoal = start({ west: ramp('east'), east: ramp('west', true) }, [{ id: 'one', goals: [{ id: 'west' }] }], {}, 'classic', true);
    swappedGoal.sim.set('west', false);
    swappedGoal.sim.set('east', true);
    expect([swappedGoal.wants('west'), swappedGoal.wants('east')]).toEqual([true, true]);
    swappedGoal.sim.add({ x: 0, z: 9.3, vz: -10 });
    const seen = run(swappedGoal, 30);
    expect(seen).toContainEqual({ type: 'goal', id: 'west', left: 0 });
    expect(swappedGoal.told).toBe(true);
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

describe('scoring and chains', () => {
  const MULT = [['calm', 1], ['classic', 2], ['quick', 3]] as const;
  const unlit = [{ id: 'one', goals: [{ id: 'never' }] }];
  const fixtures: Record<string, PartDef> = {
    b: { kind: 'bumper', at: [0, 7] },
    t: plate(0),
    d: drop(0),
    door: { kind: 'door', p: [[-0.5, 7], [0.5, 7]], opens: 'h' },
    sp: { kind: 'spot', at: [0, 7], r: 0.6 },
    spin: { kind: 'spinner', p: [[-1, 7], [1, 7]] },
    l: { kind: 'lane', p: [[-1, 7], [1, 7]] },
    h: { kind: 'hole', at: [0, 7], r: 0.5, out: [0, 1], speed: 8 },
    ramp: { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]] },
    never: plate(4, 3),
  };

  it.each(MULT)('scores every part kind and story bonus multiplied at %s (×%i)', (level, mult) => {
    const scoreOf = (id: string, hit: (r: Round) => void, part?: string) => {
      const parts: Record<string, PartDef> = part ? { [part]: fixtures[part], never: fixtures.never } : { never: fixtures.never };
      const r = start(parts, unlit, {}, level);
      hit(r);
      expect(r.score, id).toBe(POINTS[id as keyof typeof POINTS] * mult);
      return r;
    };
    scoreOf('sling', (r) => {
      const ball = r.sim.add({ x: -2.0, z: 15.2, vx: -15, vz: 5 });
      run(r, 8);
      r.sim.balls.splice(r.sim.balls.indexOf(ball), 1);
    });
    scoreOf('bumper', (r) => shoot(r, 'b'), 'b');
    scoreOf('target', (r) => {
      const ball = r.sim.add({ x: -3.8, z: 13.1, vx: -10, vz: -10 });
      run(r, 8);
      r.sim.balls.splice(r.sim.balls.indexOf(ball), 1);
    });
    scoreOf('right', (r) => {
      const ball = r.sim.add({ x: 3.0, z: 13.1, vx: 10, vz: -10 });
      run(r, 8);
      r.sim.balls.splice(r.sim.balls.indexOf(ball), 1);
    });
    scoreOf('other', (r) => shoot(r, 't'), 't');
    scoreOf('drop', (r) => shoot(r, 'd'), 'd');
    scoreOf('door', (r) => shoot(r, 'door'), 'door');
    scoreOf('spot', (r) => shoot(r, 'sp'), 'sp');
    scoreOf('lane', (r) => shoot(r, 'l'), 'l');
    scoreOf('hole', (r) => shoot(r, 'h'), 'h');
    scoreOf('rail', (r) => {
      r.sim.add({ x: 0, z: 9.3, vz: -20 });
      run(r, 30);
    }, 'ramp');
    const spun = scoreOf('spinner', (r) => shoot(r, 'spin'), 'spin');
    run(spun, 120);
    const turns = Math.floor(spun.sim.turns[spun.sim.world.byId.spin.index]);
    expect(turns).toBeGreaterThan(0);
    expect(spun.score).toBe((POINTS.spinner + turns * POINTS.turn) * mult);

    const story = start({ t: plate(0) }, [{ id: 'one', goals: [{ id: 't' }] }], {}, level);
    const spare = Math.max(0, story.balls - (level === 'calm' ? 2 : 3)) * POINTS.spare;
    shoot(story, 't');
    expect(story.score).toBe((POINTS.other + POINTS.goal + POINTS.step + POINTS.story + spare) * mult);
  });

  it('ignores downward spinner passes and slow unlit targets, but pays lit slow targets', () => {
    const spin = start({ spin: { kind: 'spinner', p: [[-1, 7], [1, 7]] }, never: fixtures.never }, unlit);
    shoot(spin, 'spin', { z: 6.2, vz: 20 });
    expect([spin.score, spin.chain, spin.window]).toEqual([0, 1, 0]);

    const slowUnlit = start({ a: plate(0), never: fixtures.never }, unlit);
    slowUnlit.sim.add({ x: 0, z: 7.45, vz: -2 });
    expect([run(slowUnlit, 8), slowUnlit.score]).toEqual([[], 0]);

    const slowLit = start({ a: plate(0), b: plate(3) }, [{ id: 'one', goals: [{ id: 'a' }, { id: 'b' }] }]);
    slowLit.sim.add({ x: 0, z: 7.45, vz: -2 });
    const seen = run(slowLit, 8);
    expect(slowLit.score).toBe((POINTS.other + POINTS.goal) * 2);
    expect(seen).toEqual([
      { type: 'gain', id: 'a', points: (POINTS.other + POINTS.goal) * 2, chain: 1 },
      { type: 'goal', id: 'a', left: 0 },
    ]);
  });

  it('pays non-mouth carrier goals unchained and never advances the chain', () => {
    const r = createRound(compile(TABLES['treasure-island'], 'classic'), 1);
    const crossing = r.sim.world.byId.crossing.rail!;
    r.sim.add({ rail: crossing, wait: crossing.ride, i: 0, s: crossing.len });
    run(r, 1);
    expect([r.score, r.chain, r.window]).toEqual([0, 1, 0]);
    r.sim.balls.length = 0;

    for (let i = 0; i < 3; i++) {
      const ball = r.sim.add({ x: -3.8, z: 13.1, vx: -10, vz: -10 });
      run(r, 8);
      r.sim.balls.splice(r.sim.balls.indexOf(ball), 1);
    }
    expect([r.step, r.chain, r.last]).toEqual([1, 1, 'chest']);
    const before = r.score;
    r.sim.add({ rail: crossing, wait: crossing.ride, i: 0, s: crossing.len });
    const seen = run(r, 1);
    expect(r.score - before).toBe((POINTS.goal + POINTS.step) * 2);
    expect([r.chain, r.last]).toEqual([1, 'chest']);
    expect(seen).toContainEqual({ type: 'gain', id: 'crossing', points: POINTS.goal * 2, chain: 1 });
  });

  it('chains different shots up to ×5, does not extend on repeat, pauses on rides, decays when free, and resets on serve', () => {
    const lane = (x: number): PartDef => ({ kind: 'lane', p: [[x - 0.8, 7], [x + 0.8, 7]] });
    const hole: PartDef = { kind: 'hole', at: [0, 11], r: 0.5, hold: 10, out: [0, 1], speed: 8 };
    const r = start({ a: lane(-2), b: lane(2), h: hole, never: fixtures.never }, unlit, {}, 'classic');
    shoot(r, 'a');
    expect([r.chain, r.last, r.score]).toEqual([1, 'a', 2000]);
    expect(r.window).toBeCloseTo(FILM.chain - (4 * 0.9) / 60, 6); // 4 updates tick after crossing `a`

    run(r, 60);
    const left = r.window;
    shoot(r, 'a');
    expect([r.chain, r.last, r.score]).toEqual([1, 'a', 4000]);
    expect(r.window).toBeLessThan(left); // repeat pays ×1 and does not extend the window

    const expected = [2, 3, 4, 5, 5];
    let total = r.score;
    ['b', 'a', 'b', 'a', 'b'].forEach((id, i) => {
      shoot(r, id);
      total += POINTS.lane * expected[i] * 2;
      expect([r.chain, r.last, r.score]).toEqual([expected[i], id, total]);
    });

    // Window pauses while every ball is in a hole or on a rail.
    r.sim.balls.length = 0;
    const held = r.sim.add({ x: 0, z: 11, hole: r.sim.world.holes[0], wait: 10 });
    const paused = r.window;
    run(r, 300);
    expect(r.window).toBe(paused);

    // Window decays once a ball is free on the table.
    held.hole = null;
    held.z = 12;
    run(r, 300);
    expect(r.window).toBe(0);
    shoot(r, 'a');
    expect(r.chain).toBe(1);

    // New ball resets chain state.
    shoot(r, 'b');
    expect(r.chain).toBe(2);
    r.sim.balls.length = 0;
    r.save = 0;
    r.sim.add({ x: -0.4, z: 19 });
    run(r, 120, true);
    expect([r.chain, r.window, r.last]).toEqual([1, 0, '']);
  });

  it('counts a ride arrival in the chain when only a sliver of window remains', () => {
    const ramp: PartDef = { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], ride: 0.2, path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]] };
    const r = start({ ramp, never: fixtures.never }, unlit, {}, 'classic');
    const rail = r.sim.world.byId.ramp.rail!;
    r.chain = 2;
    r.last = 'other';
    r.window = 0.001;
    r.sim.balls.length = 0;
    r.sim.add({ rail, wait: rail.ride, i: 0, s: rail.len });
    run(r, 1);
    expect([r.chain, r.last, r.score]).toEqual([3, 'ramp', POINTS.rail * 3 * 2]);
  });

  it('scores meaningfully across 90 robot rounds on the five tables', () => {
    const tables = ['treasure-island', 'twenty-thousand-leagues', 'eighty-days', 'odyssey', 'norse-myths'] as const;
    const play = (name: (typeof tables)[number], who: Player, seed: number) => {
      const round = createRound(compile(TABLES[name]), seed);
      const act = createRobot(round.sim, PLAYERS[who], seed, round.wants);
      for (let t = 0; !round.over && t < 60 * 300; t++) {
        act();
        round.update();
      }
      return round.score;
    };
    const runAll = (who: Player) => tables.flatMap((name) => [1, 2, 3, 4, 5, 6].map((seed) => play(name, who, seed)));
    const median = (scores: number[]) => {
      const sorted = [...scores].sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    };
    const child = runAll('child');
    const adult = runAll('adult');
    const fan = runAll('fan');
    const all = [...child, ...adult, ...fan];
    expect(all).toHaveLength(90);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(5000);
    // The same seeds and rules measure the effect of aiming and timing over five minutes of play.
    const medians = [median(child), median(adult), median(fan)];
    expect(medians[0]).toBeGreaterThanOrEqual(350_000);
    expect(medians[0]).toBeLessThanOrEqual(650_000);
    expect(medians[1]).toBeGreaterThanOrEqual(500_000);
    expect(medians[1]).toBeLessThanOrEqual(800_000);
    expect(medians[2]).toBeGreaterThanOrEqual(700_000);
    expect(medians[2]).toBeLessThanOrEqual(1_200_000);
    expect(medians[2]).toBeGreaterThan(medians[0] * 1.3);
  }, 60_000);
});

it('nothing of the tests is in the game', () => {
  const code = import.meta.glob<string>(['./**/*.ts', '!./testing/**', '!./**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
  expect(Object.keys(code).length).toBeGreaterThan(10);
  for (const [path, text] of Object.entries(code)) expect(text, path).not.toMatch(/from '[^']*(testing|docs)\//);
});
