/** Reference picture of the table "Treasure Island", built on its data. `node treasure-island.mjs [pixels per CSS pixel] [file]` */
import { World, M, hex, mix3, mul3, norm, rng, render, png, shrink } from './render.mjs';
import { fit, toCamera, lensFor } from './camera.mjs';
import { Sheet } from './paint.mjs';
import { compile, curve, LANE } from '../physics.mjs';
import table from '../tables/treasure-island.mjs';
import {
  tube,
  along,
  rod,
  wall,
  arcPts,
  ring,
  ground,
  frame,
  loop,
  post,
  sling,
  apron,
  launcher,
  shoulders,
  lantern,
  flipper,
  lampDisc,
  ARROW,
  ball,
  plankRamp,
  wireRail,
  patch,
} from './kit.mjs';
const T = Object.fromEntries(compile(table).parts.map((p) => [p.id, p.def])),
  RAD = Math.PI / 180;
const sp = (r, a, b) => a + r() * (b - a);
export const SUNSET = {
  floor: 0,
  exposure: 1.02,
  saturation: 1.08,
  vignette: 0.26,
  key: { dir: [-0.6, 0.58, -0.55], color: [2.5, 1.62, 0.86], soft: 0.1 },
  sky: [0.36, 0.41, 0.66],
  bounce: [0.34, 0.25, 0.16],
  rim: { dir: [0.6, 0.42, -0.68], color: [0.55, 0.42, 0.62] },
  window: { dir: [-0.42, 0.6, -0.68], cos0: 0.9, cos1: 0.99, color: [2.6, 1.7, 0.95] },
  ao: { radius: 0.55, strength: 0.85 },
  flashes: [],
};
/** Sky above the round sea, painted on the screen. */
export function sky(cam, mood) {
  const h = cam.project([0, SEA(-4.2), -4.2])[1];
  const low = hex('ffd9a0'),
    a = hex('f6a86f'),
    b = hex('d9809a'),
    c = hex('5b6bb8'),
    d = hex('2f4a94');
  const sun = [78, h - 8];
  const CL = [
    [250, h - 46, 62, 7, 0.6],
    [292, h - 52, 34, 10, 0.55],
    [205, h - 40, 40, 5, 0.4],
    [40, h - 64, 60, 8, 0.4],
    [120, h - 84, 54, 6, 0.3],
    [335, h - 82, 46, 8, 0.35],
  ];
  return (sx, sy, v, out) => {
    const t = Math.max(0, (h - sy) / 118);
    const mixes = [
      [0, low],
      [0.18, a],
      [0.45, b],
      [0.8, c],
      [1.3, d],
    ];
    let i = 0;
    while (i < 3 && t > mixes[i + 1][0]) i++;
    const k = Math.min(1, Math.max(0, (t - mixes[i][0]) / (mixes[i + 1][0] - mixes[i][0])));
    const q = mix3(mixes[i][1], mixes[i + 1][1], k * k * (3 - 2 * k));
    const ds = Math.hypot(sx - sun[0], (sy - sun[1]) * 1.1);
    const g = Math.exp(-ds / 26) * 1.5 + Math.exp(-((ds / 70) ** 2)) * 0.35;
    const disc = Math.min(1, Math.max(0, (13 - ds) / 1.6));
    let cl = 0;
    for (const [x, y, w, hh, al] of CL) {
      const e = ((sx - x) / w) ** 2 + ((sy - y + Math.sin(sx * 0.13 + x) * 1.5) / hh) ** 2;
      cl = Math.max(cl, al * Math.max(0, 1 - e) ** 0.7);
    }
    for (let c0 = 0; c0 < 3; c0++) {
      let z = q[c0] * 1.12 + [1, 0.62, 0.28][c0] * g + disc * [1.6, 1.25, 0.75][c0];
      z = z * (1 - cl) + cl * ([1.25, 0.72, 0.58][c0] + g * 0.4);
      out[c0] = z;
    }
  };
}
const SEA = (z) => 0.52 - 0.075 * Math.max(0, -z - 1.0) ** 2;
/** Beach on both sides of the table, with things that a crew leaves there. */
function beach(w, r) {
  const sand = hex('ecca8e'),
    wet = hex('b98f5a');
  const nx = 40,
    nz = 34;
  const cr = w.cast;
  const Y = (x, z) => -0.12 + 0.05 * Math.sin(x * 1.1 + z * 0.7) + 0.04 * Math.sin(z * 1.9 - x) - 0.65 * Math.max(0, (4.3 - z) / 1.6);
  w.cast = false;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x0 = -11 + (i * 22) / nx,
        x1 = -11 + ((i + 1) * 22) / nx,
        z0 = 24 - (j * 21.5) / nz,
        z1 = 24 - ((j + 1) * 21.5) / nz;
      if (Math.min(Math.abs(x0), Math.abs(x1)) < 4.9 && z1 > 5) continue;
      const k = Math.min(1, Math.max(0, (4.9 - (z0 + z1) / 2) / 0.9));
      w.use(M.earth, mix3(sand, wet, k), 2);
      const V = (x, z) => [x, Y(x, z), z];
      const e = 0.05;
      const N = (x, z) => norm([-(Y(x + e, z) - Y(x - e, z)) / (2 * e), 1, -(Y(x, z + e) - Y(x, z - e)) / (2 * e)]);
      w.quad(V(x0, z0), V(x1, z0), V(x1, z1), V(x0, z1), N(x0, z0), N(x1, z0), N(x1, z1), N(x0, z1));
    }
  w.cast = cr;
  for (const s of [-1, 1]) {
    w.use(M.matte, hex('fbfaf0'), 0);
    tube(
      w,
      Array.from({ length: 24 }, (_, i) => {
        const x = s * (5.6 + i * 0.26),
          z = 4.05 + 0.18 * Math.sin(i * 0.9 + s) + 0.02 * i;
        return [x, 0.0, z];
      }),
      (t) => 0.06 + 0.02 * Math.sin(t * 40),
      6,
    );
  }
  for (let i = 0; i < 60; i++) {
    const s = r() < 0.5 ? -1 : 1,
      z = sp(r, 5.2, 15),
      x = s * sp(r, 5.85, 9.6 - (z - 5) * 0.2);
    w.use(M.stone, mix3(hex('d9b98a'), hex('9c8f86'), r()), i);
    w.push();
    w.translate(x, -0.08, z);
    w.scale(1.2, 0.6, 1);
    w.sphere(0, 0, 0, sp(r, 0.03, 0.1), 7, 5);
    w.pop();
  }
  // a starfish, shells, two crates, a coil of rope, an anchor and a small boat
  const star = (x, z, a, s, c) => {
    w.push();
    w.translate(x, -0.03, z);
    w.rotateY(a);
    w.rotateX(-Math.PI / 2);
    w.use(M.leaf, c, 2);
    w.plate(
      Array.from({ length: 10 }, (_, i) => {
        const q = (i * Math.PI) / 5,
          d = i % 2 ? 0.42 : 1;
        return [Math.cos(q) * d * s, Math.sin(q) * d * s];
      }),
      0.09,
      0.035,
    );
    w.pop();
  };
  star(-6.55, 10.4, 0.4, 0.34, hex('e8663c'));
  star(6.9, 9.8, 1.1, 0.26, hex('f0954a'));
  const crate = (x, z, a, s) => {
    w.push();
    w.translate(x, -0.1 + s / 2, z);
    w.rotateY(a);
    w.use(M.wood, hex('b0793f'), x);
    w.box(0, 0, 0, s * 0.94, s * 0.94, s * 0.94, 0.02);
    w.use(M.wood, hex('8a5a30'), z);
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        w.box(u * s * 0.45, 0, v * s * 0.45, s * 0.13, s, s * 0.13, 0.015);
        w.box(0, u * s * 0.45, v * s * 0.45, s, s * 0.13, s * 0.13, 0.015);
        w.box(u * s * 0.45, v * s * 0.45, 0, s * 0.13, s * 0.13, s, 0.015);
      }
    w.pop();
  };
  crate(7.35, 6.6, 0.3, 1.1);
  crate(8.5, 6.9, -0.2, 0.9);
  w.push();
  w.translate(0, 1.0, 0);
  crate(7.45, 6.55, -0.25, 0.75);
  w.pop();
  w.use(M.rope, hex('e6d3a4'), 4);
  tube(
    w,
    Array.from({ length: 80 }, (_, i) => {
      const a = i * 0.42,
        d = 0.46 - (i % 40) * 0.004;
      return [6.75 + Math.cos(a) * d, 0.0 + i * 0.0042, 8.1 + Math.sin(a) * d];
    }),
    0.055,
    6,
  );
  w.push();
  w.translate(-7.35, 0.12, 7.0);
  w.rotateY(1.15);
  w.rotateX(0.22);
  const st = 16,
    P = (s, t) => {
      const b = 0.62 * Math.max(0, 1 - Math.abs(s) ** 2.4) ** 0.6;
      const a = Math.PI * t;
      return [s * 1.7, 0.42 * (1 - Math.sin(a)) + 0.22 * s * s - 0.1, -Math.cos(a) * b];
    };
  for (let k = 0; k < 8; k++) {
    w.use(M.wood, mul3(hex(k === 0 || k === 7 ? 'b03a2a' : 'd9c49a'), 0.9 + 0.08 * (k % 2)), k * 3);
    patch(w, (u, v) => P(-1 + 2 * u, (k + v) / 8), st, 1);
  }
  w.use(M.wood, hex('8a5a34'), 3);
  for (const x of [-0.6, 0.35]) w.box(x, 0.28, 0, 0.28, 0.05, 1.02, 0.01);
  w.pop();
}
function sea(w) {
  const c0 = hex('1f8f96'),
    c1 = hex('2a5f9c');
  const f = (x, z) => [x, SEA(z) + 0.05 * Math.sin(x * 1.7 + z * 2.3) + 0.035 * Math.sin(x * 3.1 - z * 1.9 + 1), z];
  const nx = 56,
    nz = 26;
  const X = (i) => -11 + (i * 22) / nx,
    Z = (j) => 4.5 - (j * 11.5) / nz;
  const cr = w.cast;
  w.cast = false;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const x = X(i + 0.5),
        z = Z(j + 0.5);
      if (z <= 5 && Math.hypot(x, z - 5) < 5.42) continue;
      w.use(M.water, mix3(c0, c1, Math.min(1, Math.max(0, (-z - 0.5) / 4))), 1);
      const N = (a, b) => {
        const e = 0.05,
          p = f(a - e, b),
          q = f(a + e, b),
          r = f(a, b - e),
          s = f(a, b + e);
        return norm([-(q[1] - p[1]) / (2 * e), 1, -(s[1] - r[1]) / (2 * e)]);
      };
      const a = f(X(i), Z(j)),
        b = f(X(i + 1), Z(j)),
        c = f(X(i + 1), Z(j + 1)),
        d = f(X(i), Z(j + 1));
      w.quad(a, b, c, d, N(X(i), Z(j)), N(X(i + 1), Z(j)), N(X(i + 1), Z(j + 1)), N(X(i), Z(j + 1)));
    }
  w.cast = cr;
  const r = rng(4);
  w.use(M.matte, hex('f2f7ee'), 0);
  for (let i = 0; i < 70; i++) {
    const x = sp(r, -10, 10),
      z = sp(r, -4.6, 3.6);
    if (Math.hypot(x, z - 5) < 5.75) continue;
    const p = f(x, z);
    w.push();
    w.translate(p[0], p[1] + 0.012, p[2]);
    w.scale(sp(r, 0.18, 0.5), 0.012, 0.035);
    w.sphere(0, 0, 0, 1, 8, 4);
    w.pop();
  }
  const foam = arcPts([0, 5], 5.72, 12, 168, 64).map(([x, z], i) => [x, SEA(z) + 0.05 + 0.02 * Math.sin(i * 1.3), z]);
  tube(w, foam, (t) => 0.05 + 0.025 * Math.sin(t * 60), 6);
}
/** Schooner, bow to the right, seen from its side. Water line at y = 0 of its own frame. */
export function schooner(w, L = 4.7, B = 1.35) {
  const st = 26,
    beam = (s) => (B / 2) * (s < 0 ? 1 - 0.24 * s * s : Math.max(0, 1 - s ** 2.3) ** 0.72),
    sheer = (s) => 0.86 + (s > 0 ? 0.42 * s * s + 0.08 * s : 0.22 * s * s);
  const prof = (t) => 0.7 + 0.3 * Math.sin((Math.min(1, t * 1.25) * Math.PI) / 2) - 0.05 * Math.max(0, t - 0.7);
  const X = (s, t) => (s * L) / 2 + (s > 0.8 ? (s - 0.8) * 2.2 * (t - 0.55) : 0) + (s < -0.85 ? (-0.85 - s) * -0.9 * (t - 0.4) : 0);
  const P = (s, t, sd) => [X(s, t), -0.18 + t * (sheer(s) + 0.18), sd * beam(s) * prof(t)];
  const bands = [
    [0, 0.24, hex('7a2a22')],
    [0.24, 0.62, hex('3b2418')],
    [0.62, 0.7, hex('e6b450')],
    [0.7, 0.88, hex('23525c')],
    [0.88, 1, hex('3b2418')],
  ];
  for (const sd of [-1, 1])
    for (const [t0, t1, col] of bands) {
      w.use(t0 === 0.62 ? M.brass : M.varnish, col, 3);
      const n = t1 - t0 > 0.3 ? 3 : 1;
      for (let i = 0; i < st; i++)
        for (let k = 0; k < n; k++) {
          const s0 = -1 + (2 * i) / st,
            s1 = -1 + (2 * (i + 1)) / st,
            a0 = t0 + ((t1 - t0) * k) / n,
            a1 = t0 + ((t1 - t0) * (k + 1)) / n;
          const N = (s, t) => {
            const e = 0.02,
              p = P(Math.max(-1, s - e), t, sd),
              q = P(Math.min(1, s + e), t, sd),
              u = P(s, Math.max(0, t - e), sd),
              v = P(s, Math.min(1, t + e), sd);
            const a = [q[0] - p[0], q[1] - p[1], q[2] - p[2]],
              b = [v[0] - u[0], v[1] - u[1], v[2] - u[2]];
            const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
            const l = Math.hypot(...c) || 1;
            const g = c[2] * sd < 0 ? -1 : 1;
            return c.map((q0) => (q0 / l) * g);
          };
          const A = P(s0, a0, sd),
            Bq = P(s1, a0, sd),
            C = P(s1, a1, sd),
            D = P(s0, a1, sd);
          const n0 = N(s0, a0),
            n1 = N(s1, a0),
            n2 = N(s1, a1),
            n3 = N(s0, a1);
          if (sd > 0) w.quad(A, Bq, C, D, n0, n1, n2, n3);
          else w.quad(Bq, A, D, C, n1, n0, n3, n2);
        }
    }
  // deck, bulwark, transom
  const dk = (s) => sheer(s) - 0.17;
  for (let i = 0; i < st; i++) {
    const s0 = -1 + (2 * i) / st,
      s1 = -1 + (2 * (i + 1)) / st;
    const e = (s) => beam(s) * 0.93;
    w.use(M.wood, mul3(hex('c79a63'), 0.92 + 0.1 * (i % 2)), i * 0.37);
    const u = [0, 1, 0];
    const a = [X(s0, 0.85), dk(s0), e(s0)],
      b = [X(s1, 0.85), dk(s1), e(s1)],
      c = [X(s1, 0.85), dk(s1), -e(s1)],
      d = [X(s0, 0.85), dk(s0), -e(s0)];
    w.quad(a, b, c, d, u);
  }
  for (const sd of [-1, 1]) {
    const top = Array.from({ length: 27 }, (_, i) => P(-1 + (2 * i) / 26, 1, sd));
    w.use(M.varnish, hex('8a5a34'), 2);
    tube(
      w,
      top.map((p) => [p[0], p[1] + 0.015, p[2]]),
      0.042,
      6,
    );
    w.use(M.varnish, hex('3b2418'), 5);
    for (let i = 0; i < 26; i++) {
      const p = P(-1 + (2 * i) / 26, 1, sd),
        q = P(-1 + (2 * (i + 1)) / 26, 1, sd),
        n = [0, 0, -sd];
      const lo = (v, s) => [v[0], dk(s) - 0.01, v[2] * 0.97];
      const s0 = -1 + (2 * i) / 26,
        s1 = -1 + (2 * (i + 1)) / 26;
      const A = lo(p, s0),
        Bq = lo(q, s1);
      w.quad(A, Bq, q, p, n);
      w.quad(p, q, Bq, A, n);
    }
  }
  {
    const t = [0, 0.3, 0.6, 1];
    w.use(M.varnish, hex('3b2418'), 9);
    for (let k = 0; k < 3; k++) {
      const a = P(-1, t[k], 1),
        b = P(-1, t[k], -1),
        c = P(-1, t[k + 1], -1),
        d = P(-1, t[k + 1], 1);
      w.quad(b, a, d, c, [-1, 0, 0]);
      w.quad(c, d, a, b, [-1, 0, 0]);
    }
  }
  // cabin at the stern, hatch, wheel, lantern
  w.use(M.varnish, hex('6b3f28'), 6);
  w.box(-L * 0.36, dk(-0.72) + 0.17, 0, 0.72, 0.34, B * 0.62, 0.04);
  w.use(M.wood, hex('b98a55'), 7);
  w.box(-L * 0.36, dk(-0.72) + 0.36, 0, 0.8, 0.05, B * 0.7, 0.02);
  w.use(M.glow, hex('ffc766'), 0, 1.5);
  for (const x of [-0.2, 0.05, 0.28]) w.box(-L * 0.36 + x - 0.02, dk(-0.72) + 0.19, B * 0.312, 0.13, 0.13, 0.02, 0.01);
  w.use(M.wood, hex('a4713f'), 3);
  w.box(L * 0.02, dk(0) + 0.05, 0, 0.5, 0.1, 0.5, 0.02);
  for (const x of [0.13, 0.235, 0.34]) {
    w.use(M.varnish, hex('2a1c14'), x);
    w.push();
    w.translate(L * x, dk(0.2) + 0.12, B * 0.3);
    w.rotateX(Math.PI / 2);
    w.lathe(
      0,
      -0.05,
      0,
      [
        [0.07, 0],
        [0.075, 0.16],
        [0.06, 0.34],
        [0.045, 0.34],
        [0.04, 0.2],
        [0, 0.2],
      ],
      10,
      0.5,
    );
    w.pop();
  }
  // masts, spars, sails, flags
  const spar = hex('b07a45'),
    M1 = -0.13 * L,
    M2 = 0.21 * L;
  w.use(M.varnish, spar, 4);
  const mast = (x, h) =>
    tube(
      w,
      [
        [x, 0.4, 0],
        [x - 0.05, h * 0.6, 0],
        [x - 0.12, h, 0],
      ],
      (t) => 0.062 - 0.03 * t,
      9,
    );
  mast(M1, 4.35);
  mast(M2, 4.0);
  rod(w, [L * 0.45, sheer(0.9) + 0.02, 0], [L * 0.45 + 1.25, sheer(1) + 0.42, 0], 0.045);
  const sail = (mx, boomL, gaffL, y0, y1, seed) => {
    const A = [mx - 0.08, y0, 0],
      Bq = [mx - boomL, y0 + 0.05, 0],
      C = [mx - 0.1 - gaffL, y1 + 0.52, 0],
      D = [mx - 0.12, y1, 0];
    w.use(M.varnish, spar, seed);
    rod(w, [mx + 0.02, y0 - 0.03, 0], [Bq[0] - 0.1, Bq[1] - 0.03, 0.02], 0.034);
    rod(w, [mx, y1 - 0.02, 0], [C[0] - 0.08, C[1] + 0.03, 0], 0.03);
    w.use(M.sail, hex('f4e6c4'), seed);
    patch(
      w,
      (u, v) => {
        const p = [0, 1, 2].map((k) => (A[k] * (1 - u) + Bq[k] * u) * (1 - v) + (D[k] * (1 - u) + C[k] * u) * v);
        p[2] += 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.05)) * Math.sin(Math.PI * (0.12 + 0.8 * v));
        return p;
      },
      9,
      7,
    );
    w.use(M.rope, hex('c9b48a'), 2);
    for (const v of [0.33, 0.62]) {
      const pts = Array.from({ length: 8 }, (_, i) => {
        const u = i / 7;
        const p = [0, 1, 2].map((k) => (A[k] * (1 - u) + Bq[k] * u) * (1 - v) + (D[k] * (1 - u) + C[k] * u) * v);
        p[2] += 0.3 * Math.sin(Math.PI * Math.min(1, u * 1.05)) * Math.sin(Math.PI * (0.12 + 0.8 * v)) + 0.02;
        return p;
      });
      tube(w, pts, 0.012, 4);
    }
  };
  sail(M1, 1.55, 1.0, 1.28, 2.85, 1);
  sail(M2, 1.35, 0.9, 1.3, 2.7, 2);
  const jib = (x0, y0, x1, y1, x2, y2, seed) => {
    w.use(M.sail, hex('f7ebcf'), seed);
    patch(
      w,
      (u, v) => {
        const a = [x0, y0, 0],
          b = [x1, y1, 0],
          c = [x2, y2, 0];
        const p = a.map((q, k) => (q * (1 - u) + b[k] * u) * (1 - v) + c[k] * v);
        p[2] += 0.22 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.02));
        return p;
      },
      7,
      7,
    );
  };
  jib(M2 + 0.12, 1.35, L * 0.45 + 0.65, 1.42, M2 - 0.06, 3.55, 3);
  jib(M2 + 0.62, 1.42, L * 0.45 + 1.2, 1.55, M2 - 0.02, 3.86, 5);
  const top = (x, h, len, c, seed) => {
    w.use(M.cloth, c, seed);
    patch(w, (u, v) => [x - 0.12 - u * len, h - 0.02 - v * 0.2 * (1 - u * 0.75) - 0.05 * u, 0.07 * Math.sin(u * 7)], 9, 2);
  };
  top(M1, 4.4, 0.95, hex('c0392b'), 1);
  top(M2, 4.05, 0.7, hex('e6b450'), 2);
  w.use(M.rope, hex('6a5236'), 1);
  for (const [a, b] of [
    [
      [M1 - 0.12, 4.3, 0],
      [M2 - 0.12, 3.95, 0],
    ],
    [
      [M2 - 0.12, 3.95, 0],
      [L * 0.45 + 1.25, sheer(1) + 0.42, 0],
    ],
    [
      [M1 - 0.12, 4.3, 0],
      [-L * 0.48, 1.05, 0],
    ],
  ])
    rod(w, a, b, 0.011, 4);
  for (const [mx, h] of [
    [M1, 3.5],
    [M2, 3.3],
  ])
    for (const dx of [-0.28, 0, 0.28]) rod(w, [mx - 0.09, h, 0], [mx + dx, sheer(0), B * 0.47], 0.011, 4);
  w.use(M.brass, hex('e0b060'), 1);
  w.cylinder(-L * 0.5 + 0.02, 1.42, 0, 0.05, 0.1, 8);
  w.use(M.glow, hex('ffd080'), 0, 2.2);
  w.sphere(-L * 0.5 + 0.02, 1.3, 0, 0.09, 10, 8);
}
function palm(w, r, x, y, z, h, lean, turn, s = 1) {
  w.push();
  w.translate(x, y, z);
  w.rotateY(turn);
  w.scale(s);
  const tr = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [lean * t * t * h, t * h, 0];
  });
  w.use(M.turned, hex('8a6a45'), x * 5);
  tube(w, tr, (t) => 0.095 - 0.035 * t + 0.012 * Math.sin(t * 50), 9);
  const top = tr.at(-1);
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n + r() * 0.4,
      len = sp(r, 0.85, 1.15),
      droop = sp(r, 0.5, 0.95),
      c = mix3(hex('4f8a34'), hex('9db84a'), r());
    w.use(M.leaf, c, i + x);
    patch(
      w,
      (u, v) => {
        const d = u * len,
          q = (v - 0.5) * 2,
          wd = 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95)) ** 0.8 * (0.8 + 0.2 * Math.cos(u * 40));
        return [
          top[0] + Math.cos(a) * d + Math.sin(a) * q * wd,
          top[1] + 0.32 * Math.sin(u * 2.1) * len - droop * u * u * 0.95 - Math.abs(q) * 0.07,
          top[2] + Math.sin(a) * d - Math.cos(a) * q * wd,
        ];
      },
      9,
      2,
    );
  }
  w.use(M.turned, hex('5d3a22'), 2);
  for (let i = 0; i < 3; i++) w.sphere(top[0] + Math.cos(i * 2.1) * 0.1, top[1] - 0.09, top[2] + Math.sin(i * 2.1) * 0.1, 0.075, 8, 6);
  w.pop();
}
function barrel(w, x, z, seed, lit) {
  w.push();
  w.translate(x, 0, z);
  w.rotateY(seed);
  const R = (v) => 0.5 + 0.12 * Math.sin(Math.PI * (0.06 + 0.88 * v)),
    q = rng(seed * 7 + 1),
    n = 18;
  for (let i = 0; i < n; i++) {
    const a0 = (i * 2 * Math.PI) / n,
      a1 = ((i + 0.94) * 2 * Math.PI) / n;
    w.use(M.varnish, mul3(hex('b9793a'), 0.72 + 0.42 * q()), seed * 3 + i * 1.3);
    patch(
      w,
      (u, v) => {
        const a = a0 + (a1 - a0) * u;
        return [Math.cos(a) * R(v), 0.96 * v, Math.sin(a) * R(v)];
      },
      2,
      7,
    );
  }
  w.use(M.varnish, hex('6b3f1f'), seed);
  w.lathe(
    0,
    0,
    0,
    [
      [0.49, 0.9],
      [0.515, 0.96],
      [0.45, 0.97],
      [0.43, 0.88],
      [0, 0.88],
    ],
    26,
    0.4,
  );
  w.use(M.steel, hex('5a4a44'), 1);
  for (const v of [0.13, 0.33, 0.69, 0.87]) {
    const r = R(v);
    w.lathe(
      0,
      0.96 * v - 0.028,
      0,
      [
        [r - 0.02, 0],
        [r + 0.016, 0],
        [r + 0.016, 0.056],
        [r - 0.02, 0.056],
      ],
      26,
      0.6,
    );
  }
  const r = rng(seed * 10 + 3);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4,
      d = i ? 0.1 + 0.27 * Math.sqrt(i / 9) : 0;
    w.use(M.enamel, i % 4 === 2 ? hex('b9c23c') : hex('c93a2c'), i);
    w.sphere(Math.cos(a) * d, 0.95 + 0.04 * r() + (i ? 0 : 0.09), Math.sin(a) * d, 0.125, 12, 9);
  }
  w.pop();
  if (lit) {
    w.sprites.push({ at: [x, 0.5, z], r: 1.7, c: [1, 0.6, 0.25], a: 0.35, pow: 2 });
  }
}
function rocks(w, r, pts, s0, s1, tone = hex('a08d78')) {
  for (const [x, y, z] of pts) {
    w.push();
    w.translate(x, y, z);
    w.rotateY(r() * 6);
    w.scale(sp(r, s0, s1), sp(r, s0, s1) * 0.8, sp(r, s0, s1));
    w.use(M.rock, mix3(tone, hex('7a7683'), r() * 0.5), r() * 50);
    w.lump(0, 0.3, 0, 0.6, (r() * 99) | 0, 11, 8, 0.24);
    w.pop();
  }
}
/** Parchment map, the floor of the table. */
let ART = null;
export function parchment() {
  if (ART) return ART;
  const S = new Sheet(10, 21.4, 60, hex('e2c48d'));
  const r = rng(12);
  const ink = hex('5a3418'),
    sea = hex('74aaa4'),
    deep = hex('6f9c98');
  const X = (x) => x + 5,
    Z = (z) => z;
  const blob = (cx, cz, rx, rz, seed, n = 90, amp = 0.16) => {
    const q = rng(seed),
      k = [q() * 6, q() * 6, q() * 6, q() * 6];
    return Array.from({ length: n }, (_, i) => {
      const a = (i * 2 * Math.PI) / n;
      const d = 1 + amp * (Math.sin(a * 2 + k[0]) * 0.6 + Math.sin(a * 3 + k[1]) * 0.5 + Math.sin(a * 5 + k[2]) * 0.35 + Math.sin(a * 9 + k[3]) * 0.18);
      return [X(cx + Math.cos(a) * rx * d), Z(cz + Math.sin(a) * rz * d)];
    });
  };
  // sea wash and the island left in the colour of the paper
  S.rect(0, 0, 10, 21.4, sea, 0, 0.8);
  for (let i = 5; i >= 0; i--)
    S.fill([blob(-0.4, 8.6, 3.75 + i * 0.16, 5.9 + i * 0.17, 5)], i === 0 ? hex('e6c98f') : mix3(sea, hex('e6c98f'), 0.12 + (5 - i) * 0.1), i === 0 ? 1 : 0.5);
  const coast = blob(-0.4, 8.6, 3.75, 5.9, 5);
  for (let i = 0; i < coast.length; i++) {
    const a = coast[i],
      b = coast[(i + 1) % coast.length];
    S.line(a[0], a[1], b[0], b[1], 0.075, ink, 0.85);
  }
  for (let k = 1; k <= 3; k++) {
    const c = blob(-0.4, 8.6, 3.75 + k * 0.17, 5.9 + k * 0.18, 5);
    for (let i = 0; i < c.length; i++)
      if (i % 9 < 7 - k) S.line(c[i][0], c[i][1], c[(i + 1) % c.length][0], c[(i + 1) % c.length][1], 0.028, ink, 0.55 - k * 0.12);
  }
  // rhumb lines from the rose, waves
  const rose = [X(-0.4), Z(16.4)];
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    S.line(rose[0], rose[1], rose[0] + Math.cos(a) * 14, rose[1] + Math.sin(a) * 14, 0.014, ink, 0.3);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * 10,
      z = r() * 21.4;
    const d = Math.hypot((x - 4.6) / 4.6, (z - 8.6) / 7);
    if (d < 1.03) continue;
    for (let k = 0; k < 6; k++)
      S.line(x + k * 0.07, z - Math.abs(Math.sin(k * 1.05)) * 0.07, x + (k + 1) * 0.07, z - Math.abs(Math.sin((k + 1) * 1.05)) * 0.07, 0.022, ink, 0.42);
  }
  const hillInk = (x, z, s) => {
    S.fill(
      [
        [
          [X(x) - 0.5 * s, z],
          [X(x) - 0.16 * s, z - 0.62 * s],
          [X(x), z - 0.74 * s],
          [X(x) + 0.2 * s, z - 0.5 * s],
          [X(x) + 0.5 * s, z],
        ],
      ],
      hex('cfa868'),
      0.8,
    );
    for (const [a, b, c, d] of [
      [-0.5, 0, -0.16, -0.62],
      [-0.16, -0.62, 0, -0.74],
      [0, -0.74, 0.2, -0.5],
      [0.2, -0.5, 0.5, 0],
    ])
      S.line(X(x) + a * s, z + b * s, X(x) + c * s, z + d * s, 0.04, ink, 0.85);
    for (let i = 0; i < 4; i++) S.line(X(x) + (0.05 + i * 0.09) * s, z - (0.55 - i * 0.12) * s, X(x) + (0.12 + i * 0.09) * s, z - 0.06 * s, 0.02, ink, 0.6);
  };
  for (const [x, z, s] of [
    [-1.9, 12.7, 0.75],
    [-1.35, 12.95, 0.6],
    [1.35, 12.2, 0.7],
    [1.0, 9.0, 0.55],
    [-2.35, 10.3, 0.5],
  ])
    hillInk(x, z, s);
  for (const [x, z] of [
    [-0.9, 8.1],
    [-0.55, 8.35],
    [-0.95, 8.55],
    [0.35, 8.0],
    [1.9, 11.2],
    [2.2, 11.45],
    [-1.7, 9.4],
    [0.9, 13.2],
    [0.55, 13.45],
    [-0.7, 13.6],
  ]) {
    S.line(X(x), z, X(x), z - 0.24, 0.035, ink, 0.8);
    S.circle(X(x), z - 0.33, 0.14, hex('7f8f4a'), 0.8);
  }
  // red dashes to the cross
  const way = curve(
    [
      [-4.3, 0, 12.4],
      [-3.0, 0, 12.6],
      [-2.2, 0, 11.3],
      [-1.2, 0, 11.9],
      [-0.55, 0, 11.35],
    ],
    0.05,
  );
  for (let i = 0; i + 4 < way.length; i += 8) S.line(X(way[i][0]), way[i][2], X(way[i + 4][0]), way[i + 4][2], 0.09, hex('b0281e'), 0.95);
  for (const s of [-1, 1]) S.line(X(-0.4) - 0.36, 10.9 - 0.36 * s, X(-0.4) + 0.36, 10.9 + 0.36 * s, 0.15, hex('b0281e'));
  // rose of the winds between the slings
  const star = (R, q, c, turn, n) => {
    for (let i = 0; i < n; i++) {
      const a = turn + (i * 2 * Math.PI) / n;
      for (const s of [-1, 1])
        S.fill(
          [
            [
              [rose[0], rose[1]],
              [rose[0] + Math.cos(a + (s * Math.PI) / n) * q, rose[1] + Math.sin(a + (s * Math.PI) / n) * q],
              [rose[0] + Math.cos(a) * R, rose[1] + Math.sin(a) * R],
            ].sort(() => 0),
          ],
          s < 0 ? c : mix3(c, hex('f6e7c4'), 0.62),
        );
    }
  };
  const circle = (R, t, a = 0.9) => {
    for (let i = 0; i < 60; i++) {
      const p = (i * Math.PI) / 30,
        q = ((i + 1) * Math.PI) / 30;
      S.line(rose[0] + Math.cos(p) * R, rose[1] + Math.sin(p) * R, rose[0] + Math.cos(q) * R, rose[1] + Math.sin(q) * R, t, ink, a);
    }
  };
  S.circle(rose[0], rose[1], 1.12, hex('ead2a0'));
  circle(1.12, 0.05);
  circle(0.98, 0.022);
  star(1.0, 0.24, hex('b98a3c'), Math.PI / 8, 8);
  star(1.36, 0.36, hex('8c2f22'), 0, 4);
  star(1.05, 0.3, hex('2f5a5c'), Math.PI / 4, 4);
  S.circle(rose[0], rose[1], 0.16, hex('e8c25a'));
  // graduated border of a chart
  {
    const inside = (p) => p;
    const edge = [];
    for (let a = 180; a >= 0; a -= 2) edge.push([X(Math.cos(a * RAD) * 4.9), 5 - Math.sin(a * RAD) * 4.9]);
    const band = (pts, n) => {
      for (let i = 0; i + 1 < pts.length; i++)
        S.line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 0.13, Math.floor(i / n) % 2 ? ink : hex('f0dfb8'), 0.9);
    };
    band(edge, 3);
    for (const x of [0.1, 9.07])
      band(
        Array.from({ length: 95 }, (_, i) => [x, 5 + i * 0.172]),
        3,
      );
  }
  // small ships and a whale on the sea of the chart
  const boat = (x, z, s) => {
    S.fill(
      [
        [
          [x - 0.5 * s, z],
          [x + 0.5 * s, z],
          [x + 0.34 * s, z + 0.2 * s],
          [x - 0.36 * s, z + 0.2 * s],
        ],
      ],
      ink,
      0.85,
    );
    for (const [dx, h] of [
      [-0.18, 0.62],
      [0.14, 0.72],
    ]) {
      S.line(x + dx * s, z, x + dx * s, z - h * s, 0.03 * s, ink, 0.9);
      S.fill(
        [
          [
            [x + dx * s, z - h * s],
            [x + (dx + 0.3) * s, z - 0.34 * s],
            [x + dx * s, z - 0.1 * s],
          ],
        ],
        hex('f0dfb8'),
        0.95,
      );
    }
  };
  boat(1.0, 15.6, 0.62);
  boat(7.95, 13.3, 0.55);
  S.fill(
    [
      Array.from({ length: 30 }, (_, i) => {
        const a = (i * Math.PI) / 15;
        return [7.6 + Math.cos(a) * 0.62, 19.35 + Math.sin(a) * 0.24 - 0.1 * Math.cos(a)];
      }),
    ],
    hex('2f5f66'),
    0.9,
  );
  S.fill(
    [
      [
        [6.95, 19.2],
        [6.6, 18.95],
        [6.62, 19.25],
        [6.5, 19.5],
        [6.9, 19.4],
      ],
    ],
    hex('2f5f66'),
    0.9,
  );
  for (const d of [-0.12, 0.12]) S.line(7.85, 19.08, 7.85 + d, 18.75, 0.04, ink, 0.6);
  // a sea serpent and a small whale
  for (let k = 0; k < 3; k++) {
    const x = 1.0 + k * 0.62;
    for (let i = 0; i < 12; i++) {
      const a = Math.PI + (i * Math.PI) / 12,
        b = Math.PI + ((i + 1) * Math.PI) / 12;
      S.line(x + Math.cos(a) * 0.26, 19.4 + Math.sin(a) * 0.36, x + Math.cos(b) * 0.26, 19.4 + Math.sin(b) * 0.36, 0.1, hex('3f6f5c'), 0.9);
    }
  }
  ART = S.mips();
  return ART;
}
export function scene({
  screen = { width: 360, height: 640 },
  area = { x: 0, y: 62, width: 360, height: 556 },
  pitch = 52,
  converge = 0.66,
  lit = 3,
  trail = true,
} = {}) {
  const w = new World(),
    r = rng(8);
  sea(w);
  beach(w, rng(31));
  const wood = hex('4a2b1e'),
    brass = hex('dba94e');
  ground(w, parchment(), M.lacquer, hex('e2c48d'));
  frame(w, { wood, brass });
  // side walls, launcher, inner side of the pier
  const lane = [
    [LANE, 4.7],
    [LANE, 21.4],
  ];
  wall(w, lane, 0.55, 0.13, M.varnish, wood, { top: [M.brass, brass] });
  const stone = hex('9c8a74');
  const pier = (a0, a1) => {
    const pts = arcPts([0, 5], 4, a0, a1, 18);
    pts.forEach(([x, z], i) => {
      if (i % 2) return;
      w.use(M.varnish, mul3(hex('7a4b2a'), sp(r, 0.85, 1.15)), i);
      w.cylinder(x, 0.24, z, 0.085, 0.48, 10, 0.02);
      w.use(M.rope, hex('e6d3a4'), 1);
      w.cylinder(x, 0.42, z, 0.1, 0.07, 10, 0.02);
    });
    for (const y of [0.2, 0.42]) {
      w.use(M.varnish, hex('8a5a34'), y * 9);
      tube(
        w,
        pts.map(([x, z]) => [x, y, z]),
        0.05,
        6,
      );
    }
  };
  pier(118, 180);
  pier(18, 60);
  // rock between the pier and the ramp
  rocks(
    w,
    r,
    [
      [-3.72, 0, 5.2],
      [-3.72, 0, 6.0],
      [-3.72, 0, 6.8],
      [-3.72, 0, 7.5],
      [-3.6, 0, 8.25],
      [-3.3, 0, 4.3],
      [-3.2, 0, 3.4],
      [-2.75, 0, 3.6],
      [-2.85, 0, 2.9],
    ],
    0.55,
    0.8,
    stone,
  );
  wall(
    w,
    [
      [-4.0, 5.0],
      [-4.0, 8.0],
      [-3.4, 8.9],
    ],
    0.32,
    0.1,
    M.varnish,
    hex('6b3f28'),
  );
  plankRamp(w, T.plank.path, 1.12, { mouth: 0.1, seed: 5 });
  {
    const pts = curve(T.plank.path, 0.9);
    pts.forEach((p, i) => {
      if (p[1] < 0.35 || i === pts.length - 1) return;
      for (const s of [-1, 1]) {
        w.use(M.varnish, hex('5a3a24'), i + s);
        w.cylinder(p[0] + s * 0.44, p[1] / 2 - 0.05, p[2], 0.07, p[1], 8, 0.01);
      }
    });
  }
  // ship
  w.push();
  w.translate(-1.55, SEA(-1.5) - 0.02, -1.55);
  w.rotateX(0.02);
  schooner(w);
  w.pop();
  // Spy-glass Hill: rock, grass, palms, the cave and the fort
  const hx = 1.9,
    hz = 4.4;
  w.use(M.rock, hex('a3907a'), 4);
  w.push();
  w.translate(hx, 0, hz);
  w.scale(1.22, 1.1, 1.2);
  w.lump(0, 0.2, 0, 0.98, 21, 22, 16, 0.1);
  w.pop();
  w.use(M.rock, hex('94866f'), 7);
  w.push();
  w.translate(hx, 0.75, hz);
  w.scale(0.84, 1.0, 0.84);
  w.lump(0, 0.3, 0, 0.92, 33, 18, 12, 0.14);
  w.pop();
  w.use(M.leaf, hex('7f9c3c'), 3);
  w.push();
  w.translate(hx, 1.75, hz);
  w.scale(0.86, 0.42, 0.86);
  w.lump(0, 0.35, 0, 0.8, 44, 18, 10, 0.16);
  w.pop();
  for (let i = 0; i < 26; i++) {
    const a = r() * 6.28,
      d = sp(r, 0.6, 1.18),
      y = d > 0.95 ? sp(r, 0.35, 0.8) : sp(r, 0.95, 1.5);
    w.use(M.leaf, mul3(mix3(hex('6f8f35'), hex('9db84a'), r()), 0.95), i);
    w.push();
    w.translate(hx + Math.cos(a) * d, y, hz + Math.sin(a) * d);
    w.scale(1, 0.6, 1);
    w.lump(0, 0, 0, sp(r, 0.08, 0.2), i + 60, 8, 6, 0.3);
    w.pop();
  }
  palm(w, r, hx - 0.15, 2.0, hz - 0.1, 1.6, 0.28, 0.6);
  palm(w, r, hx + 0.32, 1.95, hz + 0.05, 1.25, 0.3, -1.1, 0.9);
  palm(w, r, hx - 0.42, 1.9, hz + 0.2, 0.95, 0.32, 2.7, 0.8);
  // cave: dark inside, golden light, stones around the mouth
  {
    const cz = hz + 1.18,
      cx = 1.72;
    w.use(M.matte, hex('120a08'), 0);
    w.push();
    w.translate(cx, 0.02, cz + 0.02);
    w.scale(0.66, 1.06, 0.24);
    w.sphere(0, 0, 0, 1, 18, 12);
    w.pop();
    w.use(M.glow, hex('c85a08'), 0, 0.45);
    w.push();
    w.translate(cx, 0.02, cz + 0.17);
    w.scale(0.4, 0.56, 0.12);
    w.sphere(0, 0, 0, 1, 16, 10);
    w.pop();
    w.sprites.push({ at: [cx, 0.4, cz + 0.45], r: 0.95, c: [1.3, 0.62, 0.1], a: 0.55, pow: 1.4, add: false, bias: 0.9 });
    for (let i = 0; i <= 8; i++) {
      const a = (i * Math.PI) / 8;
      w.push();
      w.translate(cx + Math.cos(a) * 0.7, 0.06 + Math.sin(a) * 1.02, cz + 0.12);
      w.rotateY(i);
      w.scale(0.42, 0.36, 0.36);
      w.use(M.rock, mul3(hex('b09c84'), sp(r, 0.85, 1.15)), i * 3);
      w.lump(0, 0, 0, 0.58, i + 9, 10, 7, 0.2);
      w.pop();
    }
  }
  // gold spilling out of the cave
  for (let i = 0; i < 60; i++) {
    const a = r() * 6.28,
      d = Math.sqrt(r()) * 0.46;
    w.use(M.brass, hex(i % 7 ? 'f7c840' : 'e9eef2'), i);
    w.push();
    w.translate(1.72 + Math.cos(a) * d, 0.04 + 0.3 * Math.max(0, 1 - d / 0.46) + r() * 0.05, 5.8 + Math.sin(a) * d * 0.55);
    w.rotateX(sp(r, -0.6, 0.6));
    w.rotateZ(sp(r, -0.6, 0.6));
    w.cylinder(0, 0, 0, 0.085, 0.028, 12, 0.008);
    w.pop();
  }
  for (const p of [
    [
      [0.72, 4.85],
      [0.3, 6.1],
    ],
    [
      [3.02, 4.95],
      [3.2, 5.4],
      [3.2, 7.25],
    ],
  ])
    wall(w, p, 0.4, 0.12, M.varnish, hex('6b3f28'));
  rocks(
    w,
    r,
    [
      [0.45, 0, 5.3],
      [3.3, 0, 5.0],
    ],
    0.35,
    0.45,
    stone,
  );
  // stakes of the fort: the second and the third lie down
  ['stake1', 'stake2', 'stake3', 'stake4'].forEach((id, i) => {
    const [a, b] = T[id].p;
    const down = i === 1 || i === 2;
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3,
        x = a[0] + (b[0] - a[0]) * t,
        z = a[1] + (b[1] - a[1]) * t,
        h = 0.95 + 0.08 * ((k + i) % 2);
      w.push();
      w.translate(x, 0, z);
      w.rotateY(-0.32);
      if (down) {
        w.translate(0, 0.02, -0.05);
        w.rotateX(-1.42);
        w.scale(1, 0.75, 1);
      }
      w.use(M.turned, mul3(hex('9a6a3c'), sp(r, 0.85, 1.12)), i * 5 + k);
      w.lathe(
        0,
        0,
        0,
        [
          [0.095, 0],
          [0.105, 0.3],
          [0.1, h - 0.2],
          [0.012, h],
        ],
        10,
        0.5,
      );
      w.pop();
    }
    if (!down) {
      w.use(M.rope, hex('e6d3a4'), 2);
      for (const y of [0.3, 0.62]) rod(w, [a[0] - 0.02, y, a[1] + 0.1], [b[0] + 0.02, y, b[1] + 0.1], 0.035, 6);
    }
  });
  // barrels of apples
  barrel(w, ...T.barrel1.at, 1, false);
  barrel(w, ...T.barrel2.at, 2, false);
  barrel(w, ...T.barrel3.at, 3, true);
  // wire rail from the ship to the right inlane
  wireRail(w, T.wire.path, { legs: [0.045, 0.62, 0.78, 0.9], color: hex('e0ac52') });
  // sea chest, against the left side
  {
    const [a, b] = T.chest.p;
    const mx = (a[0] + b[0]) / 2,
      mz = (a[1] + b[1]) / 2;
    const c = hex('8a4a26'),
      W = 1.42,
      D = 0.74;
    w.push();
    w.translate(mx, 0, mz);
    w.rotateY(Math.atan2(a[1] - b[1] < 0 ? b[1] - a[1] : a[1] - b[1], a[0] - b[0]));
    w.translate(0.05, 0, -D / 2 - 0.04);
    w.use(M.varnish, c, 2);
    w.box(0, 0.3, 0, W, 0.6, D, 0.03);
    w.push();
    w.translate(0, 0.62, -D / 2 + 0.02);
    w.rotateX(-0.95);
    w.translate(0, 0, D / 2);
    w.rotateZ(Math.PI / 2);
    w.use(M.varnish, mul3(c, 1.12), 6);
    w.scale(0.75, 1, 1);
    w.lathe(
      0,
      -W / 2,
      0,
      [
        [0, 0],
        [D / 2, 0],
        [D / 2, W],
        [0, W],
      ],
      22,
      0.5,
    );
    w.pop();
    w.use(M.brass, hex('e0b060'), 1);
    for (const x of [-W / 2 + 0.12, 0, W / 2 - 0.12]) w.box(x, 0.3, 0.005, 0.09, 0.61, D + 0.02, 0.01);
    for (const x of [-0.29, 0, 0.29]) {
      w.box(x, 0.46, D / 2 + 0.03, 0.15, 0.17, 0.06, 0.02);
      w.lathe(
        x,
        0.53,
        D / 2 + 0.03,
        [
          [0.05, 0],
          [0.05, 0.04],
        ],
        8,
      );
    }
    w.use(M.matte, hex('3a1d10'), 1);
    w.box(0, 0.6, 0, W - 0.14, 0.02, D - 0.14, 0.005);
    w.use(M.brass, hex('f2c14e'), 3);
    for (let i = 0; i < 16; i++) {
      w.push();
      w.translate(-0.55 + ((i * 0.377) % 1.1), 0.62 + 0.02 * (i % 3), -0.22 + ((i * 0.23) % 0.44));
      w.rotateX((i % 5) * 0.2 - 0.4);
      w.cylinder(0, 0, 0, 0.085, 0.03, 10, 0.008);
      w.pop();
    }
    w.use(M.matte, hex('f0dcae'), 1);
    w.push();
    w.translate(0.05, 0.72, 0.02);
    w.rotateZ(Math.PI / 2 - 0.12);
    w.cylinder(0, 0, 0, 0.1, 0.9, 12, 0.02);
    w.pop();
    w.pop();
  }
  // Ben Gunn's goat, against the right side
  goat(w, 3.72, 12.32, 0.86, 1.75);
  // sides that send the ball back
  wall(w, arcPts([0, 8.65], 5, 180, 220.5, 10), 0.42, 0.1, M.varnish, hex('6b3f28'), { top: [M.brass, brass] });
  wall(w, arcPts([-0.8, 8.65], 5, 319.5, 360, 10), 0.42, 0.1, M.varnish, hex('6b3f28'), { top: [M.brass, brass] });
  // helm: spinner of the left lane
  {
    const z = 6.4;
    w.push();
    w.translate(-4.5, 0.62, z);
    w.rotateX(-0.35);
    w.use(M.varnish, hex('8a4a26'), 3);
    w.push();
    w.rotateX(Math.PI / 2);
    w.lathe(
      0,
      -0.04,
      0,
      [
        [0.29, 0],
        [0.36, 0],
        [0.36, 0.08],
        [0.29, 0.08],
        [0.29, 0],
      ],
      24,
      0.6,
    );
    w.pop();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      rod(w, [0, 0, 0], [Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0], 0.03, 6);
    }
    w.use(M.brass, brass, 1);
    w.sphere(0, 0, 0, 0.085, 12, 9);
    w.pop();
    w.use(M.brass, brass, 1);
    rod(w, [-4.97, 0.62, z], [-4.03, 0.62, z], 0.026);
  }
  // lower third
  for (const s of [0, 1]) sling(w, s, { top: hex('1f5560'), wood: hex('6b3f28'), brass });
  shoulders(w);
  lantern(w, -4.6, 0.44, 14.1);
  lantern(w, 3.82, 0.44, 14.1);
  flipper(w, -1, 1, { body: hex('b52f24') });
  flipper(w, 1, 0, { body: hex('b52f24') });
  apron(w, wood, brass);
  launcher(w, brass);
  // lights: the way to the lit goal, the goals of the story, lanes
  const G = 'ffc400',
    A = 'ff5a2a';
  const arrow = (x, z, tx, tz, on, c = G, k = 0.34) => lampDisc(w, x, z, k, c, on, { shape: ARROW, turn: Math.atan2(-(tx - x), -(tz - z)) });
  arrow(0.62, 8.45, 1.7, 6.6, lit >= 3 ? 1 : 0);
  arrow(-0.28, 9.75, 1.0, 6.5, lit >= 3 ? 0.55 : 0, G, 0.26);
  arrow(-2.72, 9.75, -2.78, 8.4, 0.0, A);
  arrow(-4.42, 9.35, -4.5, 7, 0.0, A, 0.28);
  arrow(3.6, 9.3, 3.7, 7, 0.0, A, 0.28);
  arrow(-3.1, 13.0, -4.4, 12.4, 0.0, A, 0.28);
  [
    [-1.3, 14.15],
    [-0.7, 13.98],
    [-0.1, 13.98],
    [0.5, 14.15],
  ].forEach(([x, z], i) => lampDisc(w, x, z, 0.21, i < 2 ? '5fd08a' : i === 2 ? G : 'd9e2ea', i < 2 ? 0.8 : i === 2 ? 1 : 0));
  for (const s of [-1, 1]) lampDisc(w, -0.4 + s * 3.37, 14.75, 0.19, '58c6e8', 0.0);
  lampDisc(w, -0.4, 20.35, 0.26, 'ff9a4a', 0.85);
  // parrot on the post of the lane
  parrot(w, 3.2, 0.42, 7.3, -0.5, 1.25);
  // ball coming up from the left flipper
  const B = [0.18, 0, 11.6];
  ball(w, ...B, { trail: trail ? Array.from({ length: 11 }, (_, i) => [B[0] - 0.115 * (i + 1), 0, B[2] + 0.34 * (i + 1)]) : null });
  const target = [0, 0, 11],
    lens = lensFor(converge, 22, pitch),
    show = [
      [-5.62, 0.85, 21.9],
      [5.62, 0.85, 21.9],
      [0, 5, -1.6],
    ];
  const pose = fit({ pitch, lens, show, target, area, anchor: 1 });
  const cam = toCamera(pose, target, screen);
  return { w, cam, pose };
}
function goat(w, x, z, yaw, s = 1) {
  w.push();
  w.translate(x, 0, z);
  w.rotateY(yaw);
  w.scale(s);
  const fur = hex('efe6d6'),
    dark = hex('5a4632');
  w.use(M.rock, hex('9c8a74'), 3);
  w.push();
  w.scale(1.05, 0.4, 0.62);
  w.lump(0, 0.1, 0, 0.55, 5, 12, 8, 0.18);
  w.pop();
  w.translate(0, 0.2, 0);
  w.use(M.fur, fur, 1);
  for (const [a, b] of [
    [-0.2, 0.1],
    [-0.2, -0.1],
    [0.2, 0.1],
    [0.2, -0.1],
  ])
    w.cylinder(a, 0.13, b, 0.045, 0.3, 8, 0.01);
  w.push();
  w.translate(0, 0.42, 0);
  w.scale(1.45, 1, 1);
  w.lump(0, 0, 0, 0.23, 3, 14, 10, 0.05);
  w.pop();
  w.push();
  w.translate(-0.36, 0.62, 0.02);
  w.rotateZ(0.5);
  w.scale(1.25, 0.85, 0.85);
  w.sphere(0, 0, 0, 0.145, 14, 10);
  w.pop();
  w.push();
  w.translate(-0.5, 0.545, 0.02);
  w.scale(1.1, 0.8, 0.8);
  w.sphere(0, 0, 0, 0.09, 12, 8);
  w.pop();
  w.use(M.fur, mul3(fur, 0.8), 2);
  w.push();
  w.translate(-0.52, 0.42, 0.02);
  w.rotateZ(0.2);
  w.cone(0, 0, 0, 0.045, 0.18, 8);
  w.pop();
  w.use(M.turned, dark, 2);
  for (const s of [-1, 1])
    tube(
      w,
      [
        [-0.31, 0.72, 0.02 + s * 0.05],
        [-0.24, 0.86, 0.02 + s * 0.09],
        [-0.1, 0.9, 0.02 + s * 0.13],
        [0.0, 0.82, 0.02 + s * 0.15],
      ],
      (t) => 0.042 - 0.03 * t,
      7,
    );
  w.use(M.ceramic, hex('201510'), 1);
  for (const s of [-1, 1]) w.sphere(-0.43, 0.67, 0.02 + s * 0.1, 0.026, 8, 6);
  w.use(M.fur, fur, 4);
  w.push();
  w.translate(0.34, 0.55, 0);
  w.rotateZ(-0.7);
  w.cone(0, 0.06, 0, 0.05, 0.16, 8);
  w.pop();
  w.use(M.rope, hex('b0281e'), 1);
  w.push();
  w.translate(-0.26, 0.5, 0.01);
  w.rotateZ(0.7);
  w.lathe(
    0,
    0,
    0,
    [
      [0.15, 0],
      [0.175, 0.03],
      [0.15, 0.06],
      [0.14, 0.03],
      [0.15, 0],
    ],
    16,
    0.2,
  );
  w.pop();
  w.pop();
}
function parrot(w, x, y, z, yaw, s) {
  w.push();
  w.translate(x, y, z);
  w.rotateY(yaw);
  w.scale(s);
  w.use(M.varnish, hex('6b3f28'), 1);
  w.cylinder(0, 0.02, 0, 0.05, 0.14, 8);
  const g = hex('2f9e4f'),
    red = hex('d8402c'),
    blue = hex('2f6fd0'),
    yel = hex('f2c14e');
  w.translate(0, 0.32, 0);
  w.rotateX(-0.22);
  w.use(M.fur, g, 2);
  w.push();
  w.scale(0.82, 1.3, 0.8);
  w.sphere(0, 0, 0, 0.16, 14, 10);
  w.pop();
  w.use(M.fur, red, 1);
  w.sphere(0, 0.25, 0.03, 0.115, 14, 10);
  w.use(M.fur, hex('fbf0dc'), 1);
  for (const q of [-1, 1]) w.sphere(q * 0.06, 0.26, 0.09, 0.045, 8, 6);
  w.use(M.ceramic, hex('17120f'), 1);
  for (const q of [-1, 1]) w.sphere(q * 0.072, 0.265, 0.125, 0.017, 7, 5);
  w.use(M.ceramic, yel, 1);
  w.push();
  w.translate(0, 0.225, 0.14);
  w.rotateX(2.2);
  w.cone(0, 0.03, 0, 0.045, 0.12, 8);
  w.pop();
  for (const q of [-1, 1]) {
    w.use(M.fur, blue, 3);
    w.push();
    w.translate(q * 0.135, 0.0, -0.03);
    w.rotateZ(q * 0.22);
    w.scale(0.32, 1.25, 0.72);
    w.sphere(0, 0, 0, 0.16, 10, 8);
    w.pop();
  }
  w.use(M.fur, red, 4);
  w.push();
  w.translate(0, -0.3, -0.12);
  w.rotateX(0.35);
  w.box(0, 0, 0, 0.11, 0.34, 0.03, 0.012);
  w.pop();
  w.pop();
}
export const shot = (px = 1.2, o = {}, map = 1536) => {
  const { w, cam, pose } = scene(o);
  const mood = { ...SUNSET };
  mood.background = sky(cam, mood);
  mood.flashes = [
    { at: [1.72, 0.7, 6.1], color: [1.5, 0.85, 0.28], r: 0.75 },
    { at: [0.62, 0.35, 8.45], color: [0.55, 0.36, 0.1], r: 0.5 },
  ];
  const im = render(w, cam, mood, { px, mapSize: map, box: [-6.2, 0, -5, 6.2, 5, 22.4], hbox: [-6, -5, 6, 22.6] });
  const P = (x, y, z) =>
    cam
      .project([x, y, z])
      .slice(0, 2)
      .map((q) => +q.toFixed(0));
  console.log(
    im.stats,
    'scale',
    pose.scale.toFixed(1),
    'far',
    P(0, 0, 0),
    'ship',
    P(-1.6, 0.5, -1.6),
    P(-1.6, 4.8, -1.6),
    'near',
    P(0, 0.85, 22),
    'ratio',
    ((cam.project([5, 0, 0])[0] - cam.project([-5, 0, 0])[0]) / (cam.project([5, 0, 22])[0] - cam.project([-5, 0, 22])[0])).toFixed(3),
  );
  return im;
};
if (process.argv[1]?.endsWith('treasure-island.mjs')) png(shot(Number(process.argv[2] ?? 1.2)), process.argv[3] ?? 'treasure-island.png');
