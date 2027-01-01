/**
 * The format of a table: section 5 of docs/PINBALL.md. One unit is a tenth of the width of a table: x to the right, z towards the player, y up.
 * Angles in degrees, 0 to the right, 90 far. The ten tables are copies of `docs/design/pinball/tables/`, which stays the reference.
 */
export type Place = readonly [x: number, z: number];
export type Point = readonly [x: number, y: number, z: number];
export type Pair = readonly [Place, Place];
/** What something is made of: it says how much it throws the ball back. */
export type Stuff = 'wood' | 'soft' | 'rubber' | 'metal' | 'target' | 'flipper';

interface Common {
  /** Where to shoot when the straight way to its middle is not free. */
  readonly aim?: Place;
  readonly floor?: number;
  /** Absent when the round begins. */
  readonly off?: boolean;
}
/** Always kicks. */
export interface BumperDef extends Common { readonly kind: 'bumper'; readonly at: Place; readonly r?: number; readonly kick?: number }
interface Plate extends Common {
  readonly p: Pair;
  readonly kick?: number;
  /** A flap: a ball smaller than `lets` goes in, any ball gets out towards `way`. */
  readonly lets?: number;
  readonly way?: Place;
}
export interface TargetDef extends Plate { readonly kind: 'target' }
/** Lies down when it is hit. */
export interface DropDef extends Plate { readonly kind: 'drop' }
/** Shows the part `opens` once its goal is done. */
export interface DoorDef extends Plate { readonly kind: 'door'; readonly opens: string }
/** Counts when the ball goes away from the player; `both` for either way. */
export interface LaneDef extends Common { readonly kind: 'lane'; readonly p: Pair; readonly both?: boolean }
export interface SpinnerDef extends Common { readonly kind: 'spinner'; readonly p: Pair }
/** `size`: new radius of the ball. */
export interface SpotDef extends Common { readonly kind: 'spot'; readonly at: Place; readonly r: number; readonly size?: number }
/** Holds the ball `hold` seconds, then throws it `out`, or sends it `to` a rail. */
export type HoleDef = Common & { readonly kind: 'hole'; readonly at: Place; readonly r: number; readonly hold?: number; readonly speed: number } & (
  | { readonly out: Place; readonly spread?: number; readonly to?: undefined }
  | { readonly to: string; readonly out?: undefined; readonly spread?: undefined });
export interface ZoneDef extends Common {
  readonly kind: 'zone'; readonly at: Place; readonly r: number; readonly pull?: number; readonly swirl?: number; readonly wind?: Place;
}
export interface RailDef extends Common {
  readonly kind: 'rail';
  /** A smooth line goes through these points. */
  readonly path: readonly Point[];
  /** Where the ball enters, and in which direction when it is not the one of the path. */
  readonly mouth?: Pair;
  readonly dir?: Place;
  /** Inner width; height under which the ramp is a wall for the floor, 0.75 for a ball of 0.72; length of its end like a roof. */
  readonly wide?: number;
  readonly solid?: number;
  readonly roof?: number;
  /** Speed at which it lets the ball down; speed and spread of the ball at its end. */
  readonly max?: number;
  readonly out?: number;
  readonly spread?: number;
  /** Seconds of a ride: the rail carries the ball, whatever its speed. */
  readonly ride?: number;
  /** The points of the path are the places of a ride at equal times: they give its speed, and no line is drawn through them. */
  readonly beats?: true;
  /** Next rail or hole; or three of them, chosen by the flipper held at the end: left, none, right. */
  readonly to?: string;
  readonly fork?: readonly [string, string, string];
  /** Rail that replaces this one after each ride. */
  readonly swap?: string;
  /** Floor at its end. */
  readonly lands?: number;
}
export type PartDef = BumperDef | TargetDef | DropDef | DoorDef | LaneDef | SpinnerDef | SpotDef | HoleDef | ZoneDef | RailDef;

/** A chain of capsules. With an id, a step can switch it. */
export interface WallDef { readonly p: readonly Place[]; readonly of?: Stuff; readonly id?: string; readonly floor?: number; readonly off?: boolean }
export interface ArcDef { readonly c: Place; readonly r: number; readonly a: Place; readonly of?: Stuff; readonly floor?: number }
/** Drop targets that stand up again together, `back` seconds after the last one was hit. */
export interface GroupDef { readonly id: string; readonly ids: readonly string[]; readonly back: number }
export interface FlipperDef {
  readonly side: -1 | 1; readonly at: Place; readonly len: number; readonly base: number; readonly tip: number; readonly rest: number; readonly floor?: number;
}

export interface GoalDef {
  readonly id: string;
  /** The part that leads there, when no shot reaches it directly. */
  readonly by?: string;
  /** Times it must be reached, 1 when missing. A list has one number for each level: calm, classic, quick. */
  readonly count?: number | readonly [number, number, number];
  /** Extra progress from a whole spinner turn or a ball rolling back off a rail. */
  readonly meter?: 'turn' | 'echo';
}
/** What a step changes for the ball. */
export interface Feel { readonly pull: number; readonly drag: number }
export interface StepDef {
  readonly id: string;
  readonly goals: readonly GoalDef[];
  readonly inOrder?: boolean;
  readonly on?: readonly string[];
  readonly off?: readonly string[];
  /** Groups that stay down. */
  readonly keep?: readonly string[];
  readonly feel?: Partial<Feel>;
  /** New radius of the ball. */
  readonly size?: number;
  /** Zones that take turns, `every` so many seconds. */
  readonly gust?: { readonly ids: readonly string[]; readonly every: number };
}

export interface Table {
  /** Value of the option `table`. */
  readonly id: string;
  /** Names of the two side targets; `from`: where the left soft wall begins. */
  readonly sides: { readonly left: string; readonly right: string; readonly from?: number };
  readonly walls?: readonly WallDef[];
  readonly arcs?: readonly ArcDef[];
  readonly parts: Readonly<Record<string, PartDef>>;
  readonly groups?: readonly GroupDef[];
  /** A second floor, with its own weight. */
  readonly floors?: readonly { readonly pull?: number }[];
  /** More flippers, moved with the two others. */
  readonly flippers?: readonly FlipperDef[];
  readonly story: readonly StepDef[];
}

type Keys<U> = U extends unknown ? keyof U : never;
type Field<U, K> = U extends unknown ? (K extends keyof U ? U[K] : never) : never;
/** The fields of every kind, for whoever reads a part without looking at its kind first. */
export type AnyDef = { readonly [K in Keys<PartDef | WallDef>]?: Field<PartDef | WallDef, K> };
