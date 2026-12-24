import { expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import { compile, type SimEvent } from './physics';
import { createRound, type Round, type RoundEvent } from './rules';
import { createSounds } from './sounds';
import { game as module, PARTS } from './testing/parts';

function setup() {
  const heard: SoundEffect[] = [];
  const sim = { flippers: [{ a: 0 }, { a: 0 }], events: [] as Partial<SimEvent>[] };
  const events: RoundEvent[] = [];
  const kinds: Record<string, 'bumper' | 'target' | 'wall'> = { drum: 'bumper', plate: 'target', edge: 'wall' };
  const listen = createSounds((effect) => heard.push(effect), { sim, events } as unknown as Round, (id) => kinds[id]);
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
  expect(update([], ['drum', 'plate', 'edge'])).toEqual(['bump']);
  expect(update([], ['plate'])).toEqual(['tap']);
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
  const listen = createSounds((effect) => heard.push(effect), round, (id) => world.byId[id]?.kind, sounds);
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
  const tell = createSounds((effect) => heard.push(effect), { sim: { flippers: sim.flippers, events: hits }, events } as unknown as Round, (id) => world.byId[id]?.kind, sounds);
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
  const listen = createSounds((effect) => heard.push(effect), round, (id) => world.byId[id]?.kind, sounds);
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
  const listen = createSounds((effect) => heard.push(effect), round, (id) => world.byId[id]?.kind, sounds);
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
  expect([...heard]).toEqual(expect.arrayContaining(['flip', 'bump', 'pickup']));
});
