// The full-round scripts of the three educational games, played without a browser: the real game, the real script, and a clock that
// jumps. It shows that they end in time, and what they do when the round ends between their look and their touch.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameInstance, GameModule } from '../src/core/contract';
import { advance, createTestContext, tap as touch } from '../src/core/testing';
import bond from '../src/games/bond-par-bond/index';
import bondPlay from '../src/games/bond-par-bond/play.e2e';
import dix from '../src/games/dix-par-boite/index';
import dixPlay from '../src/games/dix-par-boite/play.e2e';
import ecris from '../src/games/ecris-et-hop/index';
import ecrisPlay from '../src/games/ecris-et-hop/play.e2e';
import { FILM, LONG_ROUNDS } from './cost';
import type { FullRound, PlayFullRound } from './play';
import { playUntilEnd, RoundEnded } from './touch';

type Shown = () => string | null;
/** The part of Playwright that the scripts use. */
const stand = vi.hoisted(() => ({ seed: 1, sleep: (_milliseconds: number) => {} }));
vi.mock('@playwright/test', () => {
  const until = async (what: string, isTrue: () => boolean) => {
    for (let waited = 0; !isTrue(); waited += 100) {
      if (waited >= 5000) throw new Error(`Never seen: ${what}`);
      stand.sleep(100);
    }
  };
  return {
    test: { info: () => ({ annotations: [{ type: 'seed', description: String(stand.seed) }] }) },
    expect: (shown: Shown) => ({
      toHaveText: (text: string) => until(text, () => shown() === text),
      toContainText: (text: string) => until(text, () => shown()?.includes(text) ?? false),
      toBeVisible: () => until('the element', () => shown() !== null),
    }),
  };
});

/** Milliseconds of a touch, then of a look at the page, in a browser that is not fast. */
const TOUCH = 250;
const LOOK = 60;

/** Plays a script. `early`: the round ends just before this touch is given. `lost`: it ends badly. */
async function play({ meta, create }: GameModule, script: PlayFullRound, seed: number, early = Infinity, lost = false) {
  stand.seed = seed;
  let game!: GameInstance;
  let touches = 0;
  const start = Date.now();
  const sleep = (milliseconds: number) => {
    vi.setSystemTime(Date.now() + milliseconds);
    advance(game, milliseconds / 1000);
  };
  stand.sleep = sleep;
  const ended = () => game.outcome.value !== null;
  const { width, height } = meta.view;
  const round = {
    page: {
      getByRole: (_role: string, { name }: { name: string }): Shown => () => (ended() && name === (lost ? 'Perdu' : 'Gagné') ? name : null),
      locator: (): Shown => () => game.outcome.value?.message ?? null,
    },
    status: (() => game.status.value) satisfies Shown,
    start: async () => { game = create(createTestContext({ seed, meta, options: Object.fromEntries((meta.options ?? []).map(({ id, default: value }) => [id, value])) })); },
    tap: async (x: number, y: number) => {
      sleep(TOUCH);
      if (++touches === early) {
        touch(game, x * width, y * height);
        for (let i = 0; !ended() && i < 100; i++) sleep(100);
      }
      if (ended()) throw new RoundEnded();
      touch(game, x * width, y * height);
      sleep(LOOK);
    },
    untilEnd: (move: Parameters<FullRound['untilEnd']>[0], times: Parameters<FullRound['untilEnd']>[1]) =>
      playUntilEnd(move, { ...times, hasEnded: async () => (sleep(LOOK), ended()), wait: async (milliseconds) => sleep(milliseconds) }),
  };
  await script(round as unknown as FullRound);
  return { touches, seconds: (Date.now() - start) / 1000 };
}

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

test.each([['bond-par-bond', bond, bondPlay], ['dix-par-boite', dix, dixPlay], ['ecris-et-hop', ecris, ecrisPlay]] as const)('the script of %s', async (id, game, script) => {
  let longest = 0;
  for (let seed = 1; seed <= 25; seed++) {
    const { touches, seconds } = await play(game, script, seed);
    longest = Math.max(longest, seconds);
    // The end comes before the last touch of the script: the round is over all the same, and it is its result that counts.
    expect((await play(game, script, seed, touches)).touches).toBe(touches);
    await expect(play(game, script, seed, touches, true)).rejects.toThrow('Never seen');
  }
  console.log(`${id}: the script lasts ${longest.toFixed(0)} s at most`);
  // The film leaves some seconds to choose the options and to start.
  expect(longest).toBeLessThan(FILM.scriptMs / 1000 - 5);
  expect(LONG_ROUNDS[id]).toBeGreaterThan(longest + 5);
});
