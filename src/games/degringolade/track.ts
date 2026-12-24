/**
 * A circuit: a closed line in space, seen by the rules as `s`, metres along it, and `d`, metres to its right. Everything the rules read is a table with
 * one entry for each metre, made without a sine, so that every machine finds the same one.
 */
import { pathOf } from '../../cities/path';
import { clamp } from './maths';

/** x, height, z, and the half width of the road where it is not the usual one. */
export type Knot = readonly [x: number, y: number, z: number, half?: number];

/** `ville` is a drawn road of the tests: testCircuit.ts. It is not in what a player downloads. */
export type CircuitId = 'paris' | 'plage' | 'jungle' | 'paris1900' | 'ville';

/** On its right, a ramp and a hole after it; on its left, the road goes on. */
export interface Fork {
  /** Metres of the ramp, and its height at its end. */
  readonly long: number;
  readonly up: number;
  /** Metres to the right of the line: the ramp and the hole are beyond it. */
  readonly from: number;
  /** Metres from the foot of the ramp to the water, then of water. */
  readonly water: readonly [after: number, long: number];
  /** Where the road goes on, in metres to the right: who fell comes back there. */
  readonly back: number;
  /** Metres from the road down to the water. */
  readonly deep?: number;
}

export interface Circuit {
  readonly id: CircuitId;
  readonly knots: readonly Knot[];
  /** Metres between the first knot and the finish line. */
  readonly line: number;
  /** The knots of a place of `src/cities`: the road is exactly the published one, for its times and traces last as long as it does. */
  readonly published?: true;
  /** Metres on each side over which the line is made round: more for the corners of streets. */
  readonly ease?: number;
  /** Jumps, by share of the lap: metres of the slope, and its height at the end. */
  readonly ramps: readonly { readonly at: number; readonly long: number; readonly up: number }[];
  /** The catapult: where it takes the karts, and where it leaves them. */
  readonly throws?: readonly [from: number, to: number];
  readonly tunnel?: readonly [from: number, to: number];
  readonly fork?: Fork & { /** Share of the lap. */ readonly at: number };
  /** Shares of the lap where the left half of the road is wet sand, fast and slippery, and the right half dry sand, heavy, where a wheel holds. */
  readonly sand?: readonly [from: number, to: number];
  /** Shares of the lap where the road hangs and swings: only to be seen. */
  readonly swings?: readonly [from: number, to: number];
  /** Rough ground open on one side, inside a bend. */
  readonly cuts: readonly { readonly from: number; readonly to: number; readonly side: -1 | 1; readonly wide: number }[];
  /** Pads: share of the lap and place across, from -1 to 1. */
  readonly pads: readonly (readonly [at: number, across: number])[];
  readonly boxes: readonly number[];
  /** Rows of nuts: share of the lap, place across at the first one and at the last. */
  readonly nuts: readonly (readonly [at: number, from: number, to: number])[];
  /** Where the danger of each lap starts to roll. */
  readonly danger: number;
  /** Where the scenes of the lessons begin, as shares of the lap: on a straight, with the time to read before the bend. */
  readonly lessons?: Readonly<Record<string, number>>;
}

export interface Track {
  readonly circuit: Circuit;
  /** Metres of a lap: a whole number. */
  readonly length: number;
  /** For each metre. 1 / radius, positive to the right; metres up for a metre along; height of the road, ramps included; half of its width. */
  readonly bend: Float64Array;
  readonly slope: Float64Array;
  readonly high: Float64Array;
  readonly half: Float64Array;
  /** Of the line, for the drawing: its place, and its way as a unit vector. */
  readonly x: Float64Array;
  readonly z: Float64Array;
  readonly wayX: Float64Array;
  readonly wayZ: Float64Array;
  readonly throws: readonly [number, number] | null;
  readonly fork: (Fork & { readonly s: number }) | null;
  readonly sand: readonly [number, number] | null;
  readonly cuts: readonly { readonly from: number; readonly to: number; readonly side: -1 | 1; readonly wide: number }[];
  readonly pads: readonly { readonly s: number; readonly d: number }[];
  readonly boxes: readonly number[];
  readonly nuts: readonly { readonly s: number; readonly d: number }[];
  readonly danger: number;
}

export const HALF = 7.5;
/** From the edge of the road to the barrier, for the middle of a kart. */
export const VERGE = 0.6;
export const PAD = { long: 7, half: 2 };
export const NUTS_IN_ROW = 5;

const EASE = 5;

