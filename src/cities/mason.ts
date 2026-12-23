/** Writes faces straight into the format of a model: only the sides that somebody can see, whole streets in one call. */
import { half, type Material, materialIndex, type Model, MODEL_FLOATS } from './engine';

export type V = readonly [x: number, y: number, z: number];
export type Paint = readonly [red: number, green: number, blue: number];

export const hex = (code: number): Paint => [(code >> 16) / 255, ((code >> 8) & 255) / 255, (code & 255) / 255];
export const paints = (...codes: number[]): Paint[] => codes.map(hex);
export const dim = (paint: Paint, by: number): Paint => [Math.min(1, paint[0] * by), Math.min(1, paint[1] * by), Math.min(1, paint[2] * by)];
export const mix = (a: Paint, b: Paint, share: number): Paint => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
/** From 0 to 1, always the same for the same numbers. */
export function chance(...seeds: number[]): number {
  let h = 2166136261;
  for (const seed of seeds) {
    h = Math.imul(h ^ Math.round(seed * 97), 0x9e3779b1);
    h ^= h >>> 15;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
  }
  return (h >>> 0) / 2 ** 32;
}
export const pick = <T>(list: readonly T[], share: number): T => list[Math.min(list.length - 1, Math.floor(share * list.length))];

const unit = (x: number, y: number, z: number): V => {
  const far = Math.hypot(x, y, z) || 1;
  return [x / far, y / far, z / far];
};

export class Mason {
  private floats = new Float32Array(4096 * MODEL_FLOATS);
  private bytes = new Int8Array(this.floats.buffer);
  private halves = new Uint16Array(this.floats.buffer);
  private indices = new Uint32Array(12288);
  private points = 0;
  private corners = 0;
  private material = 0;
  private seed = 0;
  private shine = 0;
  /** The grain of a face is counted from here: keep it near. */
  base: V = [0, 0, 0];
  /** Height of the wet road where what shines is copied upside down, or null. */
  mirror: number | null = null;

  get triangles(): number {
    return this.corners / 3;
  }

  /** What the faces that follow are made of. `glow` is the light that they give, as a share of their colour. */
  use(material: Material, glow = 0, seed = 0): void {
    [this.material, this.shine, this.seed] = [materialIndex(material), glow, seed];
  }

  private point([x, y, z]: V, [nx, ny, nz]: V, paint: Paint): number {
    if (this.points * MODEL_FLOATS >= this.floats.length) {
      const wider = new Float32Array(this.floats.length * 2);
      wider.set(this.floats);
      this.floats = wider;
      this.bytes = new Int8Array(wider.buffer);
      this.halves = new Uint16Array(wider.buffer);
    }
    const { floats, bytes, halves, base } = this;
    const at = this.points * MODEL_FLOATS;
    [floats[at], floats[at + 1], floats[at + 2]] = [x, y, z];
    const b = at * 4;
    [bytes[b + 12], bytes[b + 13], bytes[b + 14]] = [nx * 127, ny * 127, nz * 127];
    [bytes[b + 16], bytes[b + 17], bytes[b + 18]] = [nx * 127, ny * 127, nz * 127];
    for (let k = 0; k < 3; k++) bytes[b + 20 + k] = Math.round(paint[k] * 255);
    bytes[b + 23] = -1; // 255: opaque
    const h = at * 2;
    [halves[h + 12], halves[h + 13], halves[h + 14]] = [half(this.material), half(this.seed), half(this.shine)];
    [halves[h + 16], halves[h + 17], halves[h + 18]] = [half(x - base[0]), half(y - base[1]), half(z - base[2])];
    return this.points++;
  }

  private corner(a: number, b: number, c: number): void {
    if (this.corners + 3 > this.indices.length) {
      const wider = new Uint32Array(this.indices.length * 2);
      wider.set(this.indices);
      this.indices = wider;
    }
    [this.indices[this.corners], this.indices[this.corners + 1], this.indices[this.corners + 2]] = [a, b, c];
    this.corners += 3;
  }

