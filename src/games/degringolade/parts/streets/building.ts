import { cap, dim, hex, type Paint, type V } from '../../../../cities/mason';
import type { Site } from '../../../../cities/street';
import type { Building, Front, Point } from './layout';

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
function elevation({ m, detail }: Site, [x, z]: Point, [u, v]: Point, y: number, front: Front, stone: Paint, roof: Paint, rise: number) {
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

export function building(site: Site, b: Building, base: number, tops: Map<string, number>, ground: number) {
  const { m } = site;
  const wall = hex(b.wall), roof = hex(b.roof);
  m.use('stone');
  for (const ring of b.rings) ring.forEach(([x, z], i) => {
    const next = ring[(i + 1) % ring.length];
    const [u, v] = next;
    const outside: V = [v - z, 0, x - u];
    const neighbour = tops.get(wallKey(ring[i], next));
    const low = (neighbour ?? ground - 0.1) - base;
    const band = (bottom: number, top: number, colour: Paint) => {
      if (top > bottom) m.face(colour, outside, [x, base + bottom, z], [u, base + bottom, v], [u, base + top, v], [x, base + top, z]);
    };
    const eaves = b.height - b.rise;
    band(low, eaves, wall);
    band(Math.max(low, eaves), b.height, roof);
    const f = ring === b.rings[0] && b.fronts?.find(([edge]) => edge === i);
    if (f && neighbour === undefined) elevation(site, next, ring[i], base, f, wall, roof, b.rise);
  });
  cap(m, b.rings, base + b.height, roof);
}
