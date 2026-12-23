/** Reference picture of the table "Twenty Thousand Leagues Under the Seas", built on its data. `node twenty-thousand-leagues.mjs [pixels per CSS pixel] [file]` */
import { World, M, hex, mix3, mul3, norm, rng, render, png } from './render.mjs';
import { fit, toCamera, lensFor } from './camera.mjs';
import { Sheet } from './paint.mjs';
import { compile, curve, LANE } from '../physics.mjs';
import table from '../tables/twenty-thousand-leagues.mjs';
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
  flipper,
  lampDisc,
  ARROW,
  ball,
  wireRail,
  patch,
  sub,
  add,
} from './kit.mjs';
const T = Object.fromEntries(compile(table).parts.map((p) => [p.id, p.def]));
const sp = (r, a, b) => a + r() * (b - a);
M.iron = { gloss: 0.45, power: 60, metal: 0.35, grain: 'fine', amount: 0.12, scale: 1.4 };
M.jelly = { gloss: 0.7, power: 90, leaf: 0.9 };
M.wet = { gloss: 0.5, power: 60, leaf: 0.3, grain: 'blotch', amount: 0.25, scale: 1.2 };
export const DEEP = {
  floor: 0,
  exposure: 1.08,
  saturation: 1.24,
  vignette: 0.32,
  key: { dir: [-0.34, 0.86, -0.3], color: [0.98, 1.3, 1.32], soft: 0.16 },
  sky: [0.15, 0.32, 0.46],
  bounce: [0.1, 0.14, 0.17],
  rim: { dir: [0.1, 0.35, -0.93], color: [0.75, 1.0, 1.05] },
  window: { dir: [-0.2, 0.75, -0.6], cos0: 0.84, cos1: 0.985, color: [1.7, 2.3, 2.2] },
  ao: { radius: 0.55, strength: 0.9 },
  fog: { color: [0.012, 0.085, 0.15], near: 27, density: 0.055, fall: 0.02, max: 0.92 },
  flashes: [],
};
/** The first step, before the dive: the same place in the light of a lagoon. */
export const SHALLOWS = {
  ...DEEP,
  exposure: 0.98,
  saturation: 1.12,
  vignette: 0.18,
  key: { ...DEEP.key, color: [1.9, 2.05, 1.8] },
  sky: [0.3, 0.5, 0.56],
  bounce: [0.22, 0.28, 0.24],
  rim: { ...DEEP.rim, color: [0.9, 1.1, 1.05] },
  window: { ...DEEP.window, color: [2.4, 2.8, 2.6] },
  fog: { color: [0.16, 0.42, 0.46], near: 29, density: 0.022, fall: 0.02, max: 0.7 },
};
const WATER = { deep: ['3fb6c6', '1c7f9e', '0f4f74', '08304f', '051d36'], shallow: ['c9f0e6', '7fd8d4', '3fb4c0', '1f8fa6', '14718c'] };
/** Water seen through: light from above, slanted shafts, darker towards the bottom. */
function water(colors) {
  const [top, a, b, c, d] = colors.map(hex);
  const src = [96, -150];
  const r = rng(77),
    S = Array.from({ length: 15 }, () => [sp(r, -0.95, 1.15), sp(r, 0.018, 0.06), sp(r, 0.25, 1)]);
  return (sx, sy, v, out) => {
    const t = sy / 260,
      mixes = [
        [0, top],
        [0.16, a],
        [0.42, b],
        [0.72, c],
        [1.2, d],
      ];
    let i = 0;
    while (i < 3 && t > mixes[i + 1][0]) i++;
    const k = Math.min(1, Math.max(0, (t - mixes[i][0]) / (mixes[i + 1][0] - mixes[i][0])));
    const q = mix3(mixes[i][1], mixes[i + 1][1], k * k * (3 - 2 * k));
    const an = Math.atan2(sx - src[0], sy - src[1]);
    let ray = 0;
    for (const [m, w, s] of S) ray += s * Math.exp(-(((an - m) / w) ** 2));
    const fade = Math.exp(-Math.max(0, sy) / 120);
    const glow = Math.exp(-(((sx - 110) / 130) ** 2) - ((sy + 10) / 60) ** 2);
    for (let c0 = 0; c0 < 3; c0++) out[c0] = q[c0] * (1 + 0.55 * ray * fade) + [0.05, 0.16, 0.17][c0] * ray * fade + [0.3, 0.55, 0.5][c0] * glow;
  };
}
/** Blue enamel chart: depths, route of the ship, the whirlpool, a depth gauge; a net of light on top. */
let ART = null;
export function chart() {
  if (ART) return ART;
  const S = new Sheet(10, 21.4, 60, hex('0d4a63'));
  const r = rng(5);
  const X = (x) => x + 5;
  const gold = hex('e2b35a'),
    line = hex('4fa7b0'),
    deep = hex('072c47');
  const blob = (cx, cz, rx, rz, seed, n = 100, amp = 0.16) => {
    const q = rng(seed),
      k = [q() * 6, q() * 6, q() * 6, q() * 6];
    return Array.from({ length: n }, (_, i) => {
      const a = (i * 2 * Math.PI) / n;
      const d = 1 + amp * (Math.sin(a * 2 + k[0]) * 0.6 + Math.sin(a * 3 + k[1]) * 0.5 + Math.sin(a * 5 + k[2]) * 0.3);
      return [X(cx + Math.cos(a) * rx * d), cz + Math.sin(a) * rz * d];
    });
  };
  const stroke = (p, w, c, al, close = true, dash = 0) => {
    for (let i = 0; i < p.length - (close ? 0 : 1); i++) {
      if (dash && Math.floor(i / dash) % 2) continue;
      const q = p[(i + 1) % p.length];
      S.line(p[i][0], p[i][1], q[0], q[1], w, c, al);
    }
  };
  S.rect(0, 0, 10, 21.4, hex('0f5a70'), 0, 0.5);
  for (let i = 0; i < 9; i++) {
    const p = blob(-0.5, 9.4, 5.6 - i * 0.55, 8.4 - i * 0.78, 9);
    S.fill([p], i % 2 ? hex('0a3d5b') : deep, 0.17);
    stroke(p, 0.022, line, 0.34);
  }
  // sand of the shore, near the player
  S.fill(
    [[[0, 21.4], [0, 17.3], ...Array.from({ length: 30 }, (_, i) => [(i * 10) / 29, 17.6 + 0.35 * Math.sin(i * 0.5) + 0.2 * Math.sin(i * 1.3)]), [10, 21.4]]],
    hex('2c7f86'),
    0.5,
  );
  for (let k = 0; k < 14; k++) {
    const z = 18 + k * 0.25;
    for (let i = 0; i < 40; i++) {
      const x = i * 0.25;
      if (r() < 0.25) continue;
      S.line(x, z + 0.05 * Math.sin(x * 2 + k), x + 0.24, z + 0.05 * Math.sin((x + 0.24) * 2 + k), 0.025, hex('58a9a6'), 0.35);
    }
  }
  // whirlpool: three arms
  const W = T.maelstrom.at;
  for (let a = 0; a < 6; a++) {
    const p = [],
      q = [];
    for (let i = 0; i <= 60; i++) {
      const t = i / 60,
        d = 0.42 + 1.55 * t ** 0.9,
        g = a * ((2 * Math.PI) / 6) + 5.4 * Math.log(1 + 1.6 * t) + 0.3;
      const wd = 0.1 * (1 - t) + 0.02 + 0.05 * Math.sin(t * Math.PI);
      p.push([X(W[0] + Math.cos(g) * d), W[1] + Math.sin(g) * d]);
      q.push([X(W[0] + Math.cos(g + wd / d) * (d + wd)), W[1] + Math.sin(g + wd / d) * (d + wd)]);
    }
    S.fill([[...p, ...q.reverse()]], a % 2 ? hex('bfe9e4') : gold, a % 2 ? 0.4 : 0.58);
  }
  S.circle(X(W[0]), W[1], 0.46, deep);
  for (const [q, wd] of [
    [0.46, 0.06],
    [2.02, 0.05],
  ])
    for (let i = 0; i < 80; i++) {
      const a = (i * Math.PI) / 40,
        b = ((i + 1) * Math.PI) / 40;
      S.line(X(W[0]) + Math.cos(a) * q, W[1] + Math.sin(a) * q, X(W[0]) + Math.cos(b) * q, W[1] + Math.sin(b) * q, wd, gold, 0.95);
    }
  // route of the ship: gold dots and stops
  const way = curve(
    [
      [4.2, 0, 13.6],
      [2.9, 0, 13.0],
      [1.7, 0, 11.9],
      [1.9, 0, 10.2],
      [2.35, 0, 8.6],
      [1.5, 0, 7.4],
      [-0.2, 0, 7.0],
      [-1.7, 0, 7.9],
      [-2.7, 0, 9.0],
      [-3.1, 0, 10.6],
      [-2.3, 0, 12.2],
      [-0.6, 0, 12.75],
      [1.0, 0, 13.4],
    ],
    0.1,
  );
  for (let i = 0; i < way.length; i += 2) S.circle(X(way[i][0]), way[i][2], 0.045, gold, 0.95);
  for (const i of [0, 0.17, 0.36, 0.55, 0.78, 1]) {
    const p = way[Math.round(i * (way.length - 1))];
    S.circle(X(p[0]), p[2], 0.16, gold);
    S.circle(X(p[0]), p[2], 0.1, deep);
  }
  // corals and fish drawn on the enamel
  const branch = (x, z, a, l, wd, c) => {
    if (l < 0.12) return;
    const x1 = x + Math.cos(a) * l,
      z1 = z + Math.sin(a) * l;
    S.line(x, z, x1, z1, wd, c, 0.75);
    S.circle(x1, z1, wd / 2, c, 0.75);
    branch(x1, z1, a - 0.45 - r() * 0.25, l * 0.72, wd * 0.75, c);
    branch(x1, z1, a + 0.4 + r() * 0.3, l * 0.7, wd * 0.75, c);
  };
  branch(2.25, 13.2, -1.5, 0.55, 0.12, hex('b5566a'));
  branch(7.35, 14.1, -1.7, 0.5, 0.11, hex('c97b52'));
  branch(1.0, 16.6, -1.4, 0.42, 0.1, hex('8f5aa0'));
  branch(8.0, 16.9, -1.75, 0.45, 0.1, hex('b5566a'));
  const fish = (x, z, s, c, d = 1) => {
    S.fill(
      [
        Array.from({ length: 24 }, (_, i) => {
          const a = (i * Math.PI) / 12;
          return [x + Math.cos(a) * 0.5 * s * d, z + Math.sin(a) * 0.2 * s];
        }),
      ],
      c,
      0.8,
    );
    S.fill(
      [
        [
          [x - 0.42 * s * d, z],
          [x - 0.78 * s * d, z - 0.2 * s],
          [x - 0.7 * s * d, z],
          [x - 0.78 * s * d, z + 0.2 * s],
        ],
      ],
      c,
      0.8,
    );
  };
  for (const [x, z, s] of [
    [6.6, 12.5, 0.5],
    [7.1, 12.75, 0.42],
    [6.75, 12.95, 0.36],
    [3.2, 13.9, 0.4],
    [2.8, 14.15, 0.34],
  ])
    fish(x, z, s, hex('8fd0cb'), 1);
  // depth gauge
  const g = [X(-0.4), 16.4];
  const circ = (R, wd, c, a0 = 0, a1 = 2 * Math.PI) => {
    for (let i = 0; i < 60; i++) {
      const p = a0 + ((a1 - a0) * i) / 60,
        q = a0 + ((a1 - a0) * (i + 1)) / 60;
      S.line(g[0] + Math.cos(p) * R, g[1] + Math.sin(p) * R, g[0] + Math.cos(q) * R, g[1] + Math.sin(q) * R, wd, c, 1);
    }
  };
  S.circle(g[0], g[1], 1.2, gold);
  S.circle(g[0], g[1], 1.1, hex('3a2a1c'));
  S.circle(g[0], g[1], 1.04, hex('efe4c8'));
  const A0 = Math.PI * 0.75,
    A1 = Math.PI * 2.25;
  for (let i = 0; i < 5; i++)
    circ(0.8, 0.16, mix3(hex('8fd8dc'), hex('0c3557'), i / 4), A0 + ((A1 - A0) * i) / 5 + 0.02, A0 + ((A1 - A0) * (i + 1)) / 5 - 0.02);
  for (let i = 0; i <= 20; i++) {
    const a = A0 + ((A1 - A0) * i) / 20,
      q = i % 4 ? 0.95 : 0.9;
    S.line(g[0] + Math.cos(a) * q, g[1] + Math.sin(a) * q, g[0] + Math.cos(a) * 1.0, g[1] + Math.sin(a) * 1.0, i % 4 ? 0.02 : 0.04, hex('2a2018'));
  }
  {
    const a = A0 + (A1 - A0) * 0.62;
    S.fill(
      [
        [
          [g[0] + Math.cos(a) * 0.86, g[1] + Math.sin(a) * 0.86],
          [g[0] + Math.cos(a + 1.57) * 0.07, g[1] + Math.sin(a + 1.57) * 0.07],
          [g[0] - Math.cos(a) * 0.3, g[1] - Math.sin(a) * 0.3],
          [g[0] + Math.cos(a - 1.57) * 0.07, g[1] + Math.sin(a - 1.57) * 0.07],
        ],
      ],
      hex('c8321f'),
    );
    S.circle(g[0], g[1], 0.12, gold);
  }
  // net of light
  {
    const n = 1.05,
      W0 = S.W,
      H0 = S.H,
      cell = new Map();
    const pt = (i, j) => {
      const k = i * 1000 + j;
      if (!cell.has(k)) cell.set(k, [i + r(), j + r()]);
      return cell.get(k);
    };
    const cw = (x, y) => {
      let a = 9,
        b = 9;
      const i0 = Math.floor(x),
        j0 = Math.floor(y);
      for (let i = i0 - 1; i <= i0 + 1; i++)
        for (let j = j0 - 1; j <= j0 + 1; j++) {
          const p = pt(i, j),
            d = Math.hypot(p[0] - x, p[1] - y);
          if (d < a) {
            b = a;
            a = d;
          } else if (d < b) b = d;
        }
      return b - a;
    };
    for (let y = 0; y < H0; y++)
      for (let x = 0; x < W0; x++) {
        const u = x / S.k,
          v = y / S.k;
        const e = cw(u / n + 0.18 * Math.sin(v * 2.1), v / n + 0.18 * Math.sin(u * 2.4));
        const l = Math.max(0, 1 - e / 0.17) ** 1.6 * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(u * 0.9 + 1) * Math.sin(v * 0.6)));
        const i = (y * W0 + x) * 3;
        S.data[i] += 0.018 * l;
        S.data[i + 1] += 0.085 * l;
        S.data[i + 2] += 0.095 * l;
      }
  }
  ART = S.mips();
  return ART;
}
/** The ship of the book: a long cigar of steel plates, a low platform, a pilot's cage, a lantern, a spur, a propeller. Axis along x, bow to the right. */
export function submarine(w, L = 9.6, R = 0.68, { lit = 1 } = {}) {
  const rad = (u) => R * Math.max(0, 1 - Math.abs(u) ** 2.5) ** 0.72;
  const steel = hex('6d93a0');
  const n = 26;
  w.push();
  w.rotateZ(-Math.PI / 2);
  for (let i = 0; i < n; i++) {
    const u0 = -1 + (2 * i) / n,
      u1 = -1 + (2 * (i + 1)) / n;
    w.use(M.iron, mul3(steel, 0.86 + (0.24 * ((i * 7) % 5)) / 4), i * 1.7);
    w.lathe(
      0,
      0,
      0,
      [
        [rad(u0) + 0.012, (u0 * L) / 2],
        [rad((u0 + u1) / 2) + 0.012, ((u0 + u1) * L) / 4],
        [rad(u1) + 0.012, (u1 * L) / 2 - 0.012],
        [rad(u1) - 0.004, (u1 * L) / 2],
      ],
      30,
      0.2,
    );
  }
  w.pop();
  const on = (x, el, out = 0) => {
    const q = rad((2 * x) / L) + out;
    return [x, Math.sin(el) * q, Math.cos(el) * q];
  };
  // window of the salon: iron shutters open, warm light, shapes of an organ, shelves and a lamp
  {
    const x0 = -1.75,
      x1 = 1.15,
      mid = 0.64,
      hh = 0.5;
    const el = (u, v) => {
      const q = Math.max(0, 1 - Math.abs(2 * u - 1) ** 5) ** 0.5;
      return mid + (2 * v - 1) * hh * q;
    };
    const X = (u) => x0 + (x1 - x0) * u;
    w.use(M.glow, hex('ffb45a'), 0, 1.15 * lit);
    patch(w, (u, v) => on(X(u), el(u, v), 0.02), 26, 6);
    w.use(M.brass, hex('e8b75c'), 1);
    const rim = [];
    for (let i = 0; i <= 26; i++) rim.push(on(X(i / 26), el(i / 26, 1), 0.03));
    for (let i = 26; i >= 0; i--) rim.push(on(X(i / 26), el(i / 26, 0), 0.03));
    tube(w, rim, 0.045, 6, { closed: true });
    for (const u of [0.25, 0.5, 0.75])
      tube(
        w,
        Array.from({ length: 6 }, (_, i) => on(X(u), el(u, i / 5), 0.035)),
        0.024,
        5,
      );
    w.use(M.matte, hex('5a2a12'), 1, 0.35);
    for (let i = 0; i < 6; i++) {
      const u = 0.55 + i * 0.026,
        h = 0.42 + 0.5 * Math.sin(((i + 0.5) / 6) * Math.PI);
      tube(w, [on(X(u), el(u, 0.06), 0.028), on(X(u), el(u, h), 0.028)], 0.022, 5);
    }
    for (const v of [0.3, 0.55]) tube(w, [on(X(0.06), el(0.06, v), 0.028), on(X(0.2), el(0.2, v), 0.028)], 0.016, 5);
    w.use(M.glow, hex('fff0c8'), 0, 2.2);
    w.sphere(...on(X(0.38), el(0.38, 0.62), 0.03), 0.055, 10, 8);
  }
  for (const x of [-3.55, -2.95, -2.35, 1.75, 2.35, 2.95, 3.5]) {
    const p = on(x, 0.62, 0.0);
    w.push();
    w.translate(...p);
    w.rotateX(Math.PI / 2 - 0.62);
    w.use(M.brass, hex('e8b75c'), x);
    w.lathe(
      0,
      -0.02,
      0,
      [
        [0.135, 0],
        [0.135, 0.05],
        [0.09, 0.05],
        [0.09, 0.02],
      ],
      14,
      0.2,
    );
    w.use(M.glow, hex('ffc878'), 0, 1.25 * lit);
    w.lathe(
      0,
      0.0,
      0,
      [
        [0.092, 0],
        [0.085, 0.035],
        [0, 0.04],
      ],
      14,
      0.2,
    );
    w.pop();
  }
  // platform, rail, pilot's cage, lantern
  w.use(M.iron, mul3(steel, 0.7), 5);
  w.box(0.1, R + 0.02, 0, 4.3, 0.12, 0.62, 0.04);
  w.use(M.brass, hex('d9a94f'), 2);
  for (const s of [-1, 1]) {
    rod(w, [-1.9, R + 0.36, s * 0.27], [2.1, R + 0.36, s * 0.27], 0.014, 5);
    for (let x = -1.9; x <= 2.11; x += 0.5) rod(w, [x, R + 0.06, s * 0.27], [x, R + 0.36, s * 0.27], 0.014, 5);
  }
  w.use(M.iron, mul3(steel, 0.95), 9);
  w.lathe(
    1.55,
    R + 0.06,
    0,
    [
      [0.27, 0],
      [0.26, 0.2],
      [0.17, 0.33],
      [0, 0.37],
    ],
    18,
    0.4,
  );
  w.use(M.glow, hex('ffd694'), 0, 1.4 * lit);
  for (const a of [-0.9, 0, 0.9, 1.8]) w.sphere(1.55 + Math.sin(a) * 0.23, R + 0.2, Math.cos(a) * 0.23, 0.062, 9, 7);
  w.use(M.iron, mul3(steel, 0.8), 3);
  w.lathe(
    -1.35,
    R + 0.06,
    0,
    [
      [0.17, 0],
      [0.15, 0.1],
      [0.05, 0.12],
      [0.05, 0.16],
    ],
    14,
    0.4,
  );
  w.use(M.glow, hex('dffcff'), 0, 3 * lit);
  w.sphere(-1.35, R + 0.36, 0, 0.13, 14, 10);
  w.use(M.brass, hex('d9a94f'), 3);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + 0.4;
    tube(
      w,
      Array.from({ length: 6 }, (_, k) => {
        const t = (k / 5) * Math.PI;
        return [-1.35 + Math.cos(a) * Math.sin(t) * 0.19, R + 0.36 - Math.cos(t) * 0.19, Math.sin(a) * Math.sin(t) * 0.19];
      }),
      0.012,
      4,
    );
  }
  // spur, side planes, rudder, propeller
  w.push();
  w.translate(L / 2 - 0.05, 0, 0);
  w.rotateZ(-Math.PI / 2);
  w.use(M.steel, hex('b8c4ca'), 1);
  w.lathe(
    0,
    -0.25,
    0,
    [
      [0.14, 0],
      [0.09, 0.25],
      [0, 0.95],
    ],
    3,
    0.1,
  );
  w.pop();
  w.use(M.iron, mul3(steel, 0.8), 4);
  for (const s of [-1, 1]) {
    w.push();
    w.translate(0.5, 0, s * (R + 0.18));
    w.rotateX(s * 0.05);
    w.box(0, 0, 0, 0.95, 0.05, 0.5, 0.02);
    w.pop();
  }
  w.push();
  w.translate(-L / 2 + 0.02, 0, 0);
  w.box(0, 0.24, 0, 0.42, 0.42, 0.05, 0.02);
  w.box(0, -0.24, 0, 0.42, 0.42, 0.05, 0.02);
  w.use(M.brass, hex('d9a94f'), 6);
  w.translate(-0.3, 0, 0);
  w.sphere(0, 0, 0, 0.1, 10, 8);
  for (let i = 0; i < 4; i++) {
    w.push();
    w.rotateX((i * Math.PI) / 2 + 0.5);
    w.translate(0, 0.32, 0);
    w.rotateY(0.7);
    w.scale(1, 1, 0.25);
    w.sphere(0, 0, 0, 0.24, 10, 8);
    w.pop();
  }
  w.pop();
}
/** Arm of the giant squid: from thick to thin, suckers on the inner side. */
function arm(w, pts, r0, r1, color, side, seed = 1, curl = 1) {
  const p = curve(pts, 0.22),
    n = p.length;
  w.use(M.wet, color, seed);
  tube(w, p, (t) => r0 + (r1 - r0) * t ** 0.85, 10);
  w.use(M.wet, mix3(color, hex('ffd9c0'), 0.72), seed + 3);
  for (let i = 2; i < n - 1; i += 1) {
    const t = i / (n - 1),
      r = r0 + (r1 - r0) * t ** 0.85,
      d = norm(sub(p[i + 1] ?? p[i], p[i - 1])),
      q = side(p[i], d);
    for (const s of [-0.42, 0.42]) {
      const b = [d[1] * q[2] - d[2] * q[1], d[2] * q[0] - d[0] * q[2], d[0] * q[1] - d[1] * q[0]];
      const dir = norm(add(q, b, s));
      w.push();
      w.translate(p[i][0] + dir[0] * r * 0.95, p[i][1] + dir[1] * r * 0.95, p[i][2] + dir[2] * r * 0.95);
      w.sphere(0, 0, 0, r * 0.3, 6, 3);
      w.pop();
    }
  }
}
function jelly(w, x, z, c, seed, on = 1) {
  const col = hex(c);
  w.use(M.brass, hex('c9973f'), 1);
  w.lathe(
    x,
    0,
    z,
    [
      [0.64, 0],
      [0.64, 0.06],
      [0.58, 0.1],
      [0.5, 0.1],
    ],
    26,
    0.3,
  );
  w.use(M.glow, mul3(col, 0.5), 0, 0.5);
  w.lathe(
    x,
    0.05,
    z,
    [
      [0.5, 0],
      [0.5, 0.03],
      [0, 0.03],
    ],
    26,
    0.3,
  );
  w.use(M.jelly, mix3(col, [1, 1, 1], 0.2), seed, 0.22 * on);
  w.lathe(
    x,
    0,
    z,
    [
      [0.36, 0.62],
      [0.54, 0.54],
      [0.63, 0.6],
      [0.62, 0.74],
      [0.54, 0.96],
      [0.36, 1.13],
      [0.16, 1.2],
      [0, 1.22],
    ],
    30,
    -1,
  );
  w.use(M.glow, mix3(col, [1, 1, 1], 0.45), 0, 1.0 * on);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + seed;
    w.push();
    w.translate(x + Math.cos(a) * 0.2, 1.13, z + Math.sin(a) * 0.2);
    w.scale(1, 0.35, 1);
    w.sphere(0, 0, 0, 0.1, 10, 6);
    w.pop();
  }
  w.use(M.jelly, mix3(col, [1, 1, 1], 0.4), seed + 1, 0.4 * on);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + seed;
    tube(
      w,
      [0, 1, 2, 3].map((k) => [x + Math.cos(a) * (0.56 - 0.02 * k) + 0.03 * Math.sin(k * 2 + i), 0.6 - k * 0.17, z + Math.sin(a) * (0.56 - 0.02 * k)]),
      (t) => 0.035 - 0.022 * t,
      5,
    );
  }
  w.sprites.push({ at: [x, 0.75, z], r: 1.75, c: mul3(col, 0.55), a: 0.55 * on, pow: 2.2, bias: 1.6 });
}
function coralTree(w, r, x, y, z, s, c, seed, flat = 0) {
  const go = (p, d, l, rad, k) => {
    const q = add(p, d, l);
    w.use(M.wet, mix3(c, hex('ffffff'), 0.1 * (4 - k) * 0.35), seed);
    tube(w, [p, q], (t) => rad * (1 - 0.25 * t), 5, { caps: false });
    if (k === 0) {
      w.sphere(...q, rad * 0.95, 5, 4);
      return;
    }
    for (let i = 0; i < 2 + (r() < 0.35 ? 1 : 0); i++)
      go(
        q,
        norm([d[0] + sp(r, -0.75, 0.75), Math.max(0.15, d[1] + sp(r, -0.2, 0.3)), d[2] + sp(r, -0.75, 0.75) * (1 - flat)]),
        l * sp(r, 0.68, 0.86),
        rad * 0.74,
        k - 1,
      );
  };
  go([x, y, z], [0, 1, 0], 0.34 * s, 0.085 * s, 3);
}
function anemone(w, r, x, z, s, c, tip) {
  w.use(M.wet, mul3(c, 0.7), 2);
  w.lathe(
    x,
    0,
    z,
    [
      [0.62 * s, 0],
      [0.5 * s, 0.2 * s],
      [0.52 * s, 0.42 * s],
      [0.4 * s, 0.5 * s],
      [0, 0.42 * s],
    ],
    20,
    -1,
  );
  for (let i = 0; i < 28; i++) {
    const a = i * 2.399,
      d = 0.5 * s * Math.sqrt((i + 0.5) / 28),
      h = sp(r, 0.35, 0.55) * s;
    const b = [x + Math.cos(a) * d * 0.8, 0.4 * s, z + Math.sin(a) * d * 0.8],
      e = [x + Math.cos(a) * d * 1.6, 0.4 * s + h * (1 - (0.35 * d) / s), z + Math.sin(a) * d * 1.6];
    w.use(M.wet, mix3(c, tip, 0.3), i);
    tube(w, [b, [(b[0] + e[0]) / 2, b[1] + h * 0.7, (b[2] + e[2]) / 2], e], (t) => (0.065 - 0.02 * t) * s, 5, { caps: false });
    w.use(M.glow, tip, 0, 0.8);
    w.sphere(...e, 0.06 * s, 6, 4);
  }
}
function kelp(w, r, x, z, h, s = 1, y = -0.3) {
  const lean = sp(r, -0.4, 0.4),
    ph = r() * 6;
  const stem = Array.from({ length: 12 }, (_, i) => {
    const t = i / 11;
    return [x + lean * t * t * h * 0.4 + 0.16 * Math.sin(t * 6 + ph), y + t * h, z + 0.12 * Math.cos(t * 5 + ph)];
  });
  w.use(M.leaf, hex('4f7a34'), 1);
  tube(w, stem, (t) => 0.04 * s * (1 - 0.5 * t), 5);
  for (let i = 1; i < 11; i++)
    for (const sd of [-1, 1]) {
      const p = stem[i],
        c = mix3(hex('6fc05a'), hex('d9dc5a'), r()),
        l = sp(r, 0.45, 0.8) * s,
        tw = sp(r, -0.6, 0.6);
      w.use(M.leaf, c, i * 3 + sd);
      patch(
        w,
        (u, v) => {
          const q = (v - 0.5) * 0.2 * s * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.92));
          return [p[0] + sd * u * l * Math.cos(tw), p[1] + 0.22 * Math.sin(u * 2.6) * l + q, p[2] + u * l * Math.sin(tw) + q * 0.4];
        },
        5,
        1,
      );
    }
}
function column(w, x, y, z, h, s = 1, top = true, seed = 1) {
  const c = hex('c9cbb4');
  w.use(M.stone, c, seed);
  w.box(x, y + 0.05 * s, z, 0.62 * s, 0.1 * s, 0.62 * s, 0.02);
  const n = 24;
  w.lathe(
    x,
    y + 0.1 * s,
    z,
    [
      [0.28 * s, 0],
      [0.24 * s, 0.05],
      [0.205 * s, h * 0.95],
      [0.2 * s, h],
    ],
    n,
    0.4,
  );
  w.use(M.stone, mul3(c, 0.62), seed + 2);
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    rod(
      w,
      [x + Math.cos(a) * 0.238 * s, y + 0.18 * s, z + Math.sin(a) * 0.238 * s],
      [x + Math.cos(a) * 0.202 * s, y + 0.1 * s + h * 0.97, z + Math.sin(a) * 0.202 * s],
      0.014 * s,
      4,
    );
  }
  if (top) {
    w.use(M.stone, mul3(c, 1.05), seed + 5);
    w.lathe(
      x,
      y + 0.1 * s + h,
      z,
      [
        [0.2 * s, 0],
        [0.3 * s, 0.1 * s],
        [0.3 * s, 0.13 * s],
      ],
      18,
      0.3,
    );
    w.box(x, y + 0.1 * s + h + 0.18 * s, z, 0.66 * s, 0.1 * s, 0.66 * s, 0.02);
  }
}
function clamShell(w, x, z, turn, open, s = 1) {
  w.push();
  w.translate(x, 0, z);
  w.rotateY(turn);
  w.scale(s);
  const shell = (sign, c0, c1, tilt, y) => {
    w.push();
    w.translate(0, y, -0.42);
    w.rotateX(tilt);
    w.use(M.ceramic, c0, 2);
    const f = (u, v, th) => {
      const a = (u - 0.5) * 2.7,
        rib = 1 + 0.07 * Math.cos(a * 11),
        d = v * (0.98 + 0.02 * Math.cos(a * 11)) * 1.0;
      return [
        Math.sin(a) * d * 0.95,
        sign * (0.34 * Math.sqrt(Math.max(0, 1 - v * v)) * rib * 0.9 + 0.05 * Math.cos(a * 11) * v) + th,
        0.05 + Math.cos(a) * d * 0.88 + 0.1,
      ];
    };
    patch(w, (u, v) => f(u, v, sign * 0.04), 36, 5);
    w.use(M.ceramic, c1, 4);
    patch(
      w,
      (u, v) => {
        const p = f(u, v * 0.97, 0);
        return [p[0], p[1] - sign * 0.035, p[2]];
      },
      36,
      5,
    );
    w.use(M.wet, hex('8f5fd0'), 6, 0.25);
    tube(
      w,
      Array.from({ length: 45 }, (_, i) => {
        const p = f(i / 44, 0.93, 0);
        return [p[0], p[1] - sign * 0.03, p[2]];
      }),
      0.05,
      6,
    );
    w.pop();
  };
  shell(-1, hex('c8b8a4'), hex('f4d9d8'), 0.0, 0.4);
  shell(1, hex('d8c8b2'), hex('f7e0de'), -open, 0.46);
  w.use(M.ceramic, hex('f7f2ea'), 1, 0.35);
  w.sphere(0, 0.42, 0.02, 0.24, 20, 14);
  w.pop();
  w.sprites.push({ at: [x + Math.sin(turn) * 0.35, 0.55, z + Math.cos(turn) * 0.35], r: 1.5, c: [0.95, 0.85, 0.95], a: 0.55, pow: 2.4, bias: 1.4 });
}
export function scene({
  screen = { width: 360, height: 640 },
  area = { x: 0, y: 62, width: 360, height: 556 },
  pitch = 52,
  converge = 0.66,
  trail = true,
} = {}) {
  const w = new World(),
    r = rng(8);
  const steel = hex('17404c'),
    brass = hex('dba94e');
  // bed of the sea around the table
  {
    const cr = w.cast;
    w.cast = false;
    const Y = (x, z) => -0.25 + 0.14 * Math.sin(x * 0.9 + z * 0.6) + 0.1 * Math.sin(z * 1.7 - x * 0.4) - 0.16 * Math.max(0, 1.5 - z) ** 1.35;
    const nx = 44,
      nz = 44;
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x0 = -13 + (i * 26) / nx,
          x1 = x0 + 26 / nx,
          z0 = 24 - (j * 33) / nz,
          z1 = z0 - 33 / nz;
        const V = (x, z) => [x, Y(x, z), z],
          e = 0.05,
          N = (x, z) => norm([-(Y(x + e, z) - Y(x - e, z)) / (2 * e), 1, -(Y(x, z + e) - Y(x, z - e)) / (2 * e)]);
        w.use(M.earth, mix3(hex('4f8f86'), hex('1c5a66'), Math.min(1, Math.max(0, (3 - z0) / 8))), 2);
        w.quad(V(x0, z0), V(x1, z0), V(x1, z1), V(x0, z1), N(x0, z0), N(x1, z0), N(x1, z1), N(x0, z1));
      }
    w.cast = cr;
  }
  ground(w, chart(), M.lacquer, hex('0d4a63'));
  frame(w, { wood: steel, brass });
  w.use(M.brass, brass, 4);
  for (let i = 0; i <= 24; i++) {
    const a = (i * Math.PI) / 24;
    w.sphere(Math.cos(a) * 5.31, 0.86, 5 - Math.sin(a) * 5.31, 0.06, 8, 5);
  }
  for (const s of [-1, 1]) for (let z = 6; z < 21.2; z += 0.75) w.sphere(s * 5.31, 0.86, z, 0.06, 6, 3);
  wall(
    w,
    [
      [LANE, 4.7],
      [LANE, 21.4],
    ],
    0.55,
    0.13,
    M.iron,
    steel,
    { top: [M.brass, brass] },
  );
  // reef on the left, inner side of the arch
  const stone = hex('5f7f86');
  const reef = (pts, s0, s1) => {
    for (const [x, z] of pts) {
      w.push();
      w.translate(x, 0, z);
      w.rotateY(r() * 6);
      w.scale(sp(r, s0, s1), sp(r, s0, s1) * 1.0, sp(r, s0, s1));
      w.use(M.rock, mix3(stone, hex('3d6470'), r()), r() * 50);
      w.lump(0, 0.25, 0, 0.6, (r() * 99) | 0, 11, 8, 0.24);
      w.pop();
      if (r() < 0.75)
        coralTree(
          w,
          r,
          x + sp(r, -0.12, 0.12),
          0.32,
          z + sp(r, -0.1, 0.1),
          sp(r, 0.55, 0.85),
          hex(['ff7a6a', 'ffb04a', 'e85a9a', 'b57ae8'][(r() * 4) | 0]),
          r() * 9,
        );
    }
  };
  reef(
    [
      [-3.98, 5.1],
      [-3.98, 5.8],
      [-4.0, 6.5],
      [-3.98, 7.2],
      [-3.95, 7.9],
      [-3.8, 8.5],
      [-3.5, 9.05],
    ],
    0.42,
    0.6,
  );
  reef(arcPts([0, 5], 4, 178, 128, 6), 0.42, 0.58);
  // gate of Atlantis over the left lane, ruins outside
  column(w, -4.95, 0, 6.4, 1.0, 0.62, true, 1);
  column(w, -3.98, 0, 6.4, 1.0, 0.62, true, 2);
  w.use(M.stone, hex('c9cbb4'), 7);
  w.box(-4.46, 1.28, 6.4, 1.5, 0.16, 0.4, 0.03);
  column(w, -6.6, -0.2, 3.9, 3.0, 1.35, true, 3);
  column(w, -7.0, -0.2, 6.6, 1.7, 1.35, false, 4);
  w.push();
  w.translate(-6.7, 0.2, 9.2);
  w.rotateY(0.5);
  w.rotateZ(1.45);
  column(w, 0, 0, 0, 1.9, 1.25, true, 5);
  w.pop();
  // ship and squid behind the arch
  w.push();
  w.translate(0.15, 1.95, -0.35);
  w.rotateY(-0.27);
  submarine(w);
  w.pop();
  // ramp to the bow: steel, brass edges, lights
  {
    const pts = curve(T.hatch.path, 0.3),
      wd = 0.56;
    for (let i = 0; i + 1 < pts.length; i++)
      along(w, pts[i], pts[i + 1], (l) => {
        w.use(M.iron, mul3(hex('6f97a3'), 0.85 + 0.2 * (i % 2)), i);
        w.box(0, -0.05, 0, wd * 2, 0.08, l * 0.96, 0.015);
      });
    const side = (sd, dy) =>
      pts.map((p, i) => {
        const q = pts[Math.min(pts.length - 1, i + 1)],
          o = pts[Math.max(0, i - 1)],
          d = norm([q[0] - o[0], 0, q[2] - o[2]]);
        return [p[0] + d[2] * wd * sd, p[1] + dy, p[2] - d[0] * wd * sd];
      });
    for (const sd of [-1, 1]) {
      w.use(M.brass, brass, 2);
      tube(w, side(sd, 0.34), 0.045, 6);
      tube(w, side(sd, 0.0), 0.045, 6);
      side(sd, 0.17).forEach((p, i) => {
        if (i % 3 === 0) w.cylinder(p[0], p[1], p[2], 0.032, 0.34, 6, 0.008);
      });
    }
    pts.forEach((p, i) => {
      if (i % 3 !== 1 || i > pts.length - 2) return;
      w.use(M.glow, hex('ffd27a'), 0, 1.3);
      w.push();
      w.translate(p[0], p[1] + 0.02, p[2]);
      w.sphere(0, 0, 0, 0.065, 8, 5);
      w.pop();
      w.sprites.push({ at: [p[0], p[1] + 0.1, p[2]], r: 0.42, c: [0.9, 0.55, 0.18], a: 0.55, pow: 2 });
    });
    for (const i of [9, 15, 21]) {
      const p = pts[Math.min(pts.length - 1, i)];
      for (const s of [-1, 1]) {
        w.use(M.iron, steel, i);
        w.cylinder(p[0] + s * 0.42, p[1] / 2 - 0.05, p[2], 0.06, p[1], 8, 0.01);
      }
    }
  }
  wall(
    w,
    [
      [4.2, 4.7],
      [2.95, 5.55],
    ],
    0.4,
    0.12,
    M.iron,
    hex('2d5f6b'),
    { top: [M.brass, brass] },
  );
  // glass tube of the lock: hoops and rods
  {
    const pts = curve(T.lock.path, 0.24);
    const c = hex('bfeef0');
    const N = pts.length;
    for (const a of [0.35, 1.57, 2.79, 4.0, 5.4]) {
      w.use(M.glass, c, 1, 0.1);
      tube(
        w,
        pts.map((p, i) => {
          const q = pts[Math.min(N - 1, i + 1)],
            o = pts[Math.max(0, i - 1)],
            d = norm(sub(q, o)),
            sd = norm([d[2], 0, -d[0]]),
            up = [d[1] * sd[2] - d[2] * sd[1], d[2] * sd[0] - d[0] * sd[2], d[0] * sd[1] - d[1] * sd[0]].map((v) => -v);
          return [0, 1, 2].map((k) => p[k] + (k === 1 ? 0.34 : 0) + sd[k] * Math.cos(a) * 0.4 + up[k] * Math.sin(a) * 0.4);
        }),
        0.016,
        4,
      );
    }
    for (let i = 1; i < N; i += 4) {
      const p = pts[i],
        q = pts[Math.min(N - 1, i + 1)],
        o = pts[i - 1],
        d = norm(sub(q, o)),
        sd = norm([d[2], 0, -d[0]]),
        up = [d[1] * sd[2] - d[2] * sd[1], d[2] * sd[0] - d[0] * sd[2], d[0] * sd[1] - d[1] * sd[0]].map((v) => -v);
      w.use(M.brass, brass, i);
      tube(
        w,
        Array.from({ length: 16 }, (_, j) => {
          const a = (j * Math.PI) / 8;
          return [0, 1, 2].map((k) => p[k] + (k === 1 ? 0.34 : 0) + sd[k] * Math.cos(a) * 0.42 + up[k] * Math.sin(a) * 0.42);
        }),
        0.03,
        5,
        { closed: true },
      );
    }
    for (let i = 0; i < 26; i++) {
      const p = pts[(r() * N) | 0];
      w.sprites.push({ at: [p[0] + sp(r, -0.25, 0.25), p[1] + sp(r, 0.15, 0.6), p[2]], r: sp(r, 0.04, 0.09), c: [0.5, 0.9, 0.95], a: 0.8, pow: 0.6 });
    }
    for (const k of [0.38, 0.62, 0.84]) {
      const p = pts[Math.round(k * (N - 1))];
      w.use(M.brass, brass, 1);
      w.cylinder(p[0], p[1] / 2, p[2], 0.05, p[1], 8, 0.01);
    }
  }
  // jellyfish, plating, clam, coral, anemone
  jelly(w, ...T.jelly1.at, 'ff5fae', 0.3);
  jelly(w, ...T.jelly2.at, '7a8cff', 1.1);
  jelly(w, ...T.jelly3.at, '36e0e8', 2.0);
  {
    const [a, b] = T.plates.p;
    w.push();
    w.translate((a[0] + b[0]) / 2, 0, a[1] - 0.22);
    w.use(M.iron, hex('8fb3bd'), 2);
    w.rotateZ(Math.PI / 2);
    w.scale(1, 1, 0.7);
    w.lathe(
      0,
      -0.72,
      0,
      [
        [0, 0],
        [0.42, 0.06],
        [0.56, 0.3],
        [0.56, 1.14],
        [0.42, 1.38],
        [0, 1.44],
      ],
      22,
      0.1,
    );
    w.pop();
    w.use(M.brass, brass, 3);
    for (let i = 0; i < 7; i++) for (const y of [0.2, 0.42]) w.sphere(a[0] + 0.12 + i * 0.195, y, a[1] + 0.14 - (y - 0.2) * 0.22, 0.036, 7, 5);
    lampDisc(w, -0.25, 5.62, 0.2, 'ffc400', 0.0);
  }
  clamShell(w, T.pearl.at[0] - 0.08, T.pearl.at[1] + 0.12, 0.35, 0.95, 1.12);
  {
    const [a, b] = T.coral.p,
      mx = (a[0] + b[0]) / 2,
      mz = (a[1] + b[1]) / 2;
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6,
        x = a[0] + (b[0] - a[0]) * t - 0.22,
        z = a[1] + (b[1] - a[1]) * t - 0.22;
      w.push();
      w.translate(x, 0, z);
      w.scale(0.42, 0.36, 0.36);
      w.use(M.rock, hex('5f7f86'), i);
      w.lump(0, 0.2, 0, 0.7, i + 5, 10, 7, 0.2);
      w.pop();
      coralTree(w, r, x, 0.2, z, sp(r, 0.95, 1.35), hex(['ff5d5d', 'ff9f45', 'ff6fae', 'ffd05a', 'ff5d5d', 'c77dff'][i]), i, 0.3);
    }
    rod(w, [a[0], 0.32, a[1]], [b[0], 0.32, b[1]], 0.05);
    w.sprites.push({ at: [mx, 0.6, mz], r: 1.3, c: [0.9, 0.35, 0.25], a: 0.4, pow: 2, bias: 1.2 });
  }
  {
    const [a, b] = T.anemone.p;
    for (const t of [0.2, 0.62, 0.98])
      anemone(w, r, a[0] + (b[0] - a[0]) * t + 0.3, a[1] + (b[1] - a[1]) * t - 0.34, t === 0.62 ? 0.78 : 0.6, hex('7fbf5a'), hex('eaff9a'));
    w.sprites.push({ at: [3.8, 0.7, 12.2], r: 1.3, c: [0.5, 0.75, 0.2], a: 0.35, pow: 2, bias: 1.2 });
  }
  wall(w, arcPts([0, 8.65], 5, 180, 220.5, 10), 0.42, 0.1, M.iron, steel, { top: [M.brass, brass] });
  wall(w, arcPts([-0.8, 8.65], 5, 319.5, 360, 10), 0.42, 0.1, M.iron, steel, { top: [M.brass, brass] });
  // the squid wakes up: two arms over the arch, on the left, the eye in the haze
  const skin = hex('b5483f');
  arm(
    w,
    [
      [-3.4, 0.2, -2.8],
      [-3.9, 2.4, -2.6],
      [-3.3, 3.9, -1.9],
      [-2.2, 3.7, -0.7],
      [-1.9, 2.6, 0.35],
      [-2.35, 1.6, 0.9],
      [-3.0, 1.75, 1.05],
      [-3.05, 2.35, 0.8],
    ],
    0.36,
    0.05,
    skin,
    (p, d) => norm([0.2, -0.75, 0.6]),
    2,
  );
  arm(
    w,
    [
      [-1.6, 0.0, -3.2],
      [-1.2, 2.6, -3.1],
      [-0.3, 4.2, -2.6],
      [0.8, 4.35, -2.1],
      [1.55, 3.6, -1.8],
      [1.35, 3.05, -1.7],
      [0.9, 3.25, -1.7],
    ],
    0.32,
    0.05,
    skin,
    (p, d) => norm([0.1, -0.9, 0.5]),
    5,
  );
  arm(
    w,
    [
      [-5.6, -0.2, -1.4],
      [-6.3, 1.8, -0.9],
      [-6.2, 2.9, 0.4],
      [-5.5, 2.4, 1.6],
      [-5.1, 1.35, 2.2],
      [-5.35, 1.0, 2.9],
      [-5.9, 1.3, 3.1],
    ],
    0.34,
    0.05,
    skin,
    (p, d) => norm([0.6, -0.5, 0.6]),
    7,
  );
  // lower third
  for (const s of [0, 1]) sling(w, s, { top: hex('b5483f'), line: hex('ffd98a'), wood: steel, brass, rope: hex('e9efe6') });
  shoulders(w, { mat: M.iron, color: steel });
  for (const [x, z, s, c] of [
    [-4.62, 13.75, 0.95, 'ff7a6a'],
    [-4.62, 14.75, 0.7, 'ffb04a'],
    [3.82, 13.75, 0.9, 'c77dff'],
    [3.82, 14.8, 0.7, 'ff6fae'],
  ])
    coralTree(w, r, x, 0.42, z, s, hex(c), x + z, 0.4);
  for (const [s, a] of [
    [-1, 0],
    [1, 1],
  ])
    flipper(w, s, a, { body: hex('f06a1f'), inlay: hex('ffc45a') });
  apron(w, steel, brass, hex('143843'), {
    enamel: hex('0c3a55'),
    glow: 0.12,
    icon: (q, x, y, z) => {
      q.push();
      q.translate(x, y, z + 0.1);
      q.rotateX(-Math.PI / 2);
      q.use(M.enamel, hex('f2b8a8'), 2);
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.42;
        q.push();
        q.translate(0, -0.26, 0);
        q.rotateZ(-a);
        q.plate(
          [
            [-0.03, 0.02],
            [0.03, 0.02],
            [0.105, 0.56],
            [0.06, 0.63],
            [0, 0.65],
            [-0.06, 0.63],
            [-0.105, 0.56],
          ],
          0.04,
          0.012,
        );
        q.pop();
      }
      q.plate(
        [
          [-0.13, -0.32],
          [0.13, -0.32],
          [0.08, -0.2],
          [-0.08, -0.2],
        ],
        0.04,
        0.012,
      );
      q.pop();
      q.use(M.glow, hex('fff4e4'), 0, 0.9);
      q.sphere(x, y + 0.07, z + 0.16, 0.12, 14, 10);
    },
  });
  launcher(w, brass);
  // plants and fish around
  for (const [x, z, h] of [
    [-6.7, 1.0, 4.6],
    [-7.4, 2.4, 5.4],
    [6.5, 0.6, 4.4],
    [7.2, 1.9, 5.6],
    [6.3, 4.6, 3.0],
    [7.0, 7.4, 3.4],
    [-6.3, 12.6, 1.8],
    [6.4, 11.4, 2.0],
    [8.2, 4.2, 4.4],
  ])
    kelp(w, r, x, z, h, sp(r, 0.9, 1.25));
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1,
      x = s * sp(r, 6.1, 7.4),
      z = sp(r, 8, 18);
    w.push();
    w.translate(x, -0.2, z);
    w.scale(sp(r, 0.3, 0.75));
    w.use(M.rock, mix3(stone, hex('2f5561'), r()), i);
    w.lump(0, 0.3, 0, 0.7, i + 40, 10, 7, 0.22);
    w.pop();
    if (i % 3 === 1) coralTree(w, r, x, 0.05, z, sp(r, 0.9, 1.3), hex(['ff7a6a', 'ffb04a', 'c77dff'][Math.floor(i / 3) % 3]), i);
  }
  {
    const q = rng(21);
    for (let i = 0; i < 34; i++) {
      const t = q(),
        x = 1.6 + t * 5.6 + sp(q, -0.4, 0.4),
        y = 4.0 - t * 0.9 + sp(q, -0.55, 0.55),
        z = -4.2 + sp(q, -0.8, 0.8),
        s = sp(q, 0.1, 0.17);
      w.push();
      w.translate(x, y, z);
      w.rotateY(sp(q, -0.35, 0.35));
      w.rotateX(-0.5);
      w.use(M.steel, hex('9fd4d8'), i);
      w.plate(
        [
          ...Array.from({ length: 8 }, (_, k) => {
            const a = (k * Math.PI) / 4 + 0.39;
            return [-Math.cos(a) * s * 1.25, Math.sin(a) * s * 0.5];
          }),
        ],
        0.05,
        0.015,
      );
      w.plate(
        [
          [s * 1.05, 0],
          [s * 1.75, s * 0.5],
          [s * 1.55, 0],
          [s * 1.75, -s * 0.5],
        ],
        0.03,
        0.005,
      );
      w.pop();
    }
  }
  // light of the lantern, bubbles
  {
    const c = Math.cos(-0.27),
      s0 = Math.sin(-0.27);
    const at = (x, y, z) => [0.15 + x * c + z * s0, 1.95 + y, -0.35 - x * s0 + z * c];
    w.sprites.push({ at: at(-1.35, 1.04, 0), r: 1.5, c: [0.75, 1.15, 1.25], a: 0.9, pow: 2.6 });
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      w.sprites.push({ at: at(-1.0 + t * 8.2, 1.04 + t * 0.55, 0), r: 0.22 + t * 1.15, c: [0.3, 0.55, 0.58], a: 0.3 * (1 - t) ** 1.2, pow: 1.4 });
    }
    w.sprites.push({ at: at(-0.3, 0.1, 0.9), r: 2.3, c: [1, 0.55, 0.18], a: 0.42, pow: 2, bias: 2.2 });
    for (let i = 0; i < 40; i++) {
      const left = i < 18;
      w.sprites.push({
        at: left ? [sp(r, -3.6, -2.4), sp(r, 0.6, 5.5), sp(r, 5, 6.4)] : [sp(r, -6, 6), sp(r, 0.5, 5.5), sp(r, -3, 2)],
        r: sp(r, 0.03, 0.09),
        c: [0.55, 0.95, 1.0],
        a: 0.7,
        pow: 0.5,
      });
    }
  }
  // lights
  const G = 'ffc400',
    A = 'ff5a2a',
    C = '35e0ff';
  const arrow = (x, z, tx, tz, on, c = G, k = 0.34) => lampDisc(w, x, z, k, c, on, { shape: ARROW, turn: Math.atan2(-(tx - x), -(tz - z)) });
  arrow(-2.35, 8.65, -3.0, 6.6, 1);
  arrow(-4.42, 9.35, -4.5, 7, 0.9, C, 0.28);
  arrow(3.55, 9.9, 3.58, 8, 0, A);
  arrow(-3.1, 13.0, -4.4, 12.4, 0.9, C, 0.28);
  arrow(-0.25, 6.6, -0.25, 5, 0, A, 0.28);
  [
    [-1.3, 14.15],
    [-0.7, 13.98],
    [-0.1, 13.98],
    [0.5, 14.15],
  ].forEach(([x, z], i) => lampDisc(w, x, z, 0.21, i < 1 ? '5fd08a' : i === 1 ? G : 'd9e2ea', i < 1 ? 0.8 : i === 1 ? 1 : 0));
  for (const s of [-1, 1]) lampDisc(w, -0.4 + s * 3.37, 14.75, 0.19, '58c6e8', s < 0 ? 0.9 : 0);
  lampDisc(w, -0.4, 20.35, 0.26, 'ff9a4a', 0.85);
  const B = [-1.35, 0, 11.1];
  // in deep water the ball carries its own light, over a dark disc: it must be the brightest thing of the lower half
  w.sprites.push({ at: [B[0], 0.03, B[2]], r: 0.95, c: [0.0, 0.03, 0.06], a: 0.7, pow: 1.1, add: false });
  ball(w, ...B, { trail: null, glow: 0.55, color: hex('f6fafa') });
  if (trail)
    for (let i = 1; i < 12; i++) {
      const p = [B[0] + 0.17 * i, 0.36, B[2] + 0.36 * i];
      w.sprites.push({ at: p, r: 0.42 - i * 0.02, c: [0.25, 0.75, 0.85], a: 0.55 * (1 - i / 12), pow: 1.1 });
      for (let k = 0; k < 2; k++)
        w.sprites.push({
          at: [p[0] + sp(r, -0.25, 0.25), 0.36 + sp(r, 0, 0.5), p[2] + sp(r, -0.2, 0.2)],
          r: sp(r, 0.03, 0.08),
          c: [0.6, 1.0, 1.05],
          a: 0.75 * (1 - i / 13),
          pow: 0.5,
        });
    }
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
export const shot = (px = 1.2, o = {}, map = 1536) => {
  const { w, cam, pose } = scene(o);
  const mood = { ...(o.shallows ? SHALLOWS : DEEP) };
  mood.background = water(o.shallows ? WATER.shallow : WATER.deep);
  mood.flashes = [
    { at: [-0.4, 2.0, 1.4], color: [2.6, 1.35, 0.45], r: 1.7 },
    { at: [-2.9, 0.9, 6.7], color: [1.2, 0.95, 1.05], r: 0.7 },
  ];
  const im = render(w, cam, mood, { px, mapSize: map, box: [-7, -0.4, -4, 7, 5.5, 22.4], hbox: [-6, -5, 6, 22.6] });
  console.log(im.stats, 'scale', pose.scale.toFixed(1));
  return im;
};
if (process.argv[1]?.endsWith('twenty-thousand-leagues.mjs'))
  png(shot(Number(process.argv[2] ?? 1.2), { shallows: process.argv[4] === 'shallows' }), process.argv[3] ?? 'twenty-thousand-leagues.png');
