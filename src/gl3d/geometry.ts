import { VERTEX_FLOATS } from './types';

/** Unit meshes: each one fits a cube of side 1 centred on the origin, and an instance gives it its size. */

export type Shape = 'box' | 'bevelBox' | 'roundedBox' | 'cylinder' | 'cone' | 'sphere' | 'shadow';
export const SHAPES: readonly Shape[] = ['box', 'bevelBox', 'roundedBox', 'cylinder', 'cone', 'sphere', 'shadow'];

export { VERTEX_FLOATS };

export interface Range { first: number; count: number }

export interface Geometry {
  vertices: Float32Array;
  indices: Uint16Array | Uint32Array;
  /** Part of `indices` used by each shape. */
  ranges: Readonly<Record<Shape, Range>>;
}

const SIDES = 16;
const SPHERE_SIDES = 14;
const SPHERE_RINGS = 8;

/** Triangles of one instance. */
export const triangles = (geometry: Geometry, shape: Shape): number => geometry.ranges[shape].count / 3;

/** Builds every mesh once. Triangles are counterclockwise seen from outside. */
export function buildGeometry(): Geometry {
  const vertices: number[] = [];
  const indices: number[] = [];
  const vertex = (x: number, y: number, z: number, nx: number, ny: number, nz: number): number => {
    const length = Math.hypot(nx, ny, nz);
    vertices.push(x, y, z, nx / length, ny / length, nz / length);
    return vertices.length / VERTEX_FLOATS - 1;
  };
  const quad = (a: number, b: number, c: number, d: number) => indices.push(a, b, c, a, c, d);

  /** Calls `face` with three axes u, v, n such that u x v = n points out. */
  const eachFace = (face: (at: (u: number, v: number, n: number) => [number, number, number]) => void) => {
    for (let axis = 0; axis < 3; axis++) {
      for (const sign of [1, -1]) {
        face((u, v, n) => {
          const point: [number, number, number] = [0, 0, 0];
          point[axis] = n * sign;
          point[(axis + 1) % 3] = u * sign;
          point[(axis + 2) % 3] = v;
          return point;
        });
      }
    }
  };

  const box = () => eachFace((at) => {
    const normal = at(0, 0, 1);
    const corner = (u: number, v: number) => vertex(...at(u, v, 0.5), ...normal);
    quad(corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5));
  });

  // The position is only the sign of the corner: the vertex shader moves it inwards by the radius, then out along the
  // normal. The radius is therefore the same on every side of a stretched box.
  const roundedBox = () => eachFace((at) => {
    const steps = [[-0.5, -1], [-0.5, 0], [0.5, 0], [0.5, 1]] as const; // corner, tilt of the normal
    const grid = steps.map(([v, tiltV]) => steps.map(([u, tiltU]) => vertex(...at(u, v, 0.5), ...at(tiltU, tiltV, 1))));
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) quad(grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]);
    }
  });

  // A box with cut edges: three vertices at each corner, one for each face, with the normal of that face. The light therefore
  // turns smoothly across the cut. As above, the shader gives the radius.
  const bevelBox = () => {
    const points = new Map<string, { index: number; at: [number, number, number] }>();
    const corner = (signs: readonly number[], axis: number) => {
      const key = `${signs} ${axis}`;
      let point = points.get(key);
      if (!point) {
        const normal = [0, 1, 2].map((i) => (i === axis ? signs[i] : 0));
        const at = signs.map((sign, i) => sign + normal[i]) as [number, number, number];
        point = { index: vertex(signs[0] / 2, signs[1] / 2, signs[2] / 2, normal[0], normal[1], normal[2]), at };
        points.set(key, point);
      }
      return point;
    };
    /** Adds a flat face given in either order, facing out. */
    const face = (...around: ReturnType<typeof corner>[]) => {
      const [a, b, c] = around.map(({ at }) => at);
      const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const out = (uy * vz - uz * vy) * a[0] + (uz * vx - ux * vz) * a[1] + (ux * vy - uy * vx) * a[2];
      if (out < 0) around.reverse();
      for (let i = 2; i < around.length; i++) indices.push(around[0].index, around[i - 1].index, around[i].index);
    };
    for (let axis = 0; axis < 3; axis++) {
      const signs = (along: number, u: number, v: number) => {
        const all = [0, 0, 0];
        all[axis] = along;
        all[(axis + 1) % 3] = u;
        all[(axis + 2) % 3] = v;
        return all;
      };
      for (const side of [1, -1]) {
        face(...[[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => corner(signs(side, u, v), axis)));
        // The edge along this axis, between the two other faces.
        for (const other of [1, -1]) {
          const [near, far] = [signs(1, side, other), signs(-1, side, other)];
          const [first, second] = [(axis + 1) % 3, (axis + 2) % 3];
          face(corner(near, first), corner(far, first), corner(far, second), corner(near, second));
        }
      }
    }
    for (let i = 0; i < 8; i++) {
      const signs = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
      face(corner(signs, 0), corner(signs, 1), corner(signs, 2));
    }
  };

  const circle = (i: number, sides: number): [number, number] => {
    const angle = (i * 2 * Math.PI) / sides;
    return [Math.sin(angle), Math.cos(angle)];
  };

  const disc = (y: number, up: 1 | -1) => {
    const rim = Array.from({ length: SIDES }, (_, i) => {
      const [x, z] = circle(i * up, SIDES);
      return vertex(x / 2, y, z / 2, 0, up, 0);
    });
    for (let i = 2; i < SIDES; i++) indices.push(rim[0], rim[i - 1], rim[i]);
  };

  const cylinder = () => {
    const columns = Array.from({ length: SIDES + 1 }, (_, i) => {
      const [x, z] = circle(i, SIDES);
      return [vertex(x / 2, -0.5, z / 2, x, 0, z), vertex(x / 2, 0.5, z / 2, x, 0, z)];
    });
    for (let i = 0; i < SIDES; i++) quad(columns[i][0], columns[i + 1][0], columns[i + 1][1], columns[i][1]);
    disc(0.5, 1);
    disc(-0.5, -1);
  };

  const cone = () => {
    for (let i = 0; i < SIDES; i++) {
      const [x0, z0] = circle(i, SIDES);
      const [x1, z1] = circle(i + 1, SIDES);
      const [x, z] = circle(i + 0.5, SIDES);
      // The side leans by half a unit of radius over one unit of height.
      indices.push(vertex(x0 / 2, -0.5, z0 / 2, x0, 0.5, z0), vertex(x1 / 2, -0.5, z1 / 2, x1, 0.5, z1), vertex(0, 0.5, 0, x, 0.5, z));
    }
    disc(-0.5, -1);
  };

  const sphere = () => {
    const point = (ring: number, i: number) => {
      const [x, z] = circle(i, SPHERE_SIDES);
      const angle = (ring * Math.PI) / SPHERE_RINGS;
      const [nx, ny, nz] = [x * Math.sin(angle), Math.cos(angle), z * Math.sin(angle)];
      return vertex(nx / 2, ny / 2, nz / 2, nx, ny, nz);
    };
    const rings = Array.from({ length: SPHERE_RINGS - 1 }, (_, ring) =>
      Array.from({ length: SPHERE_SIDES + 1 }, (_, i) => point(ring + 1, i)));
    const top = point(0, 0);
    const bottom = point(SPHERE_RINGS, 0);
    const last = rings[rings.length - 1];
    for (let i = 0; i < SPHERE_SIDES; i++) {
      indices.push(top, rings[0][i], rings[0][i + 1], bottom, last[i + 1], last[i]);
      for (let ring = 1; ring < rings.length; ring++) quad(rings[ring][i], rings[ring][i + 1], rings[ring - 1][i + 1], rings[ring - 1][i]);
    }
  };

  /** Flat square: the fragment shader draws the soft edge. */
  const shadow = () => quad(
    vertex(-0.5, 0, 0.5, 0, 1, 0), vertex(0.5, 0, 0.5, 0, 1, 0), vertex(0.5, 0, -0.5, 0, 1, 0), vertex(-0.5, 0, -0.5, 0, 1, 0),
  );

  const builders: Record<Shape, () => unknown> = { box, bevelBox, roundedBox, cylinder, cone, sphere, shadow };
  const ranges = {} as Record<Shape, Range>;
  for (const shape of SHAPES) {
    const first = indices.length;
    builders[shape]();
    ranges[shape] = { first, count: indices.length - first };
  }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), ranges };
}
