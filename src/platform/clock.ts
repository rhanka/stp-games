import { DT } from './maths';

/** Turns the times of the pictures into whole steps. A longer gap than this is dropped: the game slows down, and does not jump. */
export function createClock(run: () => void, longest = 0.1) {
  let left = 0;
  return {
    /** Seconds since the last picture. Returns the seconds since the last step, for a drawing between two of them. */
    advance(seconds: number): number {
      left = Math.min(longest, left + Math.max(0, seconds));
      // Without the tolerance, a screen of 60 pictures would miss a step now and then.
      while (left >= DT - 1e-4) { left = Math.max(0, left - DT); run(); }
      return left;
    },
  };
}
