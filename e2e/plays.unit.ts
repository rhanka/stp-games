// The full-round scripts of the educational games and of the witness, played without a browser: the real game, the real script, and a clock that
// jumps. It shows that they end in the time they say, and that a round that ends badly fails them.
import { existsSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameInstance, GameModule } from '../src/core/contract';
import { advance, createTestContext, tap as touch } from '../src/core/testing';
import { withParts } from '../src/core/parts';
import { ids, LONG_ROUNDS, scriptOf } from './catalogue';
import { COST } from './cost';
import type { FullRound, PlayFullRound } from './play';
import { WITNESS } from './selection';
import { playUntilEnd, RoundEnded } from './touch';

type Shown = (() => string | null) & { textContent?(): Promise<string | null>; isVisible?(): Promise<boolean> };
/** What a script asks of an element, answered by the game. */
const element = (shown: () => string | null): Shown => Object.assign(shown, { textContent: async () => shown(), isVisible: async () => shown() !== null });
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
    test: { setTimeout: () => {}, info: () => ({ annotations: [{ type: 'seed', description: String(stand.seed) }] }) },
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
async function play({ meta, create }: GameModule, script: PlayFullRound, seed: number, lost = false) {
  stand.seed = seed;
  let game!: GameInstance;
  const start = Date.now();
  const sleep = (milliseconds: number) => {
    vi.setSystemTime(Date.now() + milliseconds);
    advance(game, milliseconds / 1000);
  };
  stand.sleep = sleep;
  const ended = () => game.outcome.value !== null;
  const { width, height } = meta.view;
  const played = () => (Date.now() - start) / 1000;
  const round = {
    page: {
      getByRole: (_role: string, { name }: { name: string }) => element(() => (ended() && name === (lost ? 'Pas cette fois' : 'Gagné !') ? name : null)),
      locator: () => element(() => game.outcome.value?.message ?? null),
      waitForTimeout: async (milliseconds: number) => sleep(milliseconds),
      evaluateHandle: async () => ({ evaluate: async () => played() }),
    },
    status: element(() => game.status.value),
    start: async () => { game = create(createTestContext({ seed, meta, options: Object.fromEntries((meta.options ?? []).map(({ id, default: value }) => [id, value])) })); },
    tap: async (x: number, y: number) => {
      sleep(TOUCH);
      if (ended()) throw new RoundEnded();
      touch(game, x * width, y * height);
      sleep(LOOK);
    },
    untilEnd: (move: Parameters<FullRound['untilEnd']>[0], times: Parameters<FullRound['untilEnd']>[1]) =>
      playUntilEnd(move, { ...times, clock: { played: async () => played(), now: Date.now }, hasEnded: async () => (sleep(LOOK), ended()), wait: async (milliseconds) => sleep(milliseconds) }),
  };
  await script(round as unknown as FullRound);
  return played();
}

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => void vi.useRealTimers());

/** The scripts of the educational games and of the witness, whose round every pull request plays: they know the round from its seed, and never wait for anything that moves by itself. */
const known: [id: string, game: GameModule, script: PlayFullRound][] = [];
for (const id of ids.filter((one) => existsSync(scriptOf(one)))) {
  const { default: alone } = (await import(`../src/games/${id}/index.ts`)) as { default: GameModule };
  // With its first part, as the page gives it.
  const part = alone.meta.parts?.first && ((await import(`../src/games/${id}/parts/${alone.meta.parts.first}.ts`)) as { default: unknown }).default;
  const game = withParts(alone, () => part);
  if (game.meta.educational || id === WITNESS) known.push([id, game, ((await import(`../src/games/${id}/play.e2e.ts`)) as { default: PlayFullRound }).default]);
}

test.each(known)('the script of %s', async (id, game, script) => {
  let longest = 0;
  for (let seed = 1; seed <= 25; seed++) {
    longest = Math.max(longest, await play(game, script, seed));
    // Its result counts: a round that ends badly fails the script.
    await expect(play(game, script, seed, true)).rejects.toThrow('Never seen');
  }
  console.log(`${id}: the script lasts ${longest.toFixed(0)} s at most`);
  expect(LONG_ROUNDS[id] ?? COST.check.script).toBeGreaterThan(longest + 5);
});
