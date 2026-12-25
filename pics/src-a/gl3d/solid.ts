/** The exact volume of something drawn, for the touch: it comes from the calls that draw it, so the two cannot differ. */
import type { Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { type Batch, INSTANCE_FLOATS, Scene, trianglesOf } from './scene';
import type { Mesh } from './shapes';
import type { Camera, Renderer3D, Vec3 } from './types';

/** Of one plane: its normal, which points out, then its distance from the origin along it. */
const PLANE_FLOATS = 4;
const SAME = 1e-5;
/** Of the box around one part: its lowest corner, then its highest. */
const BOX_FLOATS = 6;
/** Around each box, in metres: more than the planes, which are merged within `SAME`, can stand out of the triangles. */
const MARGIN = 1e-3;

/** Of one round part: the place of its upright axis, then its height and its radius below and above. */
const ROUND_FLOATS = 6;
/** What a round part costs, in planes. */
const ROUND_COST = 3;

/** What the touch has cost so far, for the tests: solids met by a ray, and planes compared with it. */
export const solidWork = { solids: 0, planes: 0 };

/** Convex parts, each one the space behind all of its planes. */
export interface Solid {
  /** Of the upright cylinder around the origin that holds everything. */
  readonly radius: number;
  readonly height: number;
  readonly planes: Float64Array;
  /** Index in `planes` where each part ends. */
  readonly ends: readonly number[];
  /** A box around each part, to pass over the planes of those far from the ray. */
  readonly boxes: Float64Array;
  /** The parts of turned shapes. */
  readonly rounds: Float64Array;
}

/** Position in the unit cube, then normal. */
type Corner = readonly [x: number, y: number, z: number, nx: number, ny: number, nz: number];

const NO_CAMERA: Camera = { views: [] };

/** Runs `draw` once, without a screen, and keeps the triangles as planes. `draw` chooses its colours without `r3.theme`. */
export function createSolid(draw: (r3: Renderer3D) => void): Solid {
  const scene = new Scene({ view: { width: 1, height: 1 }, theme: {} as Theme, reducedMotion: true });
  scene.begin(NO_CAMERA, { shadow: [0, 0, 0, 0] });
  draw(scene);
  const planes: number[] = [];
  const rounds: number[] = [];
  const ends: number[] = [];
  const boxes: number[] = [];
  let radius = 0;
  let height = 0;
  /** Adds a turned mesh, which must stand upright. */
  const addRounds = (m: Float32Array, { centre, rounds: parts }: Mesh) => {
    const wide = Math.hypot(m[0], m[8]);
    if (Math.abs(m[1]) + Math.abs(m[9]) + Math.abs(m[4]) + Math.abs(m[6]) > SAME || Math.abs(wide - Math.hypot(m[2], m[10])) > SAME) {
      throw new Error('createSolid: a turned shape must stand upright');
    }
    for (const [low, radiusLow, high, radiusHigh] of parts) {
      const [y0, y1] = [low, high].map((value) => m[7] + m[5] * (value - centre[1]));
      rounds.push(m[3], m[11], y0, radiusLow * wide, y1, radiusHigh * wide);
      radius = Math.max(radius, Math.hypot(m[3], m[11]) + Math.max(radiusLow, radiusHigh) * wide);
      height = Math.max(height, y1);
    }
  };
  /** Adds the planes of a convex part, given by its triangles in the instance `m`. */
  const addPart = (m: Float32Array, corners: readonly Corner[]) => {
    const low = [Infinity, Infinity, Infinity];
    const high = [-Infinity, -Infinity, -Infinity];
    /** As in the vertex shader. */
    const place = (corner: Corner): Vec3 => {
      const [x, y, z] = [0, 1, 2].map((i) => corner[i] * (m[12 + i] - 2 * m[15]) + corner[3 + i] * m[15]);
      const [px, py, pz] = [0, 4, 8].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z + m[row + 3]);
      radius = Math.max(radius, Math.hypot(px, pz));
      height = Math.max(height, py);
      [px, py, pz].forEach((value, i) => {
        low[i] = Math.min(low[i], value - MARGIN);
        high[i] = Math.max(high[i], value + MARGIN);
      });
      return [px, py, pz];
    };
    const start = planes.length;
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = [place(corners[i]), place(corners[i + 1]), place(corners[i + 2])];
      const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const size = Math.hypot(nx, ny, nz);
      if (size < 1e-9) continue;
      const plane = [nx / size, ny / size, nz / size, (nx * a[0] + ny * a[1] + nz * a[2]) / size];
      // The triangles of a flat face share one plane.
      let known = false;
      for (let at = start; at < planes.length && !known; at += PLANE_FLOATS) known = plane.every((value, k) => Math.abs(value - planes[at + k]) < SAME);
      if (!known) planes.push(...plane);
    }
    ends.push(planes.length);
    boxes.push(...low, ...high);
  };
  for (const batch of scene.batches) {
    const { shape, mesh, data, count } = batch;
    if (shape === 'shadow') continue;
    for (let i = 0; i < count; i++) {
      const m = data.subarray(i * INSTANCE_FLOATS, (i + 1) * INSTANCE_FLOATS);
      if (mesh?.rounds.length) addRounds(m, mesh);
      for (const part of convexParts(batch)) addPart(m, part);
    }
  }
  return { radius, height, planes: new Float64Array(planes), ends, boxes: new Float64Array(boxes), rounds: new Float64Array(rounds) };
}

