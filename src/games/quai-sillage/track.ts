/** Metres, counterclockwise as seen on a map with -z up. Positive offset is right of the driver. */
export const LENGTH = 1000;
export const HALF_ROAD = 5.6;
export const RADIUS = 64;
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

export const TUNNEL = { start: 105, end: 200 };
export const BRIDGE = { start: 588, end: 745 };

export function sector(s: number): "tunnel" | "bridge" | "finish" {
  const d = wrap(s);
  if (d >= TUNNEL.start - 36 && d < LENGTH / 2) return "tunnel";
  return d >= BRIDGE.start - 38 && d < 846 ? "bridge" : "finish";
}
