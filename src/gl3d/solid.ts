/** The exact volume of something drawn, for the touch: it comes from the calls that draw it, so the two cannot differ. */
import type { Theme } from '../gl/types';
import { VERTEX_FLOATS } from './geometry';
import { INSTANCE_FLOATS, Scene, sharedGeometry } from './scene';
import type { Camera, Renderer3D, Vec3 } from './types';

/** Of one plane: its normal, which points out, then its distance from the origin along it. */
const PLANE_FLOATS = 4;
const SAME = 1e-5;

/** Convex parts, each one the space behind all of its planes. */
export interface Solid {
  /** Of the upright cylinder around the origin that holds everything. */
  readonly radius: number;
  readonly height: number;
  readonly planes: Float64Array;
  /** Index in `planes` where each part ends. */
  readonly ends: readonly number[];
}

const NO_CAMERA: Camera = { views: [] };

/** Runs `draw` once, without a screen, and keeps the triangles as planes. `draw` chooses its colours without `r3.theme`. */
export function createSolid(draw: (r3: Renderer3D) => void): Solid {
  const scene = new Scene({ view: { width: 1, height: 1 }, theme: {} as Theme, reducedMotion: true });
  scene.begin(NO_CAMERA, { shadow: [0, 0, 0, 0] });
  draw(scene);
  const { vertices, indices, ranges } = sharedGeometry();
  const planes: number[] = [];
  const ends: number[] = [];
  let radius = 0;
  let height = 0;
  for (const { shape, data, count } of scene.batches) {
    if (shape === 'shadow') continue;
    const { first, count: length } = ranges[shape];
    for (let instance = 0; instance < count; instance++) {
      const m = data.subarray(instance * INSTANCE_FLOATS, (instance + 1) * INSTANCE_FLOATS);
      /** As in the vertex shader. */
      const place = (index: number): Vec3 => {
        const at = index * VERTEX_FLOATS;
        const [x, y, z] = [0, 1, 2].map((i) => vertices[at + i] * (m[12 + i] - 2 * m[15]) + vertices[at + 3 + i] * m[15]);
        const [px, py, pz] = [0, 4, 8].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z + m[row + 3]);
        radius = Math.max(radius, Math.hypot(px, pz));
        height = Math.max(height, py);
        return [px, py, pz];
      };
      const start = planes.length;
      for (let i = first; i < first + length; i += 3) {
        const [a, b, c] = [place(indices[i]), place(indices[i + 1]), place(indices[i + 2])];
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
    }
  }
  return { radius, height, planes: new Float64Array(planes), ends };
}

/**
 * Part of a ray, from 0 to `limit`, before it enters the solid, or Infinity. The ray starts at `x`, `y`, `z` as seen from the
 * origin of the solid, and goes along `dx`, `dy`, `dz`.
 */
export function enterSolid({ radius, height, planes, ends }: Solid, x: number, y: number, z: number, dx: number, dy: number, dz: number, limit = 1): number {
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

  let nearest = Infinity;
  let at = 0;
  for (let part = 0; part < ends.length; part++) {
    const end = ends[part];
    let first = from;
    let last = Math.min(to, nearest);
    for (; at < end && first <= last; at += PLANE_FLOATS) {
      const room = planes[at + 3] - planes[at] * x - planes[at + 1] * y - planes[at + 2] * z;
      const speed = planes[at] * dx + planes[at + 1] * dy + planes[at + 2] * dz;
      if (speed < 0) first = Math.max(first, room / speed);
      else if (speed > 0) last = Math.min(last, room / speed);
      else if (room < 0) last = -1;
    }
    at = end;
    if (first <= last) nearest = first;
  }
  return nearest;
}