/** Mean of the values around each one, on a ring. */
function soften(values: Float64Array, reach: number): Float64Array {
  const { length } = values;
  const out = new Float64Array(length);
  let sum = 0;
  for (let i = -reach; i <= reach; i++) sum += values[(i + length) % length];
  for (let i = 0; i < length; i++) {
    out[i] = sum / (2 * reach + 1);
    sum += values[(i + reach + 1) % length] - values[(i - reach + length) % length];
  }
  return out;
}

type Line = Pick<Track, 'length' | 'x' | 'z' | 'high' | 'half' | 'wayX' | 'wayZ'>;

/** The line of a road that we draw: a curve through the knots, cut in whole metres from the finish line, then made round. */
function drawn({ knots, line, ease = EASE }: Circuit): Line {
  const count = knots.length;
  // A curve through the knots, in small steps, then cut in whole metres.
  const fine: number[][] = [];
  const STEPS = 40;
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((step) => knots[(i + step + count) % count]);
    for (let j = 0; j < STEPS; j++) {
      const t = j / STEPS;
      const of = (p: number, q: number, r: number, s: number) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)));
      const share = t * t * (3 - 2 * t);
      fine.push([of(a[0], b[0], c[0], d[0]), b[1] + (c[1] - b[1]) * share * 0.35 + 0.65 * (of(a[1], b[1], c[1], d[1]) - b[1]), of(a[2], b[2], c[2], d[2]),
        (b[3] ?? HALF) + ((c[3] ?? HALF) - (b[3] ?? HALF)) * share]);
    }
  }
  const gaps = fine.map((p, i) => {
    const q = fine[(i + 1) % fine.length];
    return Math.sqrt((q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2);
  });
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  const length = Math.round(total);
  const [x, y, z, half] = [0, 1, 2, 3].map(() => new Float64Array(length));
  for (let i = 0, at = 0, past = 0; i < length; i++) {
    const goal = ((i + line) % length) * (total / length);
    if (goal < past) at = past = 0;
    while (past + gaps[at] < goal) past += gaps[at++];
    const share = (goal - past) / gaps[at];
    const [p, q] = [fine[at], fine[(at + 1) % fine.length]];
    [x, y, z, half].forEach((out, axis) => (out[i] = p[axis] + (q[axis] - p[axis]) * share));
  }
  const [softX, softZ] = [soften(soften(x, ease), ease), soften(soften(z, ease), ease)];
  const [wayX, wayZ] = [new Float64Array(length), new Float64Array(length)];
  for (let i = 0; i < length; i++) {
    const [before, after] = [(i + length - 1) % length, (i + 1) % length];
    const [dx, dz] = [softX[after] - softX[before], softZ[after] - softZ[before]];
    const far = Math.sqrt(dx * dx + dz * dz);
    wayX[i] = dx / far;
    wayZ[i] = dz / far;
  }
  return { length, x: softX, z: softZ, high: soften(y, 10), half, wayX, wayZ };
}

/** The line of a place of `src/cities`: its very own, that nothing here makes round. Only the metre 0 moves, to the finish line. */
function published({ knots, line }: Circuit): Line {
  const path = pathOf(knots.map(([x, y, z, half = HALF]) => [x, y, z, half] as const));
  const turned = (values: ArrayLike<number>) => Float64Array.from(values, (_, i) => values[(i + line) % path.length]);
  return { length: path.length, x: turned(path.x), z: turned(path.z), high: turned(path.high), half: turned(path.half), wayX: turned(path.wayX), wayZ: turned(path.wayZ) };
}

export function buildTrack(circuit: Circuit): Track {
  const { length, x, z, high, half, wayX, wayZ } = circuit.published ? published(circuit) : drawn(circuit);
  const next = (i: number) => (i + 1) % length;
  const last = (i: number) => (i + length - 1) % length;
  const bend = new Float64Array(length);
  for (let i = 0; i < length; i++) {
    const [a, b] = [last(i), next(i)];
    const far = Math.sqrt((x[b] - x[a]) ** 2 + (z[b] - z[a]) ** 2);
    bend[i] = (wayX[a] * wayZ[b] - wayZ[a] * wayX[b]) / far;
  }
  const place = (share: number) => Math.round(share * length) % length;
  for (const { at, long, up } of circuit.ramps) for (let i = 0; i < long; i++) high[(place(at) + i) % length] += up * ((i + 1) / long) ** 1.35;
  const slope = high.map((value, i) => {
    const change = high[next(i)] - value;
    return change < -0.9 ? 0 : change; // the end of a ramp is no slope
  });
  return {
    circuit, length, bend: soften(bend, 4), slope, high, half, x, z, wayX, wayZ,
    throws: circuit.throws ? [place(circuit.throws[0]), place(circuit.throws[1])] : null,
    fork: circuit.fork ? { ...circuit.fork, s: place(circuit.fork.at) } : null,
    sand: circuit.sand ? [place(circuit.sand[0]), place(circuit.sand[1])] : null,
    cuts: circuit.cuts.map(({ from, to, ...cut }) => ({ ...cut, from: place(from), to: place(to) })),
    pads: circuit.pads.map(([at, across]) => ({ s: place(at), d: across * (half[place(at)] - PAD.half) })),
    boxes: circuit.boxes.map(place),
    nuts: circuit.nuts.flatMap(([at, from, to]) => Array.from({ length: NUTS_IN_ROW }, (_, i) => {
      const s = (place(at) + i * 6) % length;
      return { s, d: (from + ((to - from) * i) / (NUTS_IN_ROW - 1)) * (half[s] - 1) };
    })),
    danger: place(circuit.danger),
  };
}

