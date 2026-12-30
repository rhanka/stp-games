import type { Pose } from './view2d';

export const WAKE_SECONDS = 1.5;

export interface Wake {
  boat: number;
  /** Centres along the lane, in the order travelled. */
  from: number;
  to: number;
  end: number;
}

/** One level view owns its trails. A new position from undo or restart clears them. */
export function wakeTracker() {
  const trails: Wake[] = [];
  let previous: number[] = [];

  return {
    trails,
    reset() {
      trails.length = 0;
      previous = [];
    },
    expire(time: number) {
      while (trails.length && time - trails[0].end >= WAKE_SECONDS) trails.shift();
    },
    sample(poses: readonly Pose[], time: number) {
      poses.forEach((pose, i) => {
        const at = pose.vertical ? pose.y : pose.x;
        const before = previous[i] ?? at;
        // Keep sub-pixel steps until there is enough distance to leave a mark.
        if (Math.abs(at - before) < 0.008) {
          previous[i] ??= at;
          return;
        }
        previous[i] = at;
        const lastIndex = trails.findLastIndex(trail => trail.boat === i);
        const last = trails[lastIndex];
        if (last && time - last.end < 0.12 &&
            Math.sign(last.to - last.from) === Math.sign(at - before)) {
          last.to = at;
          last.end = time;
          trails.splice(lastIndex, 1);
          trails.push(last);
        } else {
          if (trails.length === 16) trails.shift();
          trails.push({ boat: i, from: before, to: at, end: time });
        }
      });
    },
  };
}
