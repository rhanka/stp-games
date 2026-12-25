import { expect, it } from 'vitest';
import type { HeldSound, SoundEffect } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import { compile, type SimEvent } from './physics';
import { createRound, type Round, type RoundEvent } from './rules';
import { createRolling, createSounds } from './sounds';
import { game as module, PARTS } from './testing/parts';

function setup() {
  const heard: SoundEffect[] = [];
  const sim = { balls: [], flippers: [{ a: 0 }, { a: 0 }], events: [] as Partial<SimEvent>[] };
  const events: RoundEvent[] = [];
  const kinds: Record<string, 'bumper' | 'target' | 'wall' | 'sling'> = { drum: 'bumper', jelly1: 'bumper', barrel1: 'bumper', slingL: 'sling', plate: 'target', edge: 'wall' };
  const listen = createSounds({ sound: (effect) => heard.push(effect) }, { sim, events } as unknown as Round, (id) => kinds[id]);
  /** What one update says. */
  const update = (story: RoundEvent[], hits: string[] = []) => {
    events.splice(0, Infinity, ...story);
    sim.events.splice(0, Infinity, ...hits.map((id) => ({ type: 'hit' as const, id })));
    heard.length = 0;
    listen();
    return [...heard];
  };
  return { sim, update };
}

it('says the strongest thing that an update brings, once', () => {
  const { update } = setup();
  expect(update([])).toEqual([]);
  expect(update([], ['drum', 'plate', 'edge'])).toEqual(['brass']);
  expect(update([], ['plate'])).toEqual(['wood']);
  expect(update([], ['jelly1'])).toEqual(['glass']);
  expect(update([], ['barrel1'])).toEqual(['wood']);
  expect(update([], ['slingL', 'plate'])).toEqual(['rubber']);
  expect(update([], ['edge', 'nowhere'])).toEqual([]);
  expect(update([{ type: 'goal', id: 'plate', left: 0 }], ['plate'])).toEqual(['pickup']);
  expect(update([{ type: 'goal', id: 'plate', left: 0 }, { type: 'step', step: 0 }], ['plate'])).toEqual(['step']);
  expect(update([{ type: 'lost' }])).toEqual(['error']);
  expect(update([{ type: 'served' }])).toEqual([]);
});

it('gives each flipper its sound when it rises, not while it is held', () => {
  const { sim, update } = setup();
  sim.flippers[0].a = 0.2;
  expect(update([])).toEqual(['flip']);
  expect(update([])).toEqual([]);
  sim.flippers[1].a = 0.2;
  expect(update([])).toEqual(['flip']);
  sim.flippers[0].a = 0;
  expect(update([])).toEqual([]);
});

it('dives with the ball in the salon of the second table, and splashes for each arm that is pushed back', () => {
  const { table, sounds } = PARTS['vingt-mille-lieues'];
  const world = compile(table, 'classic');
  const round = createRound(world, 3);
  const { sim } = round;
  const heard: SoundEffect[] = [];
  const listen = createSounds({ sound: (effect) => heard.push(effect) }, round, (id) => world.byId[id]?.kind, sounds);
  const rail = world.rails.find(({ part }) => part.id === 'hatch')!;
  const [x, y, z] = rail.pts[0];
  sim.balls.length = 0;
  sim.add({ x, y, z, rail, v: 34 });
  let aboard = false;
  for (let i = 0; i < 600 && !aboard; i++) {
    round.update();
    listen();
    aboard = sim.balls.some((ball) => ball.rail?.part.id === 'salon');
    expect(heard).toEqual(aboard ? ['dive'] : []);
  }
  expect(aboard).toBe(true);

  // The arms, as the rules tell them: the last one ends the step.
  const events: RoundEvent[] = [];
  const hits: Partial<SimEvent>[] = [];
  const tell = createSounds({ sound: (effect) => heard.push(effect) }, { sim: { balls: [], flippers: sim.flippers, events: hits }, events } as unknown as Round, (id) => world.byId[id]?.kind, sounds);
  heard.length = 0;
  const arms = table.story[2].goals.map(({ id }) => id);
  arms.forEach((id, i) => {
    hits.splice(0, Infinity, { type: 'hit', id });
    events.splice(0, Infinity, { type: 'goal', id, left: 0 }, ...(i === arms.length - 1 ? [{ type: 'step', step: 3 } as const] : []));
    tell();
  });
  expect(heard).toEqual(['splash', 'splash', 'splash', 'step']);
});

it('whistles as soon as the station of the third table takes the ball, and rings its gong', () => {
  const { table, sounds } = PARTS['tour-du-monde'];
  const world = compile(table, 'classic');
  const round = createRound(world, 3);
  const { sim } = round;
  const heard: SoundEffect[] = [];
  const listen = createSounds({ sound: (effect) => heard.push(effect) }, round, (id) => world.byId[id]?.kind, sounds);
  for (const [ball, effect] of [[{ x: -2.35, z: 6.6, vz: -4 }, 'whistle'], [{ x: -3.4, z: 13, vx: -9, vz: -5 }, 'bell']] as const) {
    sim.balls.length = 0;
    heard.length = 0;
    sim.add(ball);
    for (let i = 0; i < 40; i++) {
      round.update();
      listen();
    }
    expect(heard).toContain(effect);
  }
});

it('lets the winds of the fourth table out of their bag at each hit, over the sound of a goal', () => {
  const { table, sounds } = PARTS.odyssee;
  const world = compile(table, 'classic');
  const round = createRound(world, 3);
  const { sim } = round;
  const heard: SoundEffect[] = [];
  const listen = createSounds({ sound: (effect) => heard.push(effect) }, round, (id) => world.byId[id]?.kind, sounds);
  for (const last of ['gust', 'step']) {
    sim.balls.length = 0;
    heard.length = 0;
    sim.add({ x: -3.4, z: 13, vx: -9, vz: -5 });
    for (let i = 0; i < 40; i++) {
      round.update();
      listen();
    }
    expect(heard).toContain(last); // the second hit opens it
  }
});

