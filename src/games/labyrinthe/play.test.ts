import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedOf } from '../../../e2e/seed';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { playWithout, type Broken, type Rhythm } from './fakeBrowser';
import play, { PLAYED } from './play.e2e';
import { createWorld, DIRS, queueDirection, stepWorld } from './rules';

// Its limits belong to a test of Playwright.
vi.mock('@playwright/test', () => ({ test: { setTimeout: () => {} } }));

/** What is wrong in the rules themselves during a test. */
const wrong = vi.hoisted(() => ({ lights: false, moths: 0, won: false }));

vi.mock('./rules', async (original) => {
  const rules = await original<typeof import('./rules')>();
  return {
    ...rules,
    stepWorld: (world: import('./rules').World, dt: number) => {
      const { lights, lightsLeft } = world;
      const before = [...lights];
      rules.stepWorld(world, dt);
      if (wrong.lights) Object.assign(world, { lights: before, lightsLeft });
      if (wrong.won && world.phase === 'playing' && world.time > 5) Object.assign(world, { lightsLeft: 0, phase: 'over', phaseTime: 0, result: 'won' });
      // Nobody can escape these moths, once this number of lights is gathered.
      if (wrong.moths && world.phase === 'playing' && world.totalCollected >= wrong.moths) Object.assign(world, { lives: 0, phase: 'caught', phaseTime: 0, caughtBy: 'keeper' });
    },
  };
});

/** Milliseconds of a command, from a browser that costs nothing to a machine that several builds share. */
const RHYTHMS = {
  instant: { query: 0, picture: 0, touch: 0, frame: 1000 / 60 },
  workstation: { query: 4, picture: 60, touch: 15, frame: 1000 / 60 },
  runner: { query: 15, picture: 250, touch: 40, frame: 33 },
  busy: { query: 30, picture: 450, touch: 80, frame: 60 },
  /** Measured in the trace of a round that a CI runner lost, on 2026-12-22. */
  shared: { query: 115, picture: 600, touch: 300, frame: 33 },
} satisfies Record<string, Rhythm>;
/** The seed of the round in the browser. */
const SEED = seedOf('full round › labyrinthe');

const round = (rhythm: Rhythm, seed = SEED, broken?: Broken) => playWithout(play, rhythm, seed, (ms) => vi.setSystemTime(ms), broken);

describe('the browser script, against the real rules and without a browser', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(wrong, { lights: false, moths: 0, won: false });
  });

  it.each([
    ['instant', SEED, 50], ['workstation', SEED, 50], ['runner', SEED, 50], ['runner', 15838, 55], ['runner', 39595, 55], ['busy', SEED, 70], ['shared', SEED, 95], ['shared', 15838, 95],
  ] as const)('wins at the %s rhythm with the seed %i in less than %i s', async (rhythm, seed, most) => {
    const { error, result, seconds } = await round(RHYTHMS[rhythm], seed);
    expect(error).toBe('');
    expect(result).toBe('won');
    expect(seconds).toBeLessThan(most);
  }, 60_000);

  it('wins although one touch in four is lost', async () => {
    expect(await round(RHYTHMS.workstation, SEED, 'touches')).toMatchObject({ error: '', result: 'won' });
  }, 60_000);

  it('leaves the judgement to the end panel when the round is won between a look and its touch', async () => {
    wrong.won = true;
    expect(await round(RHYTHMS.runner, SEED, 'late')).toMatchObject({ error: '', result: 'won', touches: 5 });
  }, 60_000);

  it('fails when the turns are dead after the first one', async () => {
    const { error, seconds } = await round(RHYTHMS.runner, SEED, 'turns');
    expect(error).toMatch(/^No end after|fewer than 17/);
    expect(seconds).toBeLessThan(102);
  }, 60_000);

  it('fails when the lights cannot be gathered', async () => {
    wrong.lights = true;
    const { error, seconds } = await round(RHYTHMS.runner);
    expect(error).toMatch(/^No end after|fewer than 17|where the pictures showed/);
    expect(seconds).toBeLessThan(102);
  }, 60_000);

  it('fails when the end is never shown', async () => {
    const { error, seconds } = await round(RHYTHMS.runner, SEED, 'ends');
    expect(error).toMatch(/^No end after .* 0 lights left/);
    expect(seconds).toBeLessThan(102);
  }, 60_000);

  it('accepts a loss that was really played', async () => {
    wrong.moths = PLAYED + 3;
    expect(await round(RHYTHMS.shared)).toMatchObject({ error: '', result: 'lost' });
  }, 60_000);

  it('refuses a loss with too few lights, also when the last touch comes too late', async () => {
    wrong.moths = 5;
    for (const broken of [undefined, 'late'] as const) {
      const { error, result } = await round(RHYTHMS.runner, SEED, broken);
      expect(result).toBe('lost');
      expect(error).toMatch(/^The round was lost with \d+ lights, fewer than 17/);
    }
  }, 60_000);

  it('refuses a loss whose end panel tells another score', async () => {
    wrong.moths = PLAYED + 3;
    expect((await round(RHYTHMS.runner, SEED, 'score')).error).toMatch(/scores do not agree/);
  }, 60_000);

  it.each(['turns', 'stuck'] as const)('refuses every round with dead controls: %s', async (broken) => {
    // In the second one, the firefly is caught three times: the floor refuses it.
    const results = [await round(RHYTHMS.runner, 977, broken), await round(RHYTHMS.runner, 5862, broken)];
    for (const { error } of results) expect(error).toMatch(/^No end after|fewer than 17/);
    expect(results[1].result).toBe('lost');
  }, 120_000);

  it('dead controls take far fewer lights than a played loss needs', () => {
    const most = Math.max(...[null, ...DIRS].flatMap((way) => Array.from({ length: 200 }, (_, i) => {
      const world = createWorld(createRandom(i + 1), 'facile');
      queueDirection(world, world.player.heading);
      for (let step = 0; world.phase !== 'over' && step < 200 / STEP; step++) {
        if (way && step % 60 === 0) queueDirection(world, way);
        stepWorld(world, STEP);
      }
      return world.totalCollected;
    })));
    expect(most).toBeGreaterThan(0);
    expect(most * 2).toBeLessThan(PLAYED);
  }, 60_000);
});
