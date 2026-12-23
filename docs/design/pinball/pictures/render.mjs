/** Software renderer of the reference pictures: the same light as the shader described in docs/3D_DIRECTION.md. Not for the product. */
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { read as readPic } from './paint.mjs';
export const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export const hex = (h) => {
  h = h.replace('#', '');
  return [0, 2, 4].map((i) => lin(parseInt(h.slice(i, i + 2), 16) / 255));
}; // linear
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const rng = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/* One tileable texture made by code: R broad value noise, G fine grain, B blotches, 256 x 256. */
const NS = 256;
export const noiseTex = (() => {
  const r = rng(7);
  const layer = (n) => {
    const g = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) g[i] = r();
    return (u, v) => {
      const x = u * n,
        y = v * n,
        x0 = Math.floor(x),
        y0 = Math.floor(y);
      let fx = x - x0,
        fy = y - y0;
      fx = fx * fx * (3 - 2 * fx);
      fy = fy * fy * (3 - 2 * fy);
      const at = (a, b) => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
      return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    };
  };
  const L = [8, 16, 32, 64, 128].map(layer),
    F = [64, 128].map(layer),
    B = [4, 8, 16].map(layer);
  const t = new Float32Array(NS * NS * 3);
  for (let y = 0; y < NS; y++)
    for (let x = 0; x < NS; x++) {
      const u = x / NS,
        v = y / NS,
        i = (y * NS + x) * 3;
      t[i] = (L[0](u, v) * 8 + L[1](u, v) * 4 + L[2](u, v) * 2 + L[3](u, v) + L[4](u, v) * 0.5) / 15.5;
      t[i + 1] = (F[0](u, v) + F[1](u, v)) / 2;
      t[i + 2] = (B[0](u, v) * 4 + B[1](u, v) * 2 + B[2](u, v)) / 7;
    }
  // stretch the contrast to 0..1
  for (let c = 0; c < 3; c++) {
    let a = 1,
      b = 0;
    for (let i = c; i < t.length; i += 3) {
      a = Math.min(a, t[i]);
      b = Math.max(b, t[i]);
    }
    for (let i = c; i < t.length; i += 3) t[i] = (t[i] - a) / (b - a);
  }
  return t;
})();
const tx = (c, u, v) => {
  u = (u - Math.floor(u)) * NS;
  v = (v - Math.floor(v)) * NS;
  const x0 = u | 0,
    y0 = v | 0,
    fx = u - x0,
    fy = v - y0,
    x1 = (x0 + 1) & 255,
    y1 = (y0 + 1) & 255;
  const T = noiseTex;
  const X0 = x0 & 255,
    Y0 = y0 & 255;
  return (
    (T[(Y0 * NS + X0) * 3 + c] * (1 - fx) + T[(Y0 * NS + x1) * 3 + c] * fx) * (1 - fy) +
    (T[(y1 * NS + X0) * 3 + c] * (1 - fx) + T[(y1 * NS + x1) * 3 + c] * fx) * fy
  );
};

/* Materials: gloss = strength of the clear coat, power = its sharpness, metal, sheen, leaf = light through, grain kind and amount. */
export const M = {
  matte: { gloss: 0.0, power: 20 },
  wood: { gloss: 0.1, power: 40, grain: 'wood', amount: 0.3, scale: 1 },
  varnish: { gloss: 0.5, power: 170, grain: 'wood', amount: 0.3, scale: 1 },
  turned: { gloss: 0.55, power: 190, grain: 'turned', amount: 0.24, scale: 1 },
  ceramic: { gloss: 0.85, power: 260 },
  enamel: { gloss: 0.6, power: 160 },
  brass: { gloss: 1, power: 120, metal: 1, grain: 'fine', amount: 0.08, scale: 2 },
  steel: { gloss: 1, power: 220, metal: 1 },
  felt: { gloss: 0, power: 10, sheen: 0.35, grain: 'felt', amount: 0.16, scale: 1 },
  cloth: { gloss: 0, power: 10, sheen: 0.5, grain: 'felt', amount: 0.2, scale: 1 },
  leaf: { gloss: 0.1, power: 24, leaf: 0.75, grain: 'blotch', amount: 0.32, scale: 1 },
  grass: { gloss: 0.0, power: 10, leaf: 0.35, grain: 'grass', amount: 0.3, scale: 1 },
  stone: { gloss: 0.06, power: 16, grain: 'stone', amount: 0.34, scale: 1 },
  earth: { gloss: 0, power: 10, grain: 'stone', amount: 0.3, scale: 0.6 },
  water: { gloss: 0.9, power: 220, grain: 'water', amount: 0.1, scale: 1 },
  skin: { gloss: 0.12, power: 30, leaf: 0.25 },
  fur: { gloss: 0.05, power: 20, sheen: 0.5, grain: 'fine', amount: 0.25, scale: 1 },
  straw: { gloss: 0, power: 10, sheen: 0.3, grain: 'straw', amount: 0.34, scale: 1 },
  glow: { emit: 1 },
};
const KIND = { none: 0, wood: 1, turned: 2, felt: 3, blotch: 4, stone: 5, fine: 6, grass: 7, water: 8, straw: 9 };

