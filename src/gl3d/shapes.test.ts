import { describe, expect, it } from 'vitest';
import { VERTEX_FLOATS } from './geometry';
import { type Mesh, lathe, plate, sheet } from './shapes';
import type { Vec3 } from './types';

type Point = [number, number, number];
/** The corners of each triangle in metres, with their normals. */
const trianglesOf = ({ vertices, indices, size, centre }: Mesh) => Array.from({ length: indices.length / 3 }, (_, i) =>
  [0, 1, 2].map((j) => {
    const at = indices[3 * i + j] * VERTEX_FLOATS;
    return {
      point: [0, 1, 2].map((axis) => vertices[at + axis] * size[axis] + centre[axis]) as Point,
      normal: [0, 1, 2].map((axis) => vertices[at + 3 + axis] / size[axis]) as Point,
    };
  }));
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Volume of a closed mesh whose triangles face out. */
const volume = (mesh: Mesh) => trianglesOf(mesh).reduce((sum, [a, b, c]) => sum + dot(a.point, cross(b.point, c.point)) / 6, 0);

const MESHES: [string, Mesh, volume: number][] = [
  ['a cylinder', lathe([[0, 0], [1, 0], [1, 2], [0, 2]], 64), 2 * Math.PI],
  ['a hollow cup', lathe([[0, 0], [1, 0], [1, 1], [0.8, 1], [0.8, 0.2], [0, 0.2]], 64), Math.PI * (1 - 0.64 * 0.8)],
  ['a ring', lathe([[1, 0], [1.2, 0], [1.2, 0.2], [1, 0.2], [1, 0]], 64), Math.PI * 0.44 * 0.2],
  ['a plate given clockwise, with a corner that goes in', plate([[0, 0], [0, 2], [1, 2], [1, 1], [2, 1], [2, 0]], 0.4, 0.05), 3 * 0.4 - 8 * 0.05 ** 2],
];

describe.each(MESHES)('%s', (_, mesh, expected) => {
  it('fills the unit cube, with normals that agree with its faces', () => {
    for (let axis = 0; axis < 3; axis++) {
      const values = Array.from({ length: mesh.vertices.length / VERTEX_FLOATS }, (_, i) => mesh.vertices[i * VERTEX_FLOATS + axis]);
      expect(Math.min(...values)).toBeCloseTo(-0.5, 5);
      expect(Math.max(...values)).toBeCloseTo(0.5, 5);
    }
    for (const [a, b, c] of trianglesOf(mesh)) {
      const face = cross(minus(b.point, a.point), minus(c.point, a.point));
      expect(Math.hypot(...face)).toBeGreaterThan(1e-7);
      for (const { normal } of [a, b, c]) expect(dot(face, normal)).toBeGreaterThan(0);
    }
  });

  it('is closed, and faces out', () => {
    const edges = new Map<string, number>();
    const key = (point: Point) => point.map((value) => Math.round(value * 1e4) + 0).join();
    for (const corners of trianglesOf(mesh)) {
      corners.forEach(({ point }, i) => {
        const edge = `${key(point)}>${key(corners[(i + 1) % 3].point)}`;
        edges.set(edge, (edges.get(edge) ?? 0) + 1);
      });
    }
    for (const [edge, uses] of edges) expect(edges.get(edge.split('>').reverse().join('>'))).toBe(uses);
    expect(volume(mesh) / expected).toBeGreaterThan(0.985);
    expect(volume(mesh) / expected).toBeLessThan(1.015);
  });
});

describe('a sheet', () => {
  const grid = (height: (x: number, z: number) => number) =>
    [0, -1, -2, -3].map((z) => [0, 1, 2].map((x): Vec3 => [x, height(x, z), z]));

  it('looks up when its rows go away and its points go to the right, flat or not', () => {
    const flat = trianglesOf(sheet(grid(() => 5)));
    expect(flat).toHaveLength(12);
    for (const [a, b, c] of flat) {
      expect(cross(minus(b.point, a.point), minus(c.point, a.point))[1]).toBeGreaterThan(0);
      for (const { point, normal } of [a, b, c]) {
        expect(point[1]).toBeCloseTo(5, 5);
        const length = Math.hypot(...normal);
        normal.forEach((value, axis) => expect(value / length).toBeCloseTo(axis === 1 ? 1 : 0, 5));
      }
    }
  });

  it('shares its points where it bends softly, and keeps a sharp fold sharp', () => {
    const points = (mesh: Mesh) => mesh.vertices.length / VERTEX_FLOATS;
    expect(points(sheet(grid((x) => 0.2 * x * x)))).toBe(12);
    expect(points(sheet(grid((x) => (x > 1 ? 2 : 0))))).toBe(16); // the four points of the fold count twice
  });

  it('gives a closed tube from rings of points, facing out', () => {
    const ring = (y: number, radius: number) => Array.from({ length: 24 }, (_, i): Vec3 =>
      [radius * Math.sin(i * Math.PI / 12), y, radius * Math.cos(i * Math.PI / 12)]);
    // Rings of no size close both ends.
    const tube = sheet([ring(0, 0), ring(0, 1), ring(1, 1), ring(2, 1), ring(2, 0)], { closed: true });
    expect(volume(tube) / (2 * Math.PI)).toBeGreaterThan(0.98);
    expect(volume(tube) / (2 * Math.PI)).toBeLessThan(1);
    expect(trianglesOf(tube)).toHaveLength(24 * (1 + 2 + 2 + 1));
    for (const [a, b, c] of trianglesOf(tube)) {
      const face = cross(minus(b.point, a.point), minus(c.point, a.point));
      for (const { normal } of [a, b, c]) expect(dot(face, normal)).toBeGreaterThan(0);
    }
  });

  it('refuses more points than an index can count', () => {
    const row = (z: number) => Array.from({ length: 300 }, (_, x): Vec3 => [x, 0, -z]);
    expect(() => sheet(Array.from({ length: 300 }, (_, z) => row(z)))).toThrow('too many points');
  });
});

it('keeps a sharp edge sharp, and turns the light around a soft one', () => {
  const upright = (mesh: Mesh) => trianglesOf(mesh).flat().filter(({ normal }) => Math.abs(normal[1]) < 1e-6).length;
  expect(upright(lathe([[0, 0], [1, 0], [1, 1], [0, 1]], 8))).toBe(8 * 2 * 3);
  expect(upright(lathe([[0, 0], [1, 0], [1, 1], [0.8, 1.5], [0, 1.5]], 8))).toBe(8 * 3); // the top of the side leans with what follows
});
