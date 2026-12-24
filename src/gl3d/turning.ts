/** What a turner and a carver make: profiles with true curves, and a body given by its sections. Only the games that use them pay for them. */
import type { Mesh, Point2 } from './shapes';
import { soup } from './surfaces';
import type { Vec3 } from './types';

/** Through all these numbers, each one at a whole `t`, without a corner. */
function through(values: readonly number[], t: number): number {
  const i = Math.min(values.length - 2, Math.floor(t));
  const at = t - i;
  const [b, c] = [values[i], values[i + 1]];
  const [a, d] = [values[i - 1] ?? 2 * b - c, values[i + 2] ?? 2 * c - b];
  return b + (at / 2) * (c - a + at * (2 * a - 5 * b + 4 * c - d + at * (3 * (b - c) + d - a)));
}

/**
 * A profile for `lathe`, stroke after stroke, as the gouge goes: each stroke is one smooth curve through its points, and two strokes meet at an
 * edge. `steps`: segments between two points of a curve. A stroke of two points is straight.
 */
export function profile(strokes: readonly (readonly Point2[])[], steps = 3): Point2[] {
  return strokes.flatMap((stroke) => {
    if (stroke.length < 3) return stroke;
    const [radii, heights] = [stroke.map(([radius]) => radius), stroke.map(([, height]) => height)];
    return Array.from({ length: (stroke.length - 1) * steps + 1 }, (_, i): Point2 => [Math.max(0, through(radii, i / steps)), through(heights, i / steps)]);
  });
}

/** A section of a carved body: from its front to its back, in x and y, and half of its thickness along z. */
export type Section = readonly [frontX: number, frontY: number, backX: number, backY: number, half: number];

/** A body carved through its sections, from the foot to the tip; both ends are closed. `sides` around it, `steps` between two sections. */
export function carved(sections: readonly Section[], sides = 16, steps = 2): Mesh {
  const rings = (sections.length - 1) * steps + 1;
  const smooth = Array.from({ length: rings }, (_, i) => [0, 1, 2, 3, 4].map((at) => through(sections.map((section) => section[at]), i / steps)));
  const net = smooth.map(([frontX, frontY, backX, backY, half]) => Array.from({ length: sides }, (_, i): Vec3 => {
    const angle = (i * 2 * Math.PI) / sides;
    const [across, side] = [Math.cos(angle), Math.sin(angle)];
    // Fuller than an ellipse: cheeks, not a leaf.
    return [(frontX + backX + (backX - frontX) * across) / 2, (frontY + backY + (backY - frontY) * across) / 2, half * Math.sign(side) * Math.abs(side) ** 0.8];
  }));
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const cross = (a: Vec3, b: Vec3, c: Vec3, d: Vec3): number[] => {
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]]];
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...out) || 1;
    return out.map((value) => value / length);
  };
  net.forEach((ring, j) => ring.forEach((point, i) => {
    points.push(...point);
    normals.push(...cross(net[Math.max(0, j - 1)][i], net[Math.min(rings - 1, j + 1)][i], ring[(i + sides - 1) % sides], ring[(i + 1) % sides]));
    if (j === 0) return;
    const [a, b] = [(j - 1) * sides + i, (j - 1) * sides + ((i + 1) % sides)];
    indices.push(a, a + sides, b + sides, a, b + sides, b);
  }));
  for (const [ring, way] of [[net[0], -1], [net[rings - 1], 1]] as const) {
    const first = points.length / 3;
    const normal = cross(ring[0], ring[sides >> 2], ring[0], ring[sides >> 1]).map((value) => value * -way);
    for (const point of ring) {
      points.push(...point);
      normals.push(...normal);
    }
    for (let i = 2; i < sides; i++) indices.push(first, first + (way > 0 ? i : i - 1), first + (way > 0 ? i - 1 : i));
  }
  // For the touch: a slice between two sections, closed at both ends, with half of the sides.
  const parts = sections.slice(1).map((_, k) => {
    const [low, high] = [net[k * steps], net[(k + 1) * steps]].map((ring) => ring.filter((_, i) => i % 2 === 0));
    const last = low.length - 1;
    return low.flatMap((point, i) => {
      const next = i === last ? 0 : i + 1;
      const closing = i > 0 && i < last ? [low[0], point, low[next], high[0], high[next], high[i]] : [];
      return [point, high[i], high[next], point, high[next], low[next], ...closing].flat();
    });
  });
  return { ...soup(points, normals, indices), parts };
}
