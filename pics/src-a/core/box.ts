/**
 * The box of a game, drawn by the game: a few solid things on a plain ground, lit as the painted boxes are. It runs when the site is built, never in
 * the page: `cover.box` of the contract is recorded, and the catalogue draws the record. docs/GAME_CONTRACT.md, "The box of a game".
 */
import type { Point2 } from '../gl3d/shapes';
import type { Renderer } from '../gl/types';

export type Place = readonly [x: number, y: number, z: number];

export interface BoxLook {
  /** `#rrggbb`. */
  color: string;
  /** 0 is chalk, 0.4 (the default) painted wood, 0.6 lacquer. */
  gloss?: number;
  metal?: boolean;
  /** Gives light itself, from 0 to 1. */
  glow?: number;
  /**
   * A drawing on the thing, with the 2D renderer in its evening colours: 100 units wide, and as high as its side asks. What it leaves empty has the
   * colour of the thing.
   */
  print?: (r: Renderer, width: number, height: number) => void;
  /** The side that carries the drawing. Default: 'top'. */
  on?: 'top' | 'front';
}
export type Look = string | BoxLook;

export interface BoxKit {
  /**
   * The ground, its darker colour far away, and the eye. By default the eye is at [0.2, 2.2, 5.3] and looks at [0, 0.7, 0]: things that hold in
   * x from -1.1 to 1.1 and y from 0 to 2 are well placed. The foot of the picture is under the name of the game. `night`: the light of the moon.
   */
  room(look: { ground: string; far?: string; eye?: Place; at?: Place; night?: boolean }): void;
  /** `at` is the middle of the thing. `round` is the radius of its edges. */
  block(at: Place, size: Place, look: Look, round?: number): void;
  /** One size for a ball, three for an egg. */
  ball(at: Place, size: number | Place, look: Look): void;
  /** Turned around the vertical through `at`: radius and height of each point, from the foot to the top. */
  turned(at: Place, profile: readonly Point2[], look: Look): void;
  /** An outline of x and y with its thickness along z. */
  cut(at: Place, outline: readonly Point2[], depth: number, look: Look, bevel?: number): void;
  /** A round stick between two places. */
  rod(from: Place, to: Place, radius: number, look: Look): void;
  /** What `draw` puts is moved, turned (degrees around x, then y, then z) and scaled as one thing. */
  group(place: { at?: Place; turn?: Place; scale?: number }, draw: () => void): void;
  /** What `draw` puts belongs to the box only, such as a sun far away: `figure` of look.ts leaves it out. */
  behind(draw: () => void): void;
  /** A `print` with the 2D view of the game, in the state that `cover.play` has reached. */
  readonly view: (r: Renderer, width: number, height: number) => void;
}
