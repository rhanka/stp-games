/**
 * How a row with an obstacle is drawn, in both views. The rules of an obstacle are in ../traps.ts, in the game; its drawings are here. Those of
 * a world that is a part of its own come with it, and weigh nothing in the game; those of the first worlds are in the game: ./first.ts.
 * Those of a part import no code of the game, not even a number: they receive it in `tools`. The bundler would cut the game in two for a part that does, and the
 * game would weigh as much as before. All of them read the time of the rules, and give the same warnings in both views.
 */
import type { Renderer } from '../../../gl/types';
import type { Renderer3D } from '../../../gl3d/types';
import type { Item, Lane } from '../rules';
import type { Stage } from '../stage';
import type { Tones } from '../tones';
import type { Trap, TrapKind } from '../traps';
import type { Painted, TOOLS } from '../view';
import type { Built } from '../view3d';
import type { World } from '../rules';

interface Common {
  world: World;
  stage: Stage;
  tones: Tones;
  lane: Lane;
  trap: Trap;
  index: number;
  /** Nothing moves by itself. */
  still: boolean;
  tools: typeof TOOLS;
}

/** What floats: `i` is its place in the row, `way` where it goes. */
export type SolidItem = (row: Solid, built: Built, item: Item, x: number, i: number, way: 1 | -1) => void;

/** One row of the scene, on the ground at `y`. */
export interface Solid extends Common {
  r3: Renderer3D;
  y: number;
  z: number;
  /** What the obstacle is made of, and its wall: `traps` and `wall` of the world. */
  built: Built;
  wall: Built;
  /** On a full screen, whose walls go on up to its edges: there is no way around. */
  filled: boolean;
  /** Columns of such a wall on each side of the path. */
  beyond: number;
  /** From 1 on a beat that is heard to 0 before the next one. */
  beat(): number;
  /** With its shadow, when it is on the screen. */
  put(r3: Renderer3D, built: Built, x: number, y: number, z: number): void;
  cast(r3: Renderer3D, x: number, y: number, z: number, width: number, depth: number, height: number): void;
  bubbles(r3: Renderer3D, item: Item, x: number, z: number): void;
  lamp(r3: Renderer3D, item: Item, x: number, y: number, z: number, way: 1 | -1, size: number): void;
  /** Everything that moves on the row. `draw` instead of what floats, `over` after it. */
  items(draw?: SolidItem, over?: SolidItem): void;
}

export type FlatItem = (row: Flat, item: Item, x: number, depth: number) => void;

/** One row of the flat view: its near edge is at `y`, and the feet of what stands on it at `feet`. */
export interface Flat extends Common {
  r: Renderer;
  y: number;
  feet: number;
  picture: Painted;
  wall: Painted;
  shadow(x: number, y: number, width: number, depth: number): void;
  /** As above: `draw` instead of the picture of what floats, on its shadow. */
  items(draw?: FlatItem, over?: FlatItem): void;
}

/**
 * Each of the two draws the whole row on its ground, and calls `items` where its carts or its floats come. The row that they receive is the same object for all
 * rows: nothing is made while a picture is drawn, and nothing may keep it.
 */
export interface Obstacle {
  solid(row: Solid): void;
  flat(row: Flat): void;
}
/** An obstacle that is not here is only made of what floats. */
export type Obstacles = Partial<Record<TrapKind, Obstacle>>;
