/**
 * Triangles with their own colours, in memory that is used again: one model of the renderer (`Renderer3D.still`) for a whole piece of mountain. It writes the
 * format of `bake` (src/gl3d/bake.ts) without a scene in between. The kart could use it for its street: to be shared then.
 */
import { half } from '../../gl3d/bake';
import { type Material, materialIndex } from '../../gl3d/materials';
import { type Model, MODEL_FLOATS } from '../../gl3d/renderer';

/** The half floats of the materials, and of the glow and the grain, are few: they are kept. */
const halves = new Map<number, number>();
const halfOf = (value: number) => {
  let bits = halves.get(value);
  if (bits === undefined) halves.set(value, (bits = half(value)));
  return bits;
};

export class Sculptor {
  /** What is next made of. */
  color = 0xffffff;
  glow = 0;
  private material = 0;
  /** Where the next thing stands, and how it is turned. */
  private x = 0; private y = 0; private z = 0; private sin = 0; private cos = 1; private size = 1;
  private floats = new Float32Array(0);
  private bytes = new Uint8Array(0);
  private shorts = new Uint16Array(0);
  private indices = new Uint32Array(3 * 4096);
  vertices = 0;
  count = 0;

  constructor(capacity = 4096) {
    this.grow(capacity);
  }

  private grow(capacity: number) {
    const floats = new Float32Array(capacity * MODEL_FLOATS);
    new Uint8Array(floats.buffer).set(this.bytes);
    this.floats = floats;
    this.bytes = new Uint8Array(floats.buffer);
    this.shorts = new Uint16Array(floats.buffer);
  }

  clear(): this {
    this.vertices = this.count = 0;
    return this.at(0, 0, 0);
  }

  /** The arrays are used again after the next `clear`: the renderer has sent them by then. */
  model(): Model {
    return { vertices: this.floats.subarray(0, this.vertices * MODEL_FLOATS), indices: this.indices.subarray(0, this.count) };
  }

  paint(color: number, material: Material = 'matte', glow = 0): this {
    this.color = color;
    this.material = materialIndex(material);
    this.glow = glow;
    return this;
  }

