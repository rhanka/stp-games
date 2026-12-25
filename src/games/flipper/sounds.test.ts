import { expect, it } from 'vitest';
import type { HeldSound, SoundEffect } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import { compile, type LevelName, type SimEvent } from './physics';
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
  const round = createRound(world, 3, true);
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

it.each(Object.values(PARTS).map(({ table }) => [table.id, table] as const))('hears the walls of %s, not the slope nor the curve at its top, at any speed', (_, table) => {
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
  // Along the right side, then under the arc, down to the left side. The launcher gives 36 at the most.
  for (const vz of [-28, -36, -44]) {
    const ball = sim.add({ x: 4.62, z: 9, vz });
    while (ball.x > -4) expect(play(1), String(vz)).toEqual([]);
    sim.balls.length = 0;
  }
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

/** One ball on a table, and each hit that is heard with its force. */
function hits(id = 'neuf-mondes', level: LevelName = 'classic') {
  const round = createRound(compile(PARTS[id].table, level), 3);
  const { sim } = round;
  const heard: { at: number; effect: SoundEffect; force?: number }[] = [];
  let now = 0;
  const listen = createSounds({ sound: (effect, _after, _note, force) => heard.push({ at: now, effect, force }) }, round, (part) => sim.world.byId[part]?.kind);
  sim.balls.length = 0;
  round.save = Infinity;
  const play = (seconds: number) => {
    for (const end = now + seconds; now < end; now += 1 / 60) {
      round.update();
      listen();
    }
    return heard;
  };
  return { sim, heard, play, listen };
}

it('tells how hard a wall is hit', () => {
  const force = (vx: number) => {
    const { sim, play, listen } = hits();
    sim.add({ x: 2.6, z: 14.6, vx });
    listen(); // it is known before the wall
    return play(0.15)[0].force ?? 1; // its whole level is not said
  };
  const [graze, middle, full] = [force(4), force(14), force(34)];
  expect(graze).toBeLessThan(0.25);
  expect(middle).toBeGreaterThan(graze + 0.2);
  expect(full).toBe(1);
});

it('does not crackle with a ball that comes to rest on a flipper: some soft hits in ten seconds, then nothing', () => {
  for (const id of Object.keys(PARTS)) {
    const { sim, play, heard } = hits(id);
    sim.hold(-1, true);
    sim.add({ x: -3, z: 17.2 });
    play(10);
    expect(heard.length, id).toBeLessThanOrEqual(8);
    expect(heard.filter(({ at }) => at > 5), id).toEqual([]);
  }
});

it('does not crackle with a ball that trembles between two parts, and hears it again once it has moved', () => {
  const { sim, listen, heard } = hits();
  const ball = sim.add({ x: 0, z: 10 });
  const tremble = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i++) {
      ball.vx = i % 8 < 4 ? 2 : -2;
      sim.time += 1 / 60;
      listen();
    }
  };
  tremble(10);
  expect(heard).toHaveLength(3);
  ball.x = 2;
  tremble(1);
  expect(heard).toHaveLength(6);
  // A hard hit is always heard.
  ball.vx = 30;
  sim.time += 1;
  listen();
  expect(heard).toHaveLength(7);
});

it.each(Object.keys(PARTS))('hears no hit in a push of the table %s, but the wall that is met with it', (id) => {
  for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1]]) for (const vz of [0, 6, -9]) {
    const { sim, play, listen } = hits(id);
    sim.add({ x: -0.4, z: 14.5, vz });
    listen();
    expect(sim.nudge(dx, dz)).toBe(true);
    expect(play(0.05), `${dx} ${dz} ${vz}`).toEqual([]);
  }
  const { sim, play, listen } = hits(id);
  sim.add({ x: 2.8, z: 14.6, vx: 14 });
  listen();
  sim.nudge(1, 0);
  expect(play(0.05).map(({ effect }) => effect)).toEqual(['wood']);
});

it('hears no hit in the whirl under the sea, the strongest of the zones', () => {
  for (const [x, z] of [[-0.6, 9.7], [-0.5, 9.2], [0.3, 9.7], [-0.5, 10.6], [-1.6, 9.4]]) {
    const { sim, play, listen } = hits('vingt-mille-lieues', 'quick');
    sim.set('swirl', true);
    sim.add({ x, z });
    listen();
    expect(play(0.25), `${x} ${z}`).toEqual([]);
  }
});

