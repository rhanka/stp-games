/**
 * The record of a box that a game has drawn (src/core/box.ts), and its shapes. Neither DOM nor WebGL here: the page draws it with solidPainter.ts, and
 * a script without a browser with the same shapes and the same light.
 */
import { boundsOf, type Faces, latheFaces, plateFaces, type Point2 } from '../../gl3d/faces';
import type { Picture } from './picture';

/** `b`: a block, its sizes and the radius of its edges. `s`: a ball of diameter 1. `l`: a turned profile. `p`: an outline, its thickness and its bevel. */
export type SolidShape =
  | ['b', x: number, y: number, z: number, round: number]
  | ['s']
  | ['l', profile: number[]]
  | ['p', outline: number[], depth: number, bevel: number];

/**
 * Number of the shape, colour, gloss (metal: minus one, minus the gloss), glow, print (from 1, minus for the front, 0 for none), then the place: x, y, z,
 * and the nine numbers of the turn and the scale, by rows, unless they change nothing.
 */
export type SolidPart = number[];

export interface Solid {
  /** Colours near and far, 0xrrggbb, then the eye and what it looks at. */
  room: [near: number, far: number, night: 0 | 1, ...eye: [number, number, number, number, number, number]];
  shapes: SolidShape[];
  parts: SolidPart[];
  prints: Picture[];
  /** The parts that only the box has: a figure is without them. */
  behind?: number[];
}

/** Position, normal, and place in the shape from 0 to 1, for the print. */
export const FLOATS = 9;
export interface SolidMesh { vertices: Float32Array; indices: Uint16Array }

const pairs = (flat: readonly number[]) => Array.from({ length: flat.length / 2 }, (_, i): Point2 => [flat[2 * i], flat[2 * i + 1]]);

/** A block with round edges, and a ball when the radius is half of its side. */
function block(size: readonly number[], round: number, steps: number): Faces {
  const points: number[][] = [];
  const indices: number[] = [];
  // Along one side of a face: the turn of one corner, then that of the other.
  const tilts = Array.from({ length: 2 * steps }, (_, i) => Math.tan((Math.PI / 4) * (i < steps ? i / (steps - 1) - 1 : (i - steps) / (steps - 1))));
  const row = tilts.length;
  for (let axis = 0; axis < 3; axis++) for (const way of [1, -1]) {
    tilts.forEach((b, j) => tilts.forEach((a, i) => {
      const first = points.length;
      // Out of the face, then along both of its sides; `k` finds x, y and z in that order.
      const normal = [way, a, b].map((value) => value / Math.hypot(a, b, 1));
      const sides = [way, i < steps ? -1 : 1, j < steps ? -1 : 1];
      const order = [0, 1, 2].map((k) => (k - axis + 3) % 3);
      points.push([...order.map((from, k) => sides[from] * (size[k] / 2 - round) + normal[from] * round), ...order.map((from) => normal[from])]);
      if (i < row - 1 && j < row - 1) for (const k of way > 0 ? [0, 1, row + 1, 0, row + 1, row] : [0, row + 1, 1, 0, row, row + 1]) indices.push(first + k);
    }));
  }
  return { points, indices };
}

/** The ground and the things: the place in the shape goes from 0 to 1 along each side. */
function meshFrom({ points, indices }: Faces): SolidMesh {
  const [size, centre] = boundsOf(points);
  return { vertices: new Float32Array(points.flatMap((point) => [...point, ...size.map((side, k) => (point[k] - centre[k]) / side + 0.5)])), indices: new Uint16Array(indices) };
}

export const meshOf = (shape: SolidShape): SolidMesh => meshFrom(
  shape[0] === 'b' ? block(shape.slice(1, 4) as number[], Math.max(shape[4], 0.001), 4)
    : shape[0] === 's' ? block([1, 1, 1], 0.5, 9)
      : shape[0] === 'l' ? latheFaces(pairs(shape[1]), 36) : plateFaces(pairs(shape[1]), shape[2], shape[3]));

/** The ground, which turns up into a wall far away without an edge, as in a studio. */
export function roomMesh(): SolidMesh {
  const BEND = 1.4;
  const WALL = -3.4;
  const STEPS = 12;
  const rows: number[][] = [7, 5, 4, 3, 2, 1, 0].map((z) => [z, 0, 1, 0]);
  for (let i = 0; i <= STEPS; i++) {
    const angle = ((i / STEPS) * Math.PI) / 2;
    rows.push([WALL + BEND - BEND * Math.sin(angle), BEND - BEND * Math.cos(angle), Math.cos(angle), Math.sin(angle)]);
  }
  rows.push([WALL, 9, 0, 1]);
  return meshFrom({
    points: rows.flatMap(([z, y, ny, nz]) => [-9, 9].map((x) => [x, y, z, 0, ny, nz])),
    indices: rows.slice(1).flatMap((_, i) => [0, 1, 3, 0, 3, 2].map((k) => 2 * i + k)),
  });
}

/** Towards the sun, a unit vector: that of the painted boxes. */
export const SUN = [-0.5, 0.68, 0.535] as const;
/** Width of the picture for its height, and half of what the eye sees in height, as a tangent. */
export const ASPECT = 0.8;
export const REACH = Math.tan((33 * Math.PI) / 360);

/** The 4 x 4 matrices, by columns: of the eye, then of a light far away that sees a square of `HALF` around the things. */
export const HALF = 3.2;
export const DEPTH = 6;
type Axes = readonly [right: readonly number[], up: readonly number[], back: readonly number[]];
const cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: readonly number[]) => a.map((value) => value / Math.hypot(...a));
const axesFrom = (back: readonly number[]): Axes => {
  const right = unit(Math.abs(back[1]) > 0.999 ? [1, 0, 0] : cross([0, 1, 0], back));
  return [right, cross(back, right), back];
};
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Seen from `at` along three axes, with the scale of each one. `near`: what is added to the depth. The eye makes smaller what is far, a light does not. */
function seenFrom([r, u, b]: Axes, at: readonly number[], [w, h, k]: readonly number[], near: number, eye: 0 | 1): Float32Array {
  return new Float32Array([
    ...[0, 1, 2].flatMap((i) => [r[i] * w, u[i] * h, b[i] * k, -b[i] * eye]),
    -dot(r, at) * w, -dot(u, at) * h, -dot(b, at) * k + near, eye ? dot(b, at) : 1,
  ]);
}

export function eyeMatrix([, , , ...eye]: Solid['room']): Float32Array {
  const at = eye.slice(0, 3);
  const near = 0.5;
  const far = 40;
  return seenFrom(axesFrom(unit(at.map((value, i) => value - eye[i + 3]))), at, [1 / (REACH * ASPECT), 1 / REACH, -(far + near) / (far - near)], (-2 * far * near) / (far - near), 1);
}

export const lightMatrix = (towards: readonly number[]) => seenFrom(axesFrom(towards), [0, 0.8, 0], [1 / HALF, 1 / HALF, -1 / DEPTH], 0, 0);

/** Place of a part as a 4 x 4 matrix, by columns. That of nothing changes nothing. */
export function placeOf(part: SolidPart): Float32Array {
  const [x = 0, y = 0, z = 0, a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = part.slice(5);
  return new Float32Array([a, d, g, 0, b, e, h, 0, c, f, i, 0, x, y, z, 1]);
}

const channel = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
/** 0xrrggbb, in linear light. */
export const linear = (color: number): [number, number, number] => [16, 8, 0].map((shift) => channel(((color >> shift) & 255) / 255)) as [number, number, number];
