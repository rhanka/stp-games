/**
 * Something that acts at a steady beat and says so before: a gate, a jet, a wave, a gust. No drawing, no state: the time alone tells all of it,
 * so that a planner can look ahead and a view can show what is about to come.
 */
export interface Rhythm {
  /** Seconds from the start of an action to the next one. */
  readonly period: number;
  /** Seconds that the action lasts. */
  readonly hot: number;
  /** Seconds of the warning, which ends when the action starts. */
  readonly warn: number;
}

/** Seconds since the last start, for one whose first start is at `at`. */
export function sinceStart({ period }: Rhythm, at: number, time: number): number {
  const since = (time - at) % period;
  return since < 0 ? since + period : since;
}

export const isActing = (rhythm: Rhythm, at: number, time: number): boolean => sinceStart(rhythm, at, time) < rhythm.hot;

/** How far the action is, from 0 to 1, or -1 when there is none. */
export function actionOf(rhythm: Rhythm, at: number, time: number): number {
  const since = sinceStart(rhythm, at, time);
  return since < rhythm.hot ? since / rhythm.hot : -1;
}

/** Size of what bursts out during an action, `act` from 0 to 1: nearly whole at once, since it acts at once, and as long as it acts. */
export const burst = (act: number): number => Math.min(1, 0.5 + act * 8, (1 - act) * 6);

/** From 0 to 1 during the warning, 0 the rest of the time. */
export const omenOf = (rhythm: Rhythm, at: number, time: number): number =>
  rhythm.warn > 0 ? Math.max(0, 1 - (rhythm.period - sinceStart(rhythm, at, time)) / rhythm.warn) : 0;
