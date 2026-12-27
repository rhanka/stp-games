import type { Locator, Page } from '@playwright/test';

export type Direction = 'up' | 'down' | 'left' | 'right';

/** Optional `shortHold` export of a game's script. Holds its first gesture through the comparison frames.
 * Coordinates run from 0 to 1 from the top left of the canvas. */
export interface ShortHold {
  x: number;
  y: number;
  /** Frames to reach the first playable note before the check gives an input. */
  before?: number;
  /** Frames to keep the first press down. */
  frames?: number;
}

/** What a full-round script receives: a 360 x 640 touch screen, the game page open, no round started. */
export interface FullRound {
  /** A loop has a `tap` or a `page.waitForTimeout` at each turn: there a script that was cut stops, see `endLeft` in driver.ts. */
  page: Page;
  /** The status line above the canvas. */
  status: Locator;
  /** Selects a choice of the game by its French label. */
  choose(label: string): Promise<void>;
  /** Starts the round and waits for the canvas. */
  start(): Promise<void>;
  /** Taps the canvas, or throws: it never touches anything else. Positions go from 0 to 1, from the top left corner. */
  tap(x: number, y: number): Promise<void>;
  /** Holds a touch on the canvas while the script advances the round. */
  hold(x: number, y: number, whileHeld: () => Promise<void>): Promise<void>;
  /** Swipes across the middle of the canvas, or throws. */
  swipe(direction: Direction): Promise<void>;
  /**
   * Repeats `move` until the round ends, for the scripts that cannot tell which move is the last. Times in milliseconds:
   * `timeout` is a time of play, which a slow browser does not shorten (see pace.ts), and `interval` a time of the clock.
   */
  untilEnd(move: (turn: number) => Promise<void>, times: { timeout: number; interval: number }): Promise<void>;
}

/** Default export of `src/games/<id>/play.e2e.ts`: plays until the end panel is shown. */
export type PlayFullRound = (round: FullRound) => Promise<void>;
