import { STEP } from '../src/core/loop';
import { limitPlay, LONGEST_FRAME } from './pace';
import type { FullRound } from './play';

/** Runs in the page. Hold frame timestamps between inputs while letting the browser draw normally. */
export function frameClock() {
  const request = window.requestAnimationFrame;
  const cancel = window.cancelAnimationFrame;
  const pending = new Map<number, FrameRequestCallback>();
  let time = performance.now();
  let held = true;
  window.requestAnimationFrame = (callback) => {
    const id = request.call(window, (now) => {
      pending.delete(id);
      callback(held ? time : now);
    });
    pending.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    pending.delete(id);
    cancel.call(window, id);
  };
  return {
    /** Runs the pending callbacks once at the new timestamp. */
    advance(milliseconds: number) {
      time += milliseconds;
      for (const id of [...pending.keys()]) {
        const callback = pending.get(id);
        if (!callback) continue;
        window.cancelAnimationFrame(id);
        callback(time);
      }
    },
    restore() {
      held = false;
      pending.clear();
      window.requestAnimationFrame = request;
      window.cancelAnimationFrame = cancel;
    },
  };
}

type Advance = (frames: number) => Promise<void>;

/**
 * Plays a round with a fixed number of game updates between inputs. The browser can
 * draw while waiting for input, but only advance() moves the game forward.
 * The timeout is in game milliseconds and between is in game updates.
 */
export async function playByFrames(
  { page, start }: Pick<FullRound, 'page' | 'start'>,
  { timeout, between }: { timeout: number; between: number },
  move: (turn: number, advance: Advance) => Promise<void>,
) {
  const clock = await page.evaluateHandle(frameClock);
  const frameMs = STEP * 1000;
  const batch = Math.round(LONGEST_FRAME / STEP);
  const total = Math.floor(timeout / frameMs);
  let remaining = total;
  const advance: Advance = async (frames) => {
    const count = Math.min(remaining, frames);
    remaining -= count;
    await clock.evaluate((held, { count, batch, frameMs }) => {
      for (let left = count; left > 0; left -= batch) held.advance(Math.min(left, batch) * frameMs);
    }, { count, batch, frameMs });
  };
  const end = page.locator('.end, .end-rung');
  try {
    await start();
    await clock.evaluate((held) => held.advance(0));
    let turn = 0;
    const look = limitPlay({
      played: async () => (total - remaining) * STEP,
      now: Date.now,
    }, timeout / 1000, { about: () => `, after ${turn} moves` });
    for (; !(await look(() => end.isVisible())); turn++) {
      if (remaining === 0) throw new Error(`No end after ${timeout / 1000} s of game time and ${turn} moves`);
      await move(turn, advance);
      if (between > 0 && remaining > 0) await advance(between);
    }
  } finally {
    await clock.evaluate((held) => held.restore());
    await clock.dispose();
  }
}
