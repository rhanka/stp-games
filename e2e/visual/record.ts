// What the visual QA writes for one game on one screen, and what the contact sheet reads. Node runs it as it is.
import type { View } from '../catalogue.ts';

export const STATES = ['card', 'page', 'start', 'first action', 'middle', 'pause', 'end'] as const;
export type State = (typeof STATES)[number];
export type Mode = 'light' | 'dark';
/** `phone` is a common one, played by touch; `desktop` is played with the keyboard; `small` is the smallest supported screen. */
export type Screen = 'phone' | 'desktop' | 'small';

export interface Picture {
  state: State;
  mode: Mode;
  /** File name, next to the record. */
  file: string;
  /** Width of what the picture shows, in CSS px: the scale of the picture. */
  width: number;
  /** Text of the status line, or empty on a page without one. */
  status: string;
  /** Title and message of the end panel when the round is over, or null. */
  over: string | null;
  /** What the player did since the previous state. */
  actions: string[];
}

export interface Reactions {
  /** Taps or keys whose effect could be judged. */
  judged: number;
  /** Judged inputs that changed neither the picture nor the texts within WAIT_MS. */
  without: number;
  /** Inputs that could not be judged: no visible change, but the picture moves by itself or the round ended. */
  unknown: number;
  /** Labels of the inputs without effect. */
  labels: string[];
  /** Milliseconds from the input to the end of the first frame that shows a change. */
  median: number | null;
  worst: number | null;
}

export interface Finish {
  reached: boolean;
  /** `script` is play.e2e.ts; `generic` is a sweep of taps or keys that knows nothing about the game. */
  by: 'script' | 'generic';
  seconds: number;
}

export interface Measures {
  reactions?: Reactions;
  /** Share of the screen covered by the box of the game during a round, from 0 to 1. */
  playArea?: number;
  /** Smallest button, link or choice of the shell, by its shorter side. Targets drawn in the canvas are not covered. */
  target?: { size: number; name: string; state: State };
  frames?: { perSecond: number; longest: number };
  finish?: Finish;
}

/** What is filmed on each screen: a game, once for each of its views. */
export interface Sequence {
  game: string;
  /** Null for a game with a single view. */
  view: View | null;
}

export interface GameRecord extends Sequence {
  title: string;
  screen: Screen;
  viewport: { width: number; height: number };
  pictures: Picture[];
  measures: Measures;
  /** Parts of the sequence that failed, with the reason. */
  notCovered: string[];
  seconds: number;
}

/** An input without visible change after this time has no effect. */
export const WAIT_MS = 600;
