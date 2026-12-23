import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { seedOf } from '../../../e2e/seed';
import { playWithout, type Broken, type Rhythm } from './fakeBrowser';
import play from './play.e2e';

/** What is wrong in the rules themselves during a test. */
const wrong = vi.hoisted(() => ({ lights: false, moths: false, won: false }));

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
      // Nobody can escape these moths.
      if (wrong.moths && world.phase === 'playing' && world.time > 5) Object.assign(world, { lives: 0, phase: 'caught', phaseTime: 0, caughtBy: 'keeper' });
    },
  };
});

/** Milliseconds of a command, from a browser that costs nothing to a machine that several builds share. */
const RHYTHMS = {
  instant: { query: 0, picture: 0, touch: 0, frame: 1000 / 60 },
  workstation: { query: 4, picture: 60, touch: 15, frame: 1000 / 60 },
  runner: { query: 15, picture: 250, touch: 40, frame: 33 },
  busy: { query: 30, picture: 450, touch: 80, frame: 60 },
} satisfies Record<string, Rhythm>;
/** The seed of the round in the browser. */
const SEED = seedOf('full round › labyrinthe');

const round = (rhythm: Rhythm, seed = SEED, broken?: Broken) => playWithout(play, rhythm, seed, (ms) => vi.setSystemTime(ms), broken);

describe('the browser script, against the real rules and without a browser', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
  afterEach(() => {
    vi.useRealTimers();
    Object.assign(wrong, { lights: false, moths: false, won: false });
  });

  it.each([
    ['instant', SEED, 50], ['workstation', SEED, 50], ['runner', SEED, 50], ['runner', 15838, 55], ['runner', 39595, 55], ['busy', SEED, 60],
  ] as const)('wins at the %s rhythm with the seed %i in less than %i s', async (rhythm, seed, most) => {
    const { error, result, seconds } = await round(RHYTHMS[rhythm], seed);
    expect(error).toBe('');
    expect(result).toBe('won');
    expect(seconds).toBeLessThan(most);
  }, 60_000);

  it('wins although one touch in four is lost', async () => {
    expect(await round(RHYTHMS.workstation, SEED, 'touches')).toMatchObject({ error: '', result: 'won' });
  }, 60_000);

  it.each(['won', 'lost'] as const)('leaves the judgement to the end panel when the round is %s between a look and its touch', async (end) => {
    wrong[end === 'won' ? 'won' : 'moths'] = true;
    const { error, result, touches } = await round(RHYTHMS.runner, SEED, 'late');
    expect({ result, touches }).toEqual({ result: end, touches: 5 });
    if (end === 'won') expect(error).toBe('');
    else expect(error).toMatch(/not won$/);
  }, 60_000);

  it('fails when the turns are dead after the first one', async () => {
    const { error, seconds } = await round(RHYTHMS.runner, SEED, 'turns');
    expect(error).toMatch(/^No end after|not won$/);
    expect(seconds).toBeLessThan(72);
  }, 60_000);

  it('fails when the lights cannot be gathered', async () => {
    wrong.lights = true;
    const { error, seconds } = await round(RHYTHMS.runner);
    expect(error).toMatch(/^No end after|not won$/);
    expect(seconds).toBeLessThan(72);
  }, 60_000);

  it('fails when the end is never shown', async () => {
    const { error, seconds } = await round(RHYTHMS.runner, SEED, 'ends');
    expect(error).toMatch(/^No end after .* 0 lights left/);
    expect(seconds).toBeLessThan(72);
  }, 60_000);

  it('does not take a loss for a win', async () => {
    wrong.moths = true;
    const { error, result } = await round(RHYTHMS.runner);
    expect(result).toBe('lost');
    expect(error).toMatch(/not won$/);
  }, 60_000);
});
