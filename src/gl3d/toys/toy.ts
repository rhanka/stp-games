/**
 * Small toys of wood and lacquer, described once as data and drawn in both views: with volumes on the table, or flat, as seen from
 * the front. A toy stands on its origin: x to the right, y up, z towards the player, in metres.
 */
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../types';
import { rotated } from './options';
import { MATTER, type Paint, type Paints } from './paints';

/** `rod` is a cylinder that stands, `wheel` one that faces the player. The others are what they are called. */
export type PartShape = 'block' | 'rod' | 'wheel' | 'ball' | 'cone';

export interface Part {
  readonly shape: PartShape;
  readonly paint: Paint;
  /** Centre. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  /** Turn in the plane of the picture, counterclockwise, in radians. */
  readonly turn: number;
  /** Radius of the edges of a block. */
  readonly round: number;
}

export interface Toy {
  readonly parts: readonly Part[];
  /** The same parts from the back to the front, for the flat view. */
  readonly layers: readonly Part[];
}

const part = (shape: PartShape, paint: Paint, x: number, y: number, z: number, width: number, height: number, depth: number, turn: number, round: number): Part =>
  ({ shape, paint, x, y, z, width, height, depth, turn, round });

export const block = (paint: Paint, x: number, y: number, z: number, width: number, height: number, depth: number, round = 0.03, turn = 0): Part =>
  part('block', paint, x, y, z, width, height, depth, turn, Math.min(round, width / 2, height / 2, depth / 2));
export const rod = (paint: Paint, x: number, y: number, z: number, width: number, height: number, turn = 0): Part =>
  part('rod', paint, x, y, z, width, height, width, turn, 0);
export const wheel = (paint: Paint, x: number, y: number, z: number, width: number, depth: number, height = width): Part =>
  part('wheel', paint, x, y, z, width, height, depth, 0, 0);
export const ball = (paint: Paint, x: number, y: number, z: number, width: number, height = width, depth = width, turn = 0): Part =>
  part('ball', paint, x, y, z, width, height, depth, turn, 0);
export const cone = (paint: Paint, x: number, y: number, z: number, width: number, height: number, turn = 0): Part =>
  part('cone', paint, x, y, z, width, height, width, turn, 0);

/** An eye that looks at the player, with its light. */
export const eye = (x: number, y: number, z: number, size: number): readonly Part[] => [
  ball('white', x, y, z, size),
  ball('ink', x + size * 0.06, y, z + size * 0.27, size * 0.62),
  ball('white', x - size * 0.06, y + size * 0.16, z + size * 0.52, size * 0.2),
];

/** A smile in small beads on a round face: `x`, `y`, `z` is the middle of the mouth, `round` the radius of the face. */
export const smile = (x: number, y: number, z: number, width: number, round: number, size = 0.036): readonly Part[] =>
  Array.from({ length: 15 }, (_, i) => {
    const across = (i / 7 - 1) * (width / 2);
    return ball('ink', x + across, y + (across / (width / 2)) ** 2 * width * 0.2, z - round + Math.sqrt(Math.max(0, round * round - across * across)), size);
  });

export const createToy = (...parts: readonly (Part | readonly Part[])[]): Toy => {
  const all = parts.flat();
  return { parts: all, layers: [...all].sort((a, b) => a.z + a.depth / 2 - (b.z + b.depth / 2)) };
};

/** Draws a toy in the current group. Move, turn or squash the group, not the toy. `one` paints every part with one colour. */
export function drawToy(r3: Renderer3D, toy: Toy, paints: Paints, one?: Color): void {
  const { parts } = toy;
  r3.push();
  for (let i = 0; i < parts.length; i++) {
    const { shape, paint, x, y, z, width, height, depth, turn, round } = parts[i];
    const color = one ?? paints[paint].face;
    r3.material(MATTER[paint], i);
    if (shape === 'block' && turn === 0) {
      r3.box(x, y, z, width, height, depth, color, round);
      continue;
    }
    if (shape === 'rod' && turn === 0) {
      r3.cylinder(x, y, z, width / 2, height, color);
      continue;
    }
    if (shape === 'ball' && width === height && width === depth) {
      r3.sphere(x, y, z, width / 2, color);
      continue;
    }
    r3.push();
    r3.translate(x, y, z);
    if (turn !== 0) r3.rotateZ(turn);
    if (shape === 'block') r3.box(0, 0, 0, width, height, depth, color, round);
    else if (shape === 'rod') r3.cylinder(0, 0, 0, width / 2, height, color);
    else if (shape === 'cone') r3.cone(0, 0, 0, width / 2, height, color);
    else if (shape === 'wheel') {
      r3.scale(1, height / width, 1);
      r3.rotateX(Math.PI / 2);
      r3.cylinder(0, 0, 0, width / 2, depth, color);
    } else {
      r3.scale(width, height, depth);
      r3.sphere(0, 0, 0, 0.5, color);
    }
    r3.pop();
  }
  r3.pop();
}

/** Where a flat toy goes, in logical units: `x`, `y` is its foot. */
export interface FlatPose {
  /** Logical units for one metre. */
  scale: number;
  /** Stretches the width and the height. Default: 1. */
  wide?: number;
  tall?: number;
  /** Paints every part with one colour: an outline to recognise. */
  one?: Color;
  /** Looks to the left. */
  mirror?: boolean;
}

const triangle = [0, 0, 0, 0, 0, 0];

/** The same toy without depth. Each part has a darker edge below, so that it keeps a volume. */
export function drawFlatToy(r: Renderer, toy: Toy, paints: Paints, x: number, y: number, pose: FlatPose): void {
  const { layers } = toy;
  const side = pose.mirror ? -1 : 1;
  const sx = pose.scale * (pose.wide ?? 1);
  const sy = pose.scale * (pose.tall ?? 1);
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    const { shape, paint, turn, round } = layer;
    const cx = x + layer.x * sx * side;
    const cy = y - layer.y * sy;
    const width = layer.width * sx;
    const height = layer.height * sy;
    const rotation = -turn * side;
    const { face, shade } = paints[paint];
    if (shape === 'cone') {
      const cos = Math.cos(rotation);
      const sin = Math.sin(rotation);
      for (let k = 0; k < 3; k++) {
        const px = k === 2 ? 0 : (k === 0 ? -1 : 1) * (width / 2);
        const py = k === 2 ? -height / 2 : height / 2;
        triangle[k * 2] = cx + px * cos - py * sin;
        triangle[k * 2 + 1] = cy + px * sin + py * cos;
      }
      r.poly(triangle, pose.one ?? face);
      continue;
    }
    const radius = shape === 'ball' || shape === 'wheel' ? Math.min(width, height) / 2 : shape === 'rod' ? Math.min(width, height) * 0.15 : round * pose.scale;
    r.rect(cx - width / 2, cy - height / 2, width, height, pose.one ?? shade, rotated(radius, rotation));
    if (pose.one) continue;
    // The light comes from the top left.
    const edge = Math.min(width, height) * 0.09;
    r.rect(cx - width / 2, cy - height / 2, width - edge, height - edge, face, rotated(Math.max(0, radius - edge / 2), rotation));
  }
}
