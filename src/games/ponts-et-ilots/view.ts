import { hex, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Renderer } from '../../gl/types';
import { hash } from '../../tiles/numbers';
import type { Hand, Point, touch } from './hand';
import { link, other, total, type Counts, type MapOfSea } from './rules';

export const ink = hex(0x11263b), light = hex(0xfff9df), gold = hex(0xffcf50), red = hex(0xa42630);
export const sand = hex(0xf4cc84), grass = hex(0x80b454), rope = hex(0x583322);
export const boards = [hex(0xdd9955), hex(0xf1b86a), hex(0xc98445)];
const foam = withAlpha(light, 0.42);
const deep = withAlpha(ink, 0.32);
const bold = { weight: 'bold' } as const;

export interface Picture {
  map: MapOfSea;
  values: Counts;
  hand: Hand;
  hint?: { edge: number; why: number[]; note: string };
  closed: number[];
  refused: number;
  time: number;
  laid: number[];
  from: number[];
  finish: number;
  walk: { a: number; b: number; lane: number }[];
}

/** Go out and back on each link, returning on the other deck of a double. */
export function tour(map: MapOfSea, values: Counts): Picture['walk'] {
  const used = new Set<number>(), path: Picture['walk'] = [];
  function visit(a: number) {
    for (const e of map.islands[a].edges) {
      if (!values[e] || used.has(e)) continue;
      used.add(e);
      const b = other(map.edges[e], a);
      path.push({ a, b, lane: 0 });
      visit(b);
      path.push({ a: b, b: a, lane: values[e] - 1 });
    }
  }
  visit(0);
  return path;
}

export const duration = (s: Picture) => 0.5 + s.walk.length * 0.21;
export const offset = (count: number, lane: number) => count === 1 ? 0 : lane ? 0.106 : -0.106;

export function decks(s: Picture, calm: boolean, draw: (a: number, b: number, shift: number, count: number, shown: number, reverse: boolean) => void) {
  s.map.edges.forEach(({ a, b }, e) => {
    const p = s.map.islands[a], q = s.map.islands[b];
    const count = Math.round((q.x - p.x + q.y - p.y - 0.55) * 9);
    for (let lane = 0; lane < s.values[e]; lane++) {
      const share = calm || lane < s.values[e] - 1 ? 1 : Math.min(1, (s.time - s.laid[e]) / 0.28);
      draw(a, b, offset(s.values[e], lane), count, Math.ceil(count * share), s.from[e] === b);
    }
  });
}

type Plan = ReturnType<typeof touch>;
export function drawFlat(r: Renderer, s: Picture, { points, size }: Plan) {
  r.clear(r.theme.dark ? hex(0x124565) : hex(0x299caa));
  const t = r.reducedMotion ? 0 : s.time;
  for (let i = 0; i < 160; i++) {
    const x = hash(i) * r.width + 4 * Math.sin(t + i);
    const y = hash(i * i + 0.43) * (r.height + 480) - 240;
    r.line(x, y, x + 12, y, 2, foam);
    if (i % 3 === 0) r.line(x + 7, y + 5, x + 22, y + 5, 2, deep);
  }
  for (const { x, y } of points) {
    r.circle(x, y + size * 0.04, size * 0.43, deep);
    r.circle(x, y, size * 0.4, foam, roundOf(0, 2));
    r.circle(x, y, size * 0.365, sand);
    r.circle(x, y - size * 0.03, size * 0.31, grass);
  }
  decks(s, r.reducedMotion, (a, b, shift, count, shown, reverse) => {
    const horizontal = points[a].y === points[b].y;
    const dx = horizontal ? 1 : 0, dy = 1 - dx;
    const x = points[a].x + dy * size * shift, y = points[a].y + dx * size * shift;
    const start = size * 0.275;
    const step = (Math.hypot(points[b].x - points[a].x, points[b].y - points[a].y) - start * 2) / count;
    for (let i = 0; i < shown; i++) {
      const k = reverse ? count - i - 1 : i;
      const along = start + (k + 0.5) * step;
      const px = x + dx * along, py = y + dy * along;
      const half = size * 0.071;
      r.rect(px - dx * step / 2 - dy * half, py - dy * step / 2 - dx * half,
        dx * step + dy * half * 2, dy * step + dx * half * 2, rope);
      r.rect(px - dx * step * 0.42 - dy * half * 0.8, py - dy * step * 0.42 - dx * half * 0.8,
        dx * step * 0.84 + dy * half * 1.6, dy * step * 0.84 + dx * half * 1.6, boards[k % 3]);
      if (k % 5 === 0 || k === count - 1) for (const side of [-1, 1])
        r.circle(px + dy * half * side, py + dx * half * side, size * 0.025, ink);
    }
  });
}

