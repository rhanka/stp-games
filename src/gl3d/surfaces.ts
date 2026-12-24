/** Meshes that follow a curve or a wave: tubes, lumps, sheets. In a file of their own, so that only the games that use them pay for them. */
import { VERTEX_FLOATS } from './geometry';
import type { Mesh } from './shapes';
import type { Vec3 } from './types';

/** A flat thing still needs a size: its points are divided by it. */
const THIN = 1e-4;

/** A mesh from its triangles, counterclockwise seen from outside: three numbers in metres for each point, and as many for its normal. */
export function soup(points: readonly number[], normals: readonly number[], indices: readonly number[]): Mesh {
  const size: [number, number, number] = [0, 0, 0];
  const centre: [number, number, number] = [0, 0, 0];
  for (let axis = 0; axis < 3; axis++) {
    let [low, high] = [Infinity, -Infinity];
    for (let i = axis; i < points.length; i += 3) {
      low = Math.min(low, points[i]);
      high = Math.max(high, points[i]);
    }
    size[axis] = Math.max(high - low, THIN);
    centre[axis] = (low + high) / 2;
  }
  const vertices = new Float32Array((points.length / 3) * VERTEX_FLOATS);
  for (let i = 0, to = 0; i < points.length; i += 3, to += VERTEX_FLOATS) {
    // The shader divides the normal by the size, as it must for a shape that is stretched.
    const [x, y, z] = [normals[i] * size[0], normals[i + 1] * size[1], normals[i + 2] * size[2]];
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    for (let axis = 0; axis < 3; axis++) vertices[to + axis] = (points[i + axis] - centre[axis]) / size[axis];
    vertices[to + 3] = x / length;
    vertices[to + 4] = y / length;
    vertices[to + 5] = z / length;
  }
  return { vertices, indices: new Uint16Array(indices), size, centre, rounds: [], parts: [] };
}

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec3): Vec3 => {
  const length = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
};

/**
 * A tube along points, closed at both ends, or a ring with `closed`. `radius` is one number, or one for each point. The points must not
 * come back on themselves.
 */
export function tube(line: readonly Vec3[], radius: number | readonly number[], sides = 8, closed = false): Mesh {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const count = line.length;
  let up: Vec3 = [0, 1, 0];
  const add = (place: Vec3, normal: Vec3, reach: number) => {
    for (let axis = 0; axis < 3; axis++) points.push(place[axis] + normal[axis] * reach);
    return normals.push(...normal) / 3 - 1;
  };
  const rings = line.map((place, i) => {
    const before = line[closed ? (i + count - 1) % count : Math.max(0, i - 1)];
    const after = line[closed ? (i + 1) % count : Math.min(count - 1, i + 1)];
    const way = unit(minus(after, before));
    if (i === 0 && Math.abs(way[1]) > 0.97) up = [1, 0, 0];
    const side = unit(cross(way, up));
    const above = up = unit(cross(side, way));
    const reach = typeof radius === 'number' ? radius : radius[i];
    const around = (at: number): Vec3 => {
      const [cos, sin] = [Math.cos((at * 2 * Math.PI) / sides), Math.sin((at * 2 * Math.PI) / sides)];
      return [side[0] * cos + above[0] * sin, side[1] * cos + above[1] * sin, side[2] * cos + above[2] * sin];
    };
    return { place, way, reach, around, ring: Array.from({ length: sides }, (_, at) => add(place, around(at), reach)) };
  });
  for (let i = 0; i < count - (closed ? 0 : 1); i++) {
    const [a, b] = [rings[i].ring, rings[(i + 1) % count].ring];
    for (let at = 0; at < sides; at++) {
      const next = (at + 1) % sides;
      indices.push(a[at], b[next], a[next], a[at], b[at], b[next]);
    }
  }
  if (!closed) for (const [end, way] of [[rings[0], -1], [rings[count - 1], 1]] as const) {
    const normal: Vec3 = [end.way[0] * way, end.way[1] * way, end.way[2] * way];
    const rim = Array.from({ length: sides }, (_, at) => {
      const to = add(end.place, end.around(-at * way), end.reach);
      normals.splice(to * 3, 3, ...normal);
      return to;
    });
    for (let at = 2; at < sides; at++) indices.push(rim[0], rim[at - 1], rim[at]);
  }
  return soup(points, normals, indices);
}

/** Always the same number from 0 to 1 for the same three. */
function chance(a: number, b: number, seed: number): number {
  let hash = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** A ball of radius 1 with an uneven surface: a rock, a bush. `detail` is its number of sides; `amount`, from 0 to 0.3, how uneven it is. */
export function lump(seed: number, detail = 12, amount = 0.16): Mesh {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const rings = Math.max(4, Math.round(detail * 0.7));
  const shift = [1, 2, 3].map((axis) => 6 * chance(axis, 7, seed));
  for (let ring = 0; ring <= rings; ring++) {
    const down = Math.PI * (1 - ring / rings);
    for (let i = 0; i <= detail; i++) {
      const around = (i * 2 * Math.PI) / detail;
      const out = [Math.sin(down) * Math.sin(around), Math.cos(down), Math.sin(down) * Math.cos(around)];
      const wave = (Math.sin(out[0] * 4 + shift[0]) + Math.sin(out[1] * 5 + shift[1]) + Math.sin(out[2] * 4.5 + shift[2])) / 2;
      const reach = 1 + amount * (wave + (ring > 0 && ring < rings ? (chance(ring, i % detail, seed) - 0.5) * 0.9 : 0));
      points.push(out[0] * reach, out[1] * reach, out[2] * reach);
      normals.push(...out);
      if (ring === 0 || i === 0) continue;
      const at = ring * (detail + 1) + i;
      const under = at - detail - 1;
      if (ring > 1) indices.push(under - 1, under, at);
      if (ring < rings) indices.push(under - 1, at, at - 1);
    }
  }
  return soup(points, normals, indices);
}

/** A thin sheet with two faces, for a sail, a leaf or a flag: `at` gives its points, for `u` and `v` from 0 to 1. */
export function sheet(at: (u: number, v: number) => Vec3, columns: number, rows: number): Mesh {
  const points: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const net = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: columns + 1 }, (_, i) => at(i / columns, j / rows)));
  for (const face of [1, -1]) {
    const first = points.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const across = minus(net[j][Math.min(columns, i + 1)], net[j][Math.max(0, i - 1)]);
        const along = minus(net[Math.min(rows, j + 1)][i], net[Math.max(0, j - 1)][i]);
        const normal = unit(cross(across, along));
        points.push(...net[j][i]);
        normals.push(normal[0] * face, normal[1] * face, normal[2] * face);
        if (i === columns || j === rows) continue;
        const [a, b, c, d] = [0, 1, columns + 2, columns + 1].map((step) => first + j * (columns + 1) + i + step);
        if (face > 0) indices.push(a, b, c, a, c, d);
        else indices.push(a, c, b, a, d, c);
      }
    }
  }
  return soup(points, normals, indices);
}
