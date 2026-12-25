import { describe, expect, it } from 'vitest';
import { buildGeometry, SHAPES, triangles, VERTEX_FLOATS } from './geometry';

const geometry = buildGeometry();
const radiusOf = (shape: string) => (shape === 'roundedBox' || shape === 'bevelBox' ? 0.2 : 0);
type Point = [number, number, number];

/** Same formula as the vertex shader. */
function corners(first: number, size: Point, radius: number): { position: Point; normal: Point }[] {
  return [0, 1, 2].map((i) => {
    const at = geometry.indices[first + i] * VERTEX_FLOATS;
    const position = [...geometry.vertices.subarray(at, at + 3)];
    const normal = [...geometry.vertices.subarray(at + 3, at + 6)] as Point;
    return { position: position.map((value, axis) => value * (size[axis] - 2 * radius) + normal[axis] * radius) as Point, normal };
  });
}
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

describe.each(SHAPES)('%s', (shape) => {
  const { first, count } = geometry.ranges[shape];
  const radius = radiusOf(shape);

  it('has outward counterclockwise triangles and unit normals', () => {
    expect(count % 3).toBe(0);
    for (let i = first; i < first + count; i += 3) {
      const [a, b, c] = corners(i, [1, 1, 1], radius);
      const face = cross(minus(b.position, a.position), minus(c.position, a.position));
      expect(Math.hypot(...face)).toBeGreaterThan(1e-6);
      for (const { normal } of [a, b, c]) {
        expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
        expect(dot(face, normal)).toBeGreaterThan(0);
      }
      if (shape !== 'shadow') expect(dot(face, a.position)).toBeGreaterThan(0);
    }
  });

  it('fills the size of its instance exactly', () => {
    const size: Point = [2, 1, 3];
    const reach = [0, 0, 0];
    for (let i = first; i < first + count; i += 3) {
      for (const { position } of corners(i, size, radius)) position.forEach((value, axis) => (reach[axis] = Math.max(reach[axis], Math.abs(value))));
    }
    expect(reach[0]).toBeCloseTo(1, 1);
    expect(reach[1]).toBeCloseTo(shape === 'shadow' ? 0 : 0.5, 5);
    expect(reach[2]).toBeCloseTo(1.5, 1);
  });

  it('stays low-poly', () => {
    expect(triangles(geometry, shape)).toBeLessThanOrEqual(200);
  });
});

it('cuts the edges of a box with 44 triangles', () => {
  expect(triangles(geometry, 'box')).toBe(12);
  expect(triangles(geometry, 'bevelBox')).toBe(44);
});

it.each(SHAPES.filter((shape) => shape !== 'shadow'))('closes %s: every edge is shared by two triangles', (shape) => {
  const { first, count } = geometry.ranges[shape];
  const edges = new Map<string, number>();
  const key = (point: Point) => point.map((value) => Math.round(value * 1e4) + 0).join(',');
  for (let i = first; i < first + count; i += 3) {
    const points = corners(i, [1, 1, 1], radiusOf(shape)).map(({ position }) => key(position));
    points.forEach((from, j) => {
      const to = points[(j + 1) % 3];
      edges.set(`${from}>${to}`, (edges.get(`${from}>${to}`) ?? 0) + 1);
    });
  }
  for (const [edge, uses] of edges) {
    expect(uses).toBe(1);
    expect(edges.get(edge.split('>').reverse().join('>'))).toBe(1);
  }
});
