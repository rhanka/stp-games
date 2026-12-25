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

/** What the page saw, in its own order and time: a script that looks late misses nothing, and counts nothing of its own slowness. */
export interface Happening {
  /** In seconds of play. */
  at: number;
  what: 'touch' | 'status' | 'end';
  /** The status, with plain spaces. */
  text: string;
}
export interface RoundClock extends GameClock {
  tell(): Promise<{ seconds: number; happened: readonly Happening[] }>;
}

/** The same for `answers`: it also notes each touch, each new status and the end panel. */
export async function roundClock(page: Page): Promise<RoundClock> {
  const round = await page.evaluateHandle((longest) => {
    const told = { seconds: 0, happened: [] as Happening[] };
    let status: string | null = null;
    let over = false;
    const note = (what: Happening['what'], text = '') => told.happened.push({ at: told.seconds, what, text });
    const look = () => {
      const text = (document.querySelector('.status')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text !== status) note('status', status = text);
      const ends = document.querySelector('.end') !== null;
      if (ends && !over) note('end');
      over = ends;
    };
    look();
    // Before the game hears it: its answer always comes after the touch.
    window.addEventListener('pointerdown', () => { look(); note('touch'); }, { capture: true });
    let last = performance.now();
    requestAnimationFrame(function tick(now) {
      told.seconds += Math.min(Math.max(0, now - last) / 1000, longest);
      last = now;
      look();
      requestAnimationFrame(tick);
    });
    return told;
  }, LONGEST_FRAME);
  return { played: () => round.evaluate(({ seconds }) => seconds), tell: () => round.evaluate(({ seconds, happened }) => ({ seconds, happened })), now: Date.now };
}

/** For a game that does not wait for the player, and gives him a moment to touch: its time stops there, by itself, until the script has done so. */
export interface Standstill {
  /** Lets the time go by, until the status says `text`: to ask before it can. Without a text, the time stops no more. */
  next(text?: string): Promise<void>;
  /** The time has stopped there. */
  stands(): Promise<boolean>;
}

/**
 * The page itself stops the time of the game, at the first frame that finds the status: neither a slow look nor a slow touch can come too late. The frames
 * still come and are still drawn, but they all tell the same time, so the game plays no step. Its touches are real ones, received at once.
 */
