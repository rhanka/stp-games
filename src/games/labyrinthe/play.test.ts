import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedOf } from '../../../e2e/seed';
import { playWithout, type Broken, type Played, type Rhythm } from './fakeBrowser';
import play, { byKeyboard } from './play.e2e';

/** What the script reads of its test: the seed. Its limits belong to Playwright. */
const stand = vi.hoisted(() => ({ seed: 0 }));
vi.mock('@playwright/test', () => ({
  test: { setTimeout: () => {}, info: () => ({ annotations: [{ type: 'seed', description: String(stand.seed) }] }) },
}));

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
      if (wrong.won && world.phase === 'playing' && world.playTime > 5) Object.assign(world, { lightsLeft: 0, phase: 'over', phaseTime: 0, result: 'won' });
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
  /** The same for one that had no end after 100 s, on 2026-12-23. */
  late: { query: 84, picture: 260, touch: 330, frame: 55 },
  /** The same for one that had no end after 60 s, on 2026-12-24: a touch was then four commands, 680 ms. */
  crowded: { query: 150, picture: 400, touch: 260, frame: 59 },
  /** The 3D view on such a machine: nine frames a second. */
  solid: { query: 110, picture: 600, touch: 400, frame: 107 },
} satisfies Record<string, Rhythm>;
/** The seed of the round in the browser. */
const SEED = seedOf('full round › labyrinthe');
/** Seconds of the whole script, opening included. */
const MOST = 40;
/** Rounds at each rhythm: 120 in all. */
const ROUNDS = 15;

const round = (init: Partial<Played> = {}, script = play) => {
  const played = { rhythm: RHYTHMS.runner, seed: SEED, ...init };
  stand.seed = played.seed;
  return playWithout(script, played, (ms) => vi.setSystemTime(ms));
};

describe('the browser script, against the real rules and without a browser', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(wrong, { lights: false, moths: 0, won: false });
  });

  // Both views, with and without motion, a finger or the keys, and rounds that come after others on the same page.
  it.each(Object.keys(RHYTHMS) as (keyof typeof RHYTHMS)[])(`wins ${ROUNDS} rounds at the rhythm "%s", each in less than ${MOST} s`, async (rhythm) => {
    for (let i = 0; i < ROUNDS; i++) {
      const seed = SEED + i * 7919;
      const { error, result, seconds } = await round({ rhythm: RHYTHMS[rhythm], seed, earlier: i % 4, view: i % 2 ? '3d' : '2d', reducedMotion: i % 5 < 2 }, i % 3 === 2 ? byKeyboard : play);
      expect({ seed, error, result }).toEqual({ seed, error: '', result: 'won' });
      expect(seconds, `seed ${seed}`).toBeLessThan(MOST);
    }
  }, 60_000);

  it('wins on a tablet held flat, where the garden and the arrows have another place', async () => {
    for (let i = 0; i < 8; i++) {
      const { error, result } = await round({ seed: SEED + i * 7919, flat: true, view: i % 2 ? '3d' : '2d' }, i % 3 === 2 ? byKeyboard : play);
      expect({ i, error, result }).toEqual({ i, error: '', result: 'won' });
    }
    for (const view of ['2d', '3d'] as const) {
      for (const broken of ['garden', 'unlit', 'lit'] as const) expect((await round({ broken, view, flat: true })).error, `${view} ${broken}`).toMatch(/garden on screen|lights are/);
    }
  }, 60_000);

  it('wins although one touch in four is lost', async () => {
    expect(await round({ rhythm: RHYTHMS.workstation, broken: 'touches' })).toMatchObject({ error: '', result: 'won' });
  }, 60_000);

  it('leaves the judgement to the end panel when the round is won between a look and its touch', async () => {
    wrong.won = true;
    expect(await round({ broken: 'late' })).toMatchObject({ error: '', result: 'won', touches: 5 });
  }, 60_000);

  it('fails when a single touch falls on a button over the arrows, at any time of the round', async () => {
    const { touches, error } = await round();
    expect({ error, enough: touches > 10 }).toEqual({ error: '', enough: true });
    for (const beside of [2, Math.round(touches / 2), touches]) {
      const played = await round({ broken: 'beside', beside });
      expect(played.touches, `touch ${beside}`).toBeGreaterThanOrEqual(beside);
      expect(played.error, `touch ${beside}`).toMatch(/^No end after 60 s|^The round was lost|^A touch fell on button “Tourner”, not on the canvas/);
    }
    // Even when the round is won all the same.
    wrong.won = true;
    const { touches: last } = await round();
    expect(await round({ broken: 'beside', beside: last })).toMatchObject({ result: 'won', error: 'A touch fell on button “Tourner”, not on the canvas' });
  }, 60_000);

  it.each<[Broken, RegExp]>([
    ['turns', /^The page shows a score of \d+, and the rules give \d+/],
    ['stuck', /^The page received the arrow “\w+”, and the one pressed was/],
    ['score', /^The page shows a score of \d+, and the rules give \d+/],
    ['panel', /^The end panel of a round won with \d+ points says/],
    ['garden', /^The garden on screen is none of those that the rules deal/],
    ['unlit', /^\d+ lights are not drawn/],
    ['lit', /^\d+ lights are still drawn after they were gathered/],
    ['ends', /^No end after 60 s of play, with 0 lights left/],
  ])('fails when something is wrong in the page: %s', async (broken, message) => {
    for (const view of ['2d', '3d'] as const) {
      const { error, seconds } = await round({ broken, view });
      expect(error).toMatch(message);
      expect(seconds).toBeLessThan(65);
    }
  }, 60_000);

  it('fails when the lights cannot be gathered', async () => {
    wrong.lights = true;
    const { error, seconds } = await round();
    expect(error).toMatch(/^No end after 60 s of play, with 34 lights left|^The round was lost|^The page shows a score/);
    expect(seconds).toBeLessThan(65);
  }, 60_000);

  it('refuses a lost round, however long it was played', async () => {
    for (const lights of [5, 30, 60]) {
      wrong.moths = lights;
      const { error, result } = await round({ rhythm: RHYTHMS.shared });
      expect(result).toBe('lost');
      expect(error).toMatch(/^The round was lost: “Tu as ramassé \d+ lucioles/);
    }
  }, 60_000);
});
