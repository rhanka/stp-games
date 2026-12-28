/** Metres, counterclockwise as seen on a map with -z up. Positive offset is right of the driver. */
export const LENGTH = 400;
export const HALF_ROAD = 5.6;
export const RADIUS = 28;
const ARC = Math.PI * RADIUS;
const STRAIGHT = LENGTH / 2 - ARC;

export const wrap = (distance: number): number => ((distance % LENGTH) + LENGTH) % LENGTH;
export const ahead = (from: number, to: number): number => wrap(to - from + LENGTH / 2) - LENGTH / 2;
export const clamp = (x: number, low: number, high: number): number => Math.max(low, Math.min(high, x));

export interface RoadPoint {
  x: number;
  z: number;
  yaw: number;
}

export function road(s: number, offset = 0): RoadPoint {
  const d = wrap(s);
  if (d < STRAIGHT) return { x: RADIUS + offset, z: -d, yaw: 0 };
  if (d < LENGTH / 2) {
    const yaw = (d - STRAIGHT) / RADIUS;
    return { x: (RADIUS + offset) * Math.cos(yaw), z: -STRAIGHT - (RADIUS + offset) * Math.sin(yaw), yaw };
  }
  if (d < LENGTH / 2 + STRAIGHT) return { x: -RADIUS - offset, z: d - LENGTH / 2 - STRAIGHT, yaw: Math.PI };
  const yaw = Math.PI + (d - LENGTH / 2 - STRAIGHT) / RADIUS;
  return { x: (RADIUS + offset) * Math.cos(yaw), z: -(RADIUS + offset) * Math.sin(yaw), yaw };
}

/** Signed distance from the road centreline, including on either semicircle. */
export function offsetAt(x: number, z: number): number {
  return Math.hypot(x, z - clamp(z, -STRAIGHT, 0)) - RADIUS;
}

export function curvature(s: number): number {
  const local = wrap(s) % (LENGTH / 2);
  return local >= STRAIGHT ? 1 / RADIUS : 0;
}

export function metresToBend(s: number): number {
  return Math.max(0, STRAIGHT - (wrap(s) % (LENGTH / 2)));
}
