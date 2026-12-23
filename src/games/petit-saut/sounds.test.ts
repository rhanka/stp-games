import { beforeEach, expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createTestContext, press } from '../../core/testing';
import module from './index';
import { progress } from './progress';
import type { World } from './rules';
import { createSounds } from './sounds';

beforeEach(() => { progress.introduced = true; });

it('gives one sound to a step, the strongest one, and none to a step where nothing happens', () => {
  const heard: SoundEffect[] = [];
  const world = { tally: { hops: 0, landings: 0, lanterns: 0, nears: 0, springs: 0 }, end: null } as unknown as World & { end: unknown };
  const listen = createSounds((effect) => heard.push(effect), world);
  const step = (change: () => void) => {
    heard.length = 0;
    change();
    listen();
    return [...heard];
  };
  expect(step(() => {})).toEqual([]);
  expect(step(() => { world.tally.hops++; })).toEqual(['hop']);
  expect(step(() => { world.tally.landings++; })).toEqual([]);
  expect(step(() => { world.tally.springs++; })).toEqual(['hop']);
  expect(step(() => { world.tally.lanterns++; world.tally.hops++; })).toEqual(['pickup']);
  expect(step(() => { world.end = { cause: 'water', elapsed: 0 }; })).toEqual(['error']);
  expect(step(() => {})).toEqual([]);
});

it('is heard at each hop of a real round, and at a closed way', () => {
  const heard: SoundEffect[] = [];
  const game = module.create(createTestContext({ meta: module.meta, sound: (effect) => heard.push(effect) }));
  press(game, 'up');
  advance(game, 0.5);
  expect(heard[0]).toBe('hop');
  for (let i = 0; i < 12; i++) press(game, 'left');
  for (let i = 0; i < 12 && !heard.includes('tap'); i++) {
    press(game, 'left');
    advance(game, 0.4);
  }
  expect(heard).toContain('tap');
  expect(game.tension!.value).toBeLessThan(0.1);
});
