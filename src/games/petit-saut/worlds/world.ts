/**
 * What a world is made of. A new world is one file of this shape, one line in index.ts and in names.ts, one name at the end of ids.ts and one file in ../parts.
 * It is not added to ../later.ts: it has the 15 kB of a part for itself, comes when the player chooses it, and stays on the device from then on. The rules
 * of its obstacles are in ../traps.ts, in the 80 kB of the game. Their drawings, in ../obstacles, and its giant, in ../art/giants, are in its part: `toits` is
 * the example to follow. The first worlds have theirs in their parts too: ../later.ts, which the camp needs, has no room for them.
 */
import type { Vec3 } from '../../../gl3d/types';
import type { Creature } from '../art/giants/creature';
import type { Paint } from '../art/model';
import type { Rig, Twin } from '../art/twin';
import type { Course, Kind } from '../rules';
import type { Obstacles } from '../obstacles/obstacle';
import type { TrapKind } from '../traps';
import type { WorldId } from './ids';

export interface WorldTexts {
  /** Status for the row ahead: 38 characters at most. */
  ahead: { meadow: string; path: string; stream: string; special: string };
  /** The same for the obstacles that only this world has. */
  traps: Partial<Record<TrapKind, string>>;
  /** Names of the two chapters that only this world has: its rule, and the veil that hides the far rows. 24 characters at most. */
  chapters: { twist: string; veil: string };
  /** What the seed turns a hero into: 20 characters at most. */
  giant: string;
  /** Status when the hero falls in the water: 38 characters at most. */
  splash: string;
}

/** Something that stands on the ground, with its shadow. */
export interface Prop extends Twin {
  /** Width, depth and height in metres, for the shadow. */
  shade: readonly [width: number, depth: number, height: number];
  /** Radius of a pool of light on the ground, in metres. */
  glow?: number;
}

/** Tones of a kind of row, as 0xrrggbb: two close shades, then what lies out of the columns. */
export interface Ground {
  base: number;
  other: number;
  side: number;
  /** Marks on it: ruts, foam, seams. */
  mark: number;
  pattern: 'patches' | 'ruts' | 'planks' | 'cobbles' | 'waves' | 'prints' | 'glass' | 'returns';
}

/** Small things in the air: `fall` and `drift` in metres per second. */
export interface Air {
  color: number;
  count: number;
  size: number;
  fall: number;
  drift: number;
  /** Height of a drop of rain, in metres. Default: `size`. */
  long?: number;
}

export interface WorldData {
  id: WorldId;
  course: Course;
  /** Beats per minute of its music, when things act on them: that of its line in ../look.ts. `course.steady` then makes them last whole steps. */
  tempo?: number;
  texts: { fr: WorldTexts; en: WorldTexts };
  light: {
    /** Direction to the light: always from the top left, behind the scene, so that fronts are darker than tops. */
    sun: Vec3;
    ambient: number;
    /** Colour of the far rows: the sky of this world. */
    sky: number;
    fog: { near: number; far: number };
    shadow: number;
    /** From 0 to 1. */
    shadowStrength: number;
    /** The light of the lanterns. */
    glow: number;
    /** On a ground as pale as the light itself, a lamp is a beam of this body, in this rim. */
    beam?: { rim: number; body: number };
    /** A night does not get darker with the dark theme. */
    night?: boolean;
  };
  /** Dusk, snow or mist: the far rows fade into this colour during a veiled chapter. */
  veil: number;
  ground: { meadow: Ground; path: Ground; stream: Ground; /** Ice, belt, or carts with a beat. */ special?: Ground };
  /** Dust under the feet, then water. */
  dust: number;
  /** The bank under a meadow. */
  bank: number;
  drop: number;
  air: Air;
  paint: Paint;
  /** The three obstacles. */
  blocks: Readonly<Record<Kind, Prop>>;
  /** Carts of `size` columns, for the kinds 1 to 3. Without `belt`, or on a belt. */
  cart(size: number, kind: Kind, belt: boolean): Prop;
  /** Height of the steps of what moves on the paths, in metres, when it walks instead of rolling. */
  gait?: number;
  /** What floats, `size` columns long. Its top is a quarter of a metre above the water. */
  float(size: number, dives: boolean): Prop;
  /** What its own obstacles are made of. A jet, a wave and a gust are drawn by gl3d/hazards.ts. */
  traps: Partial<Record<TrapKind, Prop>>;
  /** Between two gates, or two passages of a burning row. */
  wall?: Prop;
  /** Small things on free cells, never in the way: at most a hand high. */
  decor: readonly Prop[];
  /** Closes both sides of a meadow row, one metre wide. */
  sides: readonly Prop[];
  /** Fills the rows behind the start, one after the other. */
  behind: readonly Prop[];
  /** Taller things further away. */
  far: readonly Prop[];
  /** Under the hero that it throws. */
  spring: Prop;
  /** Crosses the sky from time to time. */
  flyer: { rig: Rig; height: number; speed: number; flap: number; size: number };
}

/** A world that one plays in, as its part brings it. The camp shows the others without all this. */
export interface PlayWorld extends WorldData {
  /** How the rows of its obstacles are drawn, in both views. */
  obstacles: Obstacles;
  /** What the seed turns a hero into. */
  creature: Creature;
}
