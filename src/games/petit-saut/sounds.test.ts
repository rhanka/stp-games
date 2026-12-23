import { beforeEach, expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createTestContext, press, STEP } from '../../core/testing';
import module from './index';
import { progress } from './progress';
import { FLIGHT, type World } from './rules';
import { createSounds } from './sounds';
import { fr } from './texts';

beforeEach(() => { progress.introduced = true; });

it('gives one sound to a step, the strongest one, and none to a step where nothing happens', () => {
  const heard: SoundEffect[] = [];
  const world = { tally: { hops: 0, landings: 0, lanterns: 0, nears: 0, springs: 0, flights: 0, sky: 0 }, end: null } as unknown as World & { end: unknown };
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
  expect(step(() => { world.tally.flights++; })).toEqual(['hop']);
  expect(step(() => { world.tally.lanterns++; world.tally.sky++; })).toEqual(['pickup']);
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

it('is heard when a kite takes the hero and at each lantern of its way, at the very step and without any picture, and lands in silence', () => {
  const { meta, create } = module;
  let flown = false;
  for (let seed = 1; seed < 400 && !flown; seed++) {
    const heard: SoundEffect[] = [];
    const game = create(createTestContext({ seed, meta, options: { vue: '3d' }, sound: (effect) => heard.push(effect) }));
    for (let i = 0; i < 90 && !game.outcome.value && !flown; i++) {
      press(game, /fermé/.test(game.status.value) ? (i % 16 < 8 ? 'right' : 'left') : 'up');
      for (let step = 0; step < 18 && !flown; step++) {
        heard.length = 0;
        advance(game, STEP);
        flown = game.status.value === fr.flying;
      }
    }
    if (!flown) continue;
    expect(heard, 'the take-off').toEqual(['hop']);
    heard.length = 0;
    const tension = game.tension!.value;
    // From side to side, one second each: it crosses the line of lanterns.
    for (let step = 0; [fr.flying, fr.landing].includes(game.status.value); step++, advance(game, STEP)) {
      expect(game.tension!.value).toBe(tension); // the music goes on as it was
      press(game, step % 120 < 60 ? 'left' : 'right');
    }
    expect(game.outcome.value).toBeNull();
    expect(heard.length).toBeGreaterThan(0);
    expect(heard.length).toBeLessThanOrEqual(FLIGHT.lanterns + 1); // and perhaps the one of the meadow
    expect(new Set(heard)).toEqual(new Set(['pickup']));
  }
  expect(flown).toBe(true);
});
