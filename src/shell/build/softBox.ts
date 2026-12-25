// The boxes that the games draw, without a browser nor a graphics card: the shapes of solid.ts, and the light of solidShaders.ts in TypeScript. For `npm run boxes`
// and the tests: change both together.
import { ASPECT, eyeMatrix, FLOATS, lightMatrix, linear, meshOf, placeOf, roomMesh, type Solid, type SolidMesh, SUN } from '../catalogue/solid';

type Vector = readonly number[];
/** A print as pixels: red, green and blue from 0 to 1. */
export interface Ink { width: number; height: number; data: ArrayLike<number> }

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number) => Math.min(Math.max(x, 0), 1);
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const transform = (m: Float32Array, x: number, y: number, z: number, w = 1) => [0, 1, 2, 3].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r] * w);

interface Thing { mesh: SolidMesh; place: Float32Array; part: readonly number[] | null }
const MAP = 512;

/** Calls `each` for every pixel of a triangle seen from its front, with the share of each corner. */
function fill(p: readonly Vector[], width: number, height: number, each: (x: number, y: number, u: number, v: number, w: number) => void) {
  const [a, b, c] = p;
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (area >= 0) return; // y goes down
  const [x0, x1] = [Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), Math.min(width - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))];
  const [y0, y1] = [Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), Math.min(height - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [X, Y] = [x + 0.5, y + 0.5];
    const u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / area;
    const v = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / area;
    if (u >= 0 && v >= 0 && u + v <= 1) each(x, y, u, v, 1 - u - v);
  }
}

function shadowMap(things: readonly Thing[], light: Float32Array): Float32Array {
  const map = new Float32Array(MAP * MAP).fill(1);
  for (const { mesh, place, part } of things) {
    if (!part || part[3] > 0.5) continue;
    const points = Array.from({ length: mesh.vertices.length / FLOATS }, (_, i) => {
      const at = transform(place, mesh.vertices[i * FLOATS], mesh.vertices[i * FLOATS + 1], mesh.vertices[i * FLOATS + 2]);
      const p = transform(light, at[0], at[1], at[2]);
      return [((p[0] + 1) / 2) * MAP, ((1 - p[1]) / 2) * MAP, (p[2] + 1) / 2];
    });
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const corners = [points[mesh.indices[i]], points[mesh.indices[i + 1]], points[mesh.indices[i + 2]]];
      fill(corners, MAP, MAP, (x, y, u, v, w) => {
        const z = u * corners[0][2] + v * corners[1][2] + w * corners[2][2];
        if (z < map[y * MAP + x]) map[y * MAP + x] = z;
      });
    }
  }
  return map;
}

function open(map: Float32Array, light: Float32Array, at: Vector, reach: number, bias: number, turn: number): number {
  const p = transform(light, at[0], at[1], at[2]).map((value) => value * 0.5 + 0.5);
  let sum = 0;
  for (let i = 0; i < 24; i++) {
    // 2.39996: the golden angle, pi (3 - sqrt 5), which spreads points evenly over a disc.
    const a = i * 2.39996 + turn;
    const r = Math.sqrt((i + 0.5) / 24) * reach;
    const [x, y] = [Math.floor((p[0] + Math.cos(a) * r) * MAP), Math.floor((1 - p[1] - Math.sin(a) * r) * MAP)];
    sum += x < 0 || y < 0 || x >= MAP || y >= MAP || p[2] - bias <= map[y * MAP + x] ? 1 : 0;
  }
  return sum / 24;
}