/** The corners of the triangles of each convex part of a batch. */
function convexParts(batch: Batch): Corner[][] {
  const { mesh } = batch;
  if (mesh) {
    // In the unit cube of the instance.
    return mesh.parts.map((part) => Array.from({ length: part.length / 3 }, (_, i): Corner => {
      const [x, y, z] = [0, 1, 2].map((axis) => (part[3 * i + axis] - mesh.centre[axis]) / mesh.size[axis]);
      return [x, y, z, 0, 0, 0];
    }));
  }
  const { vertices, indices, first, count } = trianglesOf(batch);
  return [Array.from(indices.subarray(first, first + count), (index) => [...vertices.subarray(index * VERTEX_FLOATS, (index + 1) * VERTEX_FLOATS)] as unknown as Corner)];
}

/**
 * True when a ray passes beside the box at `at` between `first` and `last`. It takes the inverse of the direction: along an axis,
 * an infinite one gives the right answer, or NaN on a face, which never rejects.
 */
function missesBox(boxes: Float64Array, at: number, x: number, y: number, z: number, ix: number, iy: number, iz: number, first: number, last: number): boolean {
  const x0 = (boxes[at] - x) * ix;
  const x1 = (boxes[at + 3] - x) * ix;
  const y0 = (boxes[at + 1] - y) * iy;
  const y1 = (boxes[at + 4] - y) * iy;
  const z0 = (boxes[at + 2] - z) * iz;
  const z1 = (boxes[at + 5] - z) * iz;
  return Math.max(first, Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)) > Math.min(last, Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1));
}

/**
 * Part of a ray, from 0 to `limit`, before it enters the solid, or Infinity. The ray starts at `x`, `y`, `z` as seen from the
 * origin of the solid, and goes along `dx`, `dy`, `dz`.
 */
export function enterSolid({ radius, height, planes, ends, boxes, rounds }: Solid, x: number, y: number, z: number, dx: number, dy: number, dz: number, limit = 1): number {
  solidWork.solids++;
  // Most rays pass far from it: outside the cylinder around it, or over its top.
  const a = dx * dx + dz * dz;
  const b = x * dx + z * dz;
  const c = x * x + z * z - radius * radius;
  let from = 0;
  let to = limit;
  if (a > 1e-12) {
    const root = b * b - a * c;
    if (root < 0) return Infinity;
    from = Math.max(from, (-b - Math.sqrt(root)) / a);
    to = Math.min(to, (-b + Math.sqrt(root)) / a);
  } else if (c > 0) return Infinity;
  if (dy < 0) from = Math.max(from, (height - y) / dy);
  if (from > to) return Infinity;

  const [ix, iy, iz] = [1 / dx, 1 / dy, 1 / dz];
  let nearest = Infinity;
  let at = 0;
  for (let part = 0; part < ends.length; part++) {
    const end = ends[part];
    let first = from;
    let last = Math.min(to, nearest);
    if (missesBox(boxes, part * BOX_FLOATS, x, y, z, ix, iy, iz, first, last)) {
      at = end;
      continue;
    }
    const begin = at;
    for (; at < end && first <= last; at += PLANE_FLOATS) {
      const room = planes[at + 3] - planes[at] * x - planes[at + 1] * y - planes[at + 2] * z;
      const speed = planes[at] * dx + planes[at + 1] * dy + planes[at + 2] * dz;
      if (speed < 0) first = Math.max(first, room / speed);
      else if (speed > 0) last = Math.min(last, room / speed);
      else if (room < 0) last = -1;
    }
    solidWork.planes += (at - begin) / PLANE_FLOATS;
    at = end;
    if (first <= last) nearest = first;
  }

  for (let i = 0; i < rounds.length; i += ROUND_FLOATS) {
    const below = (rounds[i + 2] - y) * iy;
    const above = (rounds[i + 4] - y) * iy;
    const first = Math.max(from, Math.min(below, above));
    const last = Math.min(to, nearest, Math.max(below, above));
    if (!(first <= last)) continue;
    solidWork.planes += ROUND_COST;
    const enter = enterCone(rounds, i, x, y, z, dx, dy, dz, first, last);
    if (enter < nearest) nearest = enter;
  }
  return nearest;
}

/** The same for the round part at `i`, between `first` and `last`, where the ray is between its foot and its top. */
function enterCone(rounds: Float64Array, i: number, x: number, y: number, z: number, dx: number, dy: number, dz: number, first: number, last: number): number {
  const px = x - rounds[i];
  const pz = z - rounds[i + 1];
  const slope = (rounds[i + 5] - rounds[i + 3]) / (rounds[i + 4] - rounds[i + 2]);
  // The radius at the height of the ray, and how it changes along it.
  const radius = rounds[i + 3] + slope * (y - rounds[i + 2]);
  const change = slope * dy;
  // Inside where a t² + 2 b t + c is not above 0.
  const a = dx * dx + dz * dz - change * change;
  const b = px * dx + pz * dz - radius * change;
  const c = px * px + pz * pz - radius * radius;
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return c <= 0 ? first : Infinity;
    const at = -c / (2 * b);
    if (b > 0) return first <= at ? first : Infinity;
    return at <= last ? Math.max(first, at) : Infinity;
  }
  const root = b * b - a * c;
  if (root < 0) return a < 0 ? first : Infinity;
  const [near, far] = [(-b - Math.sqrt(root)) / a, (-b + Math.sqrt(root)) / a];
  if (a > 0) return Math.max(first, near) <= Math.min(last, far) ? Math.max(first, near) : Infinity;
  // Steeper than the cone: inside before the first crossing, or after the second one.
  if (first <= far) return first;
  return near <= last ? Math.max(first, near) : Infinity;
}
