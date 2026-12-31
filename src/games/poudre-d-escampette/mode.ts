/** What each of the three parts gives to the game: its runs, and what happens during one of them. */
import type { Outcome, Renderer, Renderer3D } from '../../core/contract';
import type { Color } from '../../gl/types';
import type { Ghost } from './ghost';
import type { Saved } from './progress';
import type { Level, Ride } from './rules';
import type { Shade } from './runs';
import type { Hour } from './sky';
import type { Plan } from './slope';

export interface Run {
  id: string;
  name: string;
  /** Under the name: one or several lines. */
  notes: readonly string[];
  shade: Shade | null;
  hour: Hour;
  plan: Plan;
  /** Null: this mode gives none. */
  stars: number | null;
  /** Stars that are missing to open it. */
  missing: number;
}

/** The ball of the free ride. */
export interface Ball { x: number; s: number; y: number; size: number; roll: number; taken: number }

export interface Play {
  step(ride: Ride): void;
  readonly ghost: Ghost | null;
  readonly ball: Ball | null;
  /** From 0 to 1: how close the ball is. */
  readonly danger: number;
  /** Two short texts at the top of the picture: the large one, then the small one. */
  readonly large: string;
  readonly small: string;
  /** To say now, once: a goal that is reached. */
  readonly news: string | null;
  score(ride: Ride): number;
  /** The end of the round, some time before it is told. */
  end(ride: Ride, saved: Saved): Outcome | null;
}

export interface Mode {
  runs(saved: Saved, level: Level, random: () => number): readonly Run[];
  start(run: Run, ride: Ride, level: Level, saved: Saved): Play;
  /** Things of this mode only. */
  drawFlat?(r: Renderer, play: Play, x: (metres: number) => number, y: (metres: number) => number, scale: number, snow: Color): void;
  draw?(r3: Renderer3D, play: Play, clock: number): void;
}
