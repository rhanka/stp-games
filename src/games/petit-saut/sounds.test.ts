import { beforeEach, expect, it, vi } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createTestContext, press, STEP } from '../../core/testing';
import { chapterAt } from './chapters';
import { progress } from './progress';
import { ensureRows, FLIGHT, GIANT, type Meadow, type World } from './rules';
import { createSounds } from './sounds';
import { module } from './testing';
import { fr } from './texts';

/** The world of the last round: a seed waits too far away for a hero that hops without looking. */
const made = vi.hoisted(() => ({ world: null as unknown }));
vi.mock('./rules', async (original) => {
  const rules = await original<typeof import('./rules')>();
  return { ...rules, createWorld: (...init: Parameters<typeof rules.createWorld>) => (made.world = rules.createWorld(...init)) };
});

beforeEach(() => { progress.introduced = true; });

it('gives one sound to a step, the strongest one, and none to a step where nothing happens', () => {
  const heard: SoundEffect[] = [];
  const world = { tally: { hops: 0, landings: 0, lanterns: 0, turns: 0, pushes: 0, blown: 0, cracks: 0, broken: 0, nears: 0, springs: 0, flights: 0, sky: 0, giants: 0, tossed: 0, flown: 0 }, giant: null, end: null } as unknown as World & { end: unknown };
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
  expect(step(() => { world.tally.cracks++; world.tally.landings++; })).toEqual(['warn']);
  expect(step(() => { world.tally.turns++; world.tally.pushes++; })).toEqual(['crank']);
  expect(step(() => { world.tally.pushes++; })).toEqual(['creak']);
  expect(step(() => { world.tally.blown++; })).toEqual(['gust']);
  expect(step(() => { world.tally.broken++; })).toEqual(['splash']);
  expect(step(() => { world.tally.lanterns++; world.tally.sky++; })).toEqual(['pickup']);
  expect(step(() => { world.tally.lanterns++; world.tally.hops++; })).toEqual(['pickup']);
  // A giant: it grows, comes down, sends toys away, stands still, and is small again.
  expect(step(() => { world.tally.giants++; world.tally.tossed += 2; world.giant = { left: 10, time: 10, leaving: false }; })).toEqual(['step']);
  expect(step(() => { world.tally.hops++; })).toEqual([]);
  expect(step(() => { world.tally.landings++; })).toEqual(['move']);
  expect(step(() => { world.tally.landings++; world.tally.tossed += 5; })).toEqual(['bump']);
  expect(step(() => { world.tally.flown++; })).toEqual([]);
  expect(step(() => { world.tally.landings++; world.giant = null; })).toEqual(['capture']);
  expect(step(() => { world.tally.landings++; })).toEqual([]);
  expect(step(() => { world.end = { cause: 'water', elapsed: 0 }; })).toEqual(['error']);
  expect(step(() => {})).toEqual([]);
  world.end = null;
  expect(step(() => {})).toEqual([]);
  expect(step(() => { world.end = { cause: 'goal', elapsed: 0 }; })).toEqual(['bell']);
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

it('tells the time of a giant without tiring the ear, and the music rises for that time only', () => {
  for (let seed = 1; seed <= 4; seed++) {
    let heard: SoundEffect[] = [];
    const game = module.create(createTestContext({ seed, meta: module.meta, sound: (effect) => heard.push(effect) }));
    const world = made.world as World;
    ensureRows(world, 130);
    const at = world.rows.findIndex((row) => row.kind === 'meadow' && row.gift?.kind === 'seed');
    const row = world.rows[at] as Meadow;
    const { column } = row.gift!;
    world.rows[at] = { ...row, ice: false, blocks: row.blocks.map(() => 0), spring: -1, lantern: -1 };
    Object.assign(world.hog, { row: at, x: column === 0 ? 1 : column - 1 });
    world.best = at;
    for (const each of world.rows) if (each.kind !== 'meadow' && each.trap) Object.assign(each.trap, { strikes: false }); // no danger moves the music
    advance(game, STEP);
    heard = [];
    press(game, column === 0 ? 'left' : 'right');
    advance(game, 0.3);
    expect(heard).toEqual(['hop', 'step']);
    expect(game.tension!.value).toBeCloseTo(Math.min(1, game.score.value! / 80 + 0.35)); // no series, no breath: the giant only
    heard = [];
    let time = 0;
    for (; !heard.includes('capture'); time += STEP) {
      press(game, 'up');
      advance(game, STEP);
      expect(time).toBeLessThan(12);
    }
    // One sound for each landing at most, and no word of a hop.
    expect(heard.length).toBeLessThanOrEqual(time / GIANT.hop + 1);
    expect(heard).toContain('bump');
    expect(['step', 'hop', 'error', 'tap'].filter((effect) => heard.includes(effect as SoundEffect))).toEqual([]);
    // Back to what the rows give, less the breath of a quiet chapter.
    const now = chapterAt(world.outline, world.hog.row);
    const breath = now > 0 && world.outline.chapters[now].idea === 'calm' && !world.end ? 0.2 : 0;
    expect(game.tension!.value).toBeCloseTo(Math.min(1, game.score.value! / 80 - breath));
  }
});

it('leaves the end of the minute of a giant to the music', () => {
  const heard: SoundEffect[] = [];
  const game = module.create(createTestContext({ seed: 3, meta: module.meta, options: { jeu: 'geant' }, sound: (effect) => heard.push(effect) }));
  expect(game.tension!.value).toBeGreaterThan(0.3);
  for (let i = 0; !game.outcome.value; i++) {
    press(game, i % 6 === 3 ? 'left' : i % 6 === 5 ? 'right' : 'up');
    advance(game, 0.3);
  }
  expect(game.status.value).toBe(fr.timeUp);
  expect(heard).toContain('bump');
  expect(heard.length).toBeLessThanOrEqual(GIANT.round / GIANT.hop + 1);
  expect(['error', 'hop', 'step', 'capture'].filter((effect) => heard.includes(effect as SoundEffect))).toEqual([]);
  expect(game.tension!.value).toBe(1);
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
