/** Shapes shared by the tables: tubes, walls, ramps, flippers, slings, lights, ball, frame, lower third. Units of the physics. */
import { World, M, hex, mix3, mul3, norm, rng } from './render.mjs';
import { curve, LOWER, mirror, AXIS, PIVOT } from '../physics.mjs';
M.sail = { gloss: 0, power: 10, leaf: 0.95, sheen: 0.1, grain: 'fine', amount: 0.14, scale: 0.6 };
M.rope = { gloss: 0.05, power: 20, sheen: 0.3, grain: 'fine', amount: 0.4, scale: 4 };
M.lacquer = { gloss: 0.34, power: 120 };
M.rubber = { gloss: 0.16, power: 26 };
M.glass = { gloss: 1, power: 300 };
M.rock = { gloss: 0.04, power: 16, grain: 'stone', amount: 0.46, scale: 1.1 };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export { cross, sub, add };
/** Tube along points; r: number or function of 0..1. */
export function tube(w, pts, r, sides = 8, { closed = false, caps = true } = {}) {
  const n = pts.length;
  const R = typeof r === 'function' ? r : () => r;
  let up = [0, 1, 0];
  const rings = [];
  for (let i = 0; i < n; i++) {
    const a = pts[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
      b = pts[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = norm(sub(b, a));
    if (Math.abs(t[1]) > 0.97 && i === 0) up = [1, 0, 0];
    let s = norm(cross(t, up));
    up = norm(cross(s, t));
    const q = R(i / (n - 1));
    rings.push(
      Array.from({ length: sides }, (_, k) => {
        const g = (k * 2 * Math.PI) / sides,
          c = Math.cos(g),
          d = Math.sin(g);
        const nn = [s[0] * c + up[0] * d, s[1] * c + up[1] * d, s[2] * c + up[2] * d];
        return [add(pts[i], nn, q), nn];
      }),
    );
  }
  for (let i = 0; i < n - (closed ? 0 : 1); i++) {
    const A = rings[i],
      B = rings[(i + 1) % n];
    for (let k = 0; k < sides; k++) {
      const j = (k + 1) % sides;
      w.quad(A[k][0], B[k][0], B[j][0], A[j][0], A[k][1], B[k][1], B[j][1], A[j][1]);
    }
  }
  if (!closed && caps)
    for (const [ring, p, s] of [
      [rings[0], pts[0], -1],
      [rings[n - 1], pts[n - 1], 1],
    ]) {
      const t = norm(s < 0 ? sub(pts[0], pts[1]) : sub(pts[n - 1], pts[n - 2]));
      for (let k = 0; k < sides; k++) {
        const j = (k + 1) % sides;
        if (s > 0) w.tri(p, ring[k][0], ring[j][0], t, t, t);
        else w.tri(p, ring[j][0], ring[k][0], t, t, t);
      }
    }
}
/** Local frame at p, z axis towards q. */
export const along = (w, p, q, draw) => {
  const d = sub(q, p),
    l = Math.hypot(...d);
  w.push();
  w.translate((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2);
  w.rotateY(Math.atan2(d[0], d[2]));
  w.rotateX(-Math.atan2(d[1], Math.hypot(d[0], d[2])));
  draw(l);
  w.pop();
};
export const rod = (w, p, q, r, sides = 7) => tube(w, [p, q], r, sides);
/** Wall along points on the table. */
export function wall(w, pts, h, t, mat, color, { y = 0, top = null, bevel = 0.05, seed = 1, round = true } = {}) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = [pts[i], pts[i + 1]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    w.push();
    w.translate((a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2);
    w.rotateY(Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2);
    w.use(mat, color, seed + i * 1.7);
    w.box(0, 0, 0, l, h, t, bevel);
    if (top) {
      w.use(top[0], top[1], seed);
      w.box(0, h / 2 + 0.012, 0, l, 0.03, t * 0.42, 0.008);
    }
    w.pop();
  }
  if (round)
    for (const p of pts) {
      w.use(mat, color, seed);
      w.cylinder(p[0], y + h / 2, p[1], t / 2, h, 12, Math.min(bevel, t / 3));
    }
}
export const arcPts = (c, r, a0, a1, n) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [c[0] + Math.cos(a) * r, c[1] - Math.sin(a) * r];
  });
/** Ring wall: between two radii, bevelled top. */
export function ring(w, c, r0, r1, a0, a1, h, mat, color, { y = 0, n = 36, bevel = 0.06, seed = 1 } = {}) {
  w.use(mat, color, seed);
  const P = arcPts(c, 1, a0, a1, n).map((p) => [p[0] - c[0], p[1] - c[1]]);
  const at = (i, r, yy) => [c[0] + P[i][0] * r, y + yy, c[1] + P[i][1] * r];
  for (let i = 0; i < n; i++) {
    const d0 = [P[i][0], 0, P[i][1]],
      d1 = [P[i + 1][0], 0, P[i + 1][1]],
      neg = (v) => v.map((q) => -q),
      up = [0, 1, 0];
    const m = (v, s) => norm([v[0] * s, 1, v[2] * s]);
    w.quad(at(i, r1, 0), at(i, r1, h - bevel), at(i + 1, r1, h - bevel), at(i + 1, r1, 0), d0, d0, d1, d1);
    w.quad(at(i + 1, r1, 0), at(i + 1, r1, h - bevel), at(i, r1, h - bevel), at(i, r1, 0), d1, d1, d0, d0);
    w.quad(at(i, r0, 0), at(i + 1, r0, 0), at(i + 1, r0, h - bevel), at(i, r0, h - bevel), neg(d0), neg(d1), neg(d1), neg(d0));
    w.quad(at(i, r0, h - bevel), at(i + 1, r0, h - bevel), at(i + 1, r0, 0), at(i, r0, 0), neg(d0), neg(d1), neg(d1), neg(d0));
    for (const flip of [0, 1]) {
      const Q = (a, b, cc, d, na, nb, nc, nd) => (flip ? w.quad(d, cc, b, a, nd, nc, nb, na) : w.quad(a, b, cc, d, na, nb, nc, nd));
      if (flip) continue;
      Q(at(i, r0 + bevel, h), at(i + 1, r0 + bevel, h), at(i + 1, r1 - bevel, h), at(i, r1 - bevel, h), up, up, up, up);
      Q(at(i, r1 - bevel, h), at(i + 1, r1 - bevel, h), at(i + 1, r1, h - bevel), at(i, r1, h - bevel), m(d0, 0.8), m(d1, 0.8), m(d1, 1.6), m(d0, 1.6));
      Q(at(i, r0, h - bevel), at(i + 1, r0, h - bevel), at(i + 1, r0 + bevel, h), at(i, r0 + bevel, h), m(d0, -1.6), m(d1, -1.6), m(d1, -0.8), m(d0, -0.8));
      w.quad(at(i, r1 - bevel, h), at(i + 1, r1 - bevel, h), at(i + 1, r0 + bevel, h), at(i, r0 + bevel, h), up, up, up, up);
    }
  }
}
/** Floor of the table, clipped by the arch, with a picture of 10 x 21.4. */
export function ground(w, sheet, mat, color, y = 0) {
  const pts = [...arcPts([0, 5], 5.05, 180, 0, 40), [5.05, 21.4], [-5.05, 21.4]];
  const uv = ([x, z]) => [(x + 5) / 10, z / 21.4];
  w.use(mat, color, 1);
  w.sheet = sheet;
  const c = [0, 10];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i],
      b = pts[(i + 1) % pts.length];
    const n = 6;
    for (let k = 0; k < n; k++) {
      const L = (p, t) => [c[0] + (p[0] - c[0]) * t, c[1] + (p[1] - c[1]) * t];
      const p0 = L(a, k / n),
        p1 = L(b, k / n),
        q0 = L(a, (k + 1) / n),
        q1 = L(b, (k + 1) / n);
      const V = (p) => [p[0], y, p[1]],
        up = [0, 1, 0];
      w.tri(V(q0), V(q1), V(p1), up, up, up, uv(q0), uv(q1), uv(p1));
      w.tri(V(q0), V(p1), V(p0), up, up, up, uv(q0), uv(p1), uv(p0));
      w.tri(V(q1), V(q0), V(p1), up, up, up, uv(q1), uv(q0), uv(p1));
      w.tri(V(p1), V(q0), V(p0), up, up, up, uv(p1), uv(q0), uv(p0));
    }
  }
  w.sheet = null;
}
/** Wooden frame around the table. */
export function frame(w, { wood = hex('4a2b1e'), brass = hex('d9a94f'), h = 0.85, t = 0.62, seed = 4, near = 21.5 } = {}) {
  const T = t;
  ring(w, [0, 5], 5, 5 + T, 0, 180, h, M.varnish, wood, { n: 48, seed });
  for (const s of [-1, 1]) {
    w.use(M.varnish, wood, seed + s);
    w.box(s * (5 + T / 2), h / 2, (5 + near + 0.5) / 2, T, h, near + 0.5 - 5, 0.07);
    w.use(M.brass, brass, 2);
    w.box(s * (5 + T / 2), h + 0.006, (5 + near + 0.2) / 2, 0.07, 0.03, near - 5.2, 0.008);
  }
  ring(w, [0, 5], 5 + T / 2 - 0.035, 5 + T / 2 + 0.035, 0, 180, 0.03, M.brass, brass, { y: h - 0.008, n: 48, bevel: 0.008 });
  w.use(M.varnish, wood, seed + 5);
  w.box(0, h / 2 - 0.02, near + 0.35, 10 + 2 * T, h + 0.02, 0.7, 0.08);
  for (const s of [-1, 1]) {
    w.use(M.brass, brass, 3);
    w.box(s * (5 + T / 2), h / 2 + 0.02, near + 0.36, T + 0.05, h + 0.03, 0.74, 0.09);
    w.use(M.varnish, wood, 8);
    w.box(s * (5 + T / 2), h + 0.03, near + 0.36, T * 0.55, 0.05, 0.4, 0.02);
    w.use(M.brass, brass, 5);
    w.lathe(
      s * (5 + T / 2),
      h + 0.05,
      near + 0.36,
      [
        [0.1, 0],
        [0.09, 0.05],
        [0, 0.07],
      ],
      14,
      0.2,
    );
  }
}
/** Rope or rubber around posts, as a flat loop. */
export function loop(w, posts, r, y, tubeR, mat, color, emit = 0) {
  const n = posts.length;
  const pts = [];
  let cx = 0,
    cz = 0;
  for (const p of posts) {
    cx += p[0] / n;
    cz += p[1] / n;
  }
  const order = posts
    .map((p) => ({ p, a: Math.atan2(p[1] - cz, p[0] - cx) }))
    .sort((a, b) => a.a - b.a)
    .map((q) => q.p);
  for (let i = 0; i < n; i++) {
    const p = order[i],
      a = order[(i + n - 1) % n],
      b = order[(i + 1) % n];
    const e0 = norm([p[0] - a[0], 0, p[1] - a[1]]),
      e1 = norm([b[0] - p[0], 0, b[1] - p[1]]);
    const n0 = Math.atan2(-e0[0], e0[2]),
      n1 = Math.atan2(-e1[0], e1[2]);
    let d = n1 - n0;
    while (d < 0) d += 2 * Math.PI;
    while (d > 2 * Math.PI) d -= 2 * Math.PI;
    for (let k = 0; k <= 5; k++) {
      const g = n0 + (d * k) / 5;
      pts.push([p[0] + Math.cos(g) * r, y, p[1] + Math.sin(g) * r]);
    }
  }
  w.use(mat, color, 3, emit);
  tube(w, pts, tubeR, 7, { closed: true });
}
export function post(w, x, z, h = 0.62, r = 0.13, wood = hex('6b3f28'), brass = hex('e0b060')) {
  w.use(M.varnish, wood, x * 3 + z);
  w.lathe(
    x,
    0,
    z,
    [
      [r * 1.35, 0],
      [r * 1.35, 0.05],
      [r, 0.12],
      [r * 0.86, h * 0.5],
      [r, h * 0.82],
      [r, h],
    ],
    14,
    0.4,
  );
  w.use(M.brass, brass, 1);
  w.lathe(
    x,
    h,
    z,
    [
      [r * 1.15, 0],
      [r * 1.15, 0.04],
      [r * 0.9, 0.1],
      [r * 0.45, 0.15],
      [0, 0.165],
    ],
    14,
    0.3,
  );
}
export function sling(w, side, { rope = hex('efe0bd'), top = hex('2f6b4f'), line = hex('f0c85a'), wood, brass, emit = 0, icon = null } = {}) {
  const P = LOWER.sling.map(side ? mirror : (p) => p);
  for (const p of P) post(w, p[0], p[1], 0.5, 0.11, wood, brass);
  for (const y of [0.2, 0.33]) loop(w, P, 0.15, y, 0.05, M.rope, rope, emit);
  const c = [0, 1].map((k) => (P[0][k] + P[1][k] + P[2][k]) / 3);
  const ins = P.map((p) => [c[0] + (p[0] - c[0]) * 1.02, c[1] + (p[1] - c[1]) * 1.02]);
  w.push();
  w.translate(0, 0.56, 0);
  w.rotateX(-Math.PI / 2);
  w.use(M.lacquer, top, 5);
  w.plate(
    ins.map(([x, z]) => [x, -z]),
    0.07,
    0.025,
  );
  w.use(M.brass, line, 2);
  w.pop();
  const q = ins.map((p) => [c[0] + (p[0] - c[0]) * 0.72, 0.6, c[1] + (p[1] - c[1]) * 0.72]);
  tube(
    w,
    [q[0], q[1], q[2]].flatMap((p, i, a) => [p, add(p, sub(a[(i + 1) % 3], p), 0.5)]),
    0.022,
    5,
    { closed: true },
  );
  if (icon) icon(w, c[0], 0.6, c[1]);
}
/** What closes both sides of the lower third: a ledge from the frame to the line that the ball follows, with a brass edge. */
export function shoulders(w, { mat = M.varnish, color = hex('6b3f28'), brass = hex('d8a54a'), h = 0.44, seed = 1 } = {}) {
  const line = LOWER.guide;
  const [ex, ez] = line.at(-1);
  const outline = [...line, [ex - 0.2, ez + 0.3], [ex - 0.2, 19.8], [-5, 19]];
  for (const m of [(p) => p, mirror]) {
    w.push();
    w.translate(0, h / 2, 0);
    w.rotateX(-Math.PI / 2);
    w.use(mat, color, seed);
    w.plate(
      outline.map(m).map(([x, z]) => [x, -z]),
      h,
      0.04,
    );
    w.pop();
    w.use(M.brass, brass, 2);
    tube(
      w,
      line.map(m).map(([x, z]) => [x, h - 0.02, z]),
      0.06,
      8,
    );
  }
}
/** Storm lantern on a shoulder. */
export function lantern(w, x, y, z, s = 1, light = hex('ffc766')) {
  w.push();
  w.translate(x, y, z);
  w.scale(s);
  w.use(M.brass, hex('dba94e'), 3);
  const lathe = (points, sides = 14, crease = 0.3) => w.lathe(0, 0, 0, points, sides, crease);
  lathe([
    [0.19, 0],
    [0.19, 0.05],
    [0.13, 0.09],
    [0.13, 0.12],
  ]);
  lathe([
    [0.15, 0.4],
    [0.16, 0.43],
    [0.06, 0.53],
    [0.055, 0.58],
    [0, 0.59],
  ]);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.6;
    w.cylinder(Math.cos(a) * 0.125, 0.26, Math.sin(a) * 0.125, 0.014, 0.3, 6, 0.004);
  }
  tube(
    w,
    Array.from({ length: 9 }, (_, i) => [0.13 * Math.cos((i * Math.PI) / 8), 0.5 + 0.2 * Math.sin((i * Math.PI) / 8), 0]),
    0.012,
    5,
  );
  w.use(M.glow, light, 0, 1.6);
  lathe(
    [
      [0.09, 0.12],
      [0.105, 0.24],
      [0.085, 0.38],
      [0, 0.4],
    ],
    12,
    -1,
  );
  w.pop();
  w.sprites.push({ at: [x, y + 0.26 * s, z], r: 1.5 * s, c: [1, 0.6, 0.22], a: 0.5, pow: 2, bias: 1.2 });
}
/** Flipper: rubber band with an enamel top. `a`: 0 at rest, 1 up. */
export function flipper(w, side, a, { len = 2.24, body = hex('c0392b'), band = hex('f3e6cc'), brass = hex('e0b060'), inlay = null } = {}) {
  const g = ((28 - 55 * a) * Math.PI) / 180;
  w.push();
  w.translate(AXIS + side * PIVOT.x, 0, PIVOT.z);
  w.rotateY(side < 0 ? -g : Math.PI + g);
  const out = (r0, r1, k = 9) => {
    const s = Math.asin((r0 - r1) / len),
      o = [];
    for (let i = 0; i <= k; i++) {
      const t = Math.PI / 2 - s + ((Math.PI + 2 * s) * i) / k;
      o.push([Math.cos(t) * r0, Math.sin(t) * r0]);
    }
    for (let i = 0; i <= k; i++) {
      const t = -Math.PI / 2 - s + ((Math.PI + 2 * s) * i) / k;
      o.push([len + Math.cos(t) * r1, Math.sin(t) * r1]);
    }
    return o;
  };
  const slab = (r0, r1, y, h, mat, c, b) => {
    w.push();
    w.translate(0, y, 0);
    w.rotateX(-Math.PI / 2);
    w.use(mat, c, 2);
    w.plate(out(r0, r1), h, b);
    w.pop();
  };
  slab(0.3, 0.18, 0.26, 0.3, M.rubber, band, 0.05);
  slab(0.24, 0.125, 0.27, 0.44, M.enamel, body, 0.05);
  slab(0.13, 0.05, 0.49, 0.05, M.enamel, inlay ?? band, 0.015);
  w.use(M.brass, brass, 1);
  w.lathe(
    0,
    0.48,
    0,
    [
      [0.2, 0],
      [0.2, 0.06],
      [0.15, 0.11],
      [0, 0.125],
    ],
    20,
    0.4,
  );
  w.pop();
}
/** Light in the floor: brass ring, coloured glass. `on` from 0 to 1. */
export function lampDisc(w, x, z, r, color, on, { shape = null, turn = 0, brass = hex('c9973f'), y = 0 } = {}) {
  w.push();
  w.translate(x, y, z);
  w.rotateY(turn);
  const c = typeof color === 'string' ? hex(color) : color;
  const pts = shape ?? Array.from({ length: 20 }, (_, i) => [Math.cos((i * Math.PI) / 10), Math.sin((i * Math.PI) / 10)]);
  w.push();
  w.translate(0, 0.004, 0);
  w.rotateX(-Math.PI / 2);
  w.use(M.brass, brass, 1);
  w.plate(
    pts.map(([a, b]) => [a * r * 1.17, b * r * 1.17]),
    0.02,
    0.006,
  );
  w.use(M.glass, mix3(mul3(c, 0.1), hex('2a1710'), 0.5), 2);
  w.translate(0, 0, 0.01);
  w.plate(
    pts.map(([a, b]) => [a * r * 1.06, b * r * 1.06]),
    0.02,
    0.006,
  );
  w.use(on > 0.02 ? M.glow : M.glass, mix3(mul3(c, 0.3), mul3(c, 0.62), on), 2, on * 0.62);
  w.translate(0, 0, 0.012);
  w.plate(
    pts.map(([a, b]) => [a * r * 0.84, b * r * 0.84]),
    0.02,
    0.006,
  );
  w.pop();
  if (on > 0.02) {
    const M4 = w.m;
    w.sprites.push(
      { at: [M4[3], M4[7] + 0.06, M4[11]], r: r * 2.5, c: mul3(c, 0.72), a: on * 0.62, pow: 1.1, add: false, bias: r * 2 },
      { at: [M4[3], M4[7] + 0.06, M4[11]], r: r * 0.6, c: mix3(c, [1, 1, 1], 0.35).map((q) => q * 0.8), a: on * 0.9, pow: 1.2, bias: r },
    );
  }
  w.pop();
}
export const ARROW = [
  [0, 1.15],
  [0.95, 0.05],
  [0.42, 0.05],
  [0.42, -0.95],
  [-0.42, -0.95],
  [-0.42, 0.05],
  [-0.95, 0.05],
];
export function ball(w, x, y, z, { r = 0.36, trail = null, trailColor = [1.15, 0.36, 0.06], color = hex('c4cad4'), glow = 0 } = {}) {
  w.use(M.steel, color, 3, glow);
  w.sphere(x, y + r, z, r, 28, 18);
  if (glow) w.sprites.push({ at: [x, y + r, z], r: r * 2.6, c: [0.55, 0.85, 0.95], a: glow, pow: 1.8 });
  if (trail)
    trail.forEach((p, i) =>
      w.sprites.push({
        at: [p[0], (p[1] ?? 0) + r, p[2]],
        r: r * (1.25 - i * 0.06),
        c: trailColor,
        a: 0.9 * (1 - i / trail.length) ** 1.2,
        pow: 0.9,
        add: false,
      }),
    );
}
/** Ramp of planks with rope rails: from the mouth, `h` thick. */
export function plankRamp(w, path, wide, { wood = hex('9a6236'), rope = hex('e6d3a4'), brass, seed = 1, rail = 0.42, step = 0.3, from = 0, mouth = 0 } = {}) {
  const pts = curve(path, step),
    r = rng(seed);
  const S = [];
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i) s += Math.hypot(...sub(pts[i], pts[i - 1]));
    S.push(s);
  }
  for (let i = 0; i + 1 < pts.length; i++)
    along(w, pts[i], pts[i + 1], (l) => {
      const k = Math.max(0, 1 - S[i] / 1.2);
      w.use(M.wood, mul3(wood, 0.82 + r() * 0.32), r() * 40);
      w.box(0, -0.045, 0, wide + mouth * k * k, 0.08, l * 0.93, 0.018);
    });
  for (const sd of [-1, 1]) {
    const side = pts.map((p, i) => {
      const q = pts[Math.min(pts.length - 1, i + 1)],
        o = pts[Math.max(0, i - 1)];
      const d = norm([q[0] - o[0], 0, q[2] - o[2]]);
      const k = Math.max(0, 1 - S[i] / 1.2),
        W = (wide + mouth * k * k) / 2 - 0.03;
      return [p[0] + d[2] * W * sd, p[1], p[2] - d[0] * W * sd];
    });
    w.use(M.varnish, mul3(wood, 0.6), 7);
    tube(
      w,
      side.map((p) => [p[0], p[1] + 0.02, p[2]]),
      0.06,
      6,
    );
    const posts = side.filter((_, i) => i % 4 === 0);
    for (const p of posts) {
      w.use(M.varnish, mul3(wood, 0.62), p[2]);
      w.cylinder(p[0], p[1] + rail / 2, p[2], 0.05, rail, 8, 0.015);
    }
    w.use(M.rope, rope, 2);
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i],
        b = posts[i + 1];
      tube(
        w,
        Array.from({ length: 6 }, (_, k) => {
          const t = k / 5;
          return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + rail - 0.02 - 0.12 * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
        }),
        0.028,
        5,
      );
    }
  }
}
/** Two wires with ties and legs. */
export function wireRail(w, path, { gauge = 0.3, r = 0.036, color = hex('d8a54a'), mat = M.brass, legs = [], ties = 5 } = {}) {
  const pts = curve(path, 0.24);
  const L = [],
    Rr = [],
    low = [];
  pts.forEach((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)],
      o = pts[Math.max(0, i - 1)];
    const d = norm([q[0] - o[0], 0, q[2] - o[2]]);
    L.push([p[0] + d[2] * gauge, p[1] + 0.12, p[2] - d[0] * gauge]);
    Rr.push([p[0] - d[2] * gauge, p[1] + 0.12, p[2] + d[0] * gauge]);
    low.push([p[0], p[1] - 0.06, p[2]]);
  });
  w.use(mat, color, 2);
  tube(w, L, r, 6);
  tube(w, Rr, r, 6);
  for (let i = 2; i < pts.length; i += ties)
    tube(
      w,
      [
        L[i],
        [(L[i][0] + low[i][0]) / 2, low[i][1] + 0.03, (L[i][2] + low[i][2]) / 2],
        low[i],
        [(Rr[i][0] + low[i][0]) / 2, low[i][1] + 0.03, (Rr[i][2] + low[i][2]) / 2],
        Rr[i],
      ],
      r * 0.8,
      5,
    );
  for (const k of legs) {
    const i = Math.round(k * (pts.length - 1)),
      p = low[i];
    w.cylinder(p[0], p[1] / 2, p[2], 0.045, p[1], 8, 0.01);
    w.cylinder(p[0], 0.03, p[2], 0.12, 0.06, 12, 0.02);
  }
}
/** Thin curved sheet with two faces: f(u, v) gives a point. */
export function patch(w, f, nu, nv) {
  const P = [];
  for (let j = 0; j <= nv; j++) {
    P.push([]);
    for (let i = 0; i <= nu; i++) P[j].push(f(i / nu, j / nv));
  }
  const N = (i, j) => {
    const a = P[j][Math.max(0, i - 1)],
      b = P[j][Math.min(nu, i + 1)],
      c = P[Math.max(0, j - 1)][i],
      d = P[Math.min(nv, j + 1)][i];
    return norm(cross(sub(b, a), sub(d, c)));
  };
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const a = P[j][i],
        b = P[j][i + 1],
        c = P[j + 1][i + 1],
        d = P[j + 1][i],
        na = N(i, j),
        nb = N(i + 1, j),
        nc = N(i + 1, j + 1),
        nd = N(i, j + 1),
        m = (v) => v.map((q) => -q);
      w.quad(a, b, c, d, na, nb, nc, nd);
      w.quad(d, c, b, a, m(nd), m(nc), m(nb), m(na));
    }
}
export function apron(w, wood, brass, plate = hex('5a3524'), { icon = null, enamel = hex('1f5560'), glow = 0 } = {}) {
  for (const s of [-1, 1]) {
    const m = (x) => (s < 0 ? x : -0.8 - x);
    const P = [
      [-5, 19.0],
      [-1.55, 20.7],
      [-1.55, 21.5],
      [-5, 21.5],
    ].map(([x, z]) => [m(x), z]);
    w.push();
    w.translate(0, 0.52, 0);
    w.rotateX(-Math.PI / 2);
    w.use(M.varnish, plate, 3 + s);
    w.plate(
      P.map(([x, z]) => [x, -z]),
      0.12,
      0.03,
    );
    w.pop();
    w.use(M.brass, brass, 1);
    tube(
      w,
      [
        [P[0][0], 0.6, P[0][1] + 0.12],
        [P[1][0], 0.6, P[1][1] + 0.12],
      ],
      0.03,
      6,
    );
  }
  w.use(M.varnish, wood, 2);
  w.box(-0.4, 0.28, 21.3, 2.4, 0.56, 0.4, 0.04);
  // left: the balls in reserve in a brass groove; right: a porthole with the picture of the step
  w.use(M.brass, brass, 4);
  tube(
    w,
    [
      [-4.55, 0.6, 20.62],
      [-2.75, 0.6, 20.95],
    ],
    0.2,
    10,
  );
  w.use(M.matte, hex('20130d'), 1);
  tube(
    w,
    [
      [-4.5, 0.68, 20.6],
      [-2.8, 0.68, 20.93],
    ],
    0.155,
    10,
  );
  w.use(M.steel, hex('c4cad4'), 1, glow);
  for (let i = 0; i < 2; i++) w.sphere(-4.2 + i * 0.62, 0.86, 20.62 + i * 0.115, 0.27, 18, 12);
  const px = 2.9,
    pz = 20.62;
  w.use(M.brass, brass, 5);
  w.lathe(
    px,
    0.58,
    pz,
    [
      [0.72, 0],
      [0.72, 0.05],
      [0.66, 0.1],
      [0.56, 0.1],
      [0.55, 0.03],
      [0.5, 0.03],
    ],
    30,
    0.4,
  );
  w.use(M.enamel, enamel, 2);
  w.lathe(
    px,
    0.585,
    pz,
    [
      [0.56, 0],
      [0.56, 0.02],
      [0, 0.02],
    ],
    30,
    0.2,
  );
  if (icon) return icon(w, px, 0.62, pz);
  for (let i = 0; i < 4; i++) {
    const down = i === 1 || i === 2;
    w.push();
    w.translate(px - 0.27 + i * 0.18, 0.62, pz + (down ? 0.2 : 0.04));
    w.rotateX(-Math.PI / 2);
    w.use(M.brass, down ? hex('8a5a34') : hex('f2c14e'), i);
    w.plate(
      down
        ? [
            [-0.07, -0.1],
            [0.07, -0.1],
            [0.07, 0.02],
            [-0.07, 0.02],
          ]
        : [
            [-0.06, -0.26],
            [0.06, -0.26],
            [0.06, 0.14],
            [0, 0.25],
            [-0.06, 0.14],
          ],
      0.03,
      0.01,
    );
    w.pop();
  }
}
export function launcher(w, brass) {
  const x = 4.6;
  w.use(M.steel, hex('c9ced6'), 1);
  const coil = Array.from({ length: 60 }, (_, i) => {
    const a = i * 0.72;
    return [x + Math.cos(a) * 0.17, 0.3 + Math.sin(a) * 0.17, 20.62 + i * 0.0145];
  });
  tube(w, coil, 0.028, 5);
  w.use(M.brass, brass, 2);
  w.push();
  w.translate(x, 0.3, 20.52);
  w.rotateX(Math.PI / 2);
  w.cylinder(0, 0, 0, 0.22, 0.1, 18, 0.03);
  w.pop();
  w.push();
  w.translate(x, 0.36, 22.35);
  w.rotateX(Math.PI / 2);
  w.lathe(
    0,
    -0.2,
    0,
    [
      [0, 0],
      [0.09, 0],
      [0.1, 0.16],
      [0.2, 0.24],
      [0.3, 0.42],
      [0.26, 0.6],
      [0.12, 0.7],
      [0, 0.72],
    ],
    22,
    0.2,
  );
  w.pop();
}
