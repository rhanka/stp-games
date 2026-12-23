/** Meshes that a game makes once, from an outline, and draws with `Renderer3D.mesh`. Build them on first use, never in a frame. */
import { VERTEX_FLOATS } from './geometry';
import type { Vec3 } from './types';

export type Point2 = readonly [number, number];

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

/** Two faces that meet at a wider angle keep a sharp edge between them: the cosine of the angle of their normals. */
const CREASE = Math.cos((50 * Math.PI) / 180);

/** A mesh without any thickness still needs a size to divide by, in metres. */
const FLAT = 1e-4;
/** What an index of 16 bits can count. */
const MOST_VERTICES = 65_536;

/** Collects vertices in metres, then fits them in the unit cube. */
class Builder {
  private readonly points: number[][] = [];
  private readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    return this.points.push([x, y, z, nx, ny, nz]) - 1;
  }

  triangle(a: number, b: number, c: number) {
    this.indices.push(a, b, c);
  }

  build(rounds: Mesh['rounds'], parts: Mesh['parts']): Mesh {
    if (this.points.length > MOST_VERTICES) throw new Error('A mesh has too many points: cut it in several');
    const ends = [0, 1, 2].map((axis) => {
      const values = this.points.map((point) => point[axis]);
      return [Math.min(...values), Math.max(...values)];
    });
    const size = ends.map(([low, high]) => Math.max(high - low, FLAT)) as [number, number, number];
    const centre = ends.map(([low, high]) => (low + high) / 2) as [number, number, number];
    const vertices = new Float32Array(this.points.length * VERTEX_FLOATS);
    this.points.forEach((point, i) => {
      // The shader divides the normal by the size, as it must for a shape that is stretched.
      const normal = [0, 1, 2].map((axis) => point[axis + 3] * size[axis]);
      const length = Math.hypot(...normal);
      vertices.set([...[0, 1, 2].map((axis) => (point[axis] - centre[axis]) / size[axis]), ...normal.map((value) => value / length)], i * VERTEX_FLOATS);
    });
    return { vertices, indices: new Uint16Array(this.indices), size, centre, rounds, parts };
  }
}

/** Normals at both ends of each segment of an outline: shared with the next segment when the angle is wide enough. */
function smoothNormals(normals: readonly Point2[], closed: boolean): [from: Point2, to: Point2][] {
  const count = normals.length;
  const shared = (i: number, j: number): Point2 => {
    if (!closed && (j < 0 || j >= count)) return normals[i];
    const [a, b] = [normals[i], normals[(j + count) % count]];
    if (a[0] * b[0] + a[1] * b[1] < CREASE) return a;
    const [x, y] = [a[0] + b[0], a[1] + b[1]];
    const length = Math.hypot(x, y);
    return [x / length, y / length];
  };
  return normals.map((_, i) => [shared(i, i - 1), shared(i, i + 1)]);
}

/** Unit normal on the right of the way from `a` to `b`. */
const rightOf = (a: Point2, b: Point2): Point2 => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
};

/**
 * A thing turned around the y axis. Points are a radius and a height, from the foot to the top; the outside is on the right of the
 * way. A profile that comes back down gives a hollow, and one that ends where it began gives a ring.
 */
export function lathe(profile: readonly Point2[], sides = 20): Mesh {
  const builder = new Builder();
  const steps = profile.slice(1).map((to, i) => [profile[i], to] as const).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
  const [first, last] = [profile[0], profile[profile.length - 1]];
  const normals = smoothNormals(steps.map(([a, b]) => rightOf(a, b)), first[0] === last[0] && first[1] === last[1]);
  steps.forEach(([from, to], step) => {
    const column = (i: number) => {
      const angle = (i * 2 * Math.PI) / sides;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      return ([[from, normals[step][0]], [to, normals[step][1]]] as const).map(([[radius, height], [out, up]]) =>
        builder.vertex(radius * sin, height, radius * cos, out * sin, up, out * cos));
    };
    const columns = Array.from({ length: sides + 1 }, (_, i) => column(i));
    for (let i = 0; i < sides; i++) {
      const [[a, d], [b, c]] = [columns[i], columns[i + 1]];
      if (from[0] > 0) builder.triangle(a, b, c);
      if (to[0] > 0) builder.triangle(a, c, d);
    }
  });
  // What goes up holds everything: a hollow in the top is a part of the thing for a finger.
  const rounds = steps.filter(([a, b]) => b[1] - a[1] > 1e-6).map(([a, b]): Round => [a[1], a[0], b[1], b[0]]);
  return builder.build(rounds, []);
}

/**
 * A surface that bends, from a grid of points: a street, an awning, a tube. The outside is seen from above when the rows go away
 * from the eye and the points of a row go to the right. `closed` joins the last point of each row to its first one: rings of points,
 * counterclockwise from above and each one over the last, give a tube without its ends. Points of a row can lie at the same place.
 */
