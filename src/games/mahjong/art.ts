/**
 * Tile face drawings: 55 three-depth motifs in face units (x in -1..1, y in -1.28..1.28, y down).
 * Shared flat geometry helper: outline(mark: Mark, sides?: number): readonly (readonly Point2[])[]
 * Returns convex polygons with positive signed area (matching gl3d/shapes.ts triangulate, CCW in math coords with y down).
 */
import type { Digit, Kind } from './tiles';

export type Ink =
  | 'blue' | 'orange' | 'red' | 'teal' | 'green' | 'gold' | 'purple' | 'pink' | 'brown' | 'ink'
  | 'pale' | 'dot' | 'face';

export type Depth = 0 | 1 | 2;

/** Later marks within a depth layer lie over earlier ones; `turn` is clockwise in radians. */
export type Mark =
  | { shape: 'disc'; x: number; y: number; r: number; ink: Ink; d: Depth }
  | { shape: 'ring'; x: number; y: number; r: number; w: number; ink: Ink; d: Depth }
  | { shape: 'bar'; x: number; y: number; w: number; h: number; ink: Ink; d: Depth; turn: number; radius?: number }
  | { shape: 'tip'; x: number; y: number; w: number; h: number; ink: Ink; d: Depth; turn: number }
  | { shape: 'petal'; x: number; y: number; w: number; h: number; ink: Ink; d: Depth; turn: number; pinch: number }
  | { shape: 'arc'; x: number; y: number; rx: number; ry: number; from: number; to: number; w: number; ink: Ink; d: Depth; cap: 'flat' | 'round' | 'taper' }
  | { shape: 'taper'; x1: number; y1: number; x2: number; y2: number; w1: number; w2: number; ink: Ink; d: Depth };

export type Point2 = readonly [number, number];

/** Share of half tile width reserved for the drawing inside the recessed carving bed. */
export const ART_SCALE = 0.84;

