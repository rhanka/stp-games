import type { Faces } from './faces';
import { fit, type Mesh } from './shapes';

/** A faceted solid in metres. Keep one mesh per finish, even for many separate details. */
export class Pen<Role extends string> {
  private groups = new Map<Role, Faces>();
  private group!: Faces;

  use(role: Role) {
    let group = this.groups.get(role);
    if (!group) this.groups.set(role, (group = { points: [], indices: [] }));
    this.group = group;
    return this;
  }

  /** A convex face, seen counterclockwise from outside. */
  face(...ring: number[][]) {
    const { points, indices } = this.group;
    const a = ring[0];
    for (let i = 2; i < ring.length; i++) {
      const b = ring[i - 1],
        c = ring[i];
      const [x, y, z] = b.map((v, j) => v - a[j]);
      const [u, v, w] = c.map((v, j) => v - a[j]);
      const normal = [y * w - z * v, z * u - x * w, x * v - y * u];
      const length = Math.hypot(...normal);
      if (length < 1e-10) continue;
      const n = normal.map((q) => q / length);
      indices.push(points.length, points.length + 1, points.length + 2);
      points.push([...a, ...n], [...b, ...n], [...c, ...n]);
    }
  }

  /** Parallel sections can run in either direction. Find the outside once, from the first cap. */
  loft(...rings: number[][][]) {
    const [a, b, c] = rings[0];
    const [x, y, z] = b.map((v, j) => v - a[j]);
    const [u, v, w] = c.map((v, j) => v - a[j]);
    const [i, j, k] = rings.at(-1)![0].map((v, j) => v - a[j]);
    if ((y * w - z * v) * i + (z * u - x * w) * j + (x * v - y * u) * k < 0) rings.reverse();
    this.face(...rings[0].toReversed());
    for (let step = 1; step < rings.length; step++) {
      const low = rings[step - 1],
        high = rings[step];
      low.forEach((point, index) => {
        const next = (index + 1) % low.length;
        this.face(point, low[next], high[next], high[index]);
      });
    }
    this.face(...rings.at(-1)!);
  }

  meshes(): [Role, Mesh][] {
    return Array.from(this.groups, ([role, faces]) => [role, fit(faces, [], [])]);
  }
}