export function sheet(rows: readonly (readonly Vec3[])[], { closed = false }: { closed?: boolean } = {}): Mesh {
  const builder = new Builder();
  const width = rows[0].length;
  const [across, along] = [closed ? width : width - 1, rows.length - 1];
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  /** The four corners of a cell, counterclockwise, as row and column. */
  const cornersOf = (row: number, column: number) => {
    const next = (column + 1) % width;
    return [[row, column], [row, next], [row + 1, next], [row + 1, column]] as const;
  };
  /** Normal of each cell, as long as twice its surface: a large face counts more. */
  const faces = Array.from({ length: along }, (_, row) => Array.from({ length: across }, (_, column) => {
    const [a, b, c, d] = cornersOf(row, column).map(([i, j]) => rows[i][j]);
    return cross(minus(c, a), minus(d, b));
  }));
  /** Vertices already made at each point of the grid. */
  const made = new Map<number, { normal: Vec3; index: number }[]>();
  const vertex = (row: number, column: number, face: Vec3): number => {
    const sum = [0, 0, 0];
    for (const i of [row - 1, row]) {
      for (const j of [column - 1, column]) {
        const other = faces[i]?.[closed ? (j + across) % across : j];
        if (!other) continue;
        const [dot, lengths] = [other[0] * face[0] + other[1] * face[1] + other[2] * face[2], Math.hypot(...other) * Math.hypot(...face)];
        if (dot >= CREASE * lengths) for (let axis = 0; axis < 3; axis++) sum[axis] += other[axis];
      }
    }
    const length = Math.hypot(...sum);
    const normal: Vec3 = [sum[0] / length, sum[1] / length, sum[2] / length];
    const known = made.get(row * width + column) ?? [];
    made.set(row * width + column, known);
    const same = known.find((other) => other.normal.every((value, axis) => Math.abs(value - normal[axis]) < 1e-6));
    if (same) return same.index;
    const index = builder.vertex(...rows[row][column], ...normal);
    known.push({ normal, index });
    return index;
  };
  for (let row = 0; row < along; row++) {
    for (let column = 0; column < across; column++) {
      const face = faces[row][column];
      if (Math.hypot(...face) < 1e-9) continue;
      const corners = cornersOf(row, column);
      const [a, b, c, d] = corners.map(([i, j]) => rows[i][j]);
      const [first, second, third, fourth] = corners.map(([i, j]) => vertex(i, j, face));
      if (Math.hypot(...cross(minus(b, a), minus(c, a))) > 1e-9) builder.triangle(first, second, third);
      if (Math.hypot(...cross(minus(c, a), minus(d, a))) > 1e-9) builder.triangle(first, third, fourth);
    }
  }
  return builder.build([], []);
}

/** Cuts a simple outline, counterclockwise, into triangles. */
function triangulate(outline: readonly Point2[]): [number, number, number][] {
  const left = outline.map((_, i) => i);
  const cross = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const triangles: [number, number, number][] = [];
  while (left.length > 3) {
    const ear = left.findIndex((index, i) => {
      const before = left[(i + left.length - 1) % left.length];
      const after = left[(i + 1) % left.length];
      const [a, b, c] = [outline[before], outline[index], outline[after]];
      return cross(a, b, c) > 1e-9 && left.every((other) => other === before || other === index || other === after
        || cross(a, b, outline[other]) < 0 || cross(b, c, outline[other]) < 0 || cross(c, a, outline[other]) < 0);
    });
    if (ear < 0) throw new Error('plate: the outline crosses itself');
    triangles.push([left[(ear + left.length - 1) % left.length], left[ear], left[(ear + 1) % left.length]]);
    left.splice(ear, 1);
  }
  triangles.push([left[0], left[1], left[2]]);
  return triangles;
}

/** An outline of x and y, `depth` thick along z around 0. The edges of both faces are cut by `bevel`. */
export function plate(points: readonly Point2[], depth: number, bevel: number): Mesh {
  const count = points.length;
  const area = points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % count][1] - y * points[(i + 1) % count][0], 0);
  const outline = area > 0 ? points : [...points].reverse();
  const normals = outline.map((point, i) => rightOf(point, outline[(i + 1) % count]));
  const inner = outline.map(([x, y], i): Point2 => {
    const [a, b] = [normals[(i + count - 1) % count], normals[i]];
    const reach = bevel / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x - (a[0] + b[0]) * reach, y - (a[1] + b[1]) * reach];
  });
  const triangles = triangulate(outline);
  const builder = new Builder();
  const edge = depth / 2 - bevel;

  const smooth = smoothNormals(normals, true);
  smooth.forEach(([from, to], i) => {
    const next = (i + 1) % count;
    // The side, then the cut towards each face: the light turns smoothly across it.
    const line = (shape: readonly Point2[], z: number, face: number) => [i, next].map((at, end) => {
      const [nx, ny] = end ? to : from;
      return builder.vertex(shape[at][0], shape[at][1], z, face ? 0 : nx, face ? 0 : ny, face);
    });
    const rows = [line(inner, -depth / 2, -1), line(outline, -edge, 0), line(outline, edge, 0), line(inner, depth / 2, 1)];
    for (let row = 1; row < rows.length; row++) {
      const [[a, b], [d, c]] = [rows[row - 1], rows[row]];
      builder.triangle(a, b, c);
      builder.triangle(a, c, d);
    }
  });
  for (const way of [1, -1]) {
    const face = inner.map(([x, y]) => builder.vertex(x, y, (way * depth) / 2, 0, 0, way));
    for (const [a, b, c] of triangles) builder.triangle(face[a], face[way > 0 ? b : c], face[way > 0 ? c : b]);
  }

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
  return builder.build([], parts);
}

/** Whether `d` is not in front of the triangle a, b, c. */
function isBehind(a: Vec3, b: Vec3, c: Vec3, d: Vec3): boolean {
  const [u, v, w] = [b, c, d].map((point) => [point[0] - a[0], point[1] - a[1], point[2] - a[2]]);
  return (u[1] * v[2] - u[2] * v[1]) * w[0] + (u[2] * v[0] - u[0] * v[2]) * w[1] + (u[0] * v[1] - u[1] * v[0]) * w[2] <= 1e-12;
}
