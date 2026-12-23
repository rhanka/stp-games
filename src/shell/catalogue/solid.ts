/**
 * The record of a box that a game has drawn (src/core/box.ts), and its shapes. Neither DOM nor WebGL here: the page draws it with solidPainter.ts, and
 * a script without a browser with the same shapes and the same light.
 */
import { lathe, plate, type Point2 } from '../../gl3d/shapes';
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
}

/** Position, normal, and place in the shape from 0 to 1, for the print. */
export const FLOATS = 9;
export interface SolidMesh { vertices: Float32Array; indices: Uint16Array }

const pairs = (flat: readonly number[]) => Array.from({ length: flat.length / 2 }, (_, i): Point2 => [flat[2 * i], flat[2 * i + 1]]);

/** A block with round edges, and a ball when the radius is half of its side. */
function block(size: readonly [number, number, number], round: number, steps: number): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const core = size.map((side) => side / 2 - round);
  // Along one side of a face: the turn of one corner, then that of the other.
  const tilts = Array.from({ length: 2 * steps }, (_, i) => (i < steps ? Math.tan((Math.PI / 4) * (i / (steps - 1) - 1)) : Math.tan(((Math.PI / 4) * (i - steps)) / (steps - 1))));
  for (let axis = 0; axis < 3; axis++) for (const way of [1, -1]) {
    const first = vertices.length / FLOATS;
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    tilts.forEach((b, j) => tilts.forEach((a, i) => {
      const length = Math.hypot(a, b, 1);
      const normal = [0, 0, 0];
      [normal[axis], normal[u], normal[v]] = [way / length, a / length, b / length];
      const at = [0, 0, 0];
      [at[axis], at[u], at[v]] = [way * core[axis], (i < steps ? -1 : 1) * core[u], (j < steps ? -1 : 1) * core[v]];
      const point = at.map((value, k) => value + normal[k] * round);
      vertices.push(...point, ...normal, ...point.map((value, k) => value / size[k] + 0.5));
    }));
    const row = tilts.length;
    for (let j = 0; j < row - 1; j++) for (let i = 0; i < row - 1; i++) {
      const [a, b, c, d] = [first + j * row + i, first + j * row + i + 1, first + (j + 1) * row + i + 1, first + (j + 1) * row + i];
      indices.push(...(way > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]));
    }
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function meshOf(shape: SolidShape): SolidMesh {
  if (shape[0] === 'b') return block([shape[1], shape[2], shape[3]], Math.max(shape[4], 0.001), 4);
  if (shape[0] === 's') return block([1, 1, 1], 0.5, 9);
  const mesh = shape[0] === 'l' ? lathe(pairs(shape[1]), 36) : plate(pairs(shape[1]), shape[2], shape[3]);
  const count = mesh.vertices.length / 6;
  const vertices = new Float32Array(count * FLOATS);
  for (let i = 0; i < count; i++) {
    const [x, y, z, nx, ny, nz] = mesh.vertices.subarray(6 * i, 6 * i + 6);
    // Back from the cube of side 1 to its true size.
    const normal = [nx / mesh.size[0], ny / mesh.size[1], nz / mesh.size[2]];
    const length = Math.hypot(...normal);
    vertices.set([x * mesh.size[0] + mesh.centre[0], y * mesh.size[1] + mesh.centre[1], z * mesh.size[2] + mesh.centre[2], ...normal.map((value) => value / length), x + 0.5, y + 0.5, z + 0.5], i * FLOATS);
  }
  return { vertices, indices: mesh.indices };
}

/** The ground, which turns up into a wall far away without an edge, as in a studio. */
export function roomMesh(): SolidMesh {
  const vertices: number[] = [];
  const indices: number[] = [];
  const BEND = 1.4;
  const [WALL, STEPS] = [-3.4, 12];
  const rows: number[][] = [7, 5, 4, 3, 2, 1, 0].map((z) => [z, 0, 1, 0]);
  for (let i = 0; i <= STEPS; i++) {
    const angle = ((i / STEPS) * Math.PI) / 2;
    rows.push([WALL + BEND - BEND * Math.sin(angle), BEND - BEND * Math.cos(angle), Math.cos(angle), Math.sin(angle)]);
  }
  rows.push([WALL, 9, 0, 1]);
  for (const [z, y, ny, nz] of rows) for (const x of [-9, 9]) vertices.push(x, y, z, 0, ny, nz, 0, 0, 0);
  for (let i = 0; i < rows.length - 1; i++) indices.push(2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2);
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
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

export function eyeMatrix([, , , ...eye]: Solid['room']): Float32Array {
  const at = eye.slice(0, 3);
  const [r, u, b] = axesFrom(unit(at.map((value, i) => value - eye[i + 3])));
  const [near, far] = [0.5, 40];
  const [k, l] = [-(far + near) / (far - near), (-2 * far * near) / (far - near)];
  const [w, h] = [1 / (REACH * ASPECT), 1 / REACH];
  return new Float32Array([
    r[0] * w, u[0] * h, b[0] * k, -b[0], r[1] * w, u[1] * h, b[1] * k, -b[1], r[2] * w, u[2] * h, b[2] * k, -b[2],
    -dot(r, at) * w, -dot(u, at) * h, -dot(b, at) * k + l, dot(b, at),
  ]);
}

export function lightMatrix(towards: readonly number[]): Float32Array {
  const [r, u, b] = axesFrom(towards);
  const middle = [0, 0.8, 0];
  return new Float32Array([
    r[0] / HALF, u[0] / HALF, -b[0] / DEPTH, 0, r[1] / HALF, u[1] / HALF, -b[1] / DEPTH, 0, r[2] / HALF, u[2] / HALF, -b[2] / DEPTH, 0,
    -dot(r, middle) / HALF, -dot(u, middle) / HALF, dot(b, middle) / DEPTH, 1,
  ]);
}

/** Place of a part as a 4 x 4 matrix, by columns. */
export function placeOf(part: SolidPart): Float32Array {
  const [x, y, z, a = 1, b = 0, c = 0, d = 0, e = 1, f = 0, g = 0, h = 0, i = 1] = part.slice(5);
  return new Float32Array([a, d, g, 0, b, e, h, 0, c, f, i, 0, x, y, z, 1]);
}

const channel = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
/** 0xrrggbb, in linear light. */
export const linear = (color: number): [number, number, number] => [16, 8, 0].map((shift) => channel(((color >> shift) & 255) / 255)) as [number, number, number];
