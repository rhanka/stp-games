// Touches meant for the canvas. The page can change between the look of a script and its finger: a touch that would fall on
// anything else is stopped in the page, and the script is told.
import type { Page } from '@playwright/test';

/** The round ended before the touch, which did nothing. */
export class RoundEnded extends Error {
  constructor() {
    super('The round had ended: the touch was not given to the canvas');
    this.name = 'RoundEnded';
  }
}

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the page tells: the round is over, the canvas is not there, or its place. */
type Aim = 'ended' | 'missing' | Box;

interface Shielded {
  /** Removes the shield. Returns the element that was touched in place of the canvas, or null. */
  stpShield?: () => string | null;
}

/** Runs in the page, as text: it cannot use anything defined outside. From here on, only the canvas can be touched. */
export function raiseShield(): Aim {
  const shielded = window as Window & Shielded;
  shielded.stpShield?.();
  if (document.querySelector('.end')) return 'ended';
  const canvas = document.querySelector('.stage canvas');
  const box = canvas?.getBoundingClientRect();
  if (!box || box.width === 0 || box.height === 0) return 'missing';

  const types = ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'mouseup', 'click'];
  let given = false;
  let stopped: string | null = null;
  const stop = (event: Event) => {
    if (event.target === canvas) {
      given = true;
      return;
    }
    const element = event.target as Element;
    // A touch that ends the round can have its click on the end panel: it was given all the same.
    if (!given) stopped ??= `${element.localName ?? 'page'} “${element.textContent?.trim().slice(0, 40) ?? ''}”`;
    event.preventDefault();
    event.stopImmediatePropagation();
  };
  for (const type of types) window.addEventListener(type, stop, { capture: true, passive: false });
  shielded.stpShield = () => {
    for (const type of types) window.removeEventListener(type, stop, { capture: true });
    delete shielded.stpShield;
    return stopped;
  };
  return { x: box.x, y: box.y, width: box.width, height: box.height };
}

/** Runs in the page. The click of a tap can come after the end of the touch: the shield stays for one more frame. */
export async function lowerShield(): Promise<{ stopped: string | null; ended: boolean }> {
  await new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const stopped = (window as Window & Shielded).stpShield?.() ?? null;
  return { stopped, ended: document.querySelector('.end') !== null };
}

/** Gives a touch to the canvas and to nothing else. Throws `RoundEnded` when the round ended before it. */
export async function touchCanvas(page: Pick<Page, 'evaluate'>, touch: (canvas: Box) => Promise<void>) {
  const aim = await page.evaluate(raiseShield);
  if (aim === 'ended') throw new RoundEnded();
  if (aim === 'missing') throw new Error('The canvas is not displayed');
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
  throw new Error(`The touch was stopped: it fell on ${after.stopped}, not on the canvas`);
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
  /** Milliseconds for the whole round, then between two moves. */
  timeout: number;
  interval: number;
}

/** Plays `move` again and again until the round ends, even when it ends between a look and the touch that follows. */
export async function playUntilEnd(move: (turn: number) => Promise<void>, { hasEnded, wait, timeout, interval }: UntilEnd) {
  const limit = Date.now() + timeout;
  for (let turn = 0; !(await hasEnded()); turn++) {
    if (Date.now() >= limit) throw new Error(`The round did not end in ${timeout / 1000} s, after ${turn} moves`);
    await unlessEnded(move(turn));
    await wait(interval);
  }
}
