// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import { VERTEX_FLOATS } from './geometry';
import { Pen } from './loft';
import { loftSections, symmetric, type Section } from './sections';
import type { Mesh } from './shapes';

type Point = [number, number, number];
/** The corners of each triangle in metres. */
const trianglesOf = ({ vertices, indices, size, centre }: Mesh) => Array.from({ length: indices.length / 3 }, (_, i) =>
  [0, 1, 2].map((j) => {
    const at = indices[3 * i + j] * VERTEX_FLOATS;
    return [0, 1, 2].map((axis) => vertices[at + axis] * size[axis] + centre[axis]) as Point;
  }));
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Volume of a closed mesh whose triangles face out: positive when they do. */
const volume = (mesh: Mesh) => trianglesOf(mesh).reduce((sum, [a, b, c]) => sum + dot(a, cross(b, c)) / 6, 0);

/** Every edge of a closed mesh is shared by exactly two triangles. */
function watertight(mesh: Mesh): boolean {
  const edges = new Map<string, number>();
  for (const [a, b, c] of trianglesOf(mesh)) {
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const key = [p, q].map((point) => point.map((value) => value.toFixed(6)).join(',')).sort().join('|');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
  }
  return [...edges.values()].every((count) => count === 2);
}

const lofts = (sections: readonly Section[]): Mesh => {
  const pen = new Pen<'hull'>();
  loftSections(pen, 'hull', sections);
  const [[role, mesh]] = pen.meshes();
  expect(role).toBe('hull');
  return mesh;
};

describe('symmetric', () => {
  it('mirrors a half outline into a closed ring, without repeating the ends', () => {
    expect(symmetric([[0, -1], [1, 0], [0.5, 1], [0, 2]])).toEqual([[0, -1], [1, 0], [0.5, 1], [0, 2], [-0.5, 1], [-1, 0]]);
  });
});

describe('loftSections', () => {
  it('lofts a prism along x, capped at both ends, watertight and facing out', () => {
    const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    const mesh = lofts([[0, square], [2, square]]);
    // Two caps of two triangles, and four sides of two.
    expect(mesh.indices.length / 3).toBe(12);
    expect(watertight(mesh)).toBe(true);
    expect(volume(mesh)).toBeCloseTo(8, 5);
    expect(mesh.size).toEqual([2, 2, 2]);
  });

  it('accepts a concave ring between convex ends, as an open cockpit between two decks', () => {
    // Six points in each half, so that both rings have ten.
    const closed = symmetric([[0, -1], [1, -0.5], [1, 0.5], [0.8, 0.5], [0.4, 0.5], [0, 0.5]]);
    const open = symmetric([[0, -1], [1, -0.5], [1, 0.5], [0.8, 0.5], [0.6, -0.2], [0, -0.2]]);
    const mesh = lofts([[-1, closed], [0, open], [1, closed]]);
    // Two bands of ten edges, and two caps of eight triangles.
    expect(mesh.indices.length / 3).toBe(2 * 10 * 2 + 2 * 8);
    expect(watertight(mesh)).toBe(true);
    expect(volume(mesh)).toBeGreaterThan(0);
  });

  it('keeps the first point as the cap anchor when reversing the loft', () => {
    const clockwise = [[-1, -1], [-1, 1], [1, 1], [1, -1]] as const;
    const mesh = lofts([[0, clockwise], [2, clockwise]]);
    const caps = trianglesOf(mesh).filter(triangle => triangle.every(([x]) => x === 0));
    expect(caps).toHaveLength(2);
    expect(caps.every(triangle => triangle.some(([, y, z]) => y === -1 && z === -1))).toBe(true);
  });

  it('faces out whatever direction the outlines are given in', () => {
    const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
    for (const outline of [square, [...square].reverse()]) {
      const mesh = lofts([[0, outline], [1, outline]]);
      expect(volume(mesh)).toBeCloseTo(4, 5);
      expect(watertight(mesh)).toBe(true);
    }
  });
});
