/** What a place gives to the race: all that is seen outside the barriers and over the road, and the paints of what is not its own. */
import type { Mood } from '../../gl3d/moods';
import type { Model } from '../../gl3d/renderer';
import type { Renderer3D } from '../../gl3d/types';
import type { Sight } from './road3d';
import type { Paint } from './solid';
import type { Track } from './track';

/** A model already made, or what draws it with the shapes of the renderer. */
export type Brick = Model | ((into: Renderer3D) => void);

export interface Scenery {
  readonly id: string;
  /** Sky, sun, haze. */
  readonly mood: Mood;
  /** The race draws the road, its kerbs, its barriers, the arrows of the bends and the gantry of the start, with these paints. */
  readonly road: RoadPaints;
  /** From 0 to 1: how much the road lets through of `mirror`. 0 is a dry road. */
  readonly wet: number;
  /** Metres that go down under the road: 0 on the ground, more on a bridge. */
  readonly foot: number;
  /** What stands still between two places of the lap, in metres of the world: one model, one call. `far` is for the pieces after the second one. */
  build(track: Track, from: number, to: number, far: boolean): Brick;
  /** What shines in the same piece, upside down under the road. Only if `wet`. */
  mirror?(track: Track, from: number, to: number): Brick;
  /** The horizon, the same from everywhere: one model. */
  horizon(track: Track): Brick;
  /** At each frame, with nothing created: discs of light (`halo`), people, what moves. `s` is where the player is, `clock` is in seconds. */
  live(r3: Renderer3D, track: Track, s: number, clock: number): void;
}

/** A place ready to be seen, along one track. */
export interface World {
  readonly mood: Mood;
  /** Whom the data comes from, when its licence asks for it. */
  readonly credit?: string;
  /** All that the eye sees but the machines and what lies on the road. With `warm`, more is made ready in each frame. */
  draw(r3: Renderer3D, sight: Sight, s: number, warm: boolean, clock: number): void;
}
/** What each file of `parts/` gives. */
export type Part = (track: Track) => World;

export interface RoadPaints {
  readonly road: Paint;
  /** Off the road, inside a barrier: the short cuts. */
  readonly rough: Paint;
  readonly line: Paint;
  readonly dash: Paint;
  readonly kerbs: readonly [Paint, Paint];
  readonly wall: Paint;
  /** The rail on top of the wall, light or cloth: one follows it in a bend. */
  readonly rail: Paint;
  readonly under: Paint;
  /** "Look here": arrows, pads, ramps. The same colour for the boxes. */
  readonly accent: Paint;
  readonly board: Paint;
}