  /** `turn`: around y, as `rotateY` does. */
  at(x: number, y: number, z: number, turn = 0, size = 1): this {
    [this.x, this.y, this.z, this.sin, this.cos, this.size] = [x, y, z, Math.sin(turn), Math.cos(turn), size];
    return this;
  }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number): number {
    const i = this.vertices++;
    if (i * MODEL_FLOATS === this.floats.length) this.grow(i * 2);
    const { floats, bytes, shorts, sin, cos, size, color } = this;
    const to = i * MODEL_FLOATS;
    const byte = to * 4;
    floats[to] = this.x + (x * cos + z * sin) * size;
    floats[to + 1] = this.y + y * size;
    floats[to + 2] = this.z + (z * cos - x * sin) * size;
    const scale = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    bytes[byte + 12] = Math.round((nx * cos + nz * sin) * scale);
    bytes[byte + 13] = bytes[byte + 17] = Math.round(ny * scale);
    bytes[byte + 14] = Math.round((nz * cos - nx * sin) * scale);
    bytes[byte + 16] = Math.round(nx * scale);
    bytes[byte + 18] = Math.round(nz * scale);
    bytes[byte + 20] = color >> 16;
    bytes[byte + 21] = (color >> 8) & 255;
    bytes[byte + 22] = color & 255;
    bytes[byte + 23] = 255;
    const short = to * 2;
    shorts[short + 12] = halfOf(this.material);
    shorts[short + 13] = 0;
    shorts[short + 14] = halfOf(this.glow);
    shorts[short + 15] = 0;
    // The grain of the snow follows the world: only the things need their own place.
    shorts[short + 16] = half(x);
    shorts[short + 17] = half(y);
    shorts[short + 18] = half(z);
    shorts[short + 19] = 0;
    return i;
  }

  /** Surface coverage for the descent shader, in the packed vertex attributes. */
  snow(vertex: number, powder: number, ice: number, crust: number, shade: number, rock: boolean) {
    const at = vertex * MODEL_FLOATS * 2;
    this.shorts[at + 13] = half(shade);
    this.shorts[at + 15] = rock ? halfOf(1) : 0;
    this.shorts[at + 16] = half(powder);
    this.shorts[at + 17] = half(ice);
    this.shorts[at + 18] = half(crust);
    this.shorts[at + 19] = halfOf(2);
  }

  /** Counterclockwise seen from outside. The colour is the one of the last point. */
  triangle(a: number, b: number, c: number) {
    if (this.count + 3 > this.indices.length) {
      const indices = new Uint32Array(this.indices.length * 2);
      indices.set(this.indices);
      this.indices = indices;
    }
    this.indices[this.count++] = a;
    this.indices[this.count++] = b;
    this.indices[this.count++] = c;
  }

  /** The side of a round thing, from the radius `r0` at the height `y0` to `r1` at `y1`. `star` pulls every other point in and down. */
  ring(r0: number, y0: number, r1: number, y1: number, sides: number, star = 0, x = 0, z = 0): this {
    const first = this.vertices;
    const up = r0 - r1;
    const out = y1 - y0;
    for (let i = 0; i <= sides; i++) {
      const angle = (i * 2 * Math.PI) / sides;
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
      const odd = i % 2 ? star : 0;
      const [low, high] = [r0 * (1 - odd), r1 * (1 - odd * 0.6)];
      this.vertex(x + sin * low, y0 + odd * 0.3 * (r0 - r1), z + cos * low, sin * out, up, cos * out);
      this.vertex(x + sin * high, y1, z + cos * high, sin * out, up, cos * out);
      if (i === 0) continue;
      const b = first + i * 2;
      const a = b - 2;
      if (r0 > 0) this.triangle(a, b, b + 1);
      if (r1 > 0) this.triangle(a, b + 1, a + 1);
    }
    return this;
  }

  /** A round thing of few faces. */
  ball(x: number, y: number, z: number, radius: number): this {
    for (let i = 0; i < 4; i++) {
      const [a, b] = [(i * Math.PI) / 4, ((i + 1) * Math.PI) / 4];
      this.ring(i ? Math.sin(a) * radius : 0, y - Math.cos(a) * radius, i < 3 ? Math.sin(b) * radius : 0, y - Math.cos(b) * radius, 7, 0, x, z);
    }
    return this;
  }

  /** `tip`: around x, the front down when it is positive. */
  box(x: number, y: number, z: number, width: number, height: number, depth: number, tip = 0, roll = 0): this {
    const [st, ct, sr, cr] = [Math.sin(tip), Math.cos(tip), Math.sin(roll), Math.cos(roll)];
    const put = (px: number, py: number, pz: number, nx: number, ny: number, nz: number) => {
      const [ax, ay, bx, by] = [px * cr - py * sr, px * sr + py * cr, nx * cr - ny * sr, nx * sr + ny * cr];
      return this.vertex(x + ax, y + ay * ct + pz * st, z + pz * ct - ay * st, bx, by * ct + nz * st, nz * ct - by * st);
    };
    const size = [width / 2, height / 2, depth / 2];
    for (let axis = 0; axis < 3; axis++) for (const side of [1, -1]) {
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      const corner = (a: number, b: number) => {
        point[axis] = side * size[axis];
        point[u] = a * side * size[u];
        point[v] = b * size[v];
        normal[axis] = side;
        normal[u] = normal[v] = 0;
        return put(point[0], point[1], point[2], normal[0], normal[1], normal[2]);
      };
      const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)];
      this.triangle(a, b, c);
      this.triangle(d, a, c);
    }
    return this;
  }
}
const point = [0, 0, 0];
const normal = [0, 0, 0];
