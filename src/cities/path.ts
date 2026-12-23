/** The line of a circuit, one entry for each metre. A game brings its own, with the same fields: its track. */
export interface Path {
  /** Metres of a lap: a whole number. */
  readonly length: number;
  readonly x: ArrayLike<number>;
  readonly z: ArrayLike<number>;
  /** Height of the road. */
  readonly high: ArrayLike<number>;
  /** The way of the race, as a unit vector. Its right is (-wayZ, wayX). */
  readonly wayX: ArrayLike<number>;
  readonly wayZ: ArrayLike<number>;
  /** Half of the width of the road. */
  readonly half: ArrayLike<number>;
}
/** x, height, z, half width. */
export type Knot = readonly [x: number, y: number, z: number, half: number];

export const wrap = (length: number, s: number): number => ((s % length) + length) % length;

/** A closed curve through the knots, cut in whole metres: for the tools and for a game that has no track of its own. */
export function pathOf(knots: readonly Knot[]): Path {
  const count = knots.length;
  const fine: number[][] = [];
  const STEPS = 24;
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((step) => knots[(i + step + count) % count]);
    for (let j = 0; j < STEPS; j++) {
      const t = j / STEPS;
      fine.push([0, 1, 2, 3].map((k) => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))));
    }
  }
  const gaps = fine.map((p, i) => Math.hypot(fine[(i + 1) % fine.length][0] - p[0], fine[(i + 1) % fine.length][2] - p[2]));
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const length = Math.round(total);
  const [x, high, z, half, wayX, wayZ] = Array.from({ length: 6 }, () => new Float64Array(length));
  for (let i = 0, at = 0, past = 0; i < length; i++) {
    const goal = (i * total) / length;
    while (past + gaps[at] < goal) past += gaps[at++];
    const share = (goal - past) / gaps[at];
    const [p, q] = [fine[at], fine[(at + 1) % fine.length]];
    [x, high, z, half].forEach((out, k) => (out[i] = p[k] + (q[k] - p[k]) * share));
  }
  for (let i = 0; i < length; i++) {
    const [a, b] = [(i + length - 1) % length, (i + 1) % length];
    const far = Math.hypot(x[b] - x[a], z[b] - z[a]);
    [wayX[i], wayZ[i]] = [(x[b] - x[a]) / far, (z[b] - z[a]) / far];
  }
  return { length, x, z, high, wayX, wayZ, half };
}
