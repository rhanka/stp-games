// The time of a full round, counted as the game plays it: a slow browser makes a round longer on the clock, never in the game.
import type { Page } from '@playwright/test';

/** Seconds of a long frame that count for the game: past them, it slows down. See MAX_BACKLOG in src/core/loop.ts. */
export const LONGEST_FRAME = 0.1;
/**
 * Milliseconds of the clock. The last limit of a round, for a browser that is stuck: the longest script needs 100 s with its opening, and a
 * very slow runner takes three times as long.
 */
export const LAST_LIMIT = 300_000;
/** Milliseconds for one answer of the page, even drawn in software by a busy runner. */
export const ANSWER = 60_000;
/** Limit of Playwright for a script that uses LAST_LIMIT, with the opening of the page and the last looks. */
export const TEST_LIMIT = LAST_LIMIT + 2 * ANSWER;
/** Milliseconds between two looks. */
const LOOK_EVERY = 250;

export interface GameClock {
  /** Seconds that the game has been able to play: those of the frames, each one up to LONGEST_FRAME. */
  played(): Promise<number>;
  /** Milliseconds of the clock. */
  now(): number;
}

/** Counts from now on, by adding up the time of the frames as the loop of the shell does. */
export async function gameClock(page: Page): Promise<GameClock> {
  const frames = await page.evaluateHandle((longest) => {
    const count = { seconds: 0 };
    let last = performance.now();
    requestAnimationFrame(function tick(now) {
      count.seconds += Math.min(Math.max(0, now - last) / 1000, longest);
      last = now;
      requestAnimationFrame(tick);
    });
    return count;
  }, LONGEST_FRAME);
  return { played: () => frames.evaluate(({ seconds }) => seconds), now: Date.now };
}

/** Seconds of play to allow when the rules end a round after `planned`: a long frame can lose a step, and the end panel comes a little later. */
export const allowed = (planned: number) => planned * 1.25 + 5;

/** Says whether what it is asked has come, or throws when it had all its time to come. */
export type Look = (come: () => Promise<boolean>) => Promise<boolean>;

/** Waits for the page `milliseconds` of the clock at most: a request of Playwright has no limit of its own, and a page that is stuck never answers. */
async function bounded<T>(work: Promise<T>, milliseconds: number, failure: () => string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(failure())), Math.max(0, milliseconds)); });
  try {
    return await Promise.race([work, limit]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Limits a wait to `most` seconds of play, from now on: a game that goes on past them is broken, however fast the browser is. `last` is the end on the
 * clock, in milliseconds: only a browser that shows almost nothing reaches it. What comes after one of these two ends is too late, even when it is there at
 * the first look that follows. `about` completes the message.
 */
export function limitPlay(
  { played, now }: GameClock, most: number,
  { last = now() + LAST_LIMIT, what = 'end', about = () => '' }: { last?: number; what?: string; about?: () => string } = {},
): Look {
  const from = now();
  const ask = <T>(work: Promise<T>) => bounded(work, Math.min(ANSWER, last - now()), () => `The page has not answered in time: no ${what}${about()}`);
  const stuck = async () => {
    const shown = await bounded(played(), 1000, () => '').then((seconds) => `has only shown ${seconds.toFixed(1)} s of play`, () => 'does not answer any more');
    return new Error(`No ${what} before the last limit of the clock, ${LAST_LIMIT / 1000} s: the browser ${shown}${about()}`);
  };
  return async (come) => {
    if (now() >= last) throw await stuck();
    const has = await ask(come());
    if (now() >= last) throw await stuck();
    // The game never goes faster than the clock: before that, the page has nothing to say, and a question costs time to a slow one.
    if (now() - from >= most * 1000 && await ask(played()) >= most) throw new Error(`${has ? `The ${what} came too late:` : `No ${what}`} after ${Math.round(most)} s of play${about()}`);
    return has;
  };
}

/** Looks again and again until it has come. */
export async function follow(look: Look, come: () => Promise<boolean>, wait: (milliseconds: number) => Promise<void>): Promise<void> {
  while (!(await look(come))) await wait(LOOK_EVERY);
}

/**
 * Seconds of play that a game has to answer a touch: its movement, its joy and what comes next, up to five seconds. Less than the time after which a game
 * helps by itself, or this help would pass for the answer to a touch that was lost.
 */
export const ANSWER_PLAY = 8;

/** Waits for one answer of the game, or fails. */
export interface Answers {
  (come: () => Promise<boolean>): Promise<void>;
  /** Gives a touch. The time of the next answer counts from before it: a page can be stuck while it receives the touch. */
  touch(give: () => Promise<void>): Promise<void>;
}

/**
 * For a game that waits for the player: waits for its answer to each touch, or fails after ANSWER_PLAY seconds of play. The whole round has no limit
 * of play: between two touches the game only waits, and that time is the one of the script and of the runner. A touch that is lost still fails,
 * soon and by its number. The time of the round itself is held by e2e/plays.unit.ts.
 */
export function answers(clock: GameClock, wait: (milliseconds: number) => Promise<void>): Answers {
  const last = clock.now() + LAST_LIMIT;
  let answer = 1;
  const about = () => `, answer ${answer} of the game`;
  const ask = <T>(work: Promise<T>) => bounded(work, Math.min(ANSWER, last - clock.now()), () => `The page has not answered in time${about()}`);
  /** For the answer to come: from its touch, or from the answer before it when there is none. */
  const begin = async () => {
    const from = await ask(clock.played());
    return limitPlay({ played: async () => (await clock.played()) - from, now: clock.now }, ANSWER_PLAY, { last, what: 'answer', about });
  };
  let look: Look | null = null;
  const until = async (come: () => Promise<boolean>) => {
    look ??= await begin();
    await follow(look, come, wait);
    look = null;
    answer++;
  };
  return Object.assign(until, {
    touch: async (give: () => Promise<void>) => {
      look = await begin();
      await ask(give());
    },
  });
}