export async function standstill(page: Page): Promise<Standstill> {
  const time = await page.evaluateHandle(() => {
    const ask = window.requestAnimationFrame.bind(window);
    const time = { wanted: null as string | null, stopped: null as number | null, lost: 0 };
    window.requestAnimationFrame = (run) => ask((now) => {
      const text = (document.querySelector('.status')?.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (time.stopped === null && time.wanted !== null && text === time.wanted) time.stopped = now - time.lost;
      // The time that has stood still never comes back as one long frame.
      if (time.stopped !== null) time.lost = now - time.stopped;
      run(now - time.lost);
    });
    return time;
  });
  return {
    next: (text) => time.evaluate((state, wanted) => {
      state.wanted = wanted;
      state.stopped = null;
    }, text === undefined ? null : plain(text)),
    stands: () => time.evaluate(({ stopped }) => stopped !== null),
  };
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
 * the first look that follows. `about` completes the message, and `shown` gives the seconds that the browser has really shown, when `played` counts fewer of them.
 */
export function limitPlay(
  { played, now }: GameClock, most: number,
  { last = now() + LAST_LIMIT, what = 'end', about = () => '', shown = played }: { last?: number; what?: string; about?: () => string; shown?: () => Promise<number> } = {},
): Look {
  const from = now();
  const ask = <T>(work: Promise<T>) => bounded(work, Math.min(ANSWER, last - now()), () => `The page has not answered in time: no ${what}${about()}`);
  const stuck = async () => {
    const seen = await bounded(shown(), 1000, () => '').then((seconds) => `has only shown ${seconds.toFixed(1)} s of play`, () => 'does not answer any more');
    return new Error(`No ${what} before the last limit of the clock, ${LAST_LIMIT / 1000} s: the browser ${seen}${about()}`);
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
  /** Gives a touch, which the page must receive. The time of the next answer counts from the moment when it did. */
  touch(give: () => Promise<void>): Promise<void>;
  /** The status says this, now or for a moment since the last touch or answer, `within` seconds of play. */
  says(good: string | ((text: string) => boolean), within?: number): Promise<void>;
  /** The same, or the round ends. Returns the status, or null at the end. */
  saysOrEnds(good: (text: string) => boolean): Promise<string | null>;
  /** The status still says this, `rest` seconds of play after the last answer: nothing moves any more. Returns null when the round ends. */
  settles(good: (text: string) => boolean, rest: number): Promise<string | null>;
  ends(): Promise<void>;
}

const plain = (text: string) => text.replace(/\s+/g, ' ').trim();

/**
 * For a game that waits for the player: waits for its answer to each touch, or fails after ANSWER_PLAY seconds of play. The whole round has no limit
 * of play: between two touches the game only waits, and that time is the one of the script and of the runner. A touch that is lost still fails,
 * soon and by its number. The page itself notes when each thing came: neither a slow look nor a slow touch counts, and a status that has already
 * left was said all the same. The time of the round itself is held by e2e/plays.unit.ts.
 */
export function answers(clock: RoundClock, wait: (milliseconds: number) => Promise<void>): Answers {
  const last = clock.now() + LAST_LIMIT;
  let answer = 1;
  /** Where the next answer can be, in what happened: from the status that stands when the touch comes, since the answer can be the same again. */
  let next = 0;
  let from = 0;
  const about = () => `, answer ${answer} of the game`;
  const ask = <T>(work: Promise<T>) => bounded(work, Math.min(ANSWER, last - clock.now()), () => `The page has not answered in time${about()}`);
  type Told = Awaited<ReturnType<RoundClock['tell']>>;
  /** Asks the page again and again, until `find` gives the place of the answer. */
  const hear = async (find: (told: Told) => number, within = ANSWER_PLAY) => {
    for (;;) {
      const told = await ask(clock.tell());
      const place = find(told);
      const { seconds, happened } = told;
      const status = () => happened.findLast(({ what }) => what === 'status')?.text ?? '';
      if (place >= 0) {
        const one = happened[place];
        if (one.at - from > within) throw new Error(`The answer came too late: after ${(one.at - from).toFixed(1)} s of play${about()}`);
        next = place;
        from = Math.max(from, one.at);
        answer++;
        return one;
      }
      if (seconds - from >= within) throw new Error(`No answer after ${within} s of play${about()}: the status says “${status()}”`);
      if (clock.now() >= last) throw new Error(`No answer before the last limit of the clock, ${LAST_LIMIT / 1000} s: the browser has only shown ${seconds.toFixed(1)} s of play${about()}`);
      await wait(LOOK_EVERY);
    }
  };
  const first = (is: (one: Happening) => boolean) => ({ happened }: Told) => happened.findIndex((one, i) => i >= next && is(one));
  const textOf = ({ what, text }: Happening) => (what === 'end' ? null : text);
  return {
    async touch(give) {
      const { length } = (await ask(clock.tell())).happened;
      await ask(give());
      const { happened } = await ask(clock.tell());
      const place = happened.findIndex(({ what }, i) => i >= length && what === 'touch');
      if (place < 0) {
        // The round was over before the touch: the next answer is its end.
        if (happened.some(({ what }) => what === 'end')) return;
        throw new Error(`The page has not received the touch${about()}`);
      }
      from = happened[place].at;
      next = Math.max(0, happened.findLastIndex(({ what }, i) => i < place && what === 'status'));
    },
    async says(good, within) {
      const is = typeof good === 'string' ? (text: string) => text === plain(good) : good;
      const found = await hear(first(({ what, text }) => what === 'end' || (what === 'status' && is(text))), within);
      if (found.what === 'end') throw new Error(`The round ended in place of answer ${answer - 1} of the game`);
    },
    saysOrEnds: async (good) => textOf(await hear(first(({ what, text }) => what === 'end' || (what === 'status' && good(text))))),
    settles: async (good, rest) => {
      const since = from;
      return textOf(await hear(({ seconds, happened }) => {
        const place = happened.findLastIndex(({ what }) => what !== 'touch');
        const { what, text } = happened[place];
        return what === 'end' || (what === 'status' && good(text) && seconds - since >= rest) ? place : -1;
      }));
    },
    ends: async () => void (await hear(first(({ what }) => what === 'end'))),
  };
}