export class World {
  constructor() {
    this.cap = 4096;
    this.n = 0;
    this.pos = new Float32Array(this.cap * 9);
    this.nrm = new Float32Array(this.cap * 9);
    this.loc = new Float32Array(this.cap * 9);
    this.ln = new Float32Array(this.cap * 3);
    this.col = new Float32Array(this.cap * 3);
    this.ext = new Float32Array(this.cap * 3);
    this.mat = [];
    this.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    this.stack = [];
    this.color = [1, 1, 1];
    this.material = M.matte;
    this.seed = 0;
    this.emit = 0;
    this.cast = true;
    this.shapes = 0;
    this.sprites = [];
    this.sheet = null;
    this.pic = [];
    this.uv = new Float32Array(this.cap * 6);
  }
  grow() {
    this.cap *= 2;
    for (const k of ['pos', 'nrm', 'loc', 'ln', 'col', 'ext']) {
      const a = new Float32Array(this[k].length * 2);
      a.set(this[k]);
      this[k] = a;
    }
    const uv = new Float32Array(this.uv.length * 2);
    uv.set(this.uv);
    this.uv = uv;
  }
  push() {
    this.stack.push(this.m);
    return this;
  }
  pop() {
    this.m = this.stack.pop();
    return this;
  }
  apply(b) {
    const a = this.m,
      o = new Array(12);
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
    this.m = o;
    return this;
  }
  translate(x, y, z) {
    return this.apply([1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]);
  }
  scale(x, y = x, z = x) {
    return this.apply([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0]);
  }
  rotateX(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return this.apply([1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0]);
  }
  rotateY(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return this.apply([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]);
  }
  rotateZ(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return this.apply([c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0]);
  }
  use(material, color, seed = 0, emit = 0) {
    this.material = material;
    this.color = color;
    this.seed = seed;
    this.emit = emit;
    return this;
  }
  tri(a, b, c, na, nb, nc, ua, ub, uc) {
    if (this.n === this.cap) this.grow();
    const { m } = this;
    const i = this.n * 9;
    const P = [a, b, c],
      N = [na, nb, nc];
    const c0 = [m[0], m[1], m[2]],
      c1 = [m[4], m[5], m[6]],
      c2 = [m[8], m[9], m[10]];
    const k0 = cross(c1, c2),
      k1 = cross(c2, c0),
      k2 = cross(c0, c1);
    for (let v = 0; v < 3; v++) {
      const p = P[v],
        q = N[v],
        o = i + v * 3;
      this.pos[o] = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] + m[3];
      this.pos[o + 1] = m[4] * p[0] + m[5] * p[1] + m[6] * p[2] + m[7];
      this.pos[o + 2] = m[8] * p[0] + m[9] * p[1] + m[10] * p[2] + m[11];
      const n = norm([dot(k0, q), dot(k1, q), dot(k2, q)]);
      this.nrm[o] = n[0];
      this.nrm[o + 1] = n[1];
      this.nrm[o + 2] = n[2];
      this.loc[o] = p[0];
      this.loc[o + 1] = p[1];
      this.loc[o + 2] = p[2];
    }
    const j = this.n * 3;
    const f = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    this.ln.set(f, j);
    this.col.set(this.color, j);
    this.ext[j] = this.seed;
    this.ext[j + 1] = this.emit;
    this.ext[j + 2] = this.cast ? 1 : 0;
    this.mat[this.n] = this.material;
    if (ua && this.sheet) {
      this.pic[this.n] = this.sheet;
      this.uv.set([...ua, ...ub, ...uc], this.n * 6);
    }
    this.n++;
  }
  quad(a, b, c, d, na, nb = na, nc = na, nd = na) {
    this.tri(a, b, c, na, nb, nc);
    this.tri(a, c, d, na, nc, nd);
  }
  box(x, y, z, w, h, d, radius = 0.03) {
    if (radius > 0 && !this.fine) {
      this.shapes++;
      const hf = [w / 2, h / 2, d / 2],
        r = Math.min(radius, ...hf),
        c = [x, y, z];
      const V = (sx, sy, sz, ax) => {
        const s = [sx, sy, sz];
        return [0, 1, 2].map((i) => c[i] + s[i] * (i === ax ? hf[i] : hf[i] - r));
      };
      const N = (ax, s) => [0, 1, 2].map((i) => (i === ax ? s : 0));
      const put = (P, Q) => {
        const e1 = P[1].map((v, i) => v - P[0][i]),
          e2 = P[2].map((v, i) => v - P[0][i]);
        const n = cross(e1, e2),
          m = Q[0].map((v, i) => v + Q[1][i] + Q[2][i]);
        if (dot(n, m) < 0) {
          P = [...P].reverse();
          Q = [...Q].reverse();
        }
        if (P.length === 4) this.quad(...P, ...Q);
        else this.tri(...P, ...Q);
      };
      for (let a = 0; a < 3; a++) {
        const b = (a + 1) % 3,
          k = (a + 2) % 3;
        for (const s of [-1, 1]) {
          const g = (u, v) => {
            const q = [0, 0, 0];
            q[a] = s;
            q[b] = u;
            q[k] = v;
            return V(...q, a);
          };
          const n = N(a, s);
          put([g(-1, -1), g(1, -1), g(1, 1), g(-1, 1)], [n, n, n, n]);
          for (const t of [-1, 1]) {
            const e = (ax, v) => {
              const q = [0, 0, 0];
              q[a] = s;
              q[b] = t;
              q[k] = v;
              return V(...q, ax);
            };
            const na = N(a, s),
              nb = N(b, t);
            put([e(a, -1), e(a, 1), e(b, 1), e(b, -1)], [na, na, nb, nb]);
          }
        }
      }
      for (const sx of [-1, 1])
        for (const sy of [-1, 1]) for (const sz of [-1, 1]) put([V(sx, sy, sz, 0), V(sx, sy, sz, 1), V(sx, sy, sz, 2)], [N(0, sx), N(1, sy), N(2, sz)]);
      return;
    }
    this.shapes++;
    const half = [w / 2, h / 2, d / 2];
    const rr = Math.min(radius, ...half);
    const steps =
      rr > 0
        ? [
            [-1, -1],
            [-1, 0],
            [1, 0],
            [1, 1],
          ]
        : [
            [-1, 0],
            [1, 0],
          ];
    for (let ax = 0; ax < 3; ax++)
      for (const sg of [1, -1]) {
        const at = (u, q, n) => {
          const p = [0, 0, 0];
          p[ax] = n * sg;
          p[(ax + 1) % 3] = u * sg;
          p[(ax + 2) % 3] = q;
          return p;
        };
        const g = steps.map(([sv, tv]) =>
          steps.map(([su, tu]) => {
            const s = at(su, sv, 1);
            const n = rr > 0 ? norm(at(tu, tv, 1)) : at(0, 0, 1);
            return [[x + s[0] * (half[0] - rr) + n[0] * rr, y + s[1] * (half[1] - rr) + n[1] * rr, z + s[2] * (half[2] - rr) + n[2] * rr], n];
          }),
        );
        for (let j = 0; j < steps.length - 1; j++)
          for (let i = 0; i < steps.length - 1; i++) {
            const a = g[j][i],
              b = g[j][i + 1],
              c = g[j + 1][i + 1],
              e = g[j + 1][i];
            this.quad(a[0], b[0], c[0], e[0], a[1], b[1], c[1], e[1]);
          }
      }
  }
  lathe(x, y, z, prof, sides = 24, crease = 0.6) {
    this.shapes++;
    const seg = [];
    for (let i = 0; i + 1 < prof.length; i++) seg.push(norm([prof[i + 1][1] - prof[i][1], -(prof[i + 1][0] - prof[i][0]), 0]));
    const nAt = (i, side) => {
      const a = seg[Math.max(0, i - 1)],
        b = seg[Math.min(seg.length - 1, i)];
      if (a[0] * b[0] + a[1] * b[1] < crease) return side ? b : a;
      return norm([a[0] + b[0], a[1] + b[1], 0]);
    };
    for (let i = 0; i + 1 < prof.length; i++) {
      const [r0, y0] = prof[i],
        [r1, y1] = prof[i + 1];
      const n0 = nAt(i, 1),
        n1 = nAt(i + 1, 0);
      for (let s = 0; s < sides; s++) {
        const a0 = (s * 2 * Math.PI) / sides,
          a1 = ((s + 1) * 2 * Math.PI) / sides;
        const P = (r, yy, a) => [x + r * Math.sin(a), y + yy, z + r * Math.cos(a)],
          N = (n, a) => [n[0] * Math.sin(a), n[1], n[0] * Math.cos(a)];
        if (r0 > 1e-6) this.tri(P(r0, y0, a0), P(r0, y0, a1), P(r1, y1, a1), N(n0, a0), N(n0, a1), N(n1, a1));
        if (r1 > 1e-6) this.tri(P(r0, y0, a0), P(r1, y1, a1), P(r1, y1, a0), N(n0, a0), N(n1, a1), N(n1, a0));
      }
    }
  }
  cylinder(x, y, z, r, h, sides = 20, bevel = Math.min(r, h) * 0.12) {
    this.lathe(
      x,
      y - h / 2,
      z,
      [
        [0, 0],
        [r - bevel, 0],
        [r, bevel],
        [r, h - bevel],
        [r - bevel, h],
        [0, h],
      ],
      sides,
      0.9,
    );
  }
  cone(x, y, z, r, h, sides = 10) {
    this.lathe(
      x,
      y - h / 2,
      z,
      [
        [0, 0],
        [r, 0],
        [0, h],
      ],
      sides,
      0.95,
    );
  }
  sphere(x, y, z, r, sides = 16, rings = 10) {
    const p = [];
    for (let i = 0; i <= rings; i++) {
      const a = Math.PI * (1 - i / rings);
      p.push([r * Math.sin(a), r * Math.cos(a)]);
    }
    p[0][0] = 0;
    p[rings][0] = 0;
    this.lathe(x, y, z, p, sides, -1);
  }
  /** Leafy lump: a sphere with a wavy surface. */
  lump(x, y, z, r, seed, sides = 12, rings = 8, wave = 0.16) {
    this.shapes++;
    const R = rng(seed * 7919 + 11);
    const k = [R() * 6, R() * 6, R() * 6];
    const at = (i, s) => {
      const a = Math.PI * (1 - i / rings),
        b = (s * 2 * Math.PI) / sides;
      const d = [Math.sin(a) * Math.sin(b), Math.cos(a), Math.sin(a) * Math.cos(b)];
      const q =
        1 +
        wave * (Math.sin(d[0] * 4 + k[0]) * 0.5 + Math.sin(d[1] * 5 + k[1]) * 0.5 + Math.sin(d[2] * 4.5 + k[2]) * 0.5) +
        (i > 0 && i < rings ? (R0(i, s % sides, seed) - 0.5) * wave * 0.9 : 0);
      return [[x + d[0] * r * q, y + d[1] * r * q, z + d[2] * r * q], d];
    };
    for (let i = 0; i < rings; i++)
      for (let s = 0; s < sides; s++) {
        const a = at(i, s),
          b = at(i, s + 1),
          c = at(i + 1, s + 1),
          e = at(i + 1, s);
        if (i > 0) this.tri(a[0], b[0], c[0], a[1], b[1], c[1]);
        if (i < rings - 1) this.tri(a[0], c[0], e[0], a[1], c[1], e[1]);
      }
  }
  /** Outline (x, y) extruded along z, both faces bevelled. */
  plate(points, depth, bevel = 0.02) {
    this.shapes++;
    const n = points.length;
    let area = 0;
    for (let i = 0; i < n; i++) {
      const a = points[i],
        b = points[(i + 1) % n];
      area += a[0] * b[1] - a[1] * b[0];
    }
    const pts = area < 0 ? [...points].reverse() : points;
    const out = pts.map((p, i) => {
      const a = pts[(i + n - 1) % n],
        b = pts[(i + 1) % n];
      const e0 = norm([p[1] - a[1], -(p[0] - a[0]), 0]),
        e1 = norm([b[1] - p[1], -(b[0] - p[0]), 0]);
      return { e0, e1, m: norm([e0[0] + e1[0], e0[1] + e1[1], 0]) };
    });
    const ins = pts.map((p, i) => {
      const { m, e0 } = out[i];
      const k = bevel / Math.max(0.5, dot(m, e0));
      return [p[0] - m[0] * k, p[1] - m[1] * k];
    });
    const h = depth / 2;
    for (const t of earcut(ins)) {
      this.tri([...ins[t[0]], h], [...ins[t[1]], h], [...ins[t[2]], h], [0, 0, 1], [0, 0, 1], [0, 0, 1]);
      this.tri([...ins[t[0]], -h], [...ins[t[2]], -h], [...ins[t[1]], -h], [0, 0, -1], [0, 0, -1], [0, 0, -1]);
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = pts[i],
        b = pts[j];
      const soft = (k, e) => (dot(out[k].e0, out[k].e1) > 0.55 ? out[k].m : e);
      const na = soft(i, out[i].e1),
        nb = soft(j, out[j].e0);
      const up = (q, s) => norm([q[0], q[1], s]);
      this.quad([...a, -h + bevel], [...b, -h + bevel], [...b, h - bevel], [...a, h - bevel], na, nb, nb, na);
      this.quad([...a, h - bevel], [...b, h - bevel], [...ins[j], h], [...ins[i], h], up(na, 0.6), up(nb, 0.6), up(nb, 1.6), up(na, 1.6));
      this.quad([...b, -h + bevel], [...a, -h + bevel], [...ins[i], -h], [...ins[j], -h], up(nb, -0.6), up(na, -0.6), up(na, -1.6), up(nb, -1.6));
    }
  }
}
const R0 = (i, s, seed) => {
  let h = (i * 374761393 + s * 668265263 + seed * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function earcut(p) {
  const idx = p.map((_, i) => i),
    out = [];
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const a = idx[(i + idx.length - 1) % idx.length],
        b = idx[i],
        c = idx[(i + 1) % idx.length];
      if (cr(p[a], p[b], p[c]) <= 1e-12) continue;
      if (idx.some((k) => k !== a && k !== b && k !== c && cr(p[a], p[b], p[k]) >= 0 && cr(p[b], p[c], p[k]) >= 0 && cr(p[c], p[a], p[k]) >= 0)) continue;
      out.push([a, b, c]);
      idx.splice(i, 1);
      cut = true;
      break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([...idx]);
  return out;
}

/** Stage camera: pitch and convergence are chosen, distance and focal length follow. Near edge of the play area: `width` px at screen height `bottom`. */
export function stage({ pitch, converge, half, far, near, width, bottom, screen, yaw = 0, centre = screen.width / 2 }) {
  const p = (pitch * Math.PI) / 180,
    L = near - far;
  const dn = (L * Math.cos(p) * converge) / (1 - converge);
  const f = (width * dn) / (2 * half); // px
  const ya = (yaw * Math.PI) / 180;
  const back = [Math.sin(ya) * Math.cos(p), Math.sin(p), Math.cos(ya) * Math.cos(p)],
    right = [Math.cos(ya), 0, -Math.sin(ya)],
    up = cross(back, right);
  // the near edge must be at depth dn and at `bottom`: eye = near point + back * dn + up * k, with k = (bottom - middle) * dn / f
  const k = ((bottom - screen.height / 2) * dn) / f;
  const eye = [back[0] * dn + up[0] * k, back[1] * dn + up[1] * k, near + back[2] * dn + up[2] * k];
  return makeCamera(eye, back, right, up, f, screen, centre);
}
export function makeCamera(eye, back, right, up, f, screen, centre = screen.width / 2) {
  return {
    eye,
    back,
    right,
    up,
    f,
    screen,
    centre,
    bend: null,
    project(q) {
      const b0 = this.bend ? this.bend.k * Math.max(0, this.bend.z - q[2]) ** 2 : 0;
      const d = [q[0] - eye[0], q[1] - b0 - eye[1], q[2] - eye[2]];
      const z = -dot(d, back);
      return [centre + (dot(d, right) * f) / z, screen.height / 2 - (dot(d, up) * f) / z, z];
    },
    ray(sx, sy) {
      const a = (sx - centre) / f,
        b = -(sy - screen.height / 2) / f;
      return norm([right[0] * a + up[0] * b - back[0], right[1] * a + up[1] * b - back[1], right[2] * a + up[2] * b - back[2]]);
    },
    fov: (2 * Math.atan(screen.height / 2 / f) * 180) / Math.PI,
  };
}

export function render(world, cam, mood, { px = 2, mapSize = 1024, box, hbox, q = {} } = {}) {
  const t0 = Date.now();
  const { screen } = cam;
  const W = Math.round(screen.width * px),
    H = Math.round(screen.height * px);
  const n = world.n;
  const { pos, nrm, loc, ln, col, ext, mat } = world;
  const depth = new Float32Array(W * H).fill(Infinity),
    id = new Int32Array(W * H).fill(-1),
    B0 = new Float32Array(W * H),
    B1 = new Float32Array(W * H);
  let fragments = 0;
  const { eye, back, right, up, f, centre } = cam;
  const midY = cam.centreY ?? screen.height / 2;
  const S = new Float64Array(n * 9);
  const bend = cam.bend;
  for (let i = 0; i < n * 3; i++) {
    const x = pos[i * 3] - eye[0],
      z = pos[i * 3 + 2] - eye[2];
    let y = pos[i * 3 + 1] - eye[1];
    if (bend) {
      const q0 = Math.max(0, bend.z - pos[i * 3 + 2]);
      y -= bend.k * q0 * q0;
    }
    const e = -(x * back[0] + y * back[1] + z * back[2]);
    S[i * 3] = (centre + ((x * right[0] + y * right[1] + z * right[2]) * f) / e) * px;
    S[i * 3 + 1] = (midY - ((x * up[0] + y * up[1] + z * up[2]) * f) / e) * px;
    S[i * 3 + 2] = e;
  }
  for (let t = 0; t < n; t++) {
    const o = t * 9;
    const az = S[o + 2],
      bz = S[o + 5],
      cz = S[o + 8];
    if (az < 0.05 || bz < 0.05 || cz < 0.05) continue;
    const ax = S[o],
      ay = S[o + 1],
      bx = S[o + 3],
      by = S[o + 4],
      cx = S[o + 6],
      cy = S[o + 7];
    const ar = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (ar >= -1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))),
      x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))),
      y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))),
      y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    if (x0 > x1 || y0 > y1) continue;
    const ia = 1 / az,
      ib = 1 / bz,
      ic = 1 / cz,
      k = 1 / ar;
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5;
        const w0 = ((bx - qx) * (cy - py) - (by - py) * (cx - qx)) * k;
        if (w0 < 0) continue;
        const w1 = ((cx - qx) * (ay - py) - (cy - py) * (ax - qx)) * k;
        if (w1 < 0) continue;
        const w2 = 1 - w0 - w1;
        if (w2 < 0) continue;
        const iw = w0 * ia + w1 * ib + w2 * ic,
          z = 1 / iw,
          a = y * W + x;
        if (z >= depth[a]) continue;
        fragments++;
        depth[a] = z;
        id[a] = t;
        B0[a] = (w0 * ia) / iw;
        B1[a] = (w1 * ib) / iw;
      }
    }
  }
  // Shadow map of the key light
  const Ld = norm(mood.key.dir),
    lr = norm(cross([0, 1, 0.001], Ld)),
    lu = cross(Ld, lr);
  const bx = box;
  let mn = [1e9, 1e9],
    mx = [-1e9, -1e9];
  for (const X of [bx[0], bx[3]])
    for (const Y of [bx[1], bx[4]])
      for (const Z of [bx[2], bx[5]]) {
        const a = dot([X, Y, Z], lr),
          b = dot([X, Y, Z], lu);
        mn = [Math.min(mn[0], a), Math.min(mn[1], b)];
        mx = [Math.max(mx[0], a), Math.max(mx[1], b)];
      }
  const N = mapSize,
    ls = Math.max(mx[0] - mn[0], mx[1] - mn[1]),
    sm = new Float32Array(N * N).fill(-1e9);
  // Height map from above
  const HN = 256,
    hb = hbox ?? [bx[0], bx[2], bx[3], bx[5]],
    hs = Math.max(hb[2] - hb[0], hb[3] - hb[1]);
  let hm = new Float32Array(HN * HN).fill(mood.floor ?? 0);
  const raster = (A, B, C, size, buf) => {
    const ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(ar) < 1e-9) return;
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))),
      x1 = Math.min(size - 1, Math.ceil(Math.max(A[0], B[0], C[0]))),
      y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))),
      y1 = Math.min(size - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const X = x + 0.5,
          Y = y + 0.5;
        const w0 = ((B[0] - X) * (C[1] - Y) - (B[1] - Y) * (C[0] - X)) / ar;
        if (w0 < 0) continue;
        const w1 = ((C[0] - X) * (A[1] - Y) - (C[1] - Y) * (A[0] - X)) / ar;
        if (w1 < 0 || w0 + w1 > 1) continue;
        const z = w0 * A[2] + w1 * B[2] + (1 - w0 - w1) * C[2];
        const i = y * size + x;
        if (z > buf[i]) buf[i] = z;
      }
  };
  for (let t = 0; t < n; t++) {
    if (!ext[t * 3 + 2]) continue;
    const V = [0, 1, 2].map((v) => [pos[t * 9 + v * 3], pos[t * 9 + v * 3 + 1], pos[t * 9 + v * 3 + 2]]);
    const P = V.map((p) => [((dot(p, lr) - mn[0]) / ls) * N, ((dot(p, lu) - mn[1]) / ls) * N, dot(p, Ld)]);
    raster(P[0], P[1], P[2], N, sm);
    const Q = V.map((p) => [((p[0] - hb[0]) / hs) * HN, ((p[2] - hb[1]) / hs) * HN, Math.min(p[1], (mood.floor ?? 0) + 2.5)]);
    raster(Q[0], Q[1], Q[2], HN, hm);
  }
  const mips = [hm];
  for (let s = HN; s > 4; s /= 2) {
    const a = mips[mips.length - 1],
      b = new Float32Array((s / 2) ** 2);
    for (let y = 0; y < s / 2; y++)
      for (let x = 0; x < s / 2; x++)
        b[(y * s) / 2 + x] = (a[2 * y * s + 2 * x] + a[2 * y * s + 2 * x + 1] + a[(2 * y + 1) * s + 2 * x] + a[(2 * y + 1) * s + 2 * x + 1]) / 4;
    mips.push(b);
  }
  const mipAt = (l, u, v) => {
    const s = HN >> l,
      m = mips[l];
    let x = Math.min(s - 1.001, Math.max(0, u * s - 0.5)),
      y = Math.min(s - 1.001, Math.max(0, v * s - 0.5));
    const x0 = x | 0,
      y0 = y | 0;
    x -= x0;
    y -= y0;
    return (m[y0 * s + x0] * (1 - x) + m[y0 * s + x0 + 1] * x) * (1 - y) + (m[(y0 + 1) * s + x0] * (1 - x) + m[(y0 + 1) * s + x0 + 1] * x) * y;
  };
  const heightAt = (x, z, lod) => {
    const u = (x - hb[0]) / hs,
      v = (z - hb[1]) / hs;
    const l = Math.max(0, Math.min(mips.length - 2, lod)),
      a = l | 0;
    return mipAt(a, u, v) * (1 - (l - a)) + mipAt(a + 1, u, v) * (l - a);
  };
  const texel = ls / N,
    soft = (mood.key.soft ?? 0.05) / texel; // radius of the edge, metres to texels
  const TAPS = q.taps ?? [
    [-0.94, -0.4],
    [0.35, -0.93],
    [0.9, 0.38],
    [-0.34, 0.93],
    [0, 0],
    [-0.45, 0.28],
    [0.42, -0.26],
    [0.2, 0.5],
  ];
  const cmp = (x, y, z) => {
    // hardware 2 x 2 comparison
    const fx = x - 0.5,
      fy = y - 0.5,
      x0 = Math.floor(fx),
      y0 = Math.floor(fy);
    if (x0 < 0 || y0 < 0 || x0 >= N - 1 || y0 >= N - 1) return 1;
    const a = fx - x0,
      b = fy - y0;
    const T = (i, j) => (sm[(y0 + j) * N + x0 + i] <= z ? 1 : 0);
    return (T(0, 0) * (1 - a) + T(1, 0) * a) * (1 - b) + (T(0, 1) * (1 - a) + T(1, 1) * a) * b;
  };
  const K = mood.key.color,
    SK = mood.sky,
    BO = mood.bounce,
    RM = mood.rim,
    WI = mood.window,
    FG = mood.fog,
    FL = mood.floor ?? 0;
  const Rd = RM && norm(RM.dir),
    Wd = WI && norm(WI.dir);
  const pool = mood.key.pool;
  const flashes = mood.flashes ?? [];
  const rgb = new Float32Array(W * H * 3);
  let shaded = 0;
  const lods = [],
    tint = [0, 0, 0];
  const out = [0, 0, 0];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const a = y * W + x,
        t = id[a];
      const V0 = cam.ray((x + 0.5) / px, (y + 0.5) / px);
      let r, g, b;
      if (t < 0) {
        mood.background((x + 0.5) / px, (y + 0.5) / px, V0, out);
        [r, g, b] = out;
      } else {
        shaded++;
        const o = t * 9,
          w0 = B0[a],
          w1 = B1[a],
          w2 = 1 - w0 - w1;
        const I = (A, i) => w0 * A[o + i] + w1 * A[o + 3 + i] + w2 * A[o + 6 + i];
        const X = I(pos, 0),
          Y = I(pos, 1),
          Z = I(pos, 2);
        let nx = I(nrm, 0),
          ny = I(nrm, 1),
          nz = I(nrm, 2);
        let l = Math.hypot(nx, ny, nz);
        nx /= l;
        ny /= l;
        nz /= l;
        const m = mat[t],
          j = t * 3;
        let cr = col[j],
          cg = col[j + 1],
          cb = col[j + 2];
        const seed = ext[j],
          emit = ext[j + 1];
        const sheet = world.pic[t];
        if (sheet) {
          const U = world.uv,
            k = t * 6;
          const u = w0 * U[k] + w1 * U[k + 2] + w2 * U[k + 4],
            v = w0 * U[k + 1] + w1 * U[k + 3] + w2 * U[k + 5];
          let ld = lods[t];
          if (ld === undefined) {
            const A = Math.abs((S[o + 3] - S[o]) * (S[o + 7] - S[o + 1]) - (S[o + 6] - S[o]) * (S[o + 4] - S[o + 1])),
              B = Math.abs((U[k + 2] - U[k]) * (U[k + 5] - U[k + 1]) - (U[k + 4] - U[k]) * (U[k + 3] - U[k + 1])) * sheet.W * sheet.H;
            ld = lods[t] = 0.5 * Math.log2(Math.max(1, B / Math.max(1e-6, A))) - 0.35;
          }
          readPic(sheet, u, v, ld, tint);
          cr = tint[0];
          cg = tint[1];
          cb = tint[2];
        }
        let gloss = m.gloss ?? 0;
        const kind = KIND[m.grain ?? 'none'];
        if (kind) {
          const lx = I(loc, 0),
            ly = I(loc, 1),
            lz = I(loc, 2);
          const ax = Math.abs(ln[j]),
            ay = Math.abs(ln[j + 1]),
            az = Math.abs(ln[j + 2]);
          let u, v;
          if (ay >= ax && ay >= az) {
            u = lx;
            v = lz;
          } else if (az >= ax) {
            u = lx;
            v = ly;
          } else {
            u = lz;
            v = ly;
          }
          const s = m.scale,
            h = seed * 0.6180339;
          let tone = 0;
          if (kind === 1) {
            const wv = tx(2, u * 0.11 * s + h, v * 0.35 * s + h * 1.7);
            const g1 = tx(0, u * 0.1 * s + h * 3.1, v * 1.15 * s + wv * 0.35 + h),
              g2 = tx(1, u * 0.45 * s + h, v * 7.5 * s);
            tone = (g1 - 0.5) * 1.35 + (g2 - 0.5) * 0.42;
            gloss *= 0.85 + 0.3 * g1;
          } else if (kind === 2) {
            const g1 = tx(0, ly * 0.16 * s + h, (lx * 0.9 + lz * 0.55) * 1.3 * s + h * 2.3),
              g2 = tx(1, ly * 0.6 * s + h, (lx + lz * 0.7) * 7 * s);
            tone = (g1 - 0.5) * 1.3 + (g2 - 0.5) * 0.35;
          } else if (kind === 3) {
            tone =
              (tx(1, X * 2.1 * s, Z * 2.1 * s) - 0.5) * 0.9 + (tx(1, X * 5.3 * s + 0.3, Z * 5.3 * s) - 0.5) * 0.7 + (tx(2, X * 0.12, Z * 0.12) - 0.5) * 0.7;
          } else if (kind === 4) {
            tone = (tx(0, u * 0.9 * s + h, v * 0.9 * s + h * 2) - 0.5) * 1.4 + (tx(1, u * 2.4 * s + h, v * 2.4 * s) - 0.5) * 0.6;
          } else if (kind === 5) {
            tone = (tx(0, u * 0.5 * s + h, v * 0.5 * s + h * 2) - 0.5) * 1.1 + (tx(1, u * 1.9 * s + h, v * 1.9 * s) - 0.5) * 0.7;
          } else if (kind === 6) {
            tone = tx(1, u * 3 * s + h, v * 3 * s) - 0.5;
          } else if (kind === 9) {
            tone = (tx(1, u * 1.1 + h, v * 6.5) - 0.5) * 1.1 + (tx(0, u * 0.9 + h, v * 4) - 0.5) * 0.8;
          } else if (kind === 7) {
            tone =
              (tx(2, X * 0.045 * s + 0.1, Z * 0.06 * s) - 0.5) * 1.5 +
              (tx(0, X * 0.35 * s, Z * 0.5 * s) - 0.5) * 0.7 +
              (tx(1, X * 2.6 * s, Z * 1.6 * s) - 0.5) * 0.45;
          } else if (kind === 8) {
            const p1 = tx(0, X * 0.16 + 0.2, Z * 1.1),
              p2 = tx(0, X * 0.3 + 0.6, Z * 1.9 + 0.3);
            tone = (p1 - 0.5) * 1.2;
            nx += (p2 - 0.5) * 0.16;
            nz += (p1 - 0.5) * 0.34;
            l = Math.hypot(nx, ny, nz);
            nx /= l;
            ny /= l;
            nz /= l;
          }
          const A = m.amount;
          const d = 1 + A * tone * 2; // darker tones go warmer: exponent per channel
          const e = Math.max(0.05, d);
          if (kind <= 2) {
            cr *= e ** 0.85;
            cg *= e ** 1.1;
            cb *= e ** 1.35;
          } else if (kind === 7 || kind === 4) {
            cr *= e ** 1.35;
            cg *= e ** 0.95;
            cb *= e ** 0.8;
          } else {
            cr *= e;
            cg *= e;
            cb *= e;
          }
        }
        let vx = eye[0] - X,
          vy = eye[1] - Y,
          vz = eye[2] - Z;
        const dist = Math.hypot(vx, vy, vz);
        vx /= dist;
        vy /= dist;
        vz /= dist;
        const ndv = Math.max(0, nx * vx + ny * vy + nz * vz);
        const ndl = nx * Ld[0] + ny * Ld[1] + nz * Ld[2];
        // shadow of the key light, moved along the normal
        let sh = 0;
        if (ndl > -0.05) {
          const off = texel * 1.5;
          const gz = Math.max(0.35, ndl),
            gx = (-(nx * lr[0] + ny * lr[1] + nz * lr[2]) / gz) * texel,
            gy = (-(nx * lu[0] + ny * lu[1] + nz * lu[2]) / gz) * texel; // slope of the receiver, metres of depth per texel
          const qx = X + nx * off,
            qy = Y + ny * off,
            qz = Z + nz * off;
          const sx = ((qx * lr[0] + qy * lr[1] + qz * lr[2] - mn[0]) / ls) * N,
            sy = ((qx * lu[0] + qy * lu[1] + qz * lu[2] - mn[1]) / ls) * N,
            sz = qx * Ld[0] + qy * Ld[1] + qz * Ld[2] + texel * 0.6;
          for (const p of TAPS) sh += cmp(sx + p[0] * soft, sy + p[1] * soft, sz + p[0] * soft * gx + p[1] * soft * gy);
          sh /= TAPS.length;
        }
        // sky occlusion from the blurred height map
        const rad = mood.ao?.radius ?? 0.5,
          tex0 = hs / HN;
        const lodN = Math.log2(Math.max(1, (rad * 0.5) / tex0)),
          lodF = Math.log2(Math.max(1, (rad * 1.4) / tex0));
        const h1 = heightAt(X + nx * rad * 0.45, Z + nz * rad * 0.45, lodN),
          h2 = heightAt(X + nx * rad * 0.9, Z + nz * rad * 0.9, lodF);
        const oc = Math.min(1, Math.max(0, (h1 - Y) / (rad * 0.9))) * 0.62 + Math.min(1, Math.max(0, (h2 - Y) / (rad * 1.2))) * 0.5;
        let ao = 1 - (mood.ao?.strength ?? 0.8) * Math.min(1, oc);
        if (ny < 0) ao *= 1 + ny * 0.5;
        let kp = 1;
        if (pool) {
          const d = Math.hypot(X - pool.x, Z - pool.z);
          const s = Math.min(1, Math.max(0, (d - pool.r0) / (pool.r1 - pool.r0)));
          kp = 1 - (1 - pool.edge) * s * s * (3 - 2 * s);
        }
        const leaf = m.leaf ?? 0;
        const dif = Math.max(0, ndl * (1 - leaf * 0.35) + leaf * 0.35) * (sh * 0.92 + 0.08 * leaf * sh);
        const through = leaf * Math.max(0, -(vx * Ld[0] + vy * Ld[1] + vz * Ld[2]) * 0.75 + 0.35) * (0.35 + 0.65 * sh) * 0.5;
        const hemi = ny * 0.5 + 0.5;
        const metal = m.metal ?? 0,
          dk = 1 - metal;
        const kd = [K[0] * kp, K[1] * kp, K[2] * kp];
        const amb = [0, 1, 2].map((i) => (BO[i] + (SK[i] - BO[i]) * hemi) * ao);
        const F4 = mood.shine ?? 0;
        let R = (cr + F4) * dk * (kd[0] * dif + amb[0]),
          G = (cg + F4) * dk * (kd[1] * dif + amb[1]),
          Bb = (cb + F4) * dk * (kd[2] * dif + amb[2]);
        if (leaf) {
          R += cr * 1.25 * through * kd[0];
          G += cg * 1.1 * through * kd[1];
          Bb += cb * 0.45 * through * kd[2];
        }
        if (RM) {
          const nr = Math.max(0, nx * Rd[0] + ny * Rd[1] + nz * Rd[2]);
          const e = nr * (0.25 + 0.75 * (1 - ndv) ** 2) * ao;
          R += (cr * 0.7 + 0.12) * RM.color[0] * e;
          G += (cg * 0.7 + 0.12) * RM.color[1] * e;
          Bb += (cb * 0.7 + 0.12) * RM.color[2] * e;
        }
        if (m.sheen) {
          const e = m.sheen * (1 - ndv) ** 3 * ao;
          R += (cr + 0.06) * e * (SK[0] + kd[0] * sh * 0.5);
          G += (cg + 0.06) * e * (SK[1] + kd[1] * sh * 0.5);
          Bb += (cb + 0.06) * e * (SK[2] + kd[2] * sh * 0.5);
        }
        if (gloss > 0) {
          const hx = Ld[0] + vx,
            hy = Ld[1] + vy,
            hz = Ld[2] + vz,
            hl = Math.hypot(hx, hy, hz);
          const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
          const fr = (1 - ndv) ** 5;
          const spec = ndl > 0 ? ndh ** m.power * (m.power + 8) * 0.04 * sh * gloss : 0;
          const F0 = [0, 1, 2].map((i) => 0.045 + ([cr, cg, cb][i] - 0.045) * metal);
          const rx = 2 * ndv * nx - vx,
            ry = 2 * ndv * ny - vy,
            rz = 2 * ndv * nz - vz;
          const sk = Math.min(1, Math.max(0, ry * 0.8 + 0.35));
          let win = 0;
          if (WI) {
            const d = rx * Wd[0] + ry * Wd[1] + rz * Wd[2];
            const s = Math.min(1, Math.max(0, (d - WI.cos0) / (WI.cos1 - WI.cos0)));
            win = s * s * (3 - 2 * s);
          }
          const env = [0, 1, 2].map((i) => (BO[i] * 0.8 + (SK[i] * 1.3 - BO[i] * 0.8) * sk + (WI ? WI.color[i] * win : 0)) * (0.35 + 0.65 * ao));
          const F = F0.map((q0) => q0 + (Math.max(gloss, q0) - q0) * fr * 0.9);
          const e2 = 0.35 + 0.65 * gloss;
          R += F0[0] * kd[0] * spec + F[0] * env[0] * e2 * (metal ? 1.35 : 1);
          G += F0[1] * kd[1] * spec + F[1] * env[1] * e2 * (metal ? 1.35 : 1);
          Bb += F0[2] * kd[2] * spec + F[2] * env[2] * e2 * (metal ? 1.35 : 1);
        }
        for (const q0 of flashes) {
          const dx = q0.at[0] - X,
            dy = q0.at[1] - Y,
            dz = q0.at[2] - Z,
            d2 = dx * dx + dy * dy + dz * dz,
            d = Math.sqrt(d2);
          const e = Math.max(0, ((nx * dx + ny * dy + nz * dz) / d) * 0.7 + 0.3) / (1 + d2 / (q0.r * q0.r));
          R += cr * q0.color[0] * e;
          G += cg * q0.color[1] * e;
          Bb += cb * q0.color[2] * e;
        }
        if (emit) {
          R += col[j] * emit;
          G += col[j + 1] * emit;
          Bb += col[j + 2] * emit;
        }
        if (FG) {
          let fz = 1 - Math.exp(-(Math.max(0, dist - FG.near) * FG.density));
          fz *= Math.exp(-Math.max(0, Y - FL) * (FG.fall ?? 0));
          fz = Math.min(FG.max ?? 1, fz);
          const s = Math.max(0, -(vx * Ld[0] + vy * Ld[1] + vz * Ld[2])) ** 6;
          for (const _ of [0]) {
            const fc = [0, 1, 2].map((i) => FG.color[i] + (FG.sun ? FG.sun[i] * s : 0));
            R += (fc[0] - R) * fz;
            G += (fc[1] - G) * fz;
            Bb += (fc[2] - Bb) * fz;
          }
        }
        r = R;
        g = G;
        b = Bb;
      }
      rgb[a * 3] = r;
      rgb[a * 3 + 1] = g;
      rgb[a * 3 + 2] = b;
    }
  // Sprites: additive or blended soft discs, hidden by nearer things
  for (const s of world.sprites) {
    let sx,
      sy,
      rr,
      z = 0;
    if (s.at) {
      const p = cam.project(s.at);
      sx = p[0];
      sy = p[1];
      z = p[2];
      rr = (s.r * f) / z;
    } else {
      sx = s.x;
      sy = s.y;
      rr = s.r;
    }
    const x0 = Math.max(0, Math.floor((sx - rr) * px)),
      x1 = Math.min(W - 1, Math.ceil((sx + rr) * px)),
      y0 = Math.max(0, Math.floor((sy - rr * (s.ratio ?? 1)) * px)),
      y1 = Math.min(H - 1, Math.ceil((sy + rr * (s.ratio ?? 1)) * px));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const a = y * W + x;
        if (s.at ? depth[a] < z - (s.bias ?? 0) : s.behind && id[a] >= 0) continue;
        const d = Math.hypot((x + 0.5) / px - sx, ((y + 0.5) / px - sy) / (s.ratio ?? 1)) / rr;
        if (d >= 1) continue;
        const e = (s.hard ? Math.min(1, (1 - d) / (1 - s.hard)) * (0.75 + 0.25 * d) : (1 - d) ** (s.pow ?? 2)) * (s.a ?? 1);
        const i = a * 3;
        if (s.add !== false) {
          rgb[i] += s.c[0] * e;
          rgb[i + 1] += s.c[1] * e;
          rgb[i + 2] += s.c[2] * e;
        } else {
          rgb[i] += (s.c[0] - rgb[i]) * e;
          rgb[i + 1] += (s.c[1] - rgb[i + 1]) * e;
          rgb[i + 2] += (s.c[2] - rgb[i + 2]) * e;
        }
      }
  }
  // Exposure, tone curve of Khronos PBR Neutral, saturation, vignette, sRGB
  const E = mood.exposure ?? 1,
    sat = mood.saturation ?? 1.1,
    vg = mood.vignette ?? 0.25;
  const img = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      let r = rgb[i] * E,
        g = rgb[i + 1] * E,
        b = rgb[i + 2] * E;
      const vx = (x / W - 0.5) * 2,
        vy = (y / H - 0.5) * 2,
        vv = 1 - vg * Math.min(1, Math.max(0, (vx * vx * 0.6 + vy * vy * 0.75 - 0.25) / 1.1));
      r *= vv;
      g *= vv;
      b *= vv;
      const Lm = r * 0.2126 + g * 0.7152 + b * 0.0722;
      r = Math.max(0, Lm + (r - Lm) * sat);
      g = Math.max(0, Lm + (g - Lm) * sat);
      b = Math.max(0, Lm + (b - Lm) * sat);
      const mn2 = Math.min(r, g, b),
        of = mn2 < 0.08 ? mn2 - 6.25 * mn2 * mn2 : 0.04;
      r -= of;
      g -= of;
      b -= of;
      const pk = Math.max(r, g, b);
      if (pk > 0.76) {
        const d = 0.24,
          np = 1 - (d * d) / (pk + d - 0.76),
          k = np / pk;
        r *= k;
        g *= k;
        b *= k;
        const gg = 1 - 1 / (0.15 * (pk - np) + 1);
        r += (np - r) * gg;
        g += (np - g) * gg;
        b += (np - b) * gg;
      }
      img[i] = srgb(Math.min(1, Math.max(0, r)));
      img[i + 1] = srgb(Math.min(1, Math.max(0, g)));
      img[i + 2] = srgb(Math.min(1, Math.max(0, b)));
    }
  return {
    W,
    H,
    rgb: img,
    k: px,
    stats: {
      triangles: n,
      shapes: world.shapes,
      overdraw: +(fragments / Math.max(1, shaded)).toFixed(2),
      covered: +(shaded / (W * H)).toFixed(2),
      fov: +cam.fov.toFixed(1),
      ms: Date.now() - t0,
    },
  };
}
/** Half size, for a smooth edge like 4 samples per pixel. */
export function shrink(img, s = 2) {
  const W = (img.W / s) | 0,
    H = (img.H / s) | 0,
    o = new Float32Array(W * H * 3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) v += img.rgb[((y * s + j) * img.W + x * s + i) * 3 + c];
        o[(y * W + x) * 3 + c] = v / (s * s);
      }
  return { ...img, W, H, rgb: o, k: img.k / s };
}
export function png(img, file) {
  const { W, H, rgb } = img;
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let y = 0; y < H; y++) {
    raw[y * (W * 3 + 1)] = 0;
    for (let i = 0; i < W * 3; i++) raw[y * (W * 3 + 1) + 1 + i] = Math.max(0, Math.min(255, Math.round(rgb[y * W * 3 + i] * 255)));
  }
  const crcT = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
  });
  const crc = (b) => {
    let c = -1;
    for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
  const chunk = (t, d) => {
    const o = Buffer.alloc(12 + d.length);
    o.writeUInt32BE(d.length, 0);
    o.write(t, 4, 'latin1');
    d.copy(o, 8);
    o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length);
    return o;
  };
  const ih = Buffer.alloc(13);
  ih.writeUInt32BE(W, 0);
  ih.writeUInt32BE(H, 4);
  ih[8] = 8;
  ih[9] = 2;
  writeFileSync(
    file,
    Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]),
  );
}
export function beside(images, gap = 12) {
  const H = Math.max(...images.map((i) => i.H)),
    W = images.reduce((s, i) => s + i.W + gap, -gap);
  const rgb = new Float32Array(W * H * 3).fill(0.5);
  let x0 = 0;
  for (const im of images) {
    for (let y = 0; y < im.H; y++) rgb.set(im.rgb.subarray(y * im.W * 3, (y + 1) * im.W * 3), (y * W + x0) * 3);
    x0 += im.W + gap;
  }
  return { W, H, rgb };
}