export const wrap = (track: Track, s: number): number => ((s % track.length) + track.length) % track.length;
/** One of the tables of the track at any `s`. */
export function read(table: Float64Array, s: number): number {
  const { length } = table;
  const at = ((s % length) + length) % length;
  const i = Math.floor(at) % length;
  return table[i] + (table[(i + 1) % length] - table[i]) * (at - Math.floor(at));
}
/** Height of the road. The end of a ramp is a step, never a slope. */
export function roadAt(track: Track, s: number): number {
  const { high, length } = track;
  const at = wrap(track, s);
  const i = Math.floor(at) % length;
  const change = high[(i + 1) % length] - high[i];
  return high[i] + (change < -0.9 ? 0 : change * (at - Math.floor(at)));
}
/** Metres over which the side of the ramp of a fork goes down to the road. */
export const WEDGE = 1.6;
/** What the ramp of a fork adds to the road, which is the same from one side to the other. */
export function liftAt({ fork, length }: Track, s: number, d: number): number {
  if (!fork || d <= fork.from) return 0;
  const share = ((((s - fork.s) % length) + length) % length) / fork.long;
  return share < 1 ? fork.up * share * (0.5 + 0.5 * share) * Math.min(1, (d - fork.from) / WEDGE) : 0;
}
/** Height of what a wheel touches. */
export const groundAt = (track: Track, s: number, d: number): number => roadAt(track, s) + liftAt(track, s, d);
/** Metres up for a metre along. */
export function slopeAt(track: Track, s: number, d = 0): number {
  const lift = liftAt(track, s, d);
  return read(track.slope, s) + (lift > 0 ? (lift - liftAt(track, s - 0.2, d)) / 0.2 : 0);
}
/** What the ground takes from the curve of a wheel and gives to its speed, as shares. */
const [ROAD, WET, DRY] = [{ grip: 1, pace: 1 }, { grip: 0.7, pace: 1.05 }, { grip: 1, pace: 0.94 }] as const;
export const soilAt = (track: Track, s: number, d: number): { readonly grip: number; readonly pace: number } =>
  !track.sand || !between(wrap(track, s), track.sand[0], track.sand[1]) ? ROAD : d < 0 ? WET : DRY;
/** Whether there is no road there, only water. */
export const isWater = (track: Track, s: number, d: number): boolean =>
  track.fork !== null && d > track.fork.from && between(wrap(track, s - track.fork.s), track.fork.water[0], track.fork.water[0] + track.fork.water[1]);
/** Whether `s`, on the ring, is from `from` to `to`. */
export const between = (s: number, from: number, to: number): boolean => (from <= to ? s >= from && s < to : s >= from || s < to);

/** How far from the line a kart can go on this side. */
export function sideAt(track: Track, s: number, side: number): number {
  const at = wrap(track, s);
  const edge = read(track.half, at) + VERGE;
  for (const cut of track.cuts) {
    if (cut.side !== side || !between(at, cut.from, cut.to)) continue;
    const span = (cut.to - cut.from + track.length) % track.length;
    const inside = (at - cut.from + track.length) % track.length;
    return edge + cut.wide * clamp(Math.min(inside, span - inside) / 22, 0, 1);
  }
  return edge;
}

export interface Place { x: number; y: number; z: number; /** Unit vector along the road. */ wayX: number; wayZ: number }
/** The point of the world at `s`, `d` and `y` metres over the road. */
export function placeAt(out: Place, track: Track, s: number, d = 0, y = 0): Place {
  const [wx, wz] = [read(track.wayX, s), read(track.wayZ, s)];
  const far = Math.sqrt(wx * wx + wz * wz);
  out.wayX = wx / far;
  out.wayZ = wz / far;
  // The right of the way (x, z) is (-z, x).
  out.x = read(track.x, s) - out.wayZ * d;
  out.y = groundAt(track, s, d) + y;
  out.z = read(track.z, s) + out.wayX * d;
  return out;
}
