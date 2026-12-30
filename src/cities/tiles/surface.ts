import type { Bounds, Point } from './grid';
import { area, boundsOf, offset, toward } from './plan';
import type { Shape } from './tile';

interface Edge {
  readonly x: number;
  readonly end: number;
  readonly z: number;
  readonly slope: number;
  readonly min: number;
  readonly max: number;
  readonly set: number;
  readonly delta: number;
}

type Strip = { left: number; right: number; north: Edge; south: Edge; kind: number };
const zAt = (edge: Edge, x: number) => edge.z + (x - edge.x) * edge.slope;
const EPSILON = 0.00001;

/**
 * Sweep in x through the polygon vertices and edge intersections. Winding counts
 * handle overlapping road ribbons and courtyard rings. Between events, each
 * strip is a trapezoid. Keep it open across unrelated events.
 */
export function surface(
  sets: readonly (readonly Shape[])[], [west, north, east, south]: Bounds,
  kindOf: (winding: readonly number[]) => number,
  top: (kind: number, a: Point, b: Point, c: Point, d: Point) => void,
  curb?: (a: Point, b: Point, side: number, asphalt?: readonly Point[]) => void,
): void {
  const edges: Edge[] = [];
  const vertical: { x: number; a: number; b: number }[] = [];
  const cuts = new Set([west, east]);
  const add = (x: number) => { if (x > west + EPSILON && x < east - EPSILON) cuts.add(x); };
  sets.forEach((shapes, set) => shapes.forEach((rings) => rings.forEach((ring) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    const x = Math.min(a[0], b[0]), end = Math.max(a[0], b[0]);
    const min = Math.min(a[1], b[1]), max = Math.max(a[1], b[1]);
    if (end < west || x > east) return;
    add(x);
    add(end);
    if (end - x < EPSILON) {
      if (set === 0 && x > west + EPSILON && x < east - EPSILON) vertical.push({ x, a: min, b: max });
      return;
    }
    const slope = (b[1] - a[1]) / (b[0] - a[0]);
    const z = a[0] < b[0] ? a[1] : b[1];
    if (slope) for (const limit of [north, south]) if (limit > min && limit < max) add(x + (limit - z) / slope);
    edges.push({ x, end, z, slope, min, max, set, delta: a[0] < b[0] ? 1 : -1 });
  }))));
  edges.sort((a, b) => a.x - b.x);
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (b.x >= a.end) break;
      if (b.min > a.max || b.max < a.min || Math.abs(a.slope - b.slope) < EPSILON) continue;
      const cross = b.x + (b.z - zAt(a, b.x)) / (a.slope - b.slope);
      if (cross > b.x + EPSILON && cross < Math.min(a.end, b.end) - EPSILON) add(cross);
    }
  }
  const border = (z: number): Edge => ({ x: west, end: east, z, slope: 0, min: z, max: z, set: 0, delta: 0 });
  const n = border(north), s = border(south);
  const xs = [...cuts].sort((a, b) => a - b);
  const order = new Map(edges.map((edge, i) => [edge, i]));
  order.set(n, -1);
  order.set(s, -2);
  const clamp = (z: number) => Math.max(north, Math.min(south, z));
  const finish = ({ left, right, north: a, south: b, kind }: Strip) => {
    const nw: Point = [left, clamp(zAt(a, left))], ne: Point = [right, clamp(zAt(a, right))];
    const sw: Point = [left, clamp(zAt(b, left))], se: Point = [right, clamp(zAt(b, right))];
    top(kind, nw, ne, se, sw);
    if (curb && kind === 1) {
      const asphalt = [nw, ne, se, sw];
      if (a !== n) curb(nw, ne, 1, asphalt);
      if (b !== s) curb(sw, se, -1, asphalt);
    }
  };
  let before = new Map<string, Strip>();
  const winding = sets.map(() => 0);
  const active: Edge[] = [];
  let next = 0;
  for (let i = 1; i < xs.length; i++) {
    const left = xs[i - 1], right = xs[i];
    if (right - left < EPSILON) continue;
    const x = (left + right) / 2;
    while (next < edges.length && edges[next].x < x) active.push(edges[next++]);
    for (let j = active.length - 1; j >= 0; j--) if (active[j].end <= x) active.splice(j, 1);
    const events = active.map((edge) => ({ edge, z: zAt(edge, x) })).sort((a, b) => a.z - b.z);
    const open = new Map<string, Strip>();
    winding.fill(0);
    let start = n, kind = kindOf(winding);
    for (const { edge, z } of events) {
      winding[edge.set] += edge.delta;
      const changed = kindOf(winding);
      if (kind === changed) continue;
      const end = z <= north ? n : z >= south ? s : edge;
      if (kind && zAt(end, x) - zAt(start, x) > EPSILON) {
        const key = `${kind},${order.get(start)},${order.get(end)}`;
        const previous = before.get(key);
        if (previous) before.delete(key);
        open.set(key, { left: previous?.left ?? left, right, north: start, south: end, kind });
      }
      start = end;
      kind = changed;
    }
    for (const strip of before.values()) finish(strip);
    before = open;
  }
  for (const strip of before.values()) finish(strip);
  if (!curb) return;
  // Edges parallel to the sweep line are invisible to the strip boundaries.
  for (const { x, a, b } of vertical) {
    const from = Math.max(a, north), to = Math.min(b, south);
    if (to - from < EPSILON) continue;
    const intervals = (sample: number) => edges.filter((edge) => edge.set === 0 && edge.x < sample && edge.end > sample)
      .map((edge) => ({ z: zAt(edge, sample), delta: edge.delta })).sort((l, r) => l.z - r.z);
    const sides = [intervals(x - EPSILON), intervals(x + EPSILON)];
    const breaks = [from, ...sides.flat().map(({ z }) => z).filter((z) => z > from && z < to), to].sort((l, r) => l - r);
    for (let i = 1; i < breaks.length; i++) {
      if (breaks[i] - breaks[i - 1] < EPSILON) continue;
      const z = (breaks[i] + breaks[i - 1]) / 2;
      const filled = sides.map((events) => events.reduce((sum, event) => sum + (event.z < z ? event.delta : 0), 0) !== 0);
      if (filled[0] !== filled[1]) curb([x, breaks[i - 1]], [x, breaks[i]], filled[0] ? 1 : -1);
    }
  }
}

