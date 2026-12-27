// Does the game answer to a gesture? A picture before and one after say little: many games move by themselves, and a status can change on a canvas that is
// frozen. Here the same round is played twice, from the same seed and with the same frames, once without a gesture and once with some: only the gestures
// can make the two pictures differ. Used by short.spec.ts.
import type { Page } from '@playwright/test';
import { keyOf as stepOf, STEPS } from '../src/gl3d/fluidMeter';
import { keyOf as imageOf } from '../src/shell/image';
import { changedPixels, drawnShare, type Pixels } from './pixels';

declare global {
  interface Window {
    stpTime?: { pass(frames: number, pace: number): Promise<void>; rounds(): number };
  }
}

/** Milliseconds of the game in one frame: the most that it counts, see MAX_BACKLOG in src/core/loop.ts. */
const FRAME = 100;
/** Milliseconds of the clock for such a frame during a gesture, which takes some time itself. */
const PACE = 80;
/** Frames before the first gesture, for each gesture, then after the last one: the answer can be a movement. */
const FRAMES = { before: 5, gesture: 3, after: 5 };
/**
 * Gestures before each comparison: one is enough for nearly every game, and the last ones are for a game that answers in some places only. What can undo a
 * gesture is never between the same two looks as this one. Not its opposite, as two arrows on both sides of a choice; and not another tap: at the first
 * level of dernier-pion, one chooses the peg in the middle, and the next one, on an empty hole, lets it go. twins.unit.ts checks both.
 */
export const TURNS = [1, 2, 1, 2, 1, 2, 1, 2];
/** Fewer changed pixels than this is noise. */
const NOISE = 50;
/** A share of the pixels: a few small shapes. */
const DRAWN = 0.005;

/**
 * Runs in the page, before its own scripts. From the moment when a round draws its seed, its time stops: the frames still come and are still drawn, but they
 * all tell the same time, until `pass` lets some of them go on. The first round of the page finds no trace of another one.
 *
 * The clock that a game measures the device with stands still too: a few microseconds go by at each reading, so that a wait on it always ends. If not, the
 * speed of the runner is in the picture: a slow one loses quality after a dozen frames (src/gl3d/fluidMeter.ts), and a town is built in as many frames as its
 * share of each one asks for (src/cities/city.ts). Two rounds then differ without a gesture, or a gesture seems to have done what only the runner did.
 * `kept`: what the page finds in its storage.
 */
export function holdTime({ frame, kept }: { frame: number; kept: Readonly<Record<string, string>> }) {
  try {
    localStorage.clear();
    for (const [key, value] of Object.entries(kept)) localStorage.setItem(key, value);
  } catch {
    return; // an empty page
  }
  const ask = window.requestAnimationFrame.bind(window);
  const draw = crypto.getRandomValues.bind(crypto);
  const clock = performance.now.bind(performance);
  let time: number | null = null;
  let device = 0;
  performance.now = () => (time === null ? clock() : (device += 0.001));
  let rounds = 0;
  let left = 0;
  let pace = 0;
  let last = 0;
  window.requestAnimationFrame = (run) => ask((now) => run(time ?? now));
  const tick = (now: number) => {
    if (left > 0 && now - last >= pace) {
      time! += frame;
      left--;
      last = now;
    }
    ask(tick);
  };
  crypto.getRandomValues = (array) => {
    // The shell draws the seed of each round as one number: see src/core/session.ts.
    if (array instanceof Uint32Array && array.length === 1) {
      rounds++;
      if (time === null) {
        time = device = clock();
        ask(tick);
      }
    }
    return draw(array);
  };
  window.stpTime = {
    rounds: () => rounds,
    async pass(frames, slowly) {
      pace = slowly;
      left += frames;
      // Then a few more, for the last picture to be drawn and shown.
      for (let still = 0; still < 4; still = left > 0 ? 0 : still + 1) await new Promise((resolve) => ask(resolve));
    },
  };
}
/**
 * What a device that draws without a graphics card has kept of a game: the picture *Fluide* and, for a game that follows steps, the last one. With the clock
 * held, the game cannot find by itself that the device is slow: it would keep its lights, and a frame of the ski took half a second in run 51464709340.
 */
export const keptBySlow = (id: string): Readonly<Record<string, string>> => ({ [imageOf(id)]: 'fluide', [stepOf(id)]: JSON.stringify({ step: STEPS.length - 1 }) });
/** To call before the page is opened. */
export const holdRounds = (page: Page, id: string) => page.addInitScript(holdTime, { frame: FRAME, kept: keptBySlow(id) });
export const pass = (page: Page, frames: number, pace: number) => page.evaluate(([count, slowly]) => window.stpTime!.pass(count, slowly), [frames, pace] as const);
/** The rounds that the page has begun since it was opened. */
export const roundsOf = (page: Page) => page.evaluate(() => window.stpTime!.rounds());

export interface Twin {
  /** Frames before the first gesture, when a game needs a longer approach. */
  before?: number;
  /** Frames for a held first gesture. */
  firstGesture?: number;
  /** Opens the game again and starts the round of the same seed. */
  start(): Promise<void>;
  /** Lets some frames of the game go by, each one at least `pace` milliseconds after the other. */
  pass(frames: number, pace: number): Promise<void>;
  /** Gives the next gesture and calls advance once. A held control stays down through those frames. */
  gesture(advance: () => Promise<void>): Promise<void>;
  look(): Promise<Pixels>;
  /** The rounds begun since `start`, that one included. */
  rounds(): Promise<number>;
}

/**
 * Leaves a round open. Nearly every game answers to the first gesture, so that one is compared at once. For the few others, the round goes on with all the
 * gestures, and the one without any is played again, until the first picture that differs. To draw it whole for every game took 8 s more for each view
 * (run 51478952997).
 */
export async function expectAnswer({ start, pass, gesture, look: picture, rounds, before: approach = FRAMES.before, firstGesture = FRAMES.gesture }: Twin): Promise<void> {
  // Another round has another seed: its picture differs without any answer.
  const look = async () => {
    const seen = await picture();
    if (await rounds() !== 1) throw new Error('Another round began during the comparison: its picture says nothing of the gestures');
    return seen;
  };
  const begin = async () => {
    await start();
    await pass(approach, 0);
  };
  /** The same time as a turn, without its gestures. */
  const wait = (turn: number, first = false) => pass(turn * FRAMES.gesture + FRAMES.after + (first ? firstGesture - FRAMES.gesture : 0), 0);
  let given = 0;
  const play = async (turn: number) => {
    for (const end = given + turn; given < end; given++) {
      const frames = given === 0 ? firstGesture : FRAMES.gesture;
      await gesture(() => pass(frames, PACE));
    }
    await pass(FRAMES.after, 0);
    const after = await look();
    if (drawnShare(after) <= DRAWN) throw new Error(`The canvas is blank after gesture ${given}`);
    return after;
  };

  const [first, ...others] = TURNS;
  await begin();
  const before = await look();
  await wait(first, true);
  const alone = await look();
  await begin();
  if (changedPixels(before, await look()) > NOISE) throw new Error('Two rounds of the same seed are not the same before any gesture: chance or the clock changes the picture');
  if (changedPixels(alone, await play(first)) > NOISE) return;

  const played: Pixels[] = [];
  for (const turn of others) played.push(await play(turn));
  await begin();
  await wait(first, true);
  for (const [i, turn] of others.entries()) {
    await wait(turn);
    if (changedPixels(await look(), played[i]) > NOISE) return;
  }
  throw new Error(`The canvas shows the same after ${given} different gestures as without any`);
}
