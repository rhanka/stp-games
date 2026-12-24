/** The convex solids that things are made of. */
import type { Point, Solid } from './shadow';

/** `x`, `y`, `z`: the middle of its foot. */
export const box = (x: number, y: number, z: number, width: number, height: number, depth: number, tone = 0.5): Solid => ({
  tone, points: [-0.5, 0.5].flatMap((a) => [0, 1].flatMap((b) => [-0.5, 0.5].map((c): Point => [x + a * width, y + b * height, z + c * depth]))),
});

/** Rings one above the other: `[radius, y]`, no hollow between them. */
export const round = (x: number, z: number, rings: readonly (readonly [number, number])[], tone = 0.5): Solid => ({
  tone, points: rings.flatMap(([radius, y]) => Array.from({ length: 12 }, (_, i): Point => [x + radius * Math.cos((i / 6) * Math.PI), y, z + radius * Math.sin((i / 6) * Math.PI)])),
});

/** A bar with round ends. */
export const bar = ([ax, ay, az]: Point, [bx, by, bz]: Point, from: number, to = from, tone = 0.5): Solid => ({
  tone, points: [-1, -0.5, 0.5, 1].flatMap((level) => Array.from({ length: 6 }, (_, i): Point => {
    const wide = Math.sqrt(1 - level * level);
    return [wide * Math.cos((i / 3) * Math.PI), level, wide * Math.sin((i / 3) * Math.PI)];
  })).flatMap(([x, y, z]): Point[] => [[ax + x * from, ay + y * from, az + z * from], [bx + x * to, by + y * to, bz + z * to]]),
});

/** Bars from point to point: a handle, a rope. */
export const bars = (points: readonly Point[], width: number, tone = 0.5): Solid[] => points.slice(1).map((point, i) => bar(points[i], point, width, width, tone));

/** Points of a part of a circle, from one angle to another. */
export const arc = (x: number, y: number, radius: number, from: number, to: number, parts: number): Point[] =>
  Array.from({ length: parts + 1 }, (_, i) => {
    const angle = from + ((to - from) * i) / parts;
    return [x + radius * Math.cos(angle), y + radius * Math.sin(angle), 0];
  });

/** A board: a convex drawing with a thickness. */
export const board = (points: readonly (readonly number[])[], tone = 0.55, thick = 3): Solid => ({
  tone, points: points.flatMap(([x, y]): Point[] => [[x, y, -thick / 2], [x, y, thick / 2]]),
});