const PI = Math.PI;
const cross = (a: Point2, b: Point2, c: Point2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function orient(pts: readonly Point2[]): Point2[] {
  const n = pts.length;
  const area = pts.reduce((s, a, i) => {
    const b = pts[(i + 1) % n] ?? a;
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0);
  return area < 0 ? [...pts].reverse() : [...pts];
}

function pushQuad(out: Point2[][], raw: readonly [Point2, Point2, Point2, Point2]): void {
  const [a, b, c, d] = orient(raw);
  const c0 = cross(a, b, c);
  const c1 = cross(b, c, d);
  const c2 = cross(c, d, a);
  const c3 = cross(d, a, b);
  if (c0 > 1e-9 && c1 > 1e-9 && c2 > 1e-9 && c3 > 1e-9) out.push([a, b, c, d]);
  else if (c0 > 1e-9 && c2 > 1e-9) out.push([a, b, c], [c, d, a]);
  else if (c1 > 1e-9 && c3 > 1e-9) out.push([b, c, d], [d, a, b]);
}

function discPoly(cx: number, cy: number, r: number, n: number): Point2[] {
  return Array.from({ length: n }, (_, k) => {
    const a = (k * 2 * PI) / n;
    return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  });
}

function rotAt(cx: number, cy: number, turn: number): (lx: number, ly: number) => Point2 {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return (lx, ly) => [cx + lx * c - ly * s, cy + lx * s + ly * c];
}

/** Decomposes a mark into convex polygons with positive signed area in face coordinates. */
export function outline(mark: Mark, sides?: number): readonly (readonly Point2[])[] {
  const n = Math.max(6, Math.round(sides ?? ((mark.shape === 'disc' || mark.shape === 'ring') && mark.r > 0.3 ? 20 : 12)));
  if (mark.shape === 'disc') return mark.r > 0 ? [discPoly(mark.x, mark.y, mark.r, n)] : [];
  if (mark.shape === 'ring') {
    if (mark.r <= 0) return [];
    if (mark.r <= 0.01) return [discPoly(mark.x, mark.y, mark.r, n)];
    const rIn = Math.max(0.01, mark.r - mark.w);
    if (rIn >= mark.r) return [];
    const out: Point2[][] = [];
    let pO: Point2 | null = null;
    let pI: Point2 | null = null;
    for (let k = 0; k <= n; k++) {
      const a = (k * 2 * PI) / n;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      const o: Point2 = [mark.x + mark.r * sa, mark.y - mark.r * ca];
      const inn: Point2 = [mark.x + rIn * sa, mark.y - rIn * ca];
      if (pO && pI) pushQuad(out, [pO, o, inn, pI]);
      pO = o;
      pI = inn;
    }
    return out;
  }
  if (mark.shape === 'bar') {
    const hx = mark.w / 2;
    const hy = mark.h / 2;
    const rot = rotAt(mark.x, mark.y, mark.turn);
    const cr = Math.min(mark.radius ?? 0.22 * Math.min(mark.w, mark.h), hx * 0.999, hy * 0.999);
    if (cr <= 1e-4) return [orient([rot(-hx, -hy), rot(hx, -hy), rot(hx, hy), rot(-hx, hy)])];
    const q = Math.max(1, Math.round(n / 4));
    const corners: readonly (readonly [number, number, number])[] = [
      [hx - cr, hy - cr, 0],
      [-hx + cr, hy - cr, PI / 2],
      [-hx + cr, -hy + cr, PI],
      [hx - cr, -hy + cr, 1.5 * PI],
    ];
    const pts: Point2[] = [];
    for (const [cx, cy, a0] of corners) {
      for (let i = 0; i <= q; i++) {
        const a = a0 + (i * PI) / (2 * q);
        const p = rot(cx + cr * Math.cos(a), cy + cr * Math.sin(a));
        const prev = pts[pts.length - 1];
        if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 1e-6) pts.push(p);
      }
    }
    const last = pts[pts.length - 1];
    if (pts.length > 2 && last && Math.hypot(pts[0]![0] - last[0], pts[0]![1] - last[1]) <= 1e-6) pts.pop();
    return [pts];
  }
  if (mark.shape === 'tip') {
    const rot = rotAt(mark.x, mark.y, mark.turn);
    return [orient([rot(0, -mark.h / 2), rot(mark.w / 2, mark.h / 2), rot(-mark.w / 2, mark.h / 2)])];
  }
  if (mark.shape === 'petal') {
    const rot = rotAt(mark.x, mark.y, mark.turn);
    const p = Math.max(-0.32, Math.min(0.32, mark.pinch));
    const pts = Array.from({ length: n }, (_, k) => {
      const t = (k * 2 * PI) / n;
      return rot((mark.w / 2) * Math.sin(t) * (1 + p * Math.cos(t)), -(mark.h / 2) * Math.cos(t));
    });
    return [orient(pts)];
  }
  if (mark.shape === 'arc') {
    const { x, y, rx, ry, from, to, w, cap } = mark;
    if (rx <= 0 || ry <= 0 || w <= 0) return [];
    const span = Math.abs(to - from);
    const end = (a: number) => discPoly(x + rx * Math.sin(a), y - ry * Math.cos(a), w / 2, n);
    if (span < 1e-6) return cap === 'round' ? [end(from)] : [];
    const kMax = Math.max(3, Math.ceil(span / ((2 * PI) / n)));
    const out: Point2[][] = [];
    let pO: Point2 | null = null;
    let pI: Point2 | null = null;
    for (let k = 0; k <= kMax; k++) {
      const u = k / kMax;
      const a = from + (to - from) * u;
      const sa = Math.sin(a);
      const ca = Math.cos(a);
      const px = x + rx * sa;
      const py = y - ry * ca;
      const tLen = Math.hypot(rx * ca, ry * sa);
      const nx = (ry * sa) / tLen;
      const ny = (-rx * ca) / tLen;
      const hw = (w / 2) * (cap === 'taper' ? Math.sin(PI * (0.12 + 0.76 * u)) : 1);
      // Clamp inner offset inside the evolute so tight ellipses never fold into bowties.
      const iHw = Math.min(hw, ((tLen * tLen * tLen) / (rx * ry)) * 0.85);
      const o: Point2 = [px + hw * nx, py + hw * ny];
      const inn: Point2 = [px - iHw * nx, py - iHw * ny];
      if (pO && pI) pushQuad(out, [pO, o, inn, pI]);
      pO = o;
      pI = inn;
    }
    if (cap === 'round') out.push(end(from), end(to));
    return out;
  }
  const dx = mark.x2 - mark.x1;
  const dy = mark.y2 - mark.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return [discPoly(mark.x1, mark.y1, Math.max(mark.w1, mark.w2) / 2, n)];
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;
  const sx = mark.x1 - 0.2 * mark.w1 * tx;
  const sy = mark.y1 - 0.2 * mark.w1 * ty;
  const ex = mark.x2 + 0.2 * mark.w2 * tx;
  const ey = mark.y2 + 0.2 * mark.w2 * ty;
  const h1 = mark.w1 / 2;
  const h2 = mark.w2 / 2;
  return [orient([[sx - h1 * nx, sy - h1 * ny], [ex - h2 * nx, ey - h2 * ny], [ex + h2 * nx, ey + h2 * ny], [sx + h1 * nx, sy + h1 * ny]])];
}

// --- Mark builders ---

const di = (x: number, y: number, r: number, ink: Ink, d: Depth): Mark => ({ shape: 'disc', x, y, r, ink, d });
const rg = (x: number, y: number, r: number, w: number, ink: Ink, d: Depth): Mark => ({ shape: 'ring', x, y, r, w, ink, d });
const br = (x: number, y: number, w: number, h: number, ink: Ink, d: Depth, turn = 0, radius?: number): Mark =>
  radius === undefined ? { shape: 'bar', x, y, w, h, ink, d, turn } : { shape: 'bar', x, y, w, h, ink, d, turn, radius };
const tp = (x: number, y: number, w: number, h: number, ink: Ink, d: Depth, turn = 0): Mark => ({ shape: 'tip', x, y, w, h, ink, d, turn });
const pt = (x: number, y: number, w: number, h: number, ink: Ink, d: Depth, turn = 0, pinch = 0.22): Mark =>
  ({ shape: 'petal', x, y, w, h, ink, d, turn, pinch });
const ac = (x: number, y: number, rx: number, ry: number, from: number, to: number, w: number, ink: Ink, d: Depth, cap: 'flat' | 'round' | 'taper' = 'round'): Mark =>
  ({ shape: 'arc', x, y, rx, ry, from, to, w, ink, d, cap });
const ta = (x1: number, y1: number, x2: number, y2: number, w1: number, w2: number, ink: Ink, d: Depth): Mark =>
  ({ shape: 'taper', x1, y1, x2, y2, w1, w2, ink, d });

const both = <T,>(make: (s: 1 | -1) => T): T[] => [make(-1), make(1)];
const around = (count: number, make: (ux: number, uy: number, a: number) => Mark, from = 0): Mark[] =>
  Array.from({ length: count }, (_, i) => {
    const a = from + (i * 2 * PI) / count;
    return make(Math.sin(a), -Math.cos(a), a);
  });

// --- Reusable carved motifs ---

const coin = (x: number, y: number, r: number, rim: Ink, core: Ink): Mark[] => [
  di(x, y, r, 'ink', 0),
  rg(x, y, r * 0.93, r * 0.36, rim, 1),
  br(x, y, r * 1.24, r * 0.2, rim, 1, PI / 4),
  br(x, y, r * 1.24, r * 0.2, rim, 1, -PI / 4),
  rg(x, y, r * 0.56, r * 0.11, 'pale', 2),
  br(x, y, r * 0.38, r * 0.38, core, 2, PI / 4),
];

function stalk(x: number, y: number, h: number, w: number, shaft: Ink, node: Ink, turn = 0): Mark[] {
  const rot = rotAt(x, y, turn);
  const seg = (ox: number, oy: number, pw: number, ph: number, ink: Ink, d: Depth): Mark => {
    const [px, py] = rot(ox, oy);
    return br(px, py, pw, ph, ink, d, turn);
  };
  return [
    seg(0, 0, w * 0.8, h + 0.04, 'ink', 0),
    seg(0, -h * 0.24, w * 0.68, h * 0.41, shaft, 1),
    seg(0, h * 0.24, w * 0.68, h * 0.41, shaft, 1),
    seg(0, 0, w * 1.12, 0.08, node, 2),
    seg(0, -h * 0.44, w * 0.94, 0.06, node, 2),
    seg(0, h * 0.44, w * 0.94, 0.06, node, 2),
    seg(-w * 0.14, -h * 0.24, w * 0.14, h * 0.28, 'pale', 2),
    seg(-w * 0.14, h * 0.24, w * 0.14, h * 0.28, 'pale', 2),
  ];
}

const seal = (): Mark[] => [
  br(0, 0.86, 1.16, 0.22, 'ink', 0, 0, 0.08),
  ac(-0.32, 0.88, 0.28, 0.1, -1.35, 1.35, 0.12, 'red', 1),
  ac(0.32, 0.88, 0.28, 0.1, 1.79, 4.49, 0.12, 'red', 1),
  br(0, 0.86, 0.34, 0.2, 'red', 1, 0, 0.06),
  br(0, 0.86, 0.18, 0.18, 'gold', 2, PI / 4),
  di(0, 0.86, 0.05, 'pale', 2),
];

const num = (...m: Mark[]): Mark[] => [...seal(), ...m];

const pin = (x: number, y: number): Mark[] => [di(x, y, 0.13, 'ink', 0), di(x, y, 0.1, 'red', 2), di(x, y, 0.04, 'pale', 2)];

// --- Counted families ---

const GALETS: Readonly<Record<Digit, readonly Mark[]>> = {
  1: [
    ...around(8, (x, y, a) => pt(x * 0.6, y * 0.6, 0.36, 0.48, 'ink', 0, a, 0.24)), di(0, 0, 0.74, 'ink', 0),
    ...around(8, (x, y, a) => pt(x * 0.58, y * 0.58, 0.3, 0.42, 'teal', 1, a, 0.24)), rg(0, 0, 0.7, 0.19, 'blue', 1), rg(0, 0, 0.44, 0.16, 'red', 1),
    rg(0, 0, 0.51, 0.06, 'gold', 2), ...around(8, (x, y) => di(x * 0.6, y * 0.6, 0.05, 'pale', 2)), br(0, 0, 0.28, 0.28, 'gold', 2, PI / 4), di(0, 0, 0.09, 'red', 2),
  ],
  2: [...coin(0, -0.6, 0.54, 'blue', 'gold'), ...coin(0, 0.6, 0.54, 'blue', 'gold')],
  3: [...coin(-0.52, -0.75, 0.39, 'blue', 'gold'), ...coin(0, 0, 0.41, 'red', 'gold'), ...coin(0.52, 0.75, 0.39, 'teal', 'gold')],
  4: [...coin(-0.49, -0.68, 0.43, 'blue', 'gold'), ...coin(0.49, -0.68, 0.43, 'teal', 'gold'), ...coin(-0.49, 0.68, 0.43, 'teal', 'gold'), ...coin(0.49, 0.68, 0.43, 'blue', 'gold')],
  5: [...[-0.74, 0.74].flatMap((y) => both((s) => coin(s * 0.52, y, 0.4, 'blue', 'gold')).flat()), ...coin(0, 0, 0.4, 'red', 'gold')],
  6: [
    ...both((s) => coin(s * 0.53, -0.82, 0.35, 'green', 'gold')).flat(), br(0, -0.37, 1.56, 0.06, 'gold', 1),
    ...[0.07, 0.84].flatMap((y) => both((s) => coin(s * 0.53, y, 0.35, 'red', 'gold')).flat()),
  ],
  7: [
    ...[[-0.62, -0.9], [0, -0.68], [0.62, -0.46]].flatMap(([x, y]) => coin(x!, y!, 0.28, 'green', 'gold')),
    ...[0.19, 0.88].flatMap((y) => both((s) => coin(s * 0.5, y, 0.31, 'red', 'gold')).flat()),
  ],
  8: [
    br(0, 0, 0.07, 1.92, 'ink', 0), br(0, 0, 0.05, 1.84, 'gold', 2), ...[-0.62, 0, 0.62].map((y) => di(0, y, 0.06, 'gold', 2)),
    ...[-0.93, -0.31, 0.31, 0.93].flatMap((y, r) => both((s) => coin(s * 0.56, y, 0.27, r % 2 === 0 ? 'blue' : 'teal', 'gold')).flat()),
  ],
  9: ([-0.86, 0, 0.86] as const).flatMap((y, r) =>
    [-0.63, 0, 0.63].flatMap((x) => coin(x, y, 0.28, (['green', 'red', 'blue'] as const)[r]!, 'gold'))),
};

const ROSEAUX: Readonly<Record<Digit, readonly Mark[]>> = {
  1: [
    ac(0, 0.96, 0.52, 0.2, -1.45, 1.45, 0.22, 'ink', 0),
    pt(-0.48, -0.26, 0.26, 0.68, 'ink', 0, -0.85, -0.2), pt(-0.42, 0.24, 0.24, 0.6, 'ink', 0, -1.1, -0.2),
    pt(0.48, -0.42, 0.26, 0.68, 'ink', 0, 0.85, -0.2), pt(0.44, 0.1, 0.24, 0.6, 'ink', 0, 1.08, -0.2),
    ac(0, 0.96, 0.48, 0.18, -1.4, 1.4, 0.16, 'teal', 1),
    br(0, -0.62, 0.22, 0.44, 'green', 1), br(0, -0.06, 0.24, 0.48, 'green', 1), br(0, 0.52, 0.26, 0.5, 'green', 1),
    pt(-0.48, -0.26, 0.21, 0.62, 'green', 1, -0.85, -0.2), pt(-0.42, 0.24, 0.19, 0.54, 'teal', 1, -1.1, -0.2),
    pt(0.48, -0.42, 0.21, 0.62, 'teal', 1, 0.85, -0.2), pt(0.44, 0.1, 0.19, 0.54, 'green', 1, 1.08, -0.2),
    pt(0.3, 0.66, 0.26, 0.48, 'red', 1, 0.32, -0.28),
    ...[-0.84, -0.34, 0.22, 0.78].map((y) => br(0, y, 0.34, 0.08, 'gold', 2)),
    ...[-0.62, -0.06, 0.52].map((y) => br(-0.05, y, 0.05, 0.3, 'pale', 2)),
    ta(0, -0.34, -0.66, -0.1, 0.05, 0.02, 'pale', 2), ta(0, 0.22, -0.6, 0.34, 0.05, 0.02, 'pale', 2),
    ta(0, -0.34, 0.66, -0.26, 0.05, 0.02, 'pale', 2), ta(0, 0.22, 0.62, 0.2, 0.05, 0.02, 'pale', 2),
    ta(0.22, 0.84, 0.38, 0.5, 0.07, 0.02, 'gold', 2),
  ],
  2: [...stalk(0, -0.6, 1.06, 0.54, 'green', 'gold'), ...stalk(0, 0.6, 1.06, 0.54, 'green', 'gold')],
  3: [...stalk(0, -0.6, 1.04, 0.46, 'red', 'gold'), ...both((s) => stalk(s * 0.56, 0.6, 1.04, 0.46, 'green', 'gold')).flat()],
  4: [
    ...stalk(-0.54, -0.6, 1.04, 0.5, 'teal', 'gold'), ...stalk(0.54, -0.6, 1.04, 0.5, 'green', 'gold'),
    ...stalk(-0.54, 0.6, 1.04, 0.5, 'green', 'gold'), ...stalk(0.54, 0.6, 1.04, 0.5, 'teal', 'gold'),
  ],
  5: [...[-0.6, 0.6].flatMap((y) => both((s) => stalk(s * 0.64, y, 1.04, 0.4, 'green', 'gold')).flat()), ...stalk(0, 0, 1.24, 0.42, 'red', 'gold')],
  6: [...[-0.58, 0, 0.58].flatMap((x) => [...stalk(x, -0.64, 0.96, 0.44, 'teal', 'gold'), ...stalk(x, 0.64, 0.96, 0.44, 'green', 'gold')])],
  7: [
    ...stalk(0, -0.74, 0.8, 0.38, 'red', 'gold'),
    ...[-0.6, 0, 0.6].flatMap((x) => [...stalk(x, 0.18, 0.58, 0.38, 'teal', 'gold'), ...stalk(x, 0.88, 0.58, 0.38, 'green', 'gold')]),
  ],
  8: [
    ...[-0.6, 0.6].flatMap((y) => both((s) => stalk(s * 0.74, y, 1.02, 0.28, 'green', 'gold')).flat()),
    ...both((s) => stalk(s * 0.27, -0.56, 0.78, 0.24, 'red', 'gold', s * 0.28)).flat(),
    ...both((s) => stalk(s * 0.27, 0.56, 0.78, 0.24, 'teal', 'gold', -s * 0.28)).flat(),
  ],
  9: [-0.82, 0, 0.82].flatMap((y) => [
    ...stalk(-0.68, y, 0.68, 0.34, 'green', 'gold'), ...stalk(0, y, 0.68, 0.34, 'red', 'gold'), ...stalk(0.68, y, 0.68, 0.34, 'green', 'gold'),
  ]),
};

const NOMBRES: Readonly<Record<Digit, readonly Mark[]>> = {
  1: num(
    br(0.08, -0.25, 0.24, 1.38, 'gold', 0),
    ta(-0.34, -0.66, 0.06, -0.92, 0.13, 0.22, 'ink', 1), ta(0.05, -0.92, 0.05, 0.4, 0.23, 0.2, 'ink', 1), br(0.04, 0.4, 0.76, 0.18, 'ink', 1, 0, 0.06),
    di(0.07, -0.9, 0.11, 'ink', 2), br(0.05, -0.24, 0.07, 0.44, 'gold', 2),
  ),
  2: num(
    ac(0.02, -0.58, 0.38, 0.34, -2.25, 1.95, 0.21, 'gold', 0),
    ac(0, -0.6, 0.37, 0.33, -2.25, 1.95, 0.2, 'ink', 1), ta(0.28, -0.36, -0.4, 0.4, 0.21, 0.18, 'ink', 1), ta(-0.42, 0.4, 0.42, 0.38, 0.2, 0.16, 'ink', 1),
    di(-0.34, -0.66, 0.11, 'ink', 2), ta(0.36, 0.42, 0.46, 0.22, 0.16, 0.07, 'ink', 2),
  ),
  3: num(
    ac(0.01, -0.57, 0.31, 0.28, -0.95, 3.25, 0.18, 'gold', 0), ac(0.03, 0.08, 0.36, 0.32, -0.15, 4.25, 0.19, 'gold', 0),
    ac(-0.02, -0.59, 0.31, 0.28, -0.95, 3.25, 0.18, 'ink', 1), ac(0, 0.06, 0.36, 0.32, -0.15, 4.25, 0.19, 'ink', 1),
    di(-0.32, 0.21, 0.1, 'ink', 2), di(-0.04, -0.29, 0.055, 'gold', 2),
  ),
  4: num(
    br(0.21, -0.24, 0.22, 1.38, 'gold', 0),
    ta(0.18, -0.92, -0.44, 0.04, 0.2, 0.18, 'ink', 1), ta(-0.44, 0.04, 0.48, 0.04, 0.18, 0.17, 'ink', 1), ta(0.18, -0.92, 0.18, 0.42, 0.21, 0.2, 'ink', 1),
    br(0.18, 0.42, 0.46, 0.14, 'ink', 2), di(0.18, -0.9, 0.1, 'ink', 2),
  ),
  5: num(
    br(0.03, -0.87, 0.81, 0.19, 'gold', 0, 0, 0.04), br(-0.28, -0.53, 0.19, 0.72, 'gold', 0, 0, 0.04), ac(0.03, 0.1, 0.39, 0.36, -0.78, 4.18, 0.2, 'gold', 0),
    br(0, -0.89, 0.81, 0.19, 'ink', 1, 0, 0.04), br(-0.31, -0.55, 0.19, 0.72, 'ink', 1, 0, 0.04), ac(0, 0.08, 0.39, 0.36, -0.78, 4.18, 0.19, 'ink', 1),
    di(-0.34, 0.26, 0.1, 'ink', 2), di(-0.28, -0.2, 0.055, 'gold', 2),
  ),
  6: num(
    rg(0.03, 0.06, 0.42, 0.2, 'gold', 0),
    ac(0.12, -0.24, 0.5, 0.68, -0.45, -2.95, 0.2, 'ink', 1), rg(0, 0.06, 0.4, 0.19, 'ink', 1),
    di(0.28, -0.84, 0.11, 'ink', 2), di(0, 0.06, 0.06, 'gold', 2),
  ),
  7: num(
    ta(0.41, -0.88, -0.13, 0.42, 0.22, 0.19, 'gold', 0),
    ta(-0.42, -0.9, 0.42, -0.9, 0.19, 0.21, 'ink', 1), ta(0.38, -0.88, -0.16, 0.42, 0.21, 0.18, 'ink', 1), br(0.08, -0.24, 0.58, 0.15, 'ink', 1, -0.08),
    ta(-0.4, -0.9, -0.44, -0.68, 0.17, 0.08, 'ink', 2), di(0.08, -0.24, 0.06, 'gold', 2),
  ),
  8: num(
    rg(0.03, -0.58, 0.34, 0.18, 'gold', 0), rg(0.03, 0.06, 0.42, 0.2, 'gold', 0),
    rg(0, -0.58, 0.33, 0.18, 'ink', 1), rg(0, 0.06, 0.41, 0.19, 'ink', 1),
    ta(-0.22, -0.34, 0.22, -0.2, 0.14, 0.14, 'ink', 2), di(0, -0.58, 0.06, 'gold', 2), di(0, 0.06, 0.06, 'gold', 2),
  ),
  9: num(
    rg(0.03, -0.52, 0.41, 0.2, 'gold', 0),
    rg(0, -0.52, 0.4, 0.19, 'ink', 1), ac(-0.12, -0.22, 0.5, 0.68, 0.2, 2.65, 0.2, 'ink', 1),
    di(-0.3, 0.36, 0.11, 'ink', 2), di(0, -0.52, 0.06, 'gold', 2),
  ),
};

// --- Winds, sky, flowers, animals, fruits, shapes ---

const OTHERS: Readonly<Record<Exclude<Kind, `${string}-${Digit}`>, readonly Mark[]>> = {
  nord: [
    ...pin(0, -0.96),
    ...[0, 1, 2, 3, 4, 5].flatMap((i) => {
      const a = (i * PI) / 3;
      const x = Math.sin(a);
      const y = -Math.cos(a);
      return [
        ta(x * 0.56, y * 0.56, x * 0.94, y * 0.94, 0.13, 0.07, 'ink', 0),
        ta(x * 0.58, y * 0.58, x * 0.92, y * 0.92, 0.09, 0.04, 'blue', 1),
        ...both((s) => ta(x * 0.68, y * 0.68, x * 0.82 - s * y * 0.16, y * 0.82 + s * x * 0.16, 0.06, 0.03, 'teal', 1)),
        ta(x * 0.6, y * 0.6, x * 0.88, y * 0.88, 0.04, 0.02, 'pale', 2),
      ];
    }),
    br(-0.22, 0, 0.16, 0.82, 'ink', 1), br(0.22, 0, 0.16, 0.82, 'ink', 1), ta(-0.22, -0.34, 0.22, 0.34, 0.17, 0.17, 'ink', 1),
    br(-0.26, -0.38, 0.2, 0.08, 'ink', 2), br(-0.22, 0.38, 0.22, 0.08, 'ink', 2), br(0.22, -0.38, 0.22, 0.08, 'ink', 2),
  ],
  est: [
    br(0.28, 0, 0.1, 1.44, 'ink', 0), di(0.28, 0, 0.38, 'ink', 0), ...pin(0.76, 0),
    ...both((s) => ta(0.35, s * 0.39, 0.48, s * 0.82, 0.19, 0.08, 'ink', 0)),
    ...both((s) => ta(0.55, s * 0.26, 0.84, s * 0.5, 0.19, 0.08, 'ink', 0)),
    di(0.28, 0, 0.34, 'orange', 1), di(0.28, 0, 0.22, 'gold', 1), br(0.06, 0, 0.44, 0.82, 'face', 1),
    ...both((s) => ta(0.35, s * 0.39, 0.48, s * 0.82, 0.14, 0.04, 'orange', 1)),
    ...both((s) => ta(0.55, s * 0.26, 0.84, s * 0.5, 0.14, 0.04, 'orange', 1)),
    br(-0.42, 0, 0.17, 0.88, 'ink', 1), br(-0.18, -0.36, 0.56, 0.16, 'ink', 1), br(-0.22, 0, 0.46, 0.15, 'ink', 1), br(-0.17, 0.36, 0.58, 0.16, 'ink', 1),
    br(0.28, 0, 0.06, 1.38, 'gold', 2), ac(0.28, 0, 0.24, 0.24, 0.3, 1.5, 0.05, 'pale', 2, 'taper'),
    br(0.08, -0.28, 0.08, 0.2, 'ink', 2), br(0.08, 0.28, 0.08, 0.2, 'ink', 2),
    br(-0.48, -0.36, 0.16, 0.08, 'ink', 2), br(-0.48, 0.36, 0.16, 0.08, 'ink', 2),
  ],
  sud: [
    ac(0, 0.44, 0.72, 0.44, 2.25, 4.03, 0.26, 'ink', 0), pt(0, 0.7, 0.3, 0.44, 'ink', 0, 0, -0.24), ...pin(0, 1),
    ...both((s) => pt(s * 0.62, 0.42, 0.32, 0.72, 'ink', 0, s * 0.34, -0.26)),
    ...both((s) => pt(s * 0.36, 0.64, 0.28, 0.54, 'ink', 0, s * 0.2, -0.24)),
    ac(0, 0.44, 0.72, 0.44, 2.25, 4.03, 0.2, 'red', 1), pt(0, 0.7, 0.24, 0.38, 'red', 1, 0, -0.24),
    ...both((s) => pt(s * 0.62, 0.42, 0.26, 0.66, 'red', 1, s * 0.34, -0.26)),
    ...both((s) => pt(s * 0.36, 0.64, 0.22, 0.48, 'red', 1, s * 0.2, -0.24)),
    ...both((s) => pt(s * 0.6, 0.48, 0.16, 0.44, 'orange', 1, s * 0.32, -0.26)),
    ...both((s) => pt(s * 0.36, 0.68, 0.14, 0.32, 'orange', 1, s * 0.18, -0.24)),
    ac(0.02, -0.34, 0.26, 0.2, 0.9, -2.55, 0.17, 'ink', 1), ta(-0.17, -0.22, 0.17, -0.04, 0.17, 0.17, 'ink', 1),
    ac(-0.02, 0.08, 0.27, 0.21, 0.5, 3.9, 0.17, 'ink', 1),
    ...both((s) => pt(s * 0.58, 0.54, 0.09, 0.24, 'gold', 2, s * 0.3, -0.24)),
    ...both((s) => pt(s * 0.36, 0.72, 0.08, 0.18, 'gold', 2, s * 0.18, -0.22)),
    ac(0, 0.44, 0.72, 0.44, 2.4, 3.88, 0.05, 'gold', 2, 'taper'),
    di(0.22, -0.46, 0.1, 'ink', 2), di(-0.21, 0.23, 0.1, 'ink', 2),
  ],
  ouest: [
    ...pin(-0.8, 0),
    ac(0, -0.66, 0.46, 0.26, -1.2, 1.2, 0.15, 'ink', 0, 'taper'), ac(0, 0.66, 0.46, 0.26, PI - 1.2, PI + 1.2, 0.15, 'ink', 0, 'taper'),
    ...both((sx) => both((sy) => ta(sx * 0.64, sy * 0.34, sx * 0.82, sy * 0.52, 0.1, 0.05, 'ink', 0))).flat(),
    di(0.76, 0, 0.1, 'ink', 0),
    ac(0, -0.66, 0.46, 0.26, -1.16, 1.16, 0.1, 'blue', 1, 'taper'), ac(0, 0.66, 0.46, 0.26, PI - 1.16, PI + 1.16, 0.1, 'teal', 1, 'taper'),
    ...both((sx) => both((sy) => ta(sx * 0.64, sy * 0.34, sx * 0.82, sy * 0.52, 0.06, 0.03, sx < 0 ? 'blue' : 'teal', 1))).flat(),
    di(0.76, 0, 0.065, 'teal', 1),
    ac(0, 0, 0.28, 0.36, -PI, PI, 0.16, 'ink', 1, 'flat'), pt(-0.28, 0, 0.18, 0.46, 'ink', 1, 0, 0), pt(0.28, 0, 0.18, 0.46, 'ink', 1, 0, 0),
    ac(0, -0.66, 0.46, 0.26, -0.85, 0.85, 0.04, 'pale', 2, 'taper'), ac(0, 0.66, 0.46, 0.26, PI - 0.85, PI + 0.85, 0.04, 'pale', 2, 'taper'),
    di(0.76, 0, 0.025, 'pale', 2),
  ],

  soleil: [
    di(0, 0, 0.56, 'ink', 0), ...around(6, (x, y, a) => pt(x * 0.7, y * 0.7, 0.26, 0.46, 'red', 0, a, -0.24)),
    ...around(6, (x, y, a) => tp(x * 0.64, y * 0.64, 0.24, 0.34, 'orange', 1, a), PI / 6),
    ...around(6, (x, y, a) => pt(x * 0.66, y * 0.66, 0.18, 0.38, 'orange', 1, a, -0.24)), di(0, 0, 0.48, 'gold', 1),
    rg(0, 0, 0.42, 0.08, 'orange', 2), ac(-0.04, -0.04, 0.22, 0.22, -1.2, 0.6, 0.07, 'pale', 2), di(0, 0, 0.13, 'pale', 2),
  ],
  lune: [
    di(-0.08, -0.04, 0.76, 'ink', 0),
    di(-0.18, 0.72, 0.22, 'ink', 0), di(0.14, 0.66, 0.28, 'ink', 0), di(0.46, 0.72, 0.22, 'ink', 0),
    br(0.14, 0.78, 0.72, 0.26, 'ink', 0, 0, 0.13), ac(0.56, 0.64, 0.22, 0.16, -0.4, 2.2, 0.18, 'ink', 0),
    di(-0.08, -0.04, 0.72, 'purple', 1), di(0.26, -0.2, 0.54, 'face', 1),
    ac(0.26, -0.2, 0.54, 0.54, -0.22, -3.79, 0.05, 'ink', 1, 'taper'),
    di(-0.18, 0.72, 0.18, 'blue', 1), di(0.14, 0.66, 0.24, 'blue', 1), di(0.46, 0.72, 0.18, 'blue', 1),
    br(0.14, 0.78, 0.66, 0.2, 'blue', 1, 0, 0.1), ac(0.56, 0.64, 0.2, 0.14, -0.4, 2.2, 0.13, 'blue', 1),
    ac(-0.08, -0.04, 0.63, 0.63, -0.65, -2.55, 0.06, 'pale', 2, 'taper'),
    di(-0.48, 0.02, 0.12, 'ink', 2), di(-0.46, 0.04, 0.09, 'blue', 2),
    di(-0.3, 0.36, 0.09, 'ink', 2), di(-0.28, 0.38, 0.06, 'blue', 2), di(-0.38, -0.34, 0.07, 'ink', 2),
    pt(0.4, -0.36, 0.14, 0.42, 'gold', 2, 0, 0), pt(0.4, -0.36, 0.14, 0.42, 'gold', 2, PI / 2, 0),
    pt(0.18, -0.04, 0.1, 0.26, 'gold', 2, 0, 0), pt(0.18, -0.04, 0.1, 0.26, 'gold', 2, PI / 2, 0),
    ac(0.14, 0.66, 0.2, 0.14, -1.6, 0.7, 0.06, 'pale', 2, 'taper'),
    ac(0.52, 0.66, 0.18, 0.1, 0.2, 2.8, 0.05, 'pale', 2, 'taper'),
  ],
  etoile: [
    ...around(5, (x, y, a) => tp(x * 0.56, y * 0.56 + 0.04, 0.56, 0.68, 'ink', 0, a)),
    ...around(5, (x, y, a) => tp(x * 0.42, y * 0.42 + 0.04, 0.26, 0.36, 'orange', 0, a), PI / 5),
    ...around(5, (x, y, a) => tp(x * 0.52, y * 0.52 + 0.04, 0.5, 0.62, 'gold', 1, a)), di(0, 0.04, 0.38, 'gold', 1),
    ...around(5, (x, y) => ta(0, 0.04, x * 0.78, y * 0.78 + 0.04, 0.14, 0.03, 'orange', 1)),
    ...around(5, (x, y) => ta(0, 0.04, x * 0.72, y * 0.72 + 0.04, 0.07, 0.02, 'pale', 2)), rg(0, 0.04, 0.2, 0.06, 'orange', 2), di(0, 0.04, 0.08, 'pale', 2),
  ],

  tulipe: [
    ta(0, -0.02, -0.04, 1, 0.16, 0.18, 'ink', 0), pt(-0.28, -0.46, 0.38, 0.76, 'ink', 0, -0.22, 0.2), pt(0.28, -0.46, 0.38, 0.76, 'ink', 0, 0.22, 0.2),
    ta(0, -0.02, -0.04, 0.98, 0.12, 0.14, 'green', 1),
    pt(-0.34, 0.52, 0.32, 0.92, 'green', 1, -0.42, -0.22), pt(0.32, 0.56, 0.3, 0.86, 'teal', 1, 0.46, -0.22),
    pt(-0.26, -0.46, 0.34, 0.72, 'red', 1, -0.22, 0.22), pt(0.26, -0.46, 0.34, 0.72, 'red', 1, 0.22, 0.22),
    pt(0, -0.52, 0.4, 0.78, 'orange', 1, 0, 0.18), ac(0, -0.22, 0.34, 0.18, 1.6, 4.68, 0.22, 'red', 1),
    ta(0, -0.14, 0, -0.78, 0.06, 0.03, 'gold', 2),
    ta(-0.14, -0.16, -0.32, -0.72, 0.06, 0.02, 'pale', 2), ta(0.14, -0.16, 0.32, -0.72, 0.06, 0.02, 'pale', 2),
    ta(-0.08, 0.86, -0.48, 0.16, 0.06, 0.02, 'pale', 2), ta(0.04, 0.88, 0.46, 0.22, 0.06, 0.02, 'pale', 2),
  ],
  marguerite: [
    ta(0, -0.1, 0.1, 1, 0.15, 0.17, 'ink', 0), ...around(8, (x, y, a) => pt(x * 0.44, y * 0.44 - 0.28, 0.28, 0.5, 'purple', 0, a, 0.26), PI / 8),
    ta(0, -0.1, 0.1, 0.98, 0.11, 0.13, 'green', 1),
    pt(-0.26, 0.68, 0.26, 0.58, 'green', 1, -0.78, -0.15), pt(0.36, 0.62, 0.26, 0.56, 'green', 1, 0.72, -0.15),
    ...around(8, (x, y, a) => pt(x * 0.42, y * 0.42 - 0.28, 0.24, 0.46, 'pink', 1, a, 0.28)), di(0, -0.28, 0.25, 'gold', 1),
    ...around(8, (x, y) => ta(x * 0.24, y * 0.24 - 0.28, x * 0.56, y * 0.56 - 0.28, 0.05, 0.02, 'pale', 2)),
    rg(0, -0.28, 0.18, 0.06, 'orange', 2), di(0, -0.28, 0.06, 'pale', 2), ta(-0.04, 0.82, -0.42, 0.52, 0.05, 0.02, 'pale', 2),
  ],
  coquelicot: [
    ac(0.32, 0.52, 0.34, 0.52, -2.5, -0.6, 0.15, 'ink', 0), di(0, -0.34, 0.62, 'ink', 0),
    ac(0.32, 0.52, 0.34, 0.52, -2.5, -0.6, 0.11, 'green', 1),
    pt(0.46, 0.36, 0.22, 0.34, 'green', 1, 2.4, 0.2), pt(-0.28, 0.68, 0.28, 0.6, 'green', 1, -0.85, -0.18),
    pt(0, -0.64, 0.68, 0.48, 'red', 1, 0, 0.3), pt(0, -0.04, 0.68, 0.48, 'red', 1, PI, 0.3),
    pt(-0.34, -0.34, 0.52, 0.68, 'orange', 1, -PI / 2, 0.3), pt(0.34, -0.34, 0.52, 0.68, 'orange', 1, PI / 2, 0.3),
    di(0, -0.34, 0.21, 'dot', 2), ...around(8, (x, y) => ta(x * 0.12, y * 0.12 - 0.34, x * 0.34, y * 0.34 - 0.34, 0.05, 0.03, 'gold', 2)),
    ...around(4, (x, y) => ta(x * 0.26, y * 0.26 - 0.34, x * 0.56, y * 0.56 - 0.34, 0.05, 0.02, 'pale', 2), PI / 4), di(0, -0.34, 0.08, 'gold', 2),
  ],
  clochette: [
    ac(0.06, 0.16, 0.56, 0.94, -1.95, 0.35, 0.14, 'ink', 0),
    pt(0.3, -0.3, 0.56, 0.6, 'ink', 0, 0.28, -0.25), pt(0.1, 0.34, 0.48, 0.52, 'ink', 0, 0.18, -0.25),
    ac(0.06, 0.16, 0.56, 0.94, -1.95, 0.35, 0.1, 'green', 1), pt(-0.54, 0.4, 0.32, 0.98, 'teal', 1, -0.24, -0.15),
    ta(-0.08, -0.72, 0.24, -0.58, 0.08, 0.06, 'green', 1), ta(-0.34, -0.06, 0.06, 0.08, 0.08, 0.06, 'green', 1),
    di(0.26, -0.44, 0.24, 'purple', 1), tp(0.3, -0.2, 0.66, 0.56, 'purple', 1, 0.18),
    pt(0.08, 0.04, 0.18, 0.22, 'purple', 1, 0.45, 0.25), pt(0.32, 0.08, 0.18, 0.22, 'purple', 1, 0.18, 0.25), pt(0.54, 0.02, 0.18, 0.22, 'purple', 1, -0.15, 0.25),
    di(0.08, 0.22, 0.2, 'purple', 1), tp(0.1, 0.42, 0.54, 0.46, 'purple', 1, 0.12),
    di(0.34, 0.2, 0.09, 'gold', 2), di(0.14, 0.72, 0.08, 'gold', 2),
    ta(0.24, -0.5, 0.32, -0.02, 0.05, 0.03, 'pale', 2), ta(0.06, 0.16, 0.12, 0.56, 0.05, 0.02, 'pale', 2), ta(-0.48, 0.86, -0.56, -0.02, 0.06, 0.02, 'pale', 2),
  ],

  chat: [
    br(-0.06, 0.92, 0.96, 0.12, 'ink', 0, 0, 0.06), pt(-0.1, 0.3, 0.68, 1.04, 'ink', 0, -0.08, -0.22), ac(0.36, 0.34, 0.36, 0.48, 2.6, -0.2, 0.22, 'ink', 0),
    pt(-0.1, 0.3, 0.62, 0.98, 'orange', 1, -0.08, -0.22), ta(-0.26, 0.16, -0.3, 0.88, 0.2, 0.16, 'orange', 1),
    ac(0.36, 0.34, 0.35, 0.46, 2.65, -0.25, 0.17, 'orange', 1),
    di(-0.16, -0.44, 0.33, 'orange', 1), pt(-0.4, -0.38, 0.24, 0.2, 'orange', 1, -PI / 2, 0.2),
    tp(-0.34, -0.78, 0.24, 0.34, 'orange', 1, -0.18), tp(0.02, -0.8, 0.24, 0.34, 'orange', 1, 0.14),
    pt(-0.26, 0.12, 0.22, 0.46, 'pale', 2, -0.1, 0.2),
    tp(-0.33, -0.76, 0.11, 0.18, 'pale', 2, -0.18), tp(0.01, -0.78, 0.11, 0.18, 'pale', 2, 0.14),
    ac(0.04, 0.14, 0.22, 0.1, -0.8, 1.2, 0.08, 'brown', 2, 'taper'), ac(0.06, 0.38, 0.24, 0.1, -0.8, 1.2, 0.08, 'brown', 2, 'taper'), di(0.56, 0.06, 0.1, 'brown', 2),
    pt(-0.26, -0.48, 0.11, 0.15, 'gold', 2, 1.2, 0), di(-0.27, -0.48, 0.05, 'dot', 2), di(-0.48, -0.4, 0.06, 'dot', 2),
    ta(-0.4, -0.34, -0.68, -0.3, 0.05, 0.02, 'ink', 2), ta(-0.4, -0.3, -0.66, -0.2, 0.05, 0.02, 'ink', 2),
  ],
  lapin: [
    br(0, 0.86, 1.1, 0.11, 'ink', 0, 0, 0.05), pt(-0.14, -0.58, 0.24, 0.78, 'ink', 0, -0.56, 0.16), pt(-0.06, 0.28, 0.96, 0.64, 'ink', 0, 1.42, 0.18),
    pt(-0.14, -0.58, 0.19, 0.72, 'brown', 1, -0.56, 0.16), pt(-0.06, 0.28, 0.9, 0.58, 'purple', 1, 1.42, 0.18),
    di(-0.28, 0.44, 0.3, 'purple', 1), br(-0.16, 0.74, 0.44, 0.15, 'purple', 1, 0.06, 0.07), ta(0.28, 0.42, 0.48, 0.76, 0.18, 0.13, 'purple', 1),
    pt(0.34, -0.1, 0.4, 0.5, 'purple', 1, 1.25, 0.22), pt(-0.02, -0.52, 0.22, 0.76, 'purple', 1, -0.44, 0.16),
    di(-0.62, 0.34, 0.17, 'pale', 2), pt(-0.01, -0.5, 0.09, 0.52, 'pink', 2, -0.44, 0.16),
    ac(-0.02, 0.46, 0.3, 0.14, 1.8, 4.4, 0.1, 'pale', 2, 'taper'), ac(-0.26, 0.44, 0.22, 0.22, -0.9, 1.4, 0.06, 'pale', 2, 'taper'),
    di(0.4, -0.14, 0.09, 'pale', 2), di(0.42, -0.14, 0.06, 'dot', 2), di(0.58, -0.04, 0.05, 'pink', 2),
  ],
  ours: [
    br(0, 0.92, 1.12, 0.13, 'ink', 0, 0, 0.06), pt(0.02, 0.26, 1.04, 1.14, 'ink', 0, 0, -0.26), ...both((s) => di(s * 0.44, 0.76, 0.22, 'ink', 0)),
    pt(0.02, 0.26, 0.96, 1.06, 'brown', 1, 0, -0.26),
    ac(-0.3, 0.22, 0.22, 0.34, -2.5, -0.6, 0.2, 'brown', 1), ac(0.3, 0.22, 0.22, 0.34, 0.6, 2.5, 0.2, 'brown', 1),
    ...both((s) => di(s * 0.42, 0.74, 0.18, 'orange', 1)), di(-0.32, -0.78, 0.17, 'brown', 1), di(0.24, -0.8, 0.17, 'brown', 1),
    pt(-0.04, -0.52, 0.62, 0.54, 'brown', 1, -0.1, 0.12), pt(-0.24, -0.44, 0.34, 0.26, 'orange', 1, -1.45, 0.22),
    ac(0, 0.1, 0.24, 0.16, 1.8, 4.48, 0.1, 'gold', 2, 'taper'), pt(-0.28, -0.46, 0.22, 0.16, 'pale', 2, -1.45, 0.2),
    di(-0.32, -0.78, 0.08, 'orange', 2), di(0.24, -0.8, 0.08, 'orange', 2), ...both((s) => di(s * 0.42, 0.75, 0.08, 'pale', 2)),
    di(-0.38, -0.46, 0.08, 'dot', 2), di(-0.18, -0.58, 0.06, 'dot', 2), di(0.08, -0.58, 0.06, 'dot', 2),
  ],
  poisson: [
    pt(0.18, -0.18, 0.26, 0.64, 'ink', 0, 0.35, -0.2),
    pt(-0.38, 0.02, 0.24, 0.44, 'teal', 0, -1.05, 0.24), pt(0.12, -0.42, 0.22, 0.4, 'teal', 0, 1.15, 0.24),
    pt(-0.08, -0.06, 0.56, 1.24, 'ink', 0, -0.42, 0.24),
    pt(0.22, 0.76, 0.26, 0.58, 'teal', 1, 0.35, 0.24), pt(0.5, 0.56, 0.26, 0.58, 'blue', 1, 1.18, 0.24),
    pt(-0.1, -0.08, 0.5, 1.16, 'blue', 1, -0.42, 0.26), ta(-0.26, -0.44, 0.18, 0.34, 0.16, 0.08, 'teal', 1),
    ac(-0.24, -0.34, 0.22, 0.18, 1.2, 3.6, 0.08, 'gold', 2, 'taper'),
    ac(-0.12, -0.1, 0.14, 0.12, 1.4, 4, 0.06, 'pale', 2, 'taper'), ac(-0.02, 0.1, 0.13, 0.11, 1.4, 4, 0.06, 'pale', 2, 'taper'),
    ac(0.08, 0.28, 0.11, 0.1, 1.4, 4, 0.06, 'orange', 2, 'taper'),
    ta(0.18, 0.48, 0.26, 0.92, 0.05, 0.02, 'pale', 2), ta(0.22, 0.46, 0.62, 0.62, 0.05, 0.02, 'pale', 2),
    di(-0.32, -0.48, 0.1, 'gold', 2), di(-0.33, -0.49, 0.06, 'dot', 2),
  ],
  poussin: [
    ta(-0.12, 0.48, -0.18, 0.92, 0.09, 0.07, 'brown', 0), ta(0.16, 0.48, 0.14, 0.92, 0.09, 0.07, 'brown', 0),
    br(-0.22, 0.92, 0.28, 0.07, 'brown', 0), br(0.12, 0.92, 0.28, 0.07, 'brown', 0), pt(0.06, 0.18, 0.88, 0.72, 'ink', 0, -1.32, 0.18),
    pt(0.52, 0.02, 0.22, 0.44, 'orange', 1, 0.72, -0.24), pt(0.06, 0.18, 0.82, 0.66, 'gold', 1, -1.32, 0.18), di(-0.24, -0.42, 0.32, 'gold', 1),
    pt(-0.14, -0.76, 0.15, 0.26, 'orange', 1, 0.28, -0.2), tp(-0.62, -0.44, 0.22, 0.28, 'orange', 1, -PI / 2), pt(0.14, 0.16, 0.42, 0.56, 'orange', 1, 1.28, -0.22),
    ta(-0.04, 0.08, 0.34, 0.14, 0.06, 0.03, 'pale', 2), ta(-0.02, 0.22, 0.3, 0.28, 0.06, 0.03, 'pale', 2),
    ac(-0.22, 0.2, 0.22, 0.24, -2.3, -0.7, 0.07, 'pale', 2, 'taper'), di(-0.32, -0.46, 0.09, 'pale', 2), di(-0.34, -0.46, 0.06, 'dot', 2),
  ],
  grenouille: [
    ...both((s) => pt(s * 0.44, 0.36, 0.26, 0.58, 'ink', 0, s * 0.58, 0.15)),
    ...both((s) => ta(s * 0.6, 0.52, s * 0.34, 0.88, 0.16, 0.12, 'teal', 0)),
    ...both((s) => ta(s * 0.24, -0.28, s * 0.58, -0.54, 0.15, 0.11, 'teal', 0)), pt(0, 0.06, 0.66, 1.14, 'ink', 0, 0, 0.22),
    ...both((s) => pt(s * 0.42, 0.36, 0.22, 0.52, 'green', 1, s * 0.58, 0.15)),
    ...both((s) => di(s * 0.62, -0.58, 0.09, 'green', 1)), ...both((s) => br(s * 0.42, 0.9, 0.26, 0.09, 'green', 1, s * 0.2)),
    pt(0, 0.04, 0.58, 1.08, 'green', 1, 0, 0.24), ...both((s) => di(s * 0.24, -0.34, 0.16, 'teal', 1)),
    ta(0, -0.44, 0, 0.5, 0.08, 0.04, 'pale', 2), ...both((s) => di(s * 0.15, -0.02, 0.06, 'teal', 2)), ...both((s) => di(s * 0.13, 0.24, 0.06, 'gold', 2)),
    ...both((s) => di(s * 0.24, -0.34, 0.11, 'gold', 2)), ...both((s) => br(s * 0.24, -0.34, 0.05, 0.13, 'dot', 2)),
  ],

  pomme: [
    ...both((s) => di(s * 0.22, 0.18, 0.54, 'ink', 0)), tp(0, 0.68, 0.22, 0.16, 'ink', 0),
    ...both((s) => pt(s * 0.22, 0.18, 0.64, 0.98, 'red', 1, s * 0.1, 0.18)),
    ac(0.22, 0.06, 0.28, 0.34, -0.6, 1.8, 0.16, 'orange', 1, 'taper'), ta(-0.02, -0.24, 0.1, -0.82, 0.14, 0.1, 'brown', 1), pt(0.38, -0.62, 0.28, 0.56, 'green', 1, 1.18, -0.18),
    ac(0, -0.24, 0.22, 0.08, 1.9, 4.38, 0.08, 'brown', 2, 'taper'), ac(-0.34, 0.1, 0.18, 0.32, -2.3, -0.8, 0.09, 'pale', 2, 'taper'), ta(0.14, -0.7, 0.58, -0.54, 0.06, 0.02, 'pale', 2),
  ],
  poire: [
    di(0.02, 0.36, 0.58, 'ink', 0), pt(-0.04, -0.18, 0.56, 0.72, 'ink', 0, -0.08, -0.24),
    di(0.02, 0.36, 0.54, 'green', 1), pt(-0.04, -0.16, 0.52, 0.74, 'green', 1, -0.08, -0.26),
    ac(0.22, 0.34, 0.28, 0.36, -0.4, 2, 0.15, 'teal', 1, 'taper'), di(0.16, 0.44, 0.18, 'gold', 1),
    ta(-0.08, -0.52, 0.06, -0.94, 0.13, 0.09, 'brown', 1), pt(-0.3, -0.74, 0.24, 0.48, 'teal', 1, -1.12, -0.18),
    ac(-0.22, 0.28, 0.2, 0.36, -2.3, -0.6, 0.08, 'pale', 2, 'taper'), di(0.04, 0.84, 0.06, 'brown', 2), ta(-0.08, -0.8, -0.48, -0.68, 0.05, 0.02, 'pale', 2),
  ],
  cerises: [
    di(-0.38, 0.48, 0.39, 'ink', 0), di(0.38, 0.38, 0.39, 'ink', 0), ac(-0.14, -0.18, 0.34, 0.66, -2.9, -0.2, 0.12, 'ink', 0),
    ac(-0.12, -0.16, 0.32, 0.64, -2.85, -0.15, 0.1, 'brown', 1), ta(-0.02, -0.78, 0.38, 0.08, 0.1, 0.09, 'brown', 1), di(-0.02, -0.8, 0.1, 'brown', 1),
    pt(0.34, -0.74, 0.26, 0.56, 'green', 1, 1.28, -0.18), pt(-0.32, -0.78, 0.22, 0.44, 'green', 1, -1.15, -0.18),
    di(-0.38, 0.48, 0.35, 'red', 1), di(0.38, 0.38, 0.35, 'pink', 1),
    ac(-0.38, 0.2, 0.12, 0.06, 2, 4.3, 0.06, 'brown', 2, 'taper'), ac(0.38, 0.1, 0.12, 0.06, 2, 4.3, 0.06, 'brown', 2, 'taper'),
    ac(-0.44, 0.46, 0.16, 0.18, -2.4, -0.8, 0.08, 'pale', 2, 'taper'), ac(0.32, 0.36, 0.16, 0.18, -2.4, -0.8, 0.08, 'pale', 2, 'taper'),
    ta(0.06, -0.8, 0.54, -0.68, 0.05, 0.02, 'pale', 2),
  ],
  banane: [
    ac(-0.22, -0.36, 0.58, 0.52, 0.9, 3.85, 0.34, 'ink', 0, 'taper'),
    ac(-0.18, -0.14, 0.72, 0.78, 0.85, 3.92, 0.42, 'ink', 0, 'taper'),
    br(0.32, -0.78, 0.22, 0.28, 'ink', 0, 0.3, 0.06),
    ac(-0.22, -0.36, 0.58, 0.52, 0.9, 3.85, 0.26, 'orange', 1, 'taper'), di(-0.6, 0.03, 0.08, 'brown', 1),
    ac(-0.18, -0.14, 0.72, 0.78, 0.85, 3.92, 0.4, 'ink', 1, 'taper'),
    ac(-0.18, -0.14, 0.72, 0.78, 0.85, 3.92, 0.33, 'gold', 1, 'taper'),
    br(0.32, -0.78, 0.16, 0.24, 'brown', 1, 0.3, 0.05), di(-0.69, 0.42, 0.1, 'dot', 1),
    ac(-0.22, -0.36, 0.58, 0.52, 1.2, 3.55, 0.05, 'gold', 2, 'taper'),
    ac(-0.18, -0.14, 0.72, 0.78, 1.05, 3.65, 0.08, 'pale', 2, 'taper'),
    ac(-0.16, -0.12, 0.8, 0.85, 1.15, 3.55, 0.05, 'orange', 2, 'taper'),
  ],
  raisin: (() => {
    const g: readonly (readonly [number, number, number, Ink])[] = [
      [-0.38, -0.22, 0.24, 'purple'], [0, -0.28, 0.25, 'blue'], [0.38, -0.22, 0.24, 'purple'],
      [-0.42, 0.2, 0.23, 'blue'], [0, 0.16, 0.25, 'purple'], [0.4, 0.2, 0.23, 'blue'], [0, 0.6, 0.24, 'purple'],
    ];
    return [
      ...g.map(([x, y]) => di(x, y, 0.28, 'ink', 0)),
      ta(-0.06, -0.92, 0.02, -0.46, 0.14, 0.1, 'brown', 1), ac(-0.36, -0.72, 0.16, 0.14, -0.6, 3.6, 0.06, 'green', 1),
      pt(0.36, -0.7, 0.3, 0.54, 'green', 1, 1.18, 0.15), ...g.map(([x, y, r, ink]) => di(x, y, r, ink, 1)),
      ...g.map(([x, y]) => ac(x - 0.05, y - 0.05, 0.1, 0.1, -2.4, -0.6, 0.06, 'pale', 2)), ta(0.1, -0.76, 0.54, -0.64, 0.05, 0.02, 'gold', 2),
    ];
  })(),
  fraise: [
    pt(0, 0.16, 1.18, 1.24, 'ink', 0, PI, 0.26), ...both((s) => di(s * 0.26, -0.18, 0.38, 'ink', 0)),
    ...both((s) => di(s * 0.25, -0.18, 0.34, 'red', 1)), pt(0, 0.18, 1.1, 1.16, 'red', 1, PI, 0.26),
    ac(0.2, 0.12, 0.28, 0.48, -0.3, 2, 0.14, 'pink', 1, 'taper'), br(0, -0.76, 0.12, 0.26, 'teal', 1),
    pt(0, -0.5, 0.22, 0.42, 'green', 1, PI, -0.2), ...both((s) => pt(s * 0.24, -0.52, 0.2, 0.42, 'green', 1, s * 2.2, -0.2)),
    ...both((s) => pt(s * 0.42, -0.42, 0.18, 0.36, 'teal', 1, s * 1.5, -0.2)),
    ...[[-0.28, -0.1], [0, -0.06], [0.28, -0.1], [-0.18, 0.24], [0.18, 0.24], [0, 0.52], [-0.36, 0.16]].map(([x, y]) => pt(x!, y!, 0.09, 0.14, 'gold', 2, 0, -0.25)),
    ac(-0.32, -0.14, 0.16, 0.22, -2.3, -0.8, 0.06, 'pale', 2, 'taper'),
  ],

  rond: [rg(0, 0, 0.84, 0.36, 'ink', 0), rg(0, 0, 0.8, 0.28, 'blue', 1), rg(0, 0, 0.69, 0.06, 'gold', 2), ...around(4, (x, y) => di(x * 0.66, y * 0.66, 0.06, 'pale', 2))],
  carre: [
    ...both((s) => br(0, s * 0.5, 1.42, 0.42, 'ink', 0, 0, 0.08)), ...both((s) => br(s * 0.5, 0, 0.42, 1.42, 'ink', 0, 0, 0.08)),
    ...both((s) => br(0, s * 0.5, 1.34, 0.34, 'teal', 1, 0, 0.06)), ...both((s) => br(s * 0.5, 0, 0.34, 1.34, 'teal', 1, 0, 0.06)),
    ...both((s) => br(0, s * 0.5, 1.06, 0.06, 'gold', 2)), ...both((s) => br(s * 0.5, 0, 0.06, 1.06, 'gold', 2)),
    ...[-0.5, 0.5].flatMap((y) => both((s) => di(s * 0.5, y, 0.06, 'pale', 2))),
  ],
  triangle: [
    tp(0, -0.04, 1.66, 1.52, 'ink', 0), tp(0, -0.04, 1.58, 1.44, 'green', 1), tp(0, 0.16, 0.66, 0.6, 'face', 1),
    ta(0, -0.54, -0.52, 0.48, 0.06, 0.06, 'gold', 2), ta(0, -0.54, 0.52, 0.48, 0.06, 0.06, 'gold', 2), br(0, 0.48, 1.04, 0.06, 'gold', 2),
    di(0, -0.54, 0.06, 'pale', 2), ...both((s) => di(s * 0.52, 0.48, 0.06, 'pale', 2)),
  ],
  losange: [
    tp(0, -0.43, 1.36, 0.86, 'ink', 0, 0), tp(0, 0.43, 1.36, 0.86, 'ink', 0, PI),
    tp(0, -0.41, 1.28, 0.82, 'orange', 1, 0), tp(0, 0.41, 1.28, 0.82, 'orange', 1, PI),
    tp(0, -0.17, 0.54, 0.34, 'face', 1, 0), tp(0, 0.17, 0.54, 0.34, 'face', 1, PI),
    ...both((s) => ta(0, -0.64, s * 0.46, 0, 0.06, 0.06, 'gold', 2)), ...both((s) => ta(s * 0.46, 0, 0, 0.64, 0.06, 0.06, 'gold', 2)),
    ...both((s) => di(0, s * 0.64, 0.06, 'pale', 2)), ...both((s) => di(s * 0.46, 0, 0.06, 'pale', 2)),
  ],
  coeur: [
    ...both((s) => di(s * 0.38, -0.26, 0.47, 'ink', 0)), tp(0, 0.4, 1.54, 1.16, 'ink', 0, PI),
    ...both((s) => di(s * 0.36, -0.26, 0.42, 'pink', 1)), tp(0, 0.38, 1.46, 1.1, 'pink', 1, PI), di(0, -0.06, 0.34, 'pink', 1),
    ...both((s) => di(s * 0.18, -0.2, 0.21, 'red', 1)), tp(0, 0.14, 0.74, 0.58, 'red', 1, PI),
    ac(-0.34, -0.26, 0.24, 0.24, -2.1, 0.35, 0.06, 'gold', 2, 'taper'), ac(0.34, -0.26, 0.24, 0.24, -0.35, 2.1, 0.06, 'gold', 2, 'taper'),
    pt(-0.46, -0.36, 0.13, 0.26, 'pale', 2, 0.52, 0.2),
  ],
};

function draw(kind: Kind): readonly Mark[] {
  const [family, digit] = kind.split('-');
  if (digit === undefined) return OTHERS[kind as keyof typeof OTHERS];
  const count = Number(digit) as Digit;
  return family === 'galet' ? GALETS[count] : family === 'roseau' ? ROSEAUX[count] : NOMBRES[count];
}

const cache = new Map<Kind, readonly Mark[]>();

/** Marks of a drawing, stably sorted from depth 0 to depth 2. */
export function marksOf(kind: Kind): readonly Mark[] {
  let marks = cache.get(kind);
  if (!marks) {
    marks = [...draw(kind)].sort((a, b) => a.d - b.d);
    cache.set(kind, marks);
  }
  return marks;
}
