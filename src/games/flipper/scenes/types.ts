/** What a table adds to the shared view in 3D: its hour, its colours, its scenery and what moves in it. Section 7.1 of docs/PINBALL.md. */
import type { Color } from '../../../gl/types';
import type { Material } from '../../../gl3d/materials';
import type { Mood } from '../../../gl3d/moods';
import type { Lamp, Renderer3D } from '../../../gl3d/types';
import type { Painter, Pen } from '../kit';
import type { Ball } from '../physics';

/** The poses of the moment. A scene reads them, and never computes an animation that belongs to a kind of part. */
export interface TableView {
  /** Seconds of play. They stop with a pause, and stay at 0 with reduced motion. */
  time: number;
  /** Seconds of the physics in one of play: a level plays the same film slower. */
  pace: number;
  /** The first ball, to look at. */
  ball(): Ball | undefined;
  /** Step of the story, seconds since it began, and seconds since the story was told: `ENDED` once nothing moves any more, -1 before. */
  step: number;
  since: number;
  told: number;
  /** Whether the part is there; seconds since it was hit; how much of it stands, from 0 to 1; turns of a spinner. */
  on(id: string): boolean;
  age(id: string): number;
  /** Seconds since a goal was reached by this part. */
  reached(id: string): number;
  up(id: string): number;
  turns(id: string): number;
  /** The ball that a rail carries now, or undefined. */
  riding(rail: string): Ball | undefined;
  /** Times that a goal of the step is still to be reached, 0 when it belongs to another step. */
  left(goal: string): number;
}

export interface Colors {
  /** What the frame, the walls and the posts are made of. */
  readonly body: Material;
  readonly wood: Color;
  readonly brass: Color;
  readonly shoulder: Color;
  readonly wall: Color;
  readonly sling: Color;
  readonly rope: Color;
  readonly flipper: Color;
  readonly band: Color;
  readonly apron: Color;
  /** Glass of an arrow that asks for nothing: it must never call louder than the lit one. */
  readonly quiet: Color;
}

export interface Scenery {
  readonly mood: Mood;
  /** For a table whose light changes with the story: one of a few moods made once, never a new one in a frame. */
  moodAt?(view: TableView): Mood;
  /** For a dark table: the ball is white and gives this share of light by itself. */
  shine?(view: TableView): number;
  /** How high the second floor of the table is while a ball can play on it, else 0: its ball and its flippers are drawn there. */
  upper?(view: TableView): number;
  /** Under water, the ball leaves bubbles. */
  readonly bubbles?: boolean;
  /** Nearer than this row, nothing stands over the floor: a ball further away shows through what is before it. Default: 7. */
  readonly covered?: number;
  readonly lamps: readonly Lamp[];
  /** How far the light of a lamp of the floor goes, as a share of the usual way: less where many are lit at once. */
  readonly reach?: number;
  readonly trail: Color;
  readonly colors: Colors;
  /** The picture of the floor. */
  floor(p: Painter): void;
  /** A flipper of the table's own, its pivot at the origin and its tip along x: in the place of the plain one. */
  paddle?(w: Pen): void;
  /** What stands on both shoulders, in the place of the lanterns. */
  shoulders?(w: Pen): void;
  /** What never moves, on the table and around it. It draws the walls and the arcs of the table, and the parts named in `parts`. */
  still(w: Pen): void;
  /** The scenery outside the frame, on both sides. Not at `plain`, and at `low` only on a renderer that draws it once for all the frames. */
  around?(w: Pen): void;
  /**
   * What stays where it is, but is no part of `still`: a veil, the light of the sun, a floor of the lowest level. On a device that keeps a still
   * picture of the scenery, it is drawn there only when `state` gives another number: it must not count on moving.
   */
  readonly far?: { state(view: TableView): number; draw(r: Renderer3D, view: TableView): void };
  /** What moves, at each frame: models by `still`, so that each one costs one call. */
  draw(r: Renderer3D, view: TableView): void;
  /** The parts that the scene draws itself. The others get the plain shape of their kind. */
  readonly parts: readonly string[];
  /** The picture in the porthole, for each step of the story. */
  icon(w: Pen, step: number): void;
  /** Another number when something has settled in another place: the shadows are drawn again. */
  settled(view: TableView): number;
}