  /** A flat face of three or four corners, in order. `out` is on the side that is seen: near enough is good enough. */
  face(paint: Paint, out: V, a: V, b: V, c: V, d?: V): void {
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const e = d ?? a;
    const [vx, vy, vz] = d ? [d[0] - b[0], d[1] - b[1], d[2] - b[2]] : [e[0] - b[0], e[1] - b[1], e[2] - b[2]];
    let n = unit(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    if (flip) n = [-n[0], -n[1], -n[2]];
    const [i, j, k] = [this.point(a, n, paint), this.point(b, n, paint), this.point(c, n, paint)];
    if (flip) this.corner(i, k, j);
    else this.corner(i, j, k);
    if (d) {
      const l = this.point(d, n, paint);
      if (flip) this.corner(i, l, k);
      else this.corner(i, k, l);
    }
    if (this.mirror !== null && this.shine > 0.3) {
      const { mirror, shine } = this;
      const under = ([x, y, z]: V): V => [x, 2 * mirror - y, z];
      this.mirror = null;
      this.shine = shine * 0.7;
      this.face(paint, [out[0], -out[1], out[2]], under(a), under(b), under(c), d && under(d));
      this.mirror = mirror;
      this.shine = shine;
    }
  }

  /** Around `centre`, `turn` radians to the left of -z. `sides`: any of l r u d b f, for minus x, plus x, up, down, minus z, plus z. */
  box(paint: Paint, [x, y, z]: V, [wide, tall, deep]: V, turn = 0, sides = 'lrubf'): void {
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const at = (i: number, j: number, k: number): V => {
      const [px, pz] = [(i * wide) / 2, (k * deep) / 2];
      return [x + px * cos + pz * sin, y + (j * tall) / 2, z + pz * cos - px * sin];
    };
    const out = (i: number, k: number): V => [i * cos + k * sin, 0, k * cos - i * sin];
    if (sides.includes('l')) this.face(paint, out(-1, 0), at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1));
    if (sides.includes('r')) this.face(paint, out(1, 0), at(1, -1, -1), at(1, -1, 1), at(1, 1, 1), at(1, 1, -1));
    if (sides.includes('b')) this.face(paint, out(0, -1), at(-1, -1, -1), at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1));
    if (sides.includes('f')) this.face(paint, out(0, 1), at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1));
    if (sides.includes('u')) this.face(paint, [0, 1, 0], at(-1, 1, -1), at(1, 1, -1), at(1, 1, 1), at(-1, 1, 1));
    if (sides.includes('d')) this.face(paint, [0, -1, 0], at(-1, -1, -1), at(1, -1, -1), at(1, -1, 1), at(-1, -1, 1));
  }

  /** Turned around a vertical line, from low to high: pairs of radius and height. A radius of 0 closes it. */
  turn(paint: Paint | ((ring: number, side: number) => Paint), [x, y, z]: V, profile: readonly (readonly [radius: number, height: number])[], sides: number): void {
    const at = (ring: number, side: number): V => {
      const angle = (side / sides) * Math.PI * 2;
      const [radius, height] = profile[ring];
      return [x + Math.sin(angle) * radius, y + height, z + Math.cos(angle) * radius];
    };
    for (let ring = 1; ring < profile.length; ring++) for (let side = 0; side < sides; side++) {
      const angle = ((side + 0.5) / sides) * Math.PI * 2;
      const [[r0, h0], [r1, h1]] = [profile[ring - 1], profile[ring]];
      const out: V = [Math.sin(angle) * (h1 - h0), r0 - r1, Math.cos(angle) * (h1 - h0)];
      const color = typeof paint === 'function' ? paint(ring - 1, side) : paint;
      if (r0 === 0) this.face(color, out, at(ring - 1, side), at(ring, side), at(ring, side + 1));
      else if (r1 === 0) this.face(color, out, at(ring - 1, side), at(ring - 1, side + 1), at(ring, side));
      else this.face(color, out, at(ring - 1, side), at(ring - 1, side + 1), at(ring, side + 1), at(ring, side));
    }
  }

  /** A square bar from one point to another. */
  bar(paint: Paint, a: V, b: V, thick: number): void {
    const [dx, dy, dz] = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const u = Math.abs(dy) > 0.9 ? unit(0, dz, -dy) : unit(dz, 0, -dx);
    const v: V = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
    const at = (p: V, i: number, j: number): V => [0, 1, 2].map((k) => p[k] + ((u[k] * i + v[k] * j) * thick) / 2) as unknown as V;
    for (const [i, j] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      const out: V = [u[0] * i + v[0] * j, u[1] * i + v[1] * j, u[2] * i + v[2] * j];
      const [p, q] = [[i || -1, j || -1], [i || 1, j || 1]];
      this.face(paint, out, at(a, p[0], p[1]), at(a, q[0], q[1]), at(b, q[0], q[1]), at(b, p[0], p[1]));
    }
  }

  model(): Model {
    return { vertices: this.floats.slice(0, this.points * MODEL_FLOATS), indices: this.indices.slice(0, this.corners) };
  }
}
