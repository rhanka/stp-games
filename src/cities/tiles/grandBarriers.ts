import { hex, type Mason } from '../mason';
import type { Theme } from '../theme';
import { contains, type Bounds, type Point } from './grid';
import { closureSpan, type Closure, type RoadMetre } from './grandRoad';
import { distance, offset, toward } from './plan';
import { ASPHALT, at } from './streets';

export type BarrierPanel = readonly [start: Point, end: Point, post: boolean, last: boolean];

export function barrierPanels(metres: readonly RoadMetre[], closures: readonly Closure[]): BarrierPanel[] {
  const count = metres.length;
  if (!count) return [];
  return closures.flatMap(([from, to, side, startKerb, endKerb]) => {
    const span = closureSpan(from, to, count);
    if (!span) return [];
    const spans = Math.ceil(span / 2);
    const points = Array.from({ length: spans + 1 }, (_, i) => {
      const index = (from + Math.round(span * i / spans)) % count;
      const [x, z, left, right] = metres[index];
      const [ax, az] = metres[(index + count - 1) % count], [bx, bz] = metres[(index + 1) % count];
      const [dx, dz] = toward([ax, az], [bx, bz]);
      const edge = i === 0 ? startKerb : i === spans ? endKerb : side < 0 ? left : right;
      return offset([x, z], [-dz, dx], side * (edge + 0.42));
    });
    // Trim corners without moving the stone feet that anchor the line to the pavement.
    let rail = points;
    for (let pass = 0; pass < 3; pass++) {
      rail = [points[0], ...rail.slice(1).flatMap((b, i) => {
        const a = rail[i], way = toward(a, b), length = distance(a, b);
        return [offset(a, way, length * 0.25), offset(a, way, length * 0.75)];
      }), points[spans]];
    }
    // Keep posts at panel scale on straight runs. Retain the curved pieces where
    // a longer chord would be visibly out of line.
    const ends = [rail[0]];
    for (let i = 1; i < rail.length - 1; i++) {
      const from = ends.at(-1)!, to = rail[i + 1];
      const [dx, dz] = toward(from, to);
      const error = Math.abs((rail[i][0] - from[0]) * dz - (rail[i][1] - from[1]) * dx);
      if (distance(from, to) > 2.4 || error > 0.018) ends.push(rail[i]);
    }
    ends.push(points[spans]);
    let sincePost = Infinity;
    return ends.slice(1).map((end, i): BarrierPanel => {
      const start = ends[i], post = sincePost >= 1.35;
      sincePost = (post ? 0 : sincePost) + distance(start, end);
      return [start, end, post, i === ends.length - 2];
    });
  });
}

export function drawGrandBarriers(m: Mason, theme: Theme, bounds: Bounds, panels: readonly BarrierPanel[]) {
  const iron = hex(theme.night ? 0x42645e : 0x284c43);
  const enamel = hex(theme.night ? 0xffbd73 : 0xe6c98f);
  for (const [a, b, post, last] of panels) {
    const length = distance(a, b), [dx, dz] = toward(a, b);
    const middle = offset(a, [dx, dz], length / 2);
    if (!contains(middle, bounds)) continue;
    const angle = Math.atan2(-dz, dx);
    m.base = at(a, 0);
    for (const point of [...(post ? [a] : []), ...(last ? [b] : [])]) {
      m.use('matte');
      m.box(theme.trim, at(point, ASPHALT + 0.075), [0.34, 0.15, 0.31], angle);
      m.use('satin');
      m.box(iron, at(point, ASPHALT + 0.55), [0.095, 1.1, 0.095], angle);
      m.box(iron, at(point, ASPHALT + 1.12), [0.15, 0.06, 0.15], angle);
    }
    m.use('satin');
    for (const y of [0.34, 0.65, 0.98]) {
      m.box(iron, at(middle, ASPHALT + y), [length + 0.028, 0.065, 0.055], angle, 'ubf');
    }
    const uprights = Math.floor(length / 0.55);
    for (let i = 1; i <= uprights; i++) {
      m.box(iron, at(offset(a, [dx, dz], i * length / (uprights + 1)), ASPHALT + 0.65),
        [0.036, 0.62, 0.035], angle, 'bf');
    }
    m.use('enamel', theme.night ? 0.75 : 0.13);
    if (post) m.box(enamel, at(a, ASPHALT + 0.96), [0.29, 0.15, 0.073], angle);
  }
}
