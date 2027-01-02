/** Shapes that are sewn on the rig: every point knows its joint. In the coordinates of the rig at rest: standing, arms down, looking towards -z, metres. */
import { half } from '../../../gl3d/bake';
import { type Material, materialIndex } from '../../../gl3d/materials';
import { MODEL_FLOATS, type Model } from '../../../gl3d/renderer';
import { mix, Sculptor } from './sculptor';
import { RIDER_PAGE } from './rig';

export { mix };
export type Vec = readonly [number, number, number];
export type Tint = number | ((u: number, v: number) => number);
const tint = (c: Tint, u: number, v: number) => (typeof c === 'number' ? c : c(u, v));
const RIG = half(RIDER_PAGE);
/** What a part is made of, as the shader reads it. */
export const stuffOf = (material: Material) => half(materialIndex(material));
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const d = Math.hypot(...a) || 1; return [a[0] / d, a[1] / d, a[2] / d]; };

export class Shaper extends Sculptor {
  private m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

  /** Where the next shape stands: its place, its turns (x, then y, then z, in radians), its size. */
  put(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, size: number | Vec = 1): this {
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
    const s = typeof size === 'number' ? [size, size, size] : size;
    this.m = [cz * cy * s[0], (cz * sy * sx - sz * cx) * s[1], (cz * sy * cx + sz * sx) * s[2], sz * cy * s[0], (sz * sy * sx + cz * cx) * s[1], (sz * sy * cx - cz * sx) * s[2], -sy * s[0], cy * sx * s[1], cy * cx * s[2], x, y, z];
    return this;
  }
  place(x: number, y: number, z: number): [number, number, number] {
    const { m } = this;
    return [m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]];
  }
  override vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const { m } = this;
    // Sizes are close to even: the normals follow the turn and not the stretch.
    const [px, py, pz] = this.place(x, y, z);
    return super.vertex(px, py, pz, m[0] * nx + m[1] * ny + m[2] * nz, m[3] * nx + m[4] * ny + m[5] * nz, m[6] * nx + m[7] * ny + m[8] * nz);
  }
  /** A net of points: `at(u, v)` for u and v from 0 to 1. Its normals come from its neighbours. `thin`: seen from both sides. */
  net(nu: number, nv: number, at: (u: number, v: number) => Vec, color: Tint, thin = false, glow = 0): this {
    const normal = (u: number, v: number): Vec => {
      const e = .004, a = sub(at(Math.min(1, u + e), v), at(Math.max(0, u - e), v)), b = sub(at(u, Math.min(1, v + e)), at(u, Math.max(0, v - e)));
      return unit(cross(a, b));
    };
    for (const face of thin ? [1, -1] : [1]) {
      const first = this.vertices;
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
        const [u, v] = [i / nu, j / nv], n = normal(Math.min(.996, Math.max(.004, u)), Math.min(.996, Math.max(.004, v)));
        this.paint(tint(color, u, v), 'matte', glow);
        this.vertex(...at(u, v), n[0] * face, n[1] * face, n[2] * face);
      }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const a = first + i * (nv + 1) + j, [b, c, d] = [a + nv + 1, a + nv + 2, a + 1];
        if (face > 0) { this.triangle(a, b, c); this.triangle(a, c, d); } else { this.triangle(a, c, b); this.triangle(a, d, c); }
      }
    }
    return this;
  }
  /** A round thing around y: points [radius, height] from the bottom to the top. `v` of the colour goes up, `u` goes around. */
  turned(points: readonly (readonly [number, number])[], color: Tint, sides = 14, glow = 0): this {
    const n = points.length - 1;
    return this.net(sides, n * 2, (u, v) => {
      const k = Math.min(n - 1, Math.floor(v * n)), t = v * n - k, [r0, y0] = points[k], [r1, y1] = points[k + 1], a = -u * Math.PI * 2;
      return [Math.cos(a) * (r0 + (r1 - r0) * t), y0 + (y1 - y0) * t, Math.sin(a) * (r0 + (r1 - r0) * t)];
    }, color, false, glow);
  }
  blob(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Tint, sides = 12, glow = 0): this {
    return this.net(sides, Math.ceil(sides * .6), (u, v) => {
      const a = -u * Math.PI * 2, b = (v - .5) * Math.PI;
      return [x + Math.cos(a) * Math.cos(b) * rx, y + Math.sin(b) * ry, z + Math.sin(a) * Math.cos(b) * rz];
    }, color, false, glow);
  }
  /** A tube along points, with its radius at each share of the way. */
  tube(points: readonly Vec[], radius: number | ((t: number) => number), color: Tint, sides = 8, steps = 4, glow = 0): this {
    const n = points.length - 1, get = (i: number) => points[Math.min(n, Math.max(0, i))];
    const on = (t: number): Vec => {
      const k = Math.min(n - 1, Math.floor(t * n)), f = t * n - k, [a, b, c, d] = [get(k - 1), get(k), get(k + 1), get(k + 2)];
      return [0, 1, 2].map((i) => .5 * (2 * b[i] + (c[i] - a[i]) * f + (2 * a[i] - 5 * b[i] + 4 * c[i] - d[i]) * f * f + (3 * b[i] - a[i] - 3 * c[i] + d[i]) * f ** 3)) as unknown as Vec;
    };
    return this.net(n * steps, sides, (u, v) => {
      const p = on(u), way = unit(sub(on(Math.min(1, u + .01)), on(Math.max(0, u - .01)))), side = unit(cross(way, Math.abs(way[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), up = cross(side, way);
      const r = typeof radius === 'number' ? radius : radius(u), a = v * Math.PI * 2, [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
      return [p[0] + side[0] * c + up[0] * s, p[1] + side[1] * c + up[1] * s, p[2] + side[2] * c + up[2] * s];
    }, color, false, glow);
  }
  /**
   * A board or a ski along x: length, half width at a share of it (-1 to 1), how much the ends rise, its top by (along, across).
   * Sole at y = 0.
   */
  plank(long: number, half0: (t: number) => number, rise: (t: number) => number, top: Tint, sole: Tint, thick = .016): this {
    const along = (u: number) => (u * 2 - 1) * long / 2;
    const face = (h: number) => (u: number, v: number): Vec => [along(u), rise(u * 2 - 1) + h, (v * 2 - 1) * half0(u * 2 - 1)];
    this.net(34, 6, (u, v) => face(thick)(u, 1 - v), (u, v) => tint(top, u, 1 - v));
    this.net(34, 2, face(0), sole);
    for (const side of [0, 1]) this.net(34, 1, (u, v) => face(thick * (side ? v : 1 - v))(u, side), 0x1b2233);
    return this;
  }
}

/** One model out of several. */
export function sewn(...models: readonly Model[]): Model {
  const vertices = new Float32Array(models.reduce((n, m) => n + m.vertices.length, 0)), indices = new Uint32Array(models.reduce((n, m) => n + m.indices.length, 0));
  let [v, i] = [0, 0];
  for (const m of models) {
    vertices.set(m.vertices, v);
    for (let k = 0; k < m.indices.length; k++) indices[i + k] = m.indices[k] + v / MODEL_FLOATS;
    v += m.vertices.length; i += m.indices.length;
  }
  return { vertices, indices };
}

/** The same shapes, sewn on the rig. */
export class Tailor extends Shaper {
  private joints: readonly [number, number, number] = [0, 0, 0];
  private soft: ((x: number, y: number, z: number) => readonly [number, number, number]) | null = null;

  private stuff = stuffOf('cloth');
  /** What the next shapes are made of. */
  of(material: Material): this { this.stuff = stuffOf(material); return this; }
  /** The joint of what follows, or how it is shared between two. */
  on(joint: number | ((x: number, y: number, z: number) => readonly [from: number, to: number, share: number])): this {
    if (typeof joint === 'number') { this.joints = [joint, joint, 0]; this.soft = null; } else this.soft = joint;
    return this;
  }
  override vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const i = super.vertex(x, y, z, nx, ny, nz), at = i * MODEL_FLOATS * 2, { shorts } = this;
    const [a, b, w] = this.soft ? this.soft(...this.place(x, y, z)) : this.joints;
    shorts[at + 12] = this.stuff; shorts[at + 16] = half(b); shorts[at + 17] = half(w); shorts[at + 18] = half(a); shorts[at + 19] = RIG;
    return i;
  }
}