it('gives sounds of their own only to parts that a table has', () => {
  // The targets at both sides are named by the table, and made with the machine.
  for (const { table, sounds = {} } of Object.values(PARTS)) expect(Object.keys(compile(table, 'classic').byId)).toEqual(expect.arrayContaining(Object.keys(sounds)));
});

it('follows a real round, where the music grows with the story', () => {
  const heard = new Set<SoundEffect>();
  const game = module.create(createTestContext({ meta: module.meta, sound: (effect) => heard.add(effect) }));
  expect(game.tension!.value).toBe(0);
  for (let turn = 0; !game.outcome.value && turn < 1000; turn++) {
    press(game, (['left', 'primary', 'right'] as const)[turn % 3]);
    advance(game, 0.35);
    expect(game.tension!.value).toBeLessThanOrEqual(1);
  }
  expect([...heard]).toEqual(expect.arrayContaining(['flip', 'rubber', 'wood', 'pickup']));
});

/** One ball or more on a table, and what is told of them at each update. */
function rolling(id: string) {
  const round = createRound(compile(PARTS[id].table, 'classic'), 3);
  const { sim } = round;
  let told: Partial<Record<HeldSound, { level: number; rate: number }>> = {};
  const roll = createRolling((name, level, rate = 1) => { told[name] = { level, rate }; }, round);
  const listen = () => {
    told = {};
    roll();
    const loud = Object.entries(told).filter(([, { level }]) => level > 0);
    expect(loud.length).toBeLessThanOrEqual(1);
    return loud.length ? { on: loud[0][0], ...loud[0][1] } : null;
  };
  sim.balls.length = 0;
  return { round, sim, listen, rail: (name: string) => round.sim.world.byId[name].rail! };
}

it('lets the ball roll on wood, on metal and under water, faster and louder with its speed', () => {
  const { sim, listen, rail } = rolling('vingt-mille-lieues');
  const ball = sim.add({ x: 0, z: 12 });
  expect(listen()).toBeNull(); // at rest
  ball.vx = 5;
  const slow = listen()!;
  ball.vx = 25;
  const fast = listen()!;
  expect([slow.on, fast.on]).toEqual(['rolling', 'rolling']);
  expect(fast.level).toBeGreaterThan(slow.level + 0.3);
  expect(fast.rate).toBeGreaterThan(slow.rate + 0.3);
  Object.assign(ball, { rail: rail('hatch'), v: -12 });
  expect(listen()!.on).toBe('rail');
  Object.assign(ball, { rail: rail('salon'), v: 12 }); // the ship carries it
  expect(listen()).toBeNull();
  Object.assign(ball, { rail: null, hole: sim.world.holes[0] });
  expect(listen()).toBeNull();
  ball.hole = null;
  sim.feel = { pull: 0.78, drag: 0.12 };
  expect(listen()!.on).toBe('seabed');
  sim.balls.length = 0;
  expect(listen()).toBeNull();
});

it('has one rolling for all the balls, and the planks of a ramp are wood', () => {
  const { sim, listen, rail } = rolling('ile-au-tresor');
  const plank = sim.add({ rail: rail('plank'), v: 9 });
  expect(listen()!.on).toBe('rolling');
  const wire = sim.add({ rail: rail('wire'), v: 10 });
  expect(listen()!.on).toBe('rolling'); // hardly faster
  wire.v = 14;
  expect(listen()!.on).toBe('rail');
  plank.v = 16;
  expect(listen()!.on).toBe('rail');
  plank.v = 25;
  expect(listen()!.on).toBe('rolling');
});

it('hears the walls, not the slope nor the curve at the top of the table', () => {
  const { table } = PARTS['neuf-mondes'];
  const round = createRound(compile(table, 'classic'), 3);
  const { sim } = round;
  const heard: SoundEffect[] = [];
  const listen = createSounds({ sound: (effect) => heard.push(effect) }, round, (id) => sim.world.byId[id]?.kind);
  const play = (updates: number) => {
    heard.length = 0;
    for (let i = 0; i < updates; i++) {
      round.update();
      listen();
    }
    return heard;
  };
  sim.balls.length = 0;
  // Along the right side, then under the arc.
  const ball = sim.add({ x: 4.62, z: 9, vz: -36 });
  while (ball.x > 0) expect(play(1)).toEqual([]);
  sim.balls.length = 0;
  sim.add({ x: 2.8, z: 14.6, vx: 14 }); // to the guide of the right side
  expect(play(10)).toEqual(['wood']);
});

it('changes nothing in a round: the same steps with the sounds and without them', () => {
  const play = (loud: boolean) => {
    const levels: number[] = [];
    const game = module.create(createTestContext({ seed: 7, meta: module.meta, ...(loud && { sound: () => {}, hold: (_: HeldSound, level: number) => { levels.push(level); } }) }));
    const told: unknown[] = [];
    for (let turn = 0; !game.outcome.value && turn < 300; turn++) {
      press(game, (['left', 'primary', 'right'] as const)[turn % 3]);
      advance(game, 0.35);
      told.push(game.score!.value, game.status.value);
    }
    return { told, levels };
  };
  const [silent, loud] = [play(false), play(true)];
  expect(loud.told).toEqual(silent.told);
  expect(loud.levels.some((level) => level > 0.5)).toBe(true);
  expect(loud.levels.every((level) => level >= 0 && level <= 1)).toBe(true);
});
