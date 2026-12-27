import type { Bounds, Point } from './grid.ts';

export function boundsOf(points: readonly Point[]): Bounds {
  let w = Infinity, n = Infinity, e = -Infinity, s = -Infinity;
  for (const [x, z] of points) {
    w = Math.min(w, x); n = Math.min(n, z); e = Math.max(e, x); s = Math.max(s, z);
  }
  return [w, n, e, s];
}

export const expand = ([w, n, e, s]: Bounds, metres: number): Bounds => [w - metres, n - metres, e + metres, s + metres];
export const distance = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const offset = ([x, z]: Point, [dx, dz]: Point, d: number): Point => [x + dx * d, z + dz * d];
export const toward = (a: Point, b: Point): Point => {
  const length = distance(a, b) || 1;
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
};

export function segmentDistance(point: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return distance(point, offset(a, [dx, dz], t));
}

export function area(ring: readonly Point[]): number {
  const [x, z] = ring[0];
  return ring.reduce((sum, a, i) => {
    const b = ring[(i + 1) % ring.length];
    return sum + (a[0] - x) * (b[1] - z) - (a[1] - z) * (b[0] - x);
  }, 0) / 2;
}

export function inRing([x, z]: Point, ring: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[i], [bx, bz] = ring[j];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}