/** Red, green and blue in bytes, `width` pixels wide and 1.25 times as high. `more`: points for each side of a pixel. */
export function drawSolid(solid: Solid, width: number, inks: readonly Ink[] = [], more = 2): { width: number; height: number; data: Uint8Array } {
  const height = Math.round(width / ASPECT);
  const [W, H] = [width * more, height * more];
  const identity = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const meshes = solid.shapes.map(meshOf);
  const things: Thing[] = [{ mesh: roomMesh(), place: identity, part: null }, ...solid.parts.map((part) => ({ mesh: meshes[part[0]], place: placeOf(part), part }))];
  const lights = [lightMatrix(SUN), lightMatrix([0, 1, 0])];
  const maps = lights.map((light) => shadowMap(things, light));
  const seen = eyeMatrix(solid.room);
  const [nearColor, farColor, night, ...rest] = solid.room;
  const eye = rest.slice(0, 3);
  const [near, far] = [linear(nearColor), linear(farColor)];
  const depth = new Float64Array(W * H).fill(1);
  const film = new Float32Array(W * H * 3);
  const day = night ? [0.95, 1.05, 1.5] : [2.5, 2.2, 1.75];
  const sky = night ? [0.42, 0.48, 0.74] : [0.5, 0.56, 0.66];
  const below = night ? [0.26, 0.26, 0.4] : near.map((value, i) => [0.3, 0.26, 0.24][i] + value * 0.5);

  const around = (d: Vector) => {
    const k = smooth(-0.3, 0.9, d[1]) * 0.55 + 0.12;
    const c = near.map((value, i) => mix(value, [1, 1, 1.1][i], 0.55) * k);
    const u = d[0] * -0.55 + d[1] * 0.62 + d[2] * 0.56;
    if (u > 0) {
      const s = Math.abs(d[0] * 0.78 + d[2] * 0.62) / u;
      const t = Math.abs(d[1] * 0.75 - d[2] * 0.45 + d[0] * 0.4) / u;
      const shine = (1 - smooth(0.32, 0.44, s)) * (1 - smooth(0.4, 0.52, t)) * smooth(0.01, 0.06, s) * 4.2;
      [1, 0.95, 0.86].forEach((value, i) => { c[i] += shine * value; });
    }
    return c;
  };

  const shade = (part: Thing['part'], base: Vector, ink: Ink | undefined, at: Vector, normal: Vector, within: Vector, side: Vector, turn: number): number[] => {
    const length = Math.hypot(...normal);
    const n = normal.map((value) => value / length);
    const way = eye.map((value, i) => value - at[i]);
    const reach = Math.hypot(...way);
    const toEye = way.map((value) => value / reach);
    let c = [...base];
    if (!part) c = near.map((value, i) => mix(value, far[i], smooth(-0.5, 2.5, at[1])));
    else if (ink && side[part[4] < 0 ? 2 : 1] > 0.7) {
      const [u, v] = [within[0], part[4] < 0 ? 1 - within[1] : within[2]];
      const spot = (Math.min(ink.height - 1, Math.floor(clamp(v) * ink.height)) * ink.width + Math.min(ink.width - 1, Math.floor(clamp(u) * ink.width))) * 3;
      c = [0, 1, 2].map((i) => toLinear(ink.data[spot + i]));
    }
    const off = at.map((value, i) => value + n[i] * 0.02);
    const facing = Math.max(dot(n, SUN), 0);
    const free = facing > 0 ? open(maps[0], lights[0], off, 0.011, 0.0025, turn) : 0;
    let ao = mix(open(maps[1], lights[1], [off[0], off[1] + 0.01, off[2]], 0.045, 0.0025, turn), 1, 0.35);
    if (part) ao *= mix(0.72, 1, smooth(0, 0.35, at[1] + Math.max(n[1], 0)));
    const light = day.map((value, i) => value * facing * free + mix(below[i], sky[i], 0.5 + 0.5 * n[1]) * ao);
    const [gloss, metal] = !part ? [0, 0] : part[2] < 0 ? [-1 - part[2], 1] : [part[2], 0];
    let out = c.map((value, i) => value * light[i] * (1 - metal) + value * (part?.[3] ?? 0) * 1.6);
    if (gloss > 0) {
      const f = (1 - Math.max(dot(n, toEye), 0)) ** 5;
      const fr = metal ? 1 : clamp(0.04 + 0.96 * f) * mix(0.35, 1, gloss);
      const p = 2 ** (3 + gloss * 7.5);
      const half = SUN.map((value, i) => value + toEye[i]);
      const s = Math.max(dot(n, half) / Math.hypot(...half), 0) ** p * (p + 8) * 0.02 * gloss * free;
      const back = 2 * dot(n, toEye);
      const mirror = around(n.map((value, i) => value * back - toEye[i]));
      out = out.map((value, i) => value * (1 - fr * 0.6) + (mirror[i] * fr * mix(0.35, 1, ao) + day[i] * s) * (metal ? c[i] : 1));
    }
    return out.map((value) => {
      const x = value * 0.72;
      const y = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
      return y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055;
    });
  };

  for (const pass of [0, 1]) for (const { mesh, place, part } of things) {
    const { vertices, indices } = mesh;
    const m = [place.subarray(0, 3), place.subarray(4, 7), place.subarray(8, 11)];
    const cross = (a: ArrayLike<number>, b: ArrayLike<number>) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const turned = [cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])];
    const base = part ? linear(part[1]) : near;
    const ink = part && part[4] !== 0 ? inks[Math.abs(part[4]) - 1] : undefined;
    const points = Array.from({ length: vertices.length / FLOATS }, (_, i) => {
      const v = vertices.subarray(i * FLOATS, (i + 1) * FLOATS);
      const at = transform(place, v[0], v[1], v[2]);
      const p = transform(seen, at[0], at[1], at[2]);
      return { p: [((p[0] / p[3] + 1) / 2) * W, ((1 - p[1] / p[3]) / 2) * H, p[2] / p[3], p[3]], at, n: [0, 1, 2].map((k) => turned[0][k] * v[3] + turned[1][k] * v[4] + turned[2][k] * v[5]), side: v.subarray(3, 6), within: v.subarray(6, 9) };
    });
    for (let i = 0; i < indices.length; i += 3) {
      const corners = [points[indices[i]], points[indices[i + 1]], points[indices[i + 2]]];
      if (corners.some(({ p }) => p[3] < 0.3)) continue;
      fill(corners.map(({ p }) => p), W, H, (x, y, u, v, w) => {
        const z = u * corners[0].p[2] + v * corners[1].p[2] + w * corners[2].p[2];
        const to = y * W + x;
        if (pass === 0) {
          if (z < depth[to]) depth[to] = z;
          return;
        }
        if (z > depth[to]) return;
        const shares = [u / corners[0].p[3], v / corners[1].p[3], w / corners[2].p[3]];
        const all = shares[0] + shares[1] + shares[2];
        const blend = (key: 'at' | 'n' | 'side' | 'within') => [0, 1, 2].map((k) => (shares[0] * corners[0][key][k] + shares[1] * corners[1][key][k] + shares[2] * corners[2][key][k]) / all);
        const turn = ((x * Math.SQRT2 + y * Math.sqrt(3)) % 1) * 6.2832;
        film.set(shade(part, base, ink, blend('at'), blend('n'), blend('within'), blend('side'), turn), to * 3);
      });
    }
  }
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < 3; k++) {
    let sum = 0;
    for (let j = 0; j < more; j++) for (let i = 0; i < more; i++) sum += film[((y * more + j) * W + x * more + i) * 3 + k];
    data[(y * width + x) * 3 + k] = Math.round((sum / more ** 2) * 255);
  }
  return { width, height, data };
}
