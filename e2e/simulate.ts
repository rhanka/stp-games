// Plays the full-round script of a game without a browser, for the unit tests: the real game, the real script, and a clock that jumps. The test puts
// `playwright` in place of '@playwright/test', and vitest then gives it to the script.
import { vi } from 'vitest';
import type { GameInstance, GameModule } from '../src/core/contract';
import { advance, createTestContext, tap as touch } from '../src/core/testing';
import type { FullRound, PlayFullRound } from './play';
import { playUntilEnd, RoundEnded } from './touch';

type Shown = (() => string | null) & { textContent?(): Promise<string | null>; isVisible?(): Promise<boolean> };
/** What a script asks of an element, answered by the game. */
const element = (shown: () => string | null): Shown => Object.assign(shown, { textContent: async () => shown(), isVisible: async () => shown() !== null });

const stand = { seed: 1, sleep: (_milliseconds: number) => {} };
const until = async (what: string, isTrue: () => boolean) => {
  for (let waited = 0; !isTrue(); waited += 100) {
    if (waited >= 5000) throw new Error(`Never seen: ${what}`);
    stand.sleep(100);
  }
};
/** The part of Playwright that the scripts use. */
export const playwright = {
  test: { setTimeout: () => {}, info: () => ({ annotations: [{ type: 'seed', description: String(stand.seed) }] }) },
  expect: (shown: Shown, message = 'the element') => ({
    toHaveText: (text: string) => until(text, () => shown() === text),
    toContainText: (text: string) => until(text, () => shown()?.includes(text) ?? false),
    toBeVisible: () => until(message, () => shown() !== null),
  }),
};

/** Milliseconds of a touch, then of a look at the page, in a browser that is not fast. */
const TOUCH = 250;
const LOOK = 60;

interface Accidents {
  /** The round ends badly. */
  lost?: boolean;
  /** The touches, counted from 1, that the page never gives to the game. */
  drop?: (touch: number) => boolean;
}

/** Plays a script, and says how long it lasted, in seconds, and how many touches it gave. The test uses the false clock of vitest, for `Date` alone. */
export async function simulate({ meta, create }: GameModule, script: PlayFullRound, seed: number, { lost = false, drop = () => false }: Accidents = {}) {
  stand.seed = seed;
  let game: GameInstance | undefined;
  const options: Record<string, string> = Object.fromEntries((meta.options ?? []).map(({ id, default: value }) => [id, value]));
  let touches = 0;
  const start = Date.now();
  const sleep = (milliseconds: number) => {
    vi.setSystemTime(Date.now() + milliseconds);
    if (game) advance(game, milliseconds / 1000);
  };
  stand.sleep = sleep;
  const ended = () => game!.outcome.value !== null;
  const { width, height } = meta.view;
  const played = () => (Date.now() - start) / 1000;
  const round = {
    page: {
      getByRole: (_role: string, { name }: { name: string }) => element(() => (ended() && name === (lost ? 'Pas cette fois' : 'Gagné !') ? name : null)),
      locator: () => element(() => game!.outcome.value?.message ?? null),
      waitForTimeout: async (milliseconds: number) => sleep(milliseconds),
      evaluateHandle: async () => ({ evaluate: async () => played() }),
    },
    status: element(() => game!.status.value),
    choose: async (label: string) => {
      const [[id, value]] = (meta.options ?? []).flatMap((option) => option.choices.filter((choice) => choice.label === label).map((choice) => [option.id, choice.value]));
      options[id] = value;
    },
    start: async () => { game = create(createTestContext({ seed, meta, options })); },
    tap: async (x: number, y: number) => {
      sleep(TOUCH);
      if (ended()) throw new RoundEnded();
      if (!drop(++touches)) touch(game!, x * width, y * height);
      sleep(LOOK);
    },
    untilEnd: (move: Parameters<FullRound['untilEnd']>[0], times: Parameters<FullRound['untilEnd']>[1]) =>
      playUntilEnd(move, { ...times, clock: { played: async () => played(), now: Date.now }, hasEnded: async () => (sleep(LOOK), ended()), wait: async (milliseconds) => sleep(milliseconds) }),
  };
  await script(round as unknown as FullRound);
  return { seconds: played(), touches };
}