export function overlay(r: Renderer, s: Picture, { points, size }: Plan, least: number) {
  const { map, hand, hint } = s;
  const start = hand.down?.at ?? hand.start;
  const radius = Math.max(least * 0.8, size * 0.213);
  const preview = hand.preview >= 0 ? hand.preview : hand.keys ? link(map, start, hand.cursor) : -1;
  for (const [e, { a, b }] of map.edges.entries()) {
    const bad = e === s.refused;
    if (!bad && e !== preview && e !== hint?.edge) continue;
    const p = points[a], q = points[b];
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 11);
    for (let i = 1; i < n; i++) {
      const x = p.x + (q.x - p.x) * i / n, y = p.y + (q.y - p.y) * i / n;
      r.circle(x, y, 4, ink);
      r.circle(x, y, 3, bad ? red : gold);
    }
    if (bad) cross(r, (p.x + q.x) / 2, (p.y + q.y) / 2, size * 0.15);
  }
  if (s.finish >= 0) {
    const time = r.reducedMotion ? s.walk.length : Math.max(0, Math.min(s.walk.length, (s.finish - 0.3) / 0.21));
    const index = Math.min(s.walk.length - 1, Math.floor(time));
    const { a, b, lane } = s.walk[index], p = points[a], q = points[b];
    const shift = offset(s.values[link(map, a, b)], lane) * size;
    const across = map.islands[a].y === map.islands[b].y;
    const u = time - index;
    // Step aside on landing so both the walker and the last number stay visible.
    const landing = index === s.walk.length - 1 ? Math.max(0, 3 * u - 2) : 0;
    const x = p.x + (q.x - p.x) * u + (across ? 0 : shift) * (1 - landing) - size * 0.29 * landing;
    const y = p.y + (q.y - p.y) * u + (across ? shift : 0) * (1 - landing) + size * 0.31 * landing;
    const h = size * 0.09;
    const hop = Math.sin(time * Math.PI * 4);
    for (const k of [-1, 1]) r.circle(x + k * h * 0.45, y + h * k * hop * 0.4, h * 0.36, ink);
    r.circle(x, y - h * 0.72, h * 0.88, red);
    r.circle(x, y - h * 1.5, h * 0.77, light);
    r.circle(x, y - h * 1.85, h * 0.7, gold);
  }
  points.forEach(({ x, y }, i) => {
    const island = map.islands[i], diff = total(island, s.values) - island.need;
    const focus = hand.keys && hand.focus < 0 && hand.cursor === i;
    if (start === i || hint?.why.includes(i) || s.closed.includes(i)) {
      r.circle(x, y, radius * 1.42, ink, roundOf(0, 6));
      r.circle(x, y, radius * 1.42, s.closed.includes(i) ? red : gold, roundOf(0, 3));
    } else if (link(map, start, i) >= 0) r.circle(x, y, radius * 1.19, light, roundOf(0, 3));
    if (focus) {
      const d = radius * 1.33;
      for (const w of [5, 2]) r.rect(x - d, y - d, d * 2, d * 2, w === 5 ? ink : light, roundOf(6, w));
    }
    r.circle(x, y, radius, ink);
    r.circle(x, y, radius * 0.9, diff > 0 ? red : diff === 0 ? ink : light);
    r.text(String(island.need), x, y, Math.max(least, radius * 1.22), diff >= 0 ? light : ink, bold);
    const m = radius * 0.45, px = x + radius * 0.91, py = y - radius * 0.87;
    if (diff > 0) cross(r, px, py, m);
    if (diff === 0) {
      r.circle(px, py, m * 1.5, withAlpha(gold, 0.35));
      r.rect(px - m * 0.9, py - m * 1.26, m * 1.8, m * 0.44, ink, roundOf(2));
      r.rect(px - m * 0.82, py + m * 0.76, m * 1.64, m * 0.4, ink, roundOf(2));
      r.circle(px, py, m, gold);
      r.line(px - m * 0.6, py, px - m * 0.1, py + m * 0.48, m * 0.29, ink);
      r.line(px - m * 0.1, py + m * 0.48, px + m * 0.65, py - m * 0.45, m * 0.29, ink);
    }
  });
}

function cross(r: Renderer, x: number, y: number, m: number) {
  r.circle(x, y, m, red);
  for (const k of [-1, 1]) r.line(x - m / 2, y - k * m / 2, x + m / 2, y + k * m / 2, m * 0.3, light);
}
