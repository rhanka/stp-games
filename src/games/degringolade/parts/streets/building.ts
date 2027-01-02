import { cap, chance, dim, hex, mix, type Paint, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import type { Building, Front, Point } from './layout';
import { texture } from './surfaces';

const iron = hex(0x303a41), glass = hex(0x465568), ivory = hex(0xefe9da);
const wallKey = (p: Point, q: Point) => p + '/' + q;

/** One edge for each shared wall. Only the portion above the lower roof is exposed. */
export function neighbours(houses: Building[], bases: number[]) {
  const tops = new Map<string, number>();
  houses.forEach((house, j) => {
    for (const ring of house.rings) ring.forEach((p, i) =>
      tops.set(wallKey(ring[(i + 1) % ring.length], p), bases[j] + house.height));
  });
  return tops;
}

/** Read the street elevation from the observer's left, independently of driving direction. */
export function elevation({ m, detail }: Site, [x, z]: Point, [u, v]: Point, y: number, front: Front, stone: Paint, roof: Paint, rise: number) {
  const [, bays, widths, levels, heads, balconies, shop, door, dormers] = front;
  const span = Math.hypot(u - x, v - z);
  const dx = (u - x) / span, dz = (v - z) / span, turn = Math.atan2(-dz, dx);
  const at = (s: number, h: number, d: number): V => [x + s * dx - d * dz, y + h, z + s * dz + d * dx];
  const slab = (c: Paint, s: number, h: number, w: number, tall: number, d: number) =>
    m.box(c, at(s, h, d / 2), [w, tall, d], turn, detail > 1 ? 'lrudf' : 'f');
  const divide = (weights: number[]) => {
    const unit = span / weights.reduce((a, b) => a + b, 0);
    let p = 0;
    return weights.map(w => { const lo = p; p += w * unit; return [lo, p, (lo + p) / 2] });
  };
  const axes = divide(bays);
  // A steep lower slope joins the flat cap at the surveyed edge. Keep
  // its feet within the cornice and close the two triangular returns.
  if (rise > 0) {
    const h = levels.at(-1)!;
    const a = at(0, h, 0.28), b = at(span, h, 0.28);
    const c = at(span, h + rise, 0), d = at(0, h + rise, 0);
    m.face(roof, [-dz, 0, dx], a, b, c, d);
    m.face(roof, [-dx, 0, -dz], a, d, at(0, h, 0));
    m.face(roof, [dx, 0, dz], b, c, at(span, h, 0));
    m.face(roof, [0, -1, 0], a, b, at(span, h, 0), at(0, h, 0));
  }
  for (let j = 1; j < levels.length; j++) {
    const bottom = levels[j - 1], h = levels[j] - bottom;
    const retail = j === 1 && shop.length;
    if (detail) slab(ivory, span / 2, levels[j], span, j === levels.length - 1 ? 0.34 : 0.13, 0.3);
    (retail ? divide(shop) : axes).forEach(([lo, hi, s], i) => {
      const w = retail ? (hi - lo) * 0.85 : widths[i];
      if (!w) return;
      const entry = j === 1 && i === door;
      const tall = h * (retail || entry ? 0.87 : 0.66), centre = bottom + h * (retail || entry ? 0.445 : 0.49);
      const panel = !retail && heads[i] === 'a';
      const c = panel ? dim(stone, 0.85) : entry ? iron : glass;
      if (detail > 1) slab(ivory, s, centre, w + 0.22, tall + 0.2, 0.09);
      slab(c, s, centre, w, tall, detail > 1 ? 0.11 : 0.06);
      if (detail > 1 && !panel) {
        slab(stone, s, centre, 0.08, tall, 0.17);
        slab(stone, s, centre + tall * 0.23, w, 0.08, 0.17);
        slab(ivory, s, centre - tall / 2, w + 0.26, 0.12, 0.24);
        if (detail === 3) {
          for (const side of [-1, 1]) slab(ivory, s + side * (w / 2 + 0.07), centre, 0.13, tall + 0.22, 0.27);
          if (!retail && j === 3 && 'bp'.includes(heads[i])) {
            const peak = centre + tall / 2 + 0.12;
            for (const side of [-1, 1]) m.bar(ivory, at(s + side * w * 0.6, peak, 0.24), at(s, peak + (heads[i] === 'b' ? 0.2 : 0.44), 0.24), 0.15);
          }
        }
      }
    });
  }
  for (const [j, a, b] of balconies) {
    const l = axes[a][0], w = axes[b][1] - l, h = levels[j];
    slab(ivory, l + w / 2, h, w, 0.23, 0.76);
    slab(iron, l + w / 2, h + 1, w, 0.12, 0.8);
    if (detail > 1) for (let i = 0; i < w; i += detail === 3 ? 0.24 : 0.6) m.bar(iron, at(l + i, h, 0.71), at(l + i, h + 1, 0.71), 0.055);
  }
  axes.forEach(([,, s], i) => {
    if (dormers[i] === '-') return;
    const h = levels.at(-1)! + 1.2;
    slab(stone, s, h, 1.38, 1.68, 0.35);
    slab(glass, s, h, 1, 1.38, 0.37);
    if (dormers[i] === 'p') m.face(ivory, [-dz, 0, dx], at(s - 0.85, h + 0.84, 0.35), at(s + 0.85, h + 0.84, 0.35), at(s, h + 1.35, 0.35));
  });
}

export type Treatment = 'A' | 'B';
/** B is typical, not surveyed. Bay positions come only from the wall length.
 * A has no openings. On either drawing keep the same roof and ground floor. */
export function courses(house: Building, span: number) {
  const rise = house.rise || Math.min(3, house.height * .14);
  const height = house.height - rise;
  const levels = Math.abs(house.floors) || Math.max(1, Math.round((height - .8) / 3.15));
  return { height, levels, bays: span < 2.1 || height / levels < 2 ? 0 : Math.max(1, Math.round(span / 3.05)) };
}

export function building(site: Site, b: Building, base: number, tops: Map<string, number>, ground: number, treatment?: Treatment) {
  const { m, detail } = site;
  const ordinary = b.ordinary && treatment;
  const seed = chance(...b.rings[0][0]);
  const wall = ordinary ? dim(mix(hex(b.wall), ivory, seed * .52), .91 + seed * .12) : hex(b.wall);
  const roof = hex(b.roof);
  m.use('felt');
  for (const ring of b.rings) ring.forEach(([x, z], i) => {
    const next = ring[(i + 1) % ring.length];
    const [u, v] = next;
    const outside: V = [v - z, 0, x - u];
    const neighbour = tops.get(wallKey(ring[i], next));
    const low = (neighbour ?? ground - 0.1) - base;
    const span = Math.hypot(u - x, v - z);
    const { height, levels, bays } = courses(b, span);
    const f = ring === b.rings[0] && b.fronts?.find(([edge]) => edge === i);
    // A documented building may have an unobserved return. Both modes
    // give it a closed base and courses and leave its openings unknown.
    const visible = treatment && !f && ring === b.rings[0] && neighbour === undefined;
    const point = (t: number, h: number, d = 0): V =>
      [x + (u - x) * t + outside[0] * d / span, base + h, z + (v - z) * t + outside[2] * d / span];
    const band = (bottom: number, top: number, colour: Paint) => {
      if (top > bottom) m.face(colour, outside, [x, base + bottom, z], [u, base + bottom, v], [u, base + top, v], [x, base + top, z]);
    };
    const eaves = ordinary || (visible && !b.fronts) ? height : b.height - b.rise;
    if (visible && span > .8) {
      const foot = Math.min(.62, eaves * .12);
      const windows = ordinary === 'B' && bays > 0;
      const count = Math.max(bays, 1);
      const floor = (j: number) => foot + (eaves - foot) * j / levels;
      m.use('matte');
      band(low, foot, dim(wall, .68));
      // The same subdivisions in A and B keep culling and LOD identical.
      for (let k = 0; k < count; k += 3) for (let j = 0; j < levels; j += 6) {
        const cols = Math.min(count - k, 3), rows = Math.min(levels - j, 6);
        const l = k / count, r = (k + cols) / count;
        const a = floor(j), c = floor(j + rows);
        m.face(wall, outside, point(l, a), point(r, a), point(r, c), point(l, c));
        texture(m, windows ? 1 : b.floors > 0 ? 385 : 769, 1,
          cols * (windows || b.floors > 0 ? 128 : 128 / 3) - 2, rows * 128 - 2);
      }
      if (detail && span > 2) {
        const ledge = (h: number, depth: number, thick: number) => {
          m.face(dim(wall, .66), outside, point(0, h - thick), point(1, h - thick), point(1, h, depth), point(0, h, depth));
          m.face(ivory, outside, point(0, h, depth), point(1, h, depth), point(1, h + thick), point(0, h + thick));
        };
        ledge(eaves, .16, .17);
        if (levels > 1 && b.floors > 0) ledge(floor(1), .1, .085);
        else if (detail > 1) ledge(foot, .07, .065);
      }
    } else band(low, eaves, wall);
    m.use('satin');
    band(Math.max(low, eaves), b.height, roof);
    if (visible && eaves < b.height && low < b.height) texture(m, 898, 8, 124, 120);
    m.use('felt');
    if (f && neighbour === undefined) elevation(site, next, ring[i], base, f, wall, roof, b.rise);
  });
  cap(m, b.rings, base + b.height, roof);
}
