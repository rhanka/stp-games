/** Writes faces straight into the format of a model: only the sides that somebody can see, whole streets in one call. */
import { half, type Material, materialIndex, type Model, MODEL_FLOATS } from './engine';

export { chance } from '../core/random';

export type V = readonly [x: number, y: number, z: number];
export type Paint = readonly [red: number, green: number, blue: number];

export const hex = (code: number): Paint => [(code >> 16) / 255, ((code >> 8) & 255) / 255, (code & 255) / 255];
export const paints = (...codes: number[]): Paint[] => codes.map(hex);
export const dim = (paint: Paint, by: number): Paint => [Math.min(1, paint[0] * by), Math.min(1, paint[1] * by), Math.min(1, paint[2] * by)];
export const mix = (a: Paint, b: Paint, share: number): Paint => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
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
  private atlas?: ImageBitmap;
  /** The grain of a face is counted from here: keep it near. */
  base: V = [0, 0, 0];
  /** The faces that follow take the light as parts of one round thing around this place. */
  round: V | null = null;
  /** Height of the wet road where what shines is copied upside down, or null. */
  mirror: number | null = null;

  get triangles(): number {
    return this.corners / 3;
  }

  /** What the faces that follow are made of. `glow` is the light that they give, as a share of their colour. */
  use(material: Material, glow = 0, seed = 0): void {
    [this.material, this.shine, this.seed] = [materialIndex(material), glow, seed];
  }

  /** Thousands of them while the race goes on: no array is made here nor in `face`, and nothing is left to collect. */
  private point(p: V, nx: number, ny: number, nz: number, paint: Paint): number {
    if (this.points * MODEL_FLOATS >= this.floats.length) {
      const wider = new Float32Array(this.floats.length * 2);
      wider.set(this.floats);
      this.floats = wider;
      this.bytes = new Int8Array(wider.buffer);
      this.halves = new Uint16Array(wider.buffer);
    }
    const { floats, bytes, halves, base, round } = this;
    if (round) [nx, ny, nz] = unit(p[0] - round[0], p[1] - round[1], p[2] - round[2]);
    const at = this.points * MODEL_FLOATS;
    const b = at * 4;
    const h = at * 2;
    for (let k = 0; k < 3; k++) {
      floats[at + k] = p[k];
      bytes[b + 12 + k] = bytes[b + 16 + k] = (k === 0 ? nx : k === 1 ? ny : nz) * 127;
      bytes[b + 20 + k] = Math.round(paint[k] * 255);
      halves[h + 16 + k] = half(p[k] - base[k]);
    }
    bytes[b + 23] = -1; // 255: opaque
    halves[h + 12] = half(this.material);
    halves[h + 13] = half(this.seed);
    halves[h + 14] = half(this.shine);
    return this.points++;
  }

  private corner(a: number, b: number, c: number): void {
    if (this.corners + 3 > this.indices.length) {
      const wider = new Uint32Array(this.indices.length * 2);
      wider.set(this.indices);
      this.indices = wider;
    }
    this.indices[this.corners++] = a;
    this.indices[this.corners++] = b;
    this.indices[this.corners++] = c;
  }

  /** A flat face of three or four corners, in order. `out` is on the side that is seen: near enough is good enough. */
  face(paint: Paint, out: V, a: V, b: V, c: V, d?: V): void {
    const e = d ?? a;
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = e[0] - b[0], vy = e[1] - b[1], vz = e[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const flip = nx * out[0] + ny * out[1] + nz * out[2] < 0;
    const far = (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1) * (flip ? -1 : 1);
    nx /= far;
    ny /= far;
    nz /= far;
    const i = this.point(a, nx, ny, nz, paint);
    const j = this.point(b, nx, ny, nz, paint);
    const k = this.point(c, nx, ny, nz, paint);
    if (flip) this.corner(i, k, j);
    else this.corner(i, j, k);
    if (d) {
      const l = this.point(d, nx, ny, nz, paint);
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

  /** Map the last quad, from its lower left corner, into the model atlas.
   * Keep joint zero for static architecture. Page -4 cuts out foliage. */
  tile(atlas: ImageBitmap, x: number, y: number, width: number, height: number, cutout = false) {
    this.atlas = atlas;
    for (let i = 0; i < 4; i++) {
      const k = (this.points - 4 + i) * MODEL_FLOATS * 2 + 16;
      this.halves[k] = half((x + (i === 1 || i === 2 ? width : 0)) / atlas.width);
      this.halves[k + 1] = half((y + (i < 2 ? height : 0)) / atlas.height);
      this.halves[k + 2] = 0;
      this.halves[k + 3] = half(cutout ? -4 : -1);
    }
  }

  model(): Model {
    return { vertices: this.floats.slice(0, this.points * MODEL_FLOATS), indices: this.indices.slice(0, this.corners), atlas: this.atlas };
  }
}

/** A vertical sweep through an arbitrary footprint, including courtyards.
 * Keep a trapezoid open while both its boundary edges stay the same. That
 * way a vertex in a distant courtyard adds no triangles to this one. */
export function cap(m: Mason, rings: (readonly [number, number])[][], y: number, colour: Paint) {
  const up: V = [0, 1, 0];
  const xs = [...new Set(rings.flat().map(p => p[0]))].sort((a, b) => a - b);
  type Edge = { end: number; z: (x: number) => number };
  type Strip = { left: number; right: number; top: Edge; bottom: Edge };
  const starts = new Map(xs.map(x => [x, [] as Edge[]]));
  for (const ring of rings) ring.forEach(([a, b], j) => {
    const [c, d] = ring[(j + 1) % ring.length];
    if (a === c) return;
    starts.get(Math.min(a, c))!.push({ end: Math.max(a, c), z: x => b + (d - b) * (x - a) / (c - a) });
  });
  let active: Edge[] = [];
  const strips: Strip[] = [], open = new Map<Edge, Strip>();
  for (let i = 1; i < xs.length; i++) {
    const left = xs[i - 1], right = xs[i], middle = (left + right) / 2;
    active = active.filter(edge => edge.end > left).concat(starts.get(left)!);
    active.sort((a, b) => a.z(middle) - b.z(middle));
    for (let j = 0; j < active.length; j += 2) {
      const top = active[j], bottom = active[j + 1], previous = open.get(top);
      if (previous && previous.bottom === bottom && previous.right === left) previous.right = right;
      else {
        const strip = { left, right, top, bottom };
        strips.push(strip);
        open.set(top, strip);
      }
    }
  }
  for (const { left, right, top, bottom } of strips) {
    const a = top.z(left), b = top.z(right), c = bottom.z(left), d = bottom.z(right);
    const p: V = [left, y, a], q: V = [right, y, d];
    if (d - b > 1e-6) m.face(colour, up, p, [right, y, b], q);
    if (c - a > 1e-6) m.face(colour, up, p, q, [left, y, c]);
  }
}
