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

/**
 * Limits a wait to `most` seconds of play: a game that goes on past them is broken, however fast the browser is. `last` is the end on the
 * clock, in milliseconds: only a browser that shows almost nothing reaches it. `about` completes the message.
 */
export function limitPlay(
  { played, now }: GameClock, most: number,
  { last = now() + LAST_LIMIT, what = 'end', about = () => '' }: { last?: number; what?: string; about?: () => string } = {},
): Look {
  const from = now();
  return async (come) => {
    // The game never goes faster than the clock: before that, the page has nothing to say, and a question costs time to a slow one.
    const asked = now() - from >= most * 1000 || now() >= last;
    // In this order: the round had all this time to end.
    const seconds = asked ? await played() : 0;
    if (await come()) return true;
    if (!asked) return false;
    if (seconds >= most) throw new Error(`No ${what} after ${Math.round(most)} s of play${about()}`);
    if (now() >= last) throw new Error(`No ${what} before the last limit of the clock, ${LAST_LIMIT / 1000} s: the browser has only shown ${seconds.toFixed(1)} s of play${about()}`);
    return false;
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

/**
 * For a game that waits for the player: waits for its answer to each touch, or fails after ANSWER_PLAY seconds of play. The whole round has no limit
 * of play: between two touches the game only waits, and that time is the one of the script and of the runner. A touch that is lost still fails,
 * soon and by its number. The time of the round itself is held by e2e/plays.unit.ts.
 */
export function answers(clock: GameClock, wait: (milliseconds: number) => Promise<void>): (come: () => Promise<boolean>) => Promise<void> {
  const last = clock.now() + LAST_LIMIT;
  let answer = 0;
  return async (come) => {
    answer++;
    if (await come()) return;
    const from = await clock.played();
    const own = { played: async () => (await clock.played()) - from, now: clock.now };
    await follow(limitPlay(own, ANSWER_PLAY, { last, what: 'answer', about: () => `, answer ${answer} of the game` }), come, wait);
  };
}
