/**
 * A card of thick board that lies on a table, lifts, turns over and slides. For the card games only: the others do not load it, and it
 * knows no rule. A card is a model of `still`, drawn once and shown by one call however many there are, so its shadow is a true one:
 * `createCast` tells the renderer when to draw the shadows again.
 */
import type { Color } from '../../gl/types';
import { bake } from '../bake';
import { type Mesh, type Point2, plate } from '../shapes';
import type { Renderer3D, SceneLook } from '../types';

/** In metres. */
export interface CardShape {
  readonly width: number;
  readonly length: number;
  readonly thickness: number;
  /** Of the corners. */
  readonly radius: number;
  /** Sides of a corner. Default: 5; fewer for small cards, when there are many. */
  readonly steps?: number;
}

/** The middle of the card, then from the outside in: `spin` around the vertical, `tilt` that raises the far edge, `turn` around its long side. */
export interface CardPose {
  x: number;
  y: number;
  z: number;
  spin: number;
  tilt: number;
  /** 0: the face is up. `PI`: the back is up. */
  turn: number;
  /** Of the width and of the length: 1 at rest. */
  wide: number;
  long: number;
}

export const createPose = (pose: Partial<CardPose> = {}): CardPose => ({ x: 0, y: 0, z: 0, spin: 0, tilt: 0, turn: 0, wide: 1, long: 1, ...pose });

/** As a share of the thickness. */
const CUT = 0.2;
const CORNER_STEPS = 5;

/** The outline of a rectangle with round corners, around its middle, counterclockwise for a y that goes up. */
export function rounded(width: number, height: number, radius: number, steps = CORNER_STEPS): Point2[] {
  const reach = Math.min(radius, width / 2, height / 2);
  const corners = [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const;
  return corners.flatMap(([right, up], corner) => Array.from({ length: reach > 0 ? steps + 1 : 1 }, (_, i): Point2 => {
    const angle = ((corner + i / steps) * Math.PI) / 2;
    return [right * (width / 2 - reach) + reach * Math.cos(angle), up * (height / 2 - reach) + reach * Math.sin(angle)];
  }));
}

/** Kept as long as the shape is: a round makes its own, and takes it away with it. */
const bodies = new WeakMap<CardShape, Mesh>();
function bodyOf(shape: CardShape): Mesh {
  const { width, length, thickness, radius, steps } = shape;
  let body = bodies.get(shape);
  if (!body) bodies.set(shape, (body = plate(rounded(width, length, radius, steps), thickness, thickness * CUT)));
  return body;
}

/** The board of a card around the origin of the group. */
export function drawBody(r3: Renderer3D, shape: CardShape, color: Color): void {
  r3.push();
  r3.rotateX(-Math.PI / 2);
  r3.mesh(bodyOf(shape), 0, 0, 0, color);
  r3.pop();
}

/** Opens a group on one side of the card: its origin lies on it, y goes out of the card, x to the right of who looks at it. */
export function pushSide(r3: Renderer3D, shape: CardShape, side: 'face' | 'back'): void {
  r3.push();
  if (side === 'back') r3.rotateZ(Math.PI);
  r3.translate(0, shape.thickness / 2, 0);
}

/** Opens the group of a card in its pose. Close it with `r3.pop()`. */
export function pushCard(r3: Renderer3D, { x, y, z, spin, tilt, turn, wide, long }: Readonly<CardPose>): void {
  r3.push();
  r3.translate(x, y, z);
  r3.rotateY(spin);
  r3.rotateX(tilt);
  r3.rotateZ(turn);
  r3.scale(wide, 1, long);
}

/**
 * Shows a card. `name` says which model, the same for all the cards that look alike: a card whose face nobody may know has the name of its
 * back, and nothing on its face. Neither the renderer nor a shadow then holds anything that tells two of them apart.
 */
export function drawCard(r3: Renderer3D, name: string, pose: Readonly<CardPose>, draw: (r3: Renderer3D) => void, glow = 0): void {
  pushCard(r3, pose);
  if (glow > 0) r3.glow(glow);
  r3.still(name, bake, draw);
  r3.pop();
}

/** A larger card under one that lies at this place, for a cursor or a card that can be taken. `out` is how far it sticks out, `height` how high. */
export function drawMark(r3: Renderer3D, shape: CardShape, { x, z, spin, wide, long }: Readonly<CardPose>, out: number, height: number, color: Color): void {
  r3.push();
  r3.translate(x, height / 2, z);
  r3.rotateY(spin);
  r3.scale(wide + (2 * out) / shape.width, height / shape.thickness, long + (2 * out) / shape.length);
  drawBody(r3, shape, color);
  r3.pop();
}

export interface Cast {
  /** To give to `begin`: the same object each time. */
  readonly look: SceneLook;
  /** The name of the model and the pose of each card, in the same order at each frame. */
  add(name: string, pose: Readonly<CardPose>): void;
  /** After the last card. The renderer reads `look` once the frame has been told. */
  end(): void;
}

/** For all the tables: one that is set again, on a screen of another size, never has a number of the one before it, whose shadows would stay. */
let moments = 0;

/**
 * The shadows of models are drawn when `look.shadows` changes, and only then. Here this number changes when a card is no longer where the
 * last frame had it: no movement can be forgotten, and a table at rest costs nothing.
 */
export function createCast(look: SceneLook): Cast {
  const own = { ...look, shadows: 0 };
  const last: (string | number)[] = [];
  let at = 0;
  let moved = false;
  const put = (value: string | number) => {
    if (last[at] !== value) moved = true;
    last[at++] = value;
  };
  return {
    look: own,
    add(name, { x, y, z, spin, tilt, turn, wide, long }) {
      put(name);
      put(x);
      put(y);
      put(z);
      put(spin);
      put(tilt);
      put(turn);
      put(wide);
      put(long);
    },
    end() {
      if (moved || at !== last.length) own.shadows = ++moments;
      last.length = at;
      at = 0;
      moved = false;
    },
  };
}
