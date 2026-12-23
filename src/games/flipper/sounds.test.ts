import { expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import type { SimEvent } from './physics';
import type { Round, RoundEvent } from './rules';
import { createSounds } from './sounds';
import { game as module } from './testing/parts';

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
