import { hex, type Mason } from '../mason';
import type { Theme } from '../theme';
import { contains, type Bounds, type Point } from './grid';
import type { Closure, RoadMetre } from './grandRoad';
import { distance, offset, toward } from './plan';
import { ASPHALT, at } from './streets';

export type BarrierPanel = readonly [start: Point, end: Point, last: boolean];

export function barrierPanels(metres: readonly RoadMetre[], closures: readonly Closure[]): BarrierPanel[] {
  const count = metres.length;
  return closures.flatMap(([from, to, side]) => {
    const span = (to - from + count) % count;
    const panels = Math.ceil(span / 2.5);
    const points = Array.from({ length: panels + 1 }, (_, i) => {
      const index = (from + Math.round(span * i / panels)) % count;
      const [x, z, left, right] = metres[index];
      const [ax, az] = metres[(index + count - 1) % count], [bx, bz] = metres[(index + 1) % count];
      const [dx, dz] = toward([ax, az], [bx, bz]);
      return offset([x, z], [-dz, dx], side * ((side < 0 ? left : right) + 0.42));
    });
    return points.slice(1).map((end, i): BarrierPanel => [points[i], end, i === panels - 1]);
  });
}

export function drawGrandBarriers(m: Mason, theme: Theme, bounds: Bounds, panels: readonly BarrierPanel[]) {
  const iron = hex(theme.night ? 0x42645e : 0x284c43);
  const enamel = hex(theme.night ? 0xffbd73 : 0xe6c98f);
  for (const [a, b, last] of panels) {
    const length = distance(a, b), [dx, dz] = toward(a, b);
    const middle = offset(a, [dx, dz], length / 2);
    if (!contains(middle, bounds)) continue;
    const angle = Math.atan2(-dz, dx);
    m.base = at(a, 0);
    for (const point of last ? [a, b] : [a]) {
      m.use('matte');
      m.box(theme.trim, at(point, ASPHALT + 0.075), [0.34, 0.15, 0.31], angle);
      m.use('satin');
      m.box(iron, at(point, ASPHALT + 0.55), [0.095, 1.1, 0.095], angle);
      m.box(iron, at(point, ASPHALT + 1.12), [0.15, 0.06, 0.15], angle);
    }
    m.use('satin');
    for (const y of [0.34, 0.65, 0.98]) m.box(iron, at(middle, ASPHALT + y), [length, 0.065, 0.055], angle);
    for (const ratio of [0.25, 0.5, 0.75]) {
      m.box(iron, at(offset(a, [dx, dz], ratio * length), ASPHALT + 0.65), [0.036, 0.62, 0.035], angle);
    }
    m.use('enamel', theme.night ? 0.75 : 0.13);
    m.box(enamel, at(middle, ASPHALT + 0.96), [0.29, 0.15, 0.073], angle);
  }
}