export const clampBounds = ([w, n, e, s]: Bounds, [left, top, right, bottom]: Bounds): Bounds =>
  [Math.max(w, left), Math.max(n, top), Math.min(e, right), Math.min(s, bottom)];

/** Clip a convex mark or ribbon component with the four tile edges. */
export function clip(ring: readonly Point[], bounds: Bounds): Point[] {
  let out = [...ring];
  bounds.forEach((limit, k) => {
    const axis = k % 2, sense = k < 2 ? 1 : -1;
    const inside = (p: Point) => (p[axis] - limit) * sense >= 0;
    const input = out;
    out = [];
    input.forEach((b, i) => {
      const a = input[(i + input.length - 1) % input.length];
      if (inside(a) !== inside(b)) {
        const share = (limit - a[axis]) / (b[axis] - a[axis]);
        out.push(axis === 0 ? [limit, a[1] + share * (b[1] - a[1])] : [a[0] + share * (b[0] - a[0]), limit]);
      }
      if (inside(b)) out.push(b);
    });
  });
  return out;
}

export function rectangle(a: Point, b: Point, half: number): Point[] {
  const [dx, dz] = toward(a, b);
  const side: Point = [-dz, dx];
  return [offset(a, side, -half), offset(b, side, -half), offset(b, side, half), offset(a, side, half)];
}

/** Keep the 24 cm ribbon inside the asphalt trapezoid, including at tapering corners. */
export function gutterStrip(a: Point, b: Point, side: number, asphalt: readonly Point[]): Point[] {
  const [dx, dz] = toward(a, b);
  const normal: Point = [-dz * side, dx * side];
  let ring = [a, b, offset(b, normal, 0.24), offset(a, normal, 0.24)];
  const winding = Math.sign(area(asphalt));
  for (const [i, p] of asphalt.entries()) {
    const q = asphalt[(i + 1) % asphalt.length];
    const inside = ([x, z]: Point) => winding * ((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]));
    const input = ring;
    ring = [];
    for (const [j, end] of input.entries()) {
      const start = input.at(j - 1)!;
      const u = inside(start), v = inside(end);
      if ((u >= 0) !== (v >= 0)) {
        const t = u / (u - v);
        ring.push([start[0] + t * (end[0] - start[0]), start[1] + t * (end[1] - start[1])]);
      }
      if (v >= 0) ring.push(end);
    }
  }
  return ring;
}

export function circle(p: Point, radius: number, steps: number): Point[] {
  return Array.from({ length: steps }, (_, i) => {
    const angle = i * 2 * Math.PI / steps;
    return offset(p, [Math.cos(angle), Math.sin(angle)], radius);
  });
}

export function polygonRoof(rings: Shape, put: (a: Point, b: Point, c: Point, d: Point) => void): void {
  surface([[rings]], boundsOf(rings[0]), ([inside]) => inside ? 1 : 0, (_, a, b, c, d) => put(a, b, c, d));
}
