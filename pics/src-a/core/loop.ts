export const STEP = 1 / 60;
/** Longer gaps are dropped: after a stall, the game slows down instead of jumping. */
const MAX_BACKLOG = 0.1;

/** Turns irregular frame times into fixed steps. */
export function createFixedStep(step: () => void) {
  let backlog = 0;
  return {
    advance(elapsed: number) {
      backlog = Math.min(backlog + Math.max(0, elapsed), MAX_BACKLOG);
      // The tolerance keeps a steady 60 Hz screen at one step per frame despite rounding.
      while (backlog >= STEP - 1e-4) {
        backlog = Math.max(0, backlog - STEP);
        step();
      }
    },
    reset() {
      backlog = 0;
    },
    /** Seconds since the last step, less than one of them. */
    get ahead() {
      return Math.min(backlog, STEP);
    },
  };
}

/** Calls `frame` with the elapsed seconds on every animation frame, until it returns false or is stopped. */
export function startLoop(frame: (elapsed: number) => boolean): () => void {
  let last: number | null = null;
  let handle = requestAnimationFrame(function tick(now) {
    const elapsed = last === null ? 0 : (now - last) / 1000;
    last = now;
    if (frame(elapsed)) handle = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(handle);
}
