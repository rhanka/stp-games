// The time limits during a round. Games know nothing about them. Whether a round may start is in closure.ts.
import type { GameMeta } from '../../core/contract';
import type { Stop } from '../../core/session';
import type { LearningStore } from '../learning/store';
import { play, roomsOf, strictest } from './limits';
import { t } from './texts';

/** An endless round stops at a moment of rest from this many active seconds after a limit, and in any case at the second number. */
export const LONGER = { rest: 240, stop: 300 } as const;

export interface LimitPolicy {
  start(): void;
  /**
   * Counts active seconds. `given` are those covered by the gift of an adult: parents see them, and no limit applies to them.
   * A round goes to its end whatever the limits, and nothing is said during it. Only an endless one is stopped, a little later.
   */
  spend(meta: GameMeta, seconds: number, given: number, now: number): Stop | null;
}

/** While the limits are off, nothing is counted. */
export function createLimitPolicy(store: LearningStore): LimitPolicy {
  let late = 0; // seconds already played in this round after a limit
  return {
    start() {
      late = 0;
    },
    spend(meta, seconds, given, now) {
      if (!store.state.peek().limits.settings.on) return null;
      store.limit((limits) => play(limits, meta, seconds, given, now));
      const { limits, gift } = store.state.peek();
      const first = strictest(roomsOf(limits, meta, gift, now));
      late = first && first.left <= 0 ? late + seconds : 0;
      if (!meta.endless || late < LONGER.rest) return null;
      const message = t().stopped;
      return late < LONGER.stop ? { message, atRest: true } : message;
    },
  };
}
