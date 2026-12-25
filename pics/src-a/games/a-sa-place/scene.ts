/** Where every thing is shown: at its place, on its way there, or under the finger. Nothing here is a rule. */
import { pickRay } from '../../gl3d/picking';
import type { MutableVec3, Vec3 } from '../../gl3d/types';
import type { Range } from './page';
import { camera, SPOT_AT, TALL, type Target, trayAt } from './room';
import type { State } from './rules';
import type { Spot } from './words';

export interface Body { x: number; y: number; z: number; fromX: number; fromY: number; fromZ: number; toX: number; toY: number; toZ: number; /** From 0 to 1; 1 when it is there. */ t: number }

const FLIGHT = 0.32;
export const createBody = (index: number, count: number): Body => {
  const [x, y, z] = trayAt(index, count);
  return { x, y, z, fromX: x, fromY: y, fromZ: z, toX: x, toY: y, toZ: z, t: 1 };
};
/** Sends a thing to a spot, or to its place on the tray. */
export function send(body: Body, index: number, count: number, spot: Spot | null): void {
  const [x, y, z]: Vec3 = spot ? SPOT_AT[spot] : trayAt(index, count);
  if (body.toX === x && body.toY === y && body.toZ === z && body.t >= 1 && body.x === x && body.z === z) return;
  Object.assign(body, { fromX: body.x, fromY: body.y, fromZ: body.z, toX: x, toY: y, toZ: z, t: 0 });
}
export function advanceBody(body: Body, dt: number): void {
  if (body.t >= 1) return;
  body.t = Math.min(1, body.t + dt / FLIGHT);
  const s = body.t * body.t * (3 - 2 * body.t);
  body.x = body.fromX + (body.toX - body.fromX) * s;
  // What goes under a piece of furniture comes in from the front: it does not jump there.
  body.y = body.fromY + (body.toY - body.fromY) * s + 4 * s * (1 - s) * (body.toY > 0.2 ? 0.55 : 0.12);
  body.z = body.fromZ + (body.toZ - body.fromZ) * s;
}
export const land = (body: Body): void => {
  body.t = 1 - 1e-9;
  advanceBody(body, 1);
};

/** A thing that is carried is in front of the room, as in a hand. */
const HAND = 1.5;
const from: MutableVec3 = [0, 0, 0];
const along: MutableVec3 = [0, 0, 0];
/** Units above the finger: it must not hide what it carries. */
const ABOVE = 12;
export function carry(body: Body, x: number, y: number): void {
  if (!pickRay(camera, x, Math.max(0, y - ABOVE), from, along)) return;
  const t = (HAND - from[2]) / along[2];
  body.x = from[0] + along[0] * t;
  body.y = from[1] + along[1] * t - TALL / 2;
  body.z = HAND;
  body.t = 1;
  body.toX = Number.NaN; // wherever it goes next is another place
}

/** All that the views draw. */
export interface Shown {
  state: State;
  bodies: Body[];
  /** The text of the page, in words. */
  sentences: readonly string[];
  /** What to do, over the text, or ''. */
  task: string;
  /** Grows when the text, what is over it or what is underlined in it changes: the page is laid out again. */
  edition: number;
  under: readonly Range[];
  /** Sentences that are lit: for the thing that is chosen, or because the story is there. */
  lit: readonly number[];
  /** Sentences that the last check found true. */
  right: readonly number[];
  /** The sentence to read again, or -1. */
  framed: number;
  /**
   * What the scene says on a paper: what the room shows after a mistake and what to do now, in three lines, or a short message for `left` seconds.
   * `from`, `to`: the words of the second line that are not those of the text. `low`: things wait on the tray, so that it is over the button.
   */
  strip: { readonly lines: readonly [string] | readonly [string, string, string]; readonly from: number; readonly to: number; readonly low: boolean; left: number } | null;
  /** The thing that waits for its place, or -1. */
  chosen: number;
  /** It is under the finger, over this spot. */
  dragging: boolean;
  over: Spot | null;
  /** Things that have left: the text does not speak of them. */
  gone: readonly boolean[];
  focus: Target | null;
  pressed: Target | null;
  /** Seconds since the page was found right, or -1. */
  passing: number;
  star: boolean;
  /** The story, sentence by sentence: which one, and for how long. */
  replay: { step: number; age: number } | null;
  /** Seconds since a place was touched before any thing: they hop, to be chosen first. -1 otherwise. */
  calling: number;
  time: number;
}
/** Seconds of these hops. */
export const CALL = 0.7;
/** Seconds between two sentences that light up, once all is right. */
export const LIGHTING = 0.28;
