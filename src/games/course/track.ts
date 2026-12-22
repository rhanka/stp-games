/** Turns the data of a track into a smooth road that can be measured. Pure: no renderer, no random generator. */
import type { Scenery, TrackData } from './tracks';

/** Metres between two samples, before the rounding that makes them fit the lap exactly. */
const SPACING = 2;
/** Neighbours on each side in the mean that softens a bend. */
const EASE = 3;
/** Strip of soft ground between the road and the posts. Nobody goes further. */
export const VERGE = 3;
/** Distance of the posts from the road: the wheels do not touch them. */
export const POSTS = VERGE + 0.5;

/**
 * Directions, as in the 3D layer: a heading of 0 goes along -z and grows counterclockwise seen from above, so forward is
 * (-sin, -cos) and the right-hand side is (cos, -sin). `side` is in metres from the middle of the road, positive to the right.
 */
export interface Track {
  readonly scenery: Scenery;
  readonly half: number;
  /** Length of a lap in metres. */
  readonly length: number;
  /** Metres between two samples. */
  readonly spacing: number;
  readonly count: number;
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly heading: Float64Array;
  /** Change of heading per metre: positive in a bend to the left. */
  readonly bend: Float64Array;
  readonly lanterns: readonly { x: number; z: number; at: number; side: number }[];
  readonly decor: readonly Decor[];
}

/** One thing beside the road. `kind` is an index in the list of its scenery. */
export interface Decor {
  readonly x: number;
  readonly z: number;
  readonly kind: number;
  readonly size: number;
  readonly turn: number;
}

/** Different things in each scenery, drawn by the views. */
export const DECOR_KINDS = 4;

/** Angle between -PI and PI. */
export const wrap = (angle: number): number => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Stable variety for the scenery, without touching the seeded generator. From 0 to 1. */
export function scatter(a: number, b: number): number {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function spline(points: TrackData['points'], at: number): [number, number] {
  const n = points.length;
  const i = Math.floor(at);
  const t = at - i;
  const p = (k: number) => points[(i + k + n) % n];
  const mixed = (axis: 0 | 1) => {
    const [a, b, c, d] = [p(-1)[axis], p(0)[axis], p(1)[axis], p(2)[axis]];
    return b + (t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))) / 2;
  };
  return [mixed(0), mixed(1)];
}

type Line = [x: number, z: number][];

/** Points at equal distances along a closed line. */
function resample(line: Line, spacing: number): { points: Line; length: number } {
  const n = line.length;
  const reached = [0];
  for (let i = 1; i <= n; i++) {
    reached.push(reached[i - 1] + Math.hypot(line[i % n][0] - line[i - 1][0], line[i % n][1] - line[i - 1][1]));
  }
  const length = reached[n];
  // A multiple of four: the kerbs, in two shades, and the posts then join at the start line.
  const count = 4 * Math.round(length / spacing / 4);
  let k = 0;
  const points = Array.from({ length: count }, (_, i): [number, number] => {
    const at = (i * length) / count;
    while (reached[k + 1] < at) k++;
    const t = (at - reached[k]) / (reached[k + 1] - reached[k]);
    const [a, b] = [line[k], line[(k + 1) % n]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  });
  return { points, length };
}

/** Opens the tightest bends: each point becomes the mean of its neighbours. */
function relax(line: Line): Line {
  const n = line.length;
  const mean = (i: number, axis: 0 | 1) => {
    let sum = 0;
    for (let k = -EASE; k <= EASE; k++) sum += line[(i + k + n) % n][axis];
    return sum / (2 * EASE + 1);
  };
  return line.map((_, i) => [mean(i, 0), mean(i, 1)]);
}

export function buildTrack(data: TrackData): Track {
  const PARTS = 40;
  const fine = Array.from({ length: data.points.length * PARTS }, (_, i) => spline(data.points, i / PARTS));
  const { points, length } = resample(relax(relax(resample(fine, SPACING).points)), SPACING);
  const count = points.length;
  const spacing = length / count;
  const x = Float64Array.from(points, (point) => point[0]);
  const z = Float64Array.from(points, (point) => point[1]);
  const heading = new Float64Array(count);
  const bend = new Float64Array(count);
  const next = (i: number, by: number) => (i + by + count) % count;
  for (let i = 0; i < count; i++) {
    const [a, b] = [next(i, -1), next(i, 1)];
    heading[i] = Math.atan2(-(x[b] - x[a]), -(z[b] - z[a]));
  }
  for (let i = 0; i < count; i++) bend[i] = wrap(heading[next(i, 1)] - heading[next(i, -1)]) / (2 * spacing);

  const lanterns = data.lanterns.flatMap(([at, row]) => {
    const i = Math.round(at * count) % count;
    const gap = (data.half * 2 - 2.4) / (row - 1);
    return Array.from({ length: row }, (_, k) => {
      const side = k * gap - data.half + 1.2;
      return { x: x[i] + Math.cos(heading[i]) * side, z: z[i] - Math.sin(heading[i]) * side, at: i * spacing, side };
    });
  });

  const decor: Decor[] = [];
  const clear = data.half + VERGE + 1.6;
  for (let i = 0; i < count; i += 3) {
    for (let hand = -1; hand <= 1; hand += 2) {
      const luck = (k: number) => scatter(i * 2 + hand, k);
      const side = hand * (clear + 0.6 + luck(1) * 7);
      const px = x[i] + Math.cos(heading[i]) * side;
      const pz = z[i] - Math.sin(heading[i]) * side;
      let free = i > 2 && i < count - 2; // the arch stands at the start
      for (let j = 0; j < count && free; j++) free = Math.hypot(x[j] - px, z[j] - pz) > clear;
      for (let j = 0; j < decor.length && free; j++) free = Math.hypot(decor[j].x - px, decor[j].z - pz) > 3;
      if (free) decor.push({ x: px, z: pz, kind: Math.floor(luck(2) * DECOR_KINDS), size: 0.85 + luck(3) * 0.5, turn: luck(4) * 2 * Math.PI });
    }
  }
  return { scenery: data.scenery, half: data.half, length, spacing, count, x, z, heading, bend, lanterns, decor };
}

/** Sample nearest to a point, searched from the one that was nearest just before. */
export function nearest(track: Track, from: number, x: number, z: number): number {
  const { count } = track;
  const gap = (i: number) => (track.x[i] - x) ** 2 + (track.z[i] - z) ** 2;
  let best = from;
  let least = gap(from);
  for (const direction of [1, -1]) {
    for (;;) {
      const i = (best + direction + count) % count;
      const other = gap(i);
      if (other >= least) break;
      best = i;
      least = other;
    }
  }
  return best;
}

/** Sample that lies `metres` further on the lap. */
export const ahead = (track: Track, from: number, metres: number): number =>
  (((from + Math.round(metres / track.spacing)) % track.count) + track.count) % track.count;