it('plays rising pickup notes on chains ×1 to ×5 even on own-sound parts, unless a step ends', () => {
  const heard: { effect: SoundEffect; note?: number }[] = [];
  const sim = { balls: [], flippers: [{ a: 0 }, { a: 0 }], events: [] as Partial<SimEvent>[] };
  const events: RoundEvent[] = [];
  const round = { sim, events, window: 4 } as unknown as Round;
  const own = { station: 'whistle', gong: 'bell' } as const;
  const listen = createSounds({ sound: (effect, _after, note) => heard.push({ effect, note }) }, round, () => 'target', own);
  const fire = (story: RoundEvent[], simEvents: Partial<SimEvent>[] = []) => {
    events.splice(0, Infinity, ...story);
    sim.events.splice(0, Infinity, ...simEvents);
    heard.length = 0;
    listen();
    return heard.map(({ effect, note }) => ({ effect, note: note ?? 0 }));
  };
  expect(fire([{ type: 'goal', id: 'plate', left: 1 }, { type: 'gain', id: 'plate', points: 2500, chain: 1 }])).toEqual([{ effect: 'pickup', note: 0 }]);
  expect(fire([{ type: 'gain', id: 'station', points: 4000, chain: 2 }], [{ type: 'catch', id: 'station' }])).toEqual([{ effect: 'pickup', note: 2 }]);
  expect(fire([{ type: 'gain', id: 'gong', points: 7500, chain: 3 }], [{ type: 'hit', id: 'gong' }])).toEqual([{ effect: 'pickup', note: 4 }]);
  expect(fire([{ type: 'gain', id: 'station', points: 8000, chain: 4 }], [{ type: 'catch', id: 'station' }])).toEqual([{ effect: 'pickup', note: 6 }]);
  expect(fire([{ type: 'gain', id: 'gong', points: 12500, chain: 5 }], [{ type: 'hit', id: 'gong' }])).toEqual([{ effect: 'pickup', note: 8 }]);
  // Repeating ×5 does not replay the rising note.
  expect(fire([{ type: 'gain', id: 'gong', points: 12500, chain: 5 }], [{ type: 'hit', id: 'gong' }])).toEqual([{ effect: 'bell', note: 0 }]);
  // After the window expires, the next ×2 rises again unless a step completes.
  round.window = 0;
  expect(fire([])).toEqual([]);
  round.window = 4;
  expect(fire([{ type: 'gain', id: 'station', points: 4000, chain: 2 }, { type: 'step', step: 0 }], [{ type: 'catch', id: 'station' }])).toEqual([
    { effect: 'step', note: 0 },
  ]);
  expect(fire([{ type: 'gain', id: 'gong', points: 7500, chain: 3 }], [{ type: 'hit', id: 'gong' }])).toEqual([{ effect: 'pickup', note: 4 }]);
});

it('plays the sounds of several balls, treasure, saved balls, waiting balls and collisions once each', () => {
  const heard: { effect: SoundEffect; after?: number; note?: number; force?: number }[] = [];
  const balls: { live: boolean; rail: null; hole: null; floor: number; x: number; z: number; r: number; vx: number; vz: number }[] = [];
  const sim = { balls, flippers: [{ a: 0 }, { a: 0 }], events: [] as Partial<SimEvent>[], time: 0, rested: 0 };
  const events: RoundEvent[] = [];
  const state = { sim, events, aboard: false, loose: false, window: 0 };
  const listen = createSounds(
    { sound: (effect, after, note, force) => heard.push({ effect, after, note, force }) },
    state as unknown as Round,
    () => 'target',
  );
  const fire = (story: RoundEvent[] = []) => {
    events.splice(0, Infinity, ...story);
    heard.length = 0;
    listen();
    return [...heard];
  };
  state.aboard = true;
  expect(fire().map((h) => h.effect)).toEqual(['crank']);
  expect(fire()).toEqual([]);
  state.aboard = false;
  expect(fire([{ type: 'loose', balls: 2 }])).toEqual([
    { effect: 'brass', after: 0, note: undefined, force: 1 },
    { effect: 'bell', after: 0.12, note: undefined, force: undefined },
    { effect: 'bell', after: 0.24, note: undefined, force: undefined },
  ]);
  const notes = [0, 1, 2, 3, 4, 5, 6].map(() => fire([{ type: 'treasure', id: 'plank' }])[0]);
  expect(notes.map((h) => [h.effect, h.note])).toEqual([
    ['bell', 0], ['bell', 1], ['bell', 2], ['bell', 3], ['bell', 4], ['bell', 5], ['bell', 5],
  ]);
  expect(fire([{ type: 'saved' }]).map((h) => h.effect)).toEqual(['spring']);
  balls.push(
    { live: true, rail: null, hole: null, floor: 0, x: 0, z: 10, r: 0.36, vx: 3, vz: 0 },
    { live: true, rail: null, hole: null, floor: 0, x: 0.72, z: 10, r: 0.36, vx: -3, vz: 0 },
  );
  expect(fire().map((h) => [h.effect, h.force])).toEqual([['glass', 0.35]]);
  sim.time = 0.1;
  expect(fire()).toEqual([]);
  sim.time = 0.3;
  expect(fire().map((h) => [h.effect, h.force])).toEqual([['glass', 0.35]]);
  expect(fire([{ type: 'told' }, { type: 'loose', balls: 2 }])).toEqual([
    { effect: 'step', after: undefined, note: undefined, force: undefined },
    { effect: 'bell', after: 0.12, note: undefined, force: undefined },
    { effect: 'bell', after: 0.24, note: undefined, force: undefined },
  ]);
});
