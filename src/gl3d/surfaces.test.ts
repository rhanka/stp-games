import { describe, expect, it } from 'vitest';
import { VERTEX_FLOATS } from './geometry';
import type { Mesh } from './shapes';
import { lump, sheet, tube } from './surfaces';
import type { Vec3 } from './types';

const minus = (a: readonly number[], b: readonly number[]) => a.map((value, i) => value - b[i]);
const cross = (a: readonly number[], b: readonly number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Points in metres and normals of each triangle. */
const triangles = ({ vertices, indices, size, centre }: Mesh) => Array.from({ length: indices.length / 3 }, (_, i) => [0, 1, 2].map((j) => {
  const at = indices[3 * i + j] * VERTEX_FLOATS;
  return {
    point: [0, 1, 2].map((axis) => vertices[at + axis] * size[axis] + centre[axis]),
    normal: [0, 1, 2].map((axis) => vertices[at + 3 + axis] / size[axis]),
  };
}));
const volume = (mesh: Mesh) => triangles(mesh).reduce((sum, [a, b, c]) => sum + dot(a.point, cross(b.point, c.point)) / 6, 0);
const agrees = (mesh: Mesh) => triangles(mesh).every(([a, b, c]) => {
  const face = cross(minus(b.point, a.point), minus(c.point, a.point));
  return [a, b, c].every(({ normal }) => dot(face, normal) > 0);
});
/** Whether each edge of a triangle is that of another one, the other way. */
function isClosed(mesh: Mesh): boolean {
  const edges = new Map<string, number>();
  const key = (point: readonly number[]) => point.map((value) => Math.round(value * 1e4 + 0.37) + 0).join();
  for (const corners of triangles(mesh)) corners.forEach(({ point }, i) => {
    const [from, to] = [key(point), key(corners[(i + 1) % 3].point)];
    edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1);
    edges.set(`${to}>${from}`, (edges.get(`${to}>${from}`) ?? 0) - 1);
  });
  return [...edges.values()].every((count) => count === 0);
}

const CIRCLE = Array.from({ length: 40 }, (_, i): Vec3 => [Math.cos((i * Math.PI) / 20), 0, Math.sin((i * Math.PI) / 20)]);

describe.each<[string, Mesh, volume: number, count: number]>([
  ['a rod', tube([[0, 0, 0], [0, 0, 2]], 0.1, 40), Math.PI * 0.02, 2 * 40 + 2 * 38],
  ['a rod that stands', tube([[0, 0, 0], [0, 2, 0]], 0.1, 40), Math.PI * 0.02, 2 * 40 + 2 * 38],
  ['a tube that turns and gets thin', tube([[0, 0, 0], [1, 0, 0], [2, 0.3, 0.3], [2.5, 1, 1]], [0.2, 0.15, 0.1, 0.05], 6), 0.14, 3 * 12 + 2 * 4],
  ['a ring', tube(CIRCLE, 0.1, 24, true), 2 * Math.PI * Math.PI * 0.01, 40 * 48],
  ['a ball', lump(3, 32, 0), (4 / 3) * Math.PI, 2 * 32 * 21],
  ['a rock', lump(3, 16, 0.1), 4.2, 2 * 16 * 10],
])('%s', (_, mesh, expected, count) => {
  it('is closed and faces out, with the triangles that were expected', () => {
    expect(isClosed(mesh)).toBe(true);
    expect(volume(mesh) / expected).toBeGreaterThan(0.75);
    expect(volume(mesh) / expected).toBeLessThan(1.35);
    expect(agrees(mesh)).toBe(true);
    expect(mesh.indices).toHaveLength(3 * count);
  });
});

it('gives the same rock for the same seed only', () => {
  expect(lump(5).vertices).toEqual(lump(5).vertices);
  expect(lump(5).vertices).not.toEqual(lump(6).vertices);
});

it('gives two faces to a sheet, also when it is flat or ends in a point', () => {
  for (const at of [(u: number, v: number): Vec3 => [u, 0, v], (u: number, v: number): Vec3 => [u * (1 - v), v, 0.2 * u]]) {
    const mesh = sheet(at, 4, 3);
    expect(mesh.indices).toHaveLength(2 * 2 * 3 * 12);
    expect(mesh.vertices.every(Number.isFinite)).toBe(true);
    expect(volume(mesh)).toBeCloseTo(0, 6);
    expect(triangles(mesh).every(([a, b, c]) => [a, b, c].every(({ normal }) => dot(cross(minus(b.point, a.point), minus(c.point, a.point)), normal) >= -1e-9))).toBe(true);
  }
});
