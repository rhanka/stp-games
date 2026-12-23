/** Meshes that a game makes once, from an outline, and draws with `Renderer3D.mesh`. Build them on first use, never in a frame. */
import { boundsOf, type Faces, latheFaces, plateFaces, type Point2 } from './faces';
import { VERTEX_FLOATS, type Vec3 } from './types';

export type { Point2 } from './faces';

/** Part of an upright solid of revolution around x = z = 0, for the touch: its height and radius below, then above. */
export type Round = readonly [low: number, radiusLow: number, high: number, radiusHigh: number];

export interface Mesh {
  /** Position in a cube of side 1 centred on the origin, then the normal, as for the unit meshes. */
  readonly vertices: Float32Array;
  readonly indices: Uint16Array;
  /** In metres. */
  readonly size: Vec3;
  readonly centre: Vec3;
  /** The volume, for the touch: round parts, and convex parts given by their triangles, nine numbers for each. */
  readonly rounds: readonly Round[];
  readonly parts: readonly (readonly number[])[];
}

/** Fits faces given in metres in the unit cube. */
function fit({ points, indices }: Faces, rounds: Mesh['rounds'], parts: Mesh['parts']): Mesh {
  const [size, centre] = boundsOf(points);
  const vertices = new Float32Array(points.length * VERTEX_FLOATS);
  points.forEach((point, i) => {
    // The shader divides the normal by the size, as it must for a shape that is stretched.
    const normal = [0, 1, 2].map((axis) => point[axis + 3] * size[axis]);
    const length = Math.hypot(...normal);
    vertices.set([...[0, 1, 2].map((axis) => (point[axis] - centre[axis]) / size[axis]), ...normal.map((value) => value / length)], i * VERTEX_FLOATS);
  });
  return { vertices, indices: new Uint16Array(indices), size, centre, rounds, parts };
}

/** A thing turned around the y axis: `latheFaces`. */
export function lathe(profile: readonly Point2[], sides = 20): Mesh {
  // What goes up holds everything: a hollow in the top is a part of the thing for a finger.
  const rounds = profile.slice(1).flatMap((to, i): Round[] => (to[1] - profile[i][1] > 1e-6 ? [[profile[i][1], profile[i][0], to[1], to[0]]] : []));
  return fit(latheFaces(profile, sides), rounds, []);
}

/** An outline of x and y, with its thickness: `plateFaces`. */
export function plate(points: readonly Point2[], depth: number, bevel: number): Mesh {
  const { outline, inner, triangles, ...faces } = plateFaces(points, depth, bevel);
  const edge = depth / 2 - bevel;
  // For the touch: under each triangle, a slice of the middle and one of each cut.
  const parts = triangles.flatMap((corners) => {
    const slice = (below: readonly Point2[], low: number, above: readonly Point2[], high: number) => {
      const [foot, top] = [corners.map((at): Vec3 => [...below[at], low]), corners.map((at): Vec3 => [...above[at], high])];
      const soup = [foot[0], foot[2], foot[1], top[0], top[1], top[2]];
      for (let i = 0; i < 3; i++) {
        const [a, b, c, d] = [foot[i], foot[(i + 1) % 3], top[(i + 1) % 3], top[i]];
        // Cut along the diagonal that keeps the part convex.
        soup.push(...(isBehind(a, b, c, d) ? [a, b, c, a, c, d] : [a, b, d, b, c, d]));
      }
      return soup.flat();
    };
    return [slice(inner, -depth / 2, outline, -edge), slice(outline, -edge, outline, edge), slice(outline, edge, inner, depth / 2)];
  });
  return fit(faces, [], parts);
}

/** Whether `d` is not in front of the triangle a, b, c. */
function isBehind(a: Vec3, b: Vec3, c: Vec3, d: Vec3): boolean {
  const [u, v, w] = [b, c, d].map((point) => [point[0] - a[0], point[1] - a[1], point[2] - a[2]]);
  return (u[1] * v[2] - u[2] * v[1]) * w[0] + (u[2] * v[0] - u[0] * v[2]) * w[1] + (u[0] * v[1] - u[1] * v[0]) * w[2] <= 1e-12;
}
