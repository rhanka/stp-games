/**
 * The faces of a turned thing and of a cut one, in metres. `shapes.ts` makes the meshes of the games from them, and the painter of the boxes draws them as they are:
 * what only the games need goes there, so that it does not weigh on the catalogue.
 */
export type Point2 = readonly [number, number];

/** Each point is a position, then its normal, of length 1. */
export interface Faces { points: number[][]; indices: number[] }

export function boundsOf(points: readonly (readonly number[])[]) {
  const ends = [0, 1, 2].map((axis) => {
    const values = points.map((point) => point[axis]);
    return [Math.min(...values), Math.max(...values)];
  });
  return [ends.map(([low, high]) => high - low), ends.map(([low, high]) => (low + high) / 2)] as [size: [number, number, number], centre: [number, number, number]];
}

/** Two faces that meet at a wider angle keep a sharp edge between them: the cosine of the angle of their normals. */
const CREASE = Math.cos((50 * Math.PI) / 180);

const unit = (x: number, y: number): Point2 => {
  const length = Math.hypot(x, y);
  return [x / length, y / length];
};

/** Normals at both ends of each segment of an outline: shared with the next segment when the angle is wide enough. */
function smoothNormals(normals: readonly Point2[], closed: boolean): [from: Point2, to: Point2][] {
  const shared = (i: number, j: number): Point2 => {
    const [a, b] = [normals[i], closed ? normals.at(j % normals.length) : normals[j]];
    return !b || a[0] * b[0] + a[1] * b[1] < CREASE ? a : unit(a[0] + b[0], a[1] + b[1]);
  };
  return normals.map((_, i) => [shared(i, i - 1), shared(i, i + 1)]);
}

/** Unit normal on the right of the way from `a` to `b`. */
const rightOf = (a: Point2, b: Point2) => unit(b[1] - a[1], a[0] - b[0]);

/**
 * A thing turned around the y axis. Points are a radius and a height, from the foot to the top; the outside is on the right of the
 * way. A profile that comes back down gives a hollow, and one that ends where it began gives a ring.
 */
export function latheFaces(profile: readonly Point2[], sides: number): Faces {
  const points: number[][] = [];
  const indices: number[] = [];
  const steps = profile.slice(1).map((to, i) => [profile[i], to] as const).filter(([a, b]) => a[0] !== b[0] || a[1] !== b[1]);
  const [first, last] = [profile[0], profile.at(-1)!];
  const normals = smoothNormals(steps.map(([a, b]) => rightOf(a, b)), first[0] === last[0] && first[1] === last[1]);
  steps.forEach((step, k) => {
    for (let i = 0; i <= sides; i++) {
      const angle = (i * 2 * Math.PI) / sides;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const a = points.length;
      step.forEach(([radius, height], end) => {
        const [out, up] = normals[k][end];
        points.push([radius * sin, height, radius * cos, out * sin, up, out * cos]);
      });
      if (i === sides) continue;
      if (step[0][0] > 0) indices.push(a, a + 2, a + 3);
      if (step[1][0] > 0) indices.push(a, a + 3, a + 1);
    }
  });
  return { points, indices };
}

/** Cuts a simple outline, counterclockwise, into triangles. */
export function triangulate(outline: readonly Point2[]): [number, number, number][] {
  const left = outline.map((_, i) => i);
  const cross = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const triangles: [number, number, number][] = [];
  while (left.length > 3) {
    const ear = left.findIndex((index, i) => {
      const before = left.at(i - 1)!;
      const after = left[(i + 1) % left.length];
      const [a, b, c] = [outline[before], outline[index], outline[after]];
      return cross(a, b, c) > 1e-9 && left.every((other) => other === before || other === index || other === after
        || cross(a, b, outline[other]) < 0 || cross(b, c, outline[other]) < 0 || cross(c, a, outline[other]) < 0);
    });
    if (ear < 0) throw new Error('plate: the outline crosses itself');
    triangles.push([left.at(ear - 1)!, left[ear], left[(ear + 1) % left.length]]);
    left.splice(ear, 1);
  }
  return [...triangles, left as [number, number, number]];
}

/** An outline of x and y, `depth` thick along z around 0. The edges of both faces are cut by `bevel`. The outline comes back counterclockwise, with that of the faces. */
export function plateFaces(given: readonly Point2[], depth: number, bevel: number) {
  const count = given.length;
  const area = given.reduce((sum, [x, y], i) => sum + x * given[(i + 1) % count][1] - y * given[(i + 1) % count][0], 0);
  const outline = area > 0 ? given : [...given].reverse();
  const normals = outline.map((point, i) => rightOf(point, outline[(i + 1) % count]));
  const inner = outline.map(([x, y], i): Point2 => {
    const [a, b] = [normals.at(i - 1)!, normals[i]];
    const reach = bevel / (1 + a[0] * b[0] + a[1] * b[1]);
    return [x - (a[0] + b[0]) * reach, y - (a[1] + b[1]) * reach];
  });
  const triangles = triangulate(outline);
  const points: number[][] = [];
  const indices: number[] = [];
  const edge = depth / 2 - bevel;
  smoothNormals(normals, true).forEach((ends, i) => {
    // The side, then the cut towards each face: the light turns smoothly across it.
    ([[inner, -depth / 2, -1], [outline, -edge, 0], [outline, edge, 0], [inner, depth / 2, 1]] as const).forEach(([shape, z, face], row) => {
      const a = points.length;
      ends.forEach(([x, y], end) => points.push([...shape[(i + end) % count], z, face ? 0 : x, face ? 0 : y, face]));
      if (row) indices.push(a - 2, a - 1, a + 1, a - 2, a + 1, a);
    });
  });
  for (const way of [1, -1]) {
    const a = points.length;
    for (const [x, y] of inner) points.push([x, y, (way * depth) / 2, 0, 0, way]);
    for (const [b, c, d] of triangles) indices.push(a + b, a + (way > 0 ? c : d), a + (way > 0 ? d : c));
  }
  return { points, indices, outline, inner, triangles };
}
