// Plays the full-round script of a game without a browser, for the unit tests: the real game, the real script, and a clock that jumps. The test puts
// `playwright` in place of '@playwright/test', and vitest then gives it to the script.
import { vi } from 'vitest';
import type { GameInstance, GameModule } from '../src/core/contract';
import { advance, createTestContext, STEP, tap as touch } from '../src/core/testing';
import { fr } from '../src/shell/roundTexts';
import { isLevelLadder, nextRung } from '../src/shell/rungs';
import { frameClock } from './frameClock';
import { uprightFor, VIEW_ROW } from '../src/shell/placeBoard';
import type { Happening } from './pace';
import type { Direction, FullRound, PlayFullRound } from './play';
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
    toHaveText: (text: string | RegExp) => until(String(text), () => typeof text === 'string' ? shown() === text : text.test(shown() ?? '')),
    toContainText: (text: string) => until(text, () => shown()?.includes(text) ?? false),
    toBeVisible: () => until(message, () => shown() !== null),
  }),
};

/** Milliseconds of a touch, unless a test says more, then of a look at the page, in a browser that is not fast. */
const TOUCH = 250;
const LOOK = 60;

interface Accidents {
  /** The round ends badly. */
  lost?: boolean;
  /** The touches, counted from 1, that the page never gives to the game. */
  drop?: (touch: number) => boolean;
  /** Milliseconds of the clock that each touch takes: the game goes on meanwhile. */
  busy?: number;
  /** For a game with `parts`: what its file gives. */
  part?: unknown;
}

/** Plays a script, and says how long it lasted, in seconds, and how many touches it gave. The test uses the false clock of vitest, for `Date` alone. */
export async function simulate({ meta, create }: GameModule, script: PlayFullRound, seed: number, { lost = false, drop = () => false, busy = TOUCH, part }: Accidents = {}) {
  stand.seed = seed;
  let game: GameInstance | undefined;
  const options: Record<string, string> = Object.fromEntries((meta.options ?? []).map(({ id, default: value }) => [id, value]));
  let touches = 0;
  let held = false;
  const start = Date.now();
  const pass = (milliseconds: number) => {
    const from = played();
    vi.setSystemTime(Date.now() + milliseconds);
    if (!game) return;
    for (let step = 1; step <= Math.round(milliseconds / 1000 / STEP); step++) {
      advance(game, STEP);
      look(from + step * STEP);
    }
  };
  // Scripted frames advance the game explicitly while the clock is held.
  const sleep = (milliseconds: number) => { if (!held) pass(milliseconds); };
  const holdFrames = (): ReturnType<typeof frameClock> => {
    held = true;
    return { advance: pass, restore: () => { held = false; } };
  };
  /** What the page would note: see roundClock. */
  const happened: Happening[] = [];
  let status: string | null = null;
  const look = (at: number) => {
    const text = game!.status.value.replace(/\s+/g, ' ').trim();
    if (text !== status) happened.push({ at, what: 'status', text: status = text });
    if (ended() && happened.at(-1)?.what !== 'end') happened.push({ at, what: 'end', text: '' });
  };
  stand.sleep = sleep;
  const ended = () => game!.outcome.value !== null;
  const { width, height } = meta.view;
  // A game that takes the upright stage is told its shape on the phone of the checks (360 x 640), as the page tells it:
  // a tap is in the box of the game, so it falls in that shape, not in `meta.view`. The buttons of the page go with it:
  // when the game has a view, their row at the foot (VIEW_ROW high) is taken off the box, as in GameCanvas.
  let upright: ReturnType<typeof uprightFor>;
  const tellUpright = () => {
    upright = uprightFor({ width: 336, height: 556 }, meta, game?.view ? { width: 300, height: VIEW_ROW } : null, true);
    return upright;
  };
  tellUpright();
  const logical = ([x, y]: readonly [number, number]) => upright
    ? [x * upright.shape.width, y * upright.shape.height] as const
    : [x * width, y * height] as const;
  const played = () => (Date.now() - start) / 1000;
  const giveGesture = () => {
    sleep(busy);
    if (ended()) throw new RoundEnded();
    happened.push({ at: played(), what: 'touch', text: '' });
    return !drop(++touches);
  };
  const round = {
    page: {
      getByRole: (role: string, { name }: { name: string }) => element(() => {
        const outcome = game!.outcome.value;
        if (!outcome) return null;
        if (role === 'heading') return name === fr[lost ? 'lost' : outcome.result] ? name : null;
        const chapter = game!.chapter?.value;
        if (lost || outcome.result !== 'won' || !chapter || !isLevelLadder(meta, options)) return null;
        if (role === 'region' && name === fr.rungWon(chapter.count)) return name;
        return role === 'button' && name === fr.nextLevel && nextRung(meta, options) ? name : null;
      }),
      locator: (selector: string) => {
        const chapter = game!.chapter?.value;
        if (selector === '.g-capsule-name') return element(() => (chapter ? `${chapter.name} ${chapter.count}` : meta.title));
        if (selector.startsWith('.stage-controls')) return { count: async () => (options.vue === '3d' ? 1 : 0) };
        return element(() => game!.outcome.value?.message ?? null);
      },
      getByText: (text: string, { exact = false } = {}) => ({ first: () => element(() => {
        const message = game!.outcome.value?.message;
        return (exact ? message === text : message?.includes(text)) ? text : null;
      }) }),
      waitForTimeout: async (milliseconds: number) => sleep(milliseconds),
      evaluateHandle: async (make: unknown) => {
        const clock = make === frameClock ? holdFrames() : undefined;
        return {
          evaluate: async (read: (value: ReturnType<typeof frameClock> | { seconds: number; happened: Happening[] }, arg: unknown) => unknown, arg?: unknown) =>
            read(clock ?? { seconds: played(), happened }, arg),
          dispose: async () => {},
        };
      },
    },
    status: element(() => game!.status.value),
    choose: async (label: string) => {
      const [[id, value]] = (meta.options ?? []).flatMap((option) => option.choices.filter((choice) => choice.label === label).map((choice) => [option.id, choice.value]));
      options[id] = value;
    },
    start: async () => {
      game = create({ ...createTestContext({ seed, meta, options }), part });
      if (tellUpright()) game.fit?.(upright!.shape);
      look(played());
    },
    tap: async (x: number, y: number) => {
      if (giveGesture()) touch(game!, ...logical([x, y]));
      look(played());
      sleep(LOOK);
    },
    hold: async (x: number, y: number, whileHeld: () => Promise<void>) => {
      const given = giveGesture();
      const [lx, ly] = logical([x, y]);
      const pointer = { type: 'pointer', x: lx, y: ly } as const;
      if (given) game!.input({ ...pointer, phase: 'down' });
      look(played());
      try {
        await whileHeld();
      } finally {
        if (given && !ended()) game!.input({ ...pointer, phase: 'up' });
        look(played());
        sleep(LOOK);
      }
    },
    swipe: async (direction: Direction) => {
      if (giveGesture()) game!.input({ type: 'swipe', direction });
      look(played());
      sleep(LOOK);
    },
    untilEnd: (move: Parameters<FullRound['untilEnd']>[0], times: Parameters<FullRound['untilEnd']>[1]) =>
      playUntilEnd(move, { ...times, clock: { played: async () => played(), now: Date.now }, hasEnded: async () => (sleep(LOOK), ended()), wait: async (milliseconds) => sleep(milliseconds) }),
  };
  await script(round as unknown as FullRound);
  return { seconds: played(), touches };
}
