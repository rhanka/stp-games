/** What one round shows on screen, shared by the session that changes it and the drawing code that reads it. */
import type { Clears, Grid, Piece } from './rules';

/** Durations in seconds. */
export const CLEAR_TIME = 0.5;
export const OVER_TIME = 0.8;
/** How long the trail of an instant drop stays. Shorter than `CLEAR_TIME`: it is gone before any cell moves. */
export const DROP_TIME = 0.3;
/** Rows per second squared, for the cells that fall after a clear. */
const SETTLE_GRAVITY = 60;

export type Phase = 'fall' | 'clear' | 'settle' | 'over';

export interface Drop {
  /** The piece where it was let go. */
  readonly from: Piece;
  /** Rows it went down. */
  readonly rows: number;
  /** Seconds since the drop. */
  age: number;
}

export interface CascadeState {
  phase: Phase;
  /** Seconds spent in the current phase. */
  time: number;
  grid: Grid;
  piece: Piece | null;
  next: Piece;
  calm: boolean;
  level: number;
  /** Clears set off by the last landing, including the current one. */
  chain: number;
  bestChain: number;
  /** Points of the current clear. */
  gained: number;
  /** Set during `clear` and `settle`. */
  clears: Clears | null;
  /** The last instant drop, for its trail only: it never delays the game. */
  drop: Drop | null;
  /** Rows fallen by each cell of `grid`, set during `settle`. */
  falls: readonly number[];
}

/** Rows covered after `time` seconds by a cell that has `distance` rows to fall. */
export function settledRows(distance: number, time: number): number {
  return Math.min(distance, (SETTLE_GRAVITY * time * time) / 2);
}

export function settleTime(distance: number): number {
  return Math.sqrt((2 * distance) / SETTLE_GRAVITY);
}
