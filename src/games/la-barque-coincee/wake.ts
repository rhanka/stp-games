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
  const previous: number[] = [];
  const spare = Array.from({ length: 16 }, (): Wake => ({ boat: 0, from: 0, to: 0, end: 0 }));

  return {
    trails,
    reset() {
      while (trails.length) spare.push(trails.pop()!);
      previous.length = 0;
    },
    expire(time: number) {
      while (trails.length && time - trails[0].end >= WAKE_SECONDS) spare.push(trails.shift()!);
    },
    sample(poses: readonly Pose[], time: number) {
      for (let i = 0; i < poses.length; i++) {
        const pose = poses[i];
        const at = pose.vertical ? pose.y : pose.x;
        const before = previous[i] ?? at;
        // Keep sub-pixel steps until there is enough distance to leave a mark.
        if (Math.abs(at - before) < 0.008) {
          previous[i] ??= at;
          continue;
        }
        previous[i] = at;
        let lastIndex = trails.length - 1;
        while (lastIndex >= 0 && trails[lastIndex].boat !== i) lastIndex--;
        const last = trails[lastIndex];
        if (last && time - last.end < 0.12 &&
            Math.sign(last.to - last.from) === Math.sign(at - before)) {
          last.to = at;
          last.end = time;
          trails.copyWithin(lastIndex, lastIndex + 1);
          trails[trails.length - 1] = last;
        } else {
          const trail = (spare.pop() ?? trails.shift())!;
          trail.boat = i;
          trail.from = before;
          trail.to = at;
          trail.end = time;
          trails.push(trail);
        }
      }
    },
  };
}
