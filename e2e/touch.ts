// Touches meant for one element, most often the canvas. The page can change between the look of a script and its finger: a touch
// that would fall on anything else is stopped in the page, and the script is told.
import type { Page } from '@playwright/test';
import { type GameClock, limitPlay } from './pace';

/** The round ended before the touch, which did nothing. */
export class RoundEnded extends Error {
  constructor() {
    super('The round had ended: the touch was not given');
    this.name = 'RoundEnded';
  }
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the page tells: the round is over, the element is not there, or its place. */
type Aim = 'ended' | 'missing' | Box;

/** What the shield tells. `during`: the touch was stopped before the end of the round, whatever came after. */
export interface Lowered { stopped: string | null; during: boolean; ended: boolean }

interface Shielded {
  /** Removes the shield. Returns the element that was touched in place of the right one, or null, and whether the round was still on. */
  stpShield?: () => Pick<Lowered, 'stopped' | 'during'>;
}

interface Wanted {
  /** The only element that can be touched. */
  selector: string;
  /** Whose place the touch is given in: the canvas of a 3D game is larger than its box, and goes on under the buttons of the page. */
  place: string;
}

/** Runs in the page, as text: it cannot use anything defined outside. From here on, only this element can be touched. */
export function raiseShield({ selector, place }: Wanted): Aim {
  const shielded = window as Window & Shielded;
  shielded.stpShield?.();
  if (document.querySelector('.end')) return 'ended';
  // The bench of a story lies over the canvas of the round, which draws nothing then: the thing is turned where neither the page nor the words are.
  const bench = selector === '.stage canvas' ? document.querySelector('.g-bench-view') : null;
  const wanted = bench ?? document.querySelector(selector);
  const box = (bench ? bench.querySelector('.g-bench-free') : document.querySelector(place))?.getBoundingClientRect();
  if (!wanted || !box || box.width === 0 || box.height === 0) return 'missing';

  const moves = ['pointermove', 'touchmove', 'mousemove'];
  const types = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click', ...moves];
  let given = false;
  let stopped: string | null = null;
  let during = false;
  const stop = (event: Event) => {
    // The shield can stay for a whole round: each touch is judged by itself.
    if (event.type === 'pointerdown') given = false;
    // A browser also sends moves by itself, when the page changes under a pointer: they tell nothing about the touch.
    const move = moves.includes(event.type);
    // Once its start was stopped, nothing of the touch goes through, wherever it moves.
    if (wanted.contains(event.target as Node) && stopped === null) {
      if (!move) given = true;
      return;
    }
    const element = event.target as Element;
    // A touch that ends the round can have its click on the end panel: it was given all the same.
    if (!given && !move && stopped === null) {
      stopped = `${element.localName ?? 'page'} “${element.textContent?.trim().slice(0, 40) ?? ''}”`;
      during = document.querySelector('.end') === null;
    }
    if (event.cancelable) event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of types) window.addEventListener(type, stop, { capture: true, passive: false });
  shielded.stpShield = () => {
    for (const type of types) window.removeEventListener(type, stop, { capture: true });
    delete shielded.stpShield;
    return { stopped, during };
  };
  return { x: box.x, y: box.y, width: box.width, height: box.height };
}

/** Runs in the page. The click of a tap can come after the end of the touch: the shield stays for one more frame. */
export async function lowerShield(): Promise<Lowered> {
  await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const told = (window as Window & Shielded).stpShield?.() ?? { stopped: null, during: false };
  return { ...told, ended: document.querySelector('.end') !== null };
}

type Evaluating = Pick<Page, 'evaluate'>;

/** Runs in the page. A touch on the thing of a bench can open a sheet of the story: it is closed by its cross before the next one, which must meet the thing again. */
export async function closeSheet(): Promise<void> {
  if (!document.querySelector('.g-bench-view')) return;
  const cross = document.querySelector<HTMLElement>('.n-sheet .n-close');
  if (!cross) return;
  cross.click();
  while (document.querySelector('.n-sheet')) await new Promise(requestAnimationFrame);
}

/**
 * Gives a touch to the canvas and to nothing else, never to the buttons of the view beside the board. `touch` gets the box of the
 * game. Throws `RoundEnded` when the round ended before it.
 */
export async function touchCanvas(page: Evaluating, touch: (board: Box) => Promise<void>) {
  await page.evaluate(closeSheet);
  await touchOnly(page, '.stage canvas', 'the canvas', touch, '.stage .board');
}

/** The same for any element of a round in progress, which gets the touch in its own box. `name` is for the messages. */
export async function touchOnly(page: Evaluating, selector: string, name: string, touch: (place: Box) => Promise<void>, place = selector) {
  const aim = await page.evaluate(raiseShield, { selector, place });
  if (aim === 'ended') throw new RoundEnded();
  if (aim === 'missing') throw new Error(`Not displayed: ${name}`);
  try {
    await touch(aim);
  } catch (error) {
    // Not waited for: a frozen page would never answer, and hide the error.
    void page.evaluate(lowerShield).catch(() => {});
    throw error;
  }
  const after = await page.evaluate(lowerShield);
  if (after.stopped === null) return;
  if (after.ended) throw new RoundEnded();
  throw new Error(`The touch was stopped: it fell on ${after.stopped}, not on ${name}`);
}

/** For the generic inputs, which know nothing of the game: a round that ends first is no failure. */
export async function unlessEnded(touch: Promise<void>) {
  await touch.catch((error: unknown) => {
    if (!(error instanceof RoundEnded)) throw error;
  });
}

interface UntilEnd {
  hasEnded(): Promise<boolean>;
  wait(milliseconds: number): Promise<void>;
  clock: GameClock;
  /** Milliseconds of play for the whole round, then of the clock between two moves. */
  timeout: number;
  interval: number;
}

/**
 * Plays `move` again and again until the round ends, even when it ends between a look and the touch that follows. The time that the moves take on
 * a slow runner is not the one of the game: there are always at least as many of them as `timeout` holds intervals. A move that lasts by itself, such as a
 * key held or a way to walk, returns its milliseconds of play: they count, or a round that never ends would go on far past `timeout`.
 */
export async function playUntilEnd(move: (turn: number) => Promise<number | void>, { hasEnded, wait, clock, timeout, interval }: UntilEnd) {
  let [turn, asked] = [0, 0];
  const played = async () => Math.min(await clock.played(), asked / 1000);
  const look = limitPlay({ ...clock, played }, timeout / 1000, { about: () => `, after ${turn} moves`, shown: clock.played });
  for (; !(await look(hasEnded)); turn++) {
    await unlessEnded(move(turn).then((lasted) => void (asked += lasted ?? 0)));
    await wait(interval);
    asked += interval;
  }
}

interface Pausing {
  isPaused(): Promise<boolean>;
  hasEnded(): Promise<boolean>;
  /** Starts a new round when the previous one is over. */
  replayIfEnded(): Promise<void>;
  /** Presses Pause once, or throws when the press could not be given. */
  press(): Promise<void>;
  /** Waits for the pause or for the end of the round, for a limited time. */
  answer(): Promise<void>;
  wait(milliseconds: number): Promise<void>;
  /** Milliseconds to give the press. The wait for the answer is not counted. */
  timeout: number;
}

/**
 * Pauses the round. A press that could not be given is tried again: the page was changing. A press that was given is not: a button
 * that then does nothing is dead, however slow the page is.
 */
export async function pauseRound({ isPaused, hasEnded, replayIfEnded, press, answer, wait, timeout }: Pausing) {
  const limit = Date.now() + timeout;
  while (!(await isPaused())) {
    await replayIfEnded();
    try {
      await press();
    } catch (error) {
      if (Date.now() >= limit) throw error;
      await wait(100);
      continue;
    }
    await answer();
    if (await isPaused()) return;
    // The round can end just before the press, or with it.
    if (!(await hasEnded())) throw new Error('Pause was pressed, and the round was not paused');
    if (Date.now() >= limit) throw new Error(`No round lasted until its pause in ${timeout / 1000} s`);
  }
}
