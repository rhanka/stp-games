/**
 * The mountain as a formula: metres across (`x`), metres down the run (`s`), and the height of the snow. The rules and the picture read the same one.
 * In the scene, z = -s. A run is a seed and a word: one letter for each piece of 48 m, which says what is there.
 */
import { chance, clamp, ease } from './maths';

export const PIECE = 48;
/** The line of the run goes from one point to the next by a smooth curve. */
const REACH = 90;
/** Metres of plain snow before the start and after the finish. */
export const APRON = 60;

export type Idea =
  | '.' /* plain */ | 'b' /* bumps */ | 'r' /* ramp */ | 'x' /* road to jump */ | 'i' /* ice */ | 'p' /* bridge */ | 'u' /* tunnel */
  | 'm' /* moguls */ | 'c' /* chamois */ | 's' /* snowmen */ | 'f' /* forest on both sides, close */ | 'v' /* village */;

export interface Plan {
  seed: number;
  /** One letter for each piece, or null for a run without an end: they are then drawn by lot. */
  word: string | null;
  /** Metres down for one metre along, on average. */
  steep: number;
  /** Half of its width. */
  half: number;
  /** Metres that the line may go to each side. */
  sway: number;
  /** Doors, a pair in each piece. */
  gates?: boolean;
  trees?: number;
  /** Torches in the place of the posts. */
  torches?: boolean;
  /** Metres per second squared of the gusts. */
  wind?: number;
}

export type ThingKind = 'pine' | 'rock' | 'snowman' | 'chalet' | 'pole' | 'torch' | 'post';
/** Something that stands: `r` is the radius where a skier meets it, 0 when it is only seen. */
export interface Thing { kind: ThingKind; x: number; s: number; r: number; size: number; tone: number }
/** A chamois goes from one side of the run to the other and comes back. */
export interface Chamois { s: number; middle: number; wide: number; turn: number; pace: number }
export interface Gate { s: number; x: number; half: number; side: -1 | 1 }
export interface Ramp { s: number; x: number; long: number; high: number; half: number }
export interface Piece { k: number; idea: Idea; things: Thing[]; gate: Gate | null; ramp: Ramp | null; bumps: number; herd: Chamois[] }

export type Snow = 'groomed' | 'powder' | 'ice' | 'road';
export const ROAD = { from: 21, long: 9 };
export const BRIDGE = { from: 9, to: 39, half: 3.2 };
export const TUNNEL = { from: 2, to: 46, half: 5 };

export interface Slope {
  readonly plan: Plan;
  /** Metres to the finish: Infinity without one. */
  readonly length: number;
  centre(s: number): number;
  /** Metres that the line goes across for one metre down. */
  drift(s: number): number;
  half(s: number): number;
  /** Height of the snow, without the ramps, which are things of their own. */
  soil(x: number, s: number): number;
  ground(x: number, s: number): number;
  snow(x: number, s: number): Snow;
  piece(k: number): Piece;
}

const smoother = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const KEPT = 24;

/** Metres between the run and the lift, on its left. */
export const LIFT = 10.5;
/** Its cable goes straight from one pylon to the next: they stand where two pieces meet. */
const between = (slope: Slope, s: number, at: (slope: Slope, s: number) => number) => {
  const from = Math.floor(s / PIECE) * PIECE;
  const start = at(slope, from);
  return start + ((at(slope, from + PIECE) - start) * (s - from)) / PIECE;
};
const pylonX = (slope: Slope, s: number) => slope.centre(s) - slope.plan.half - LIFT;
const pylonY = (slope: Slope, s: number) => slope.soil(pylonX(slope, s), s) + 9.5;
export const liftX = (slope: Slope, s: number): number => between(slope, s, pylonX);
export const cableAt = (slope: Slope, s: number): number => between(slope, s, pylonY);
/** Where a chamois is, in metres across, at a time of the ride. */
export const chamoisX = ({ middle, wide, turn, pace }: Chamois, time: number): number => middle + wide * Math.sin(time * pace + turn);

export function createSlope(plan: Plan): Slope {
  const { seed, word, steep, sway } = plan;
  const length = word === null ? Infinity : word.length * PIECE;
  const lot = (a: number, b: number) => chance(a, b, seed);
  const [turnA, turnB, turnC, turnD] = [1, 2, 3, 4].map((i) => 6.28 * lot(i, 900));
  /** The first points are on the axis: a start is straight. */
  const point = (i: number) => (i < 1 ? 0 : (lot(i, 901) * 2 - 1) * sway * (i === 1 ? 0.5 : 1));

  const centre = (s: number) => {
    const i = Math.floor(s / REACH);
    const from = point(i);
    return from + (point(i + 1) - from) * smoother(s / REACH - i);
  };
  const drift = (s: number) => {
    const i = Math.floor(s / REACH);
    const t = s / REACH - i;
    return ((point(i + 1) - point(i)) * 30 * t * t * (1 - t) * (1 - t)) / REACH;
  };
  /** Of the drift, for one metre. */
  const bend = (s: number) => {
    const i = Math.floor(s / REACH);
    const t = s / REACH - i;
    return ((point(i + 1) - point(i)) * 60 * t * (1 - t) * (1 - 2 * t)) / (REACH * REACH);
  };

  const ideaOf = (k: number): Idea => {
    if (k < 0) return '.';
    if (word !== null) return (word[k] ?? '.') as Idea;
    if (k < 2) return '.';
    // Without an end, two pieces out of three hold something, and never the same thing twice in a row.
    const choices: readonly Idea[] = k < 8 ? ['b', 'r', 's', 'f'] : ['b', 'r', 's', 'f', 'x', 'i', 'm', 'c', 'p', 'u', 'v'];
    const pick = (at: number) => choices[Math.floor(lot(at, 902) * choices.length)];
    if (k % 3 === 0) return '.';
    return k % 3 === 2 && pick(k) === pick(k - 1) ? 'b' : pick(k);
  };

  const kept: (Piece | undefined)[] = new Array<Piece | undefined>(KEPT);
  const piece = (k: number): Piece => {
    const slot = ((k % KEPT) + KEPT) % KEPT;
    const known = kept[slot];
    if (known?.k === k) return known;
    return (kept[slot] = make(k));
  };

  const half = (s: number) => {
    const k = Math.floor(s / PIECE);
    const { idea } = piece(k);
    if (idea !== 'p' && idea !== 'u') return plan.half;
    const at = s - k * PIECE;
    const [zone, soft] = idea === 'p' ? [BRIDGE, 9] : [TUNNEL, 2];
    const shut = Math.min(ease(at / (zone.from + (idea === 'u' ? 8 : 0))), ease((PIECE - at) / soft));
    return plan.half + (zone.half - plan.half) * shut;
  };

  const down = (s: number) =>
    -steep * (s - 0.34 * 61 * (Math.cos(s / 61 + turnA) - Math.cos(turnA)) - 0.16 * 23 * (Math.cos(s / 23 + turnB) - Math.cos(turnB)));

  const soil = (x: number, s: number) => {
    const k = Math.floor(s / PIECE);
    const own = piece(k);
    const at = s - k * PIECE;
    const d = x - centre(s);
    const far = Math.abs(d);
    const wide = half(s);
    const inside = 1 - ease((far - wide) / 3);
    let y = down(s);
    // The outside of a bend is higher, as the edge of a skier likes it.
    y -= clamp(bend(s) * 5, -0.09, 0.09) * clamp(d, -wide - 2, wide + 2);
    const past = far - wide;
    if (past > 0) {
      const side = d < 0 ? 5 : 6;
      const rise = 0.17 + 0.3 * Math.sin(s / 137 + (side === 5 ? turnC : turnD));
      const open = Math.max(0, past - 1.6);
      // A soft bank, then the side of the mountain: it climbs here, falls away there.
      y += 0.45 * ease(past / 1.8) + rise * (open * open) / (open + 7);
      y += 0.5 * Math.sin(x / 5.3 + turnA) * Math.sin(s / 7.7 + x / 19) * ease(past / 8);
    }
    if (own.idea === 'b') {
      const long = PIECE / own.bumps;
      const wave = Math.sin((Math.PI * at) / long);
      y += 0.075 * long * wave * wave * inside;
    } else if (own.idea === 'm') {
      const soft = ease(at / 6) * ease((PIECE - at) / 6);
      y += 0.42 * soft * inside * Math.sin((s * 6.283) / 8) * Math.cos((d * 6.283) / 6.4);
    } else if (own.idea === 'x') {
      // The road is level: cut into the slope above, it comes out at the height of the snow below.
      const last = k * PIECE + ROAD.from + ROAD.long;
      if (at > ROAD.from && at < ROAD.from + ROAD.long) y += down(last) - down(s) - 0.05;
      else if (at > ROAD.from - 9 && at <= ROAD.from) y += 1.5 * ((at - ROAD.from + 9) / 9) ** 1.7 * (1 - 0.6 * ease(past / 6));
    } else if (own.idea === 'p') {
      const gorge = ease((at - BRIDGE.from) / 3) * ease((BRIDGE.to - at) / 3);
      y -= gorge * 26 * ease((far - BRIDGE.half) / 2.2);
    } else if (own.idea === 'u' && far > 1.6) {
      y += ease(at / 6) * ease((PIECE - at) / 6) * 0.13 * Math.min(far - 1.6, 3.4) ** 2;
    }
    return y;
  };

  const rampAt = (x: number, s: number) => {
    const { ramp } = piece(Math.floor(s / PIECE));
    if (!ramp) return 0;
    const at = s - ramp.s;
    if (at <= 0 || at > ramp.long || Math.abs(x - ramp.x) > ramp.half) return 0;
    return ramp.high * (at / ramp.long) ** 1.6;
  };

  const snow = (x: number, s: number): Snow => {
    const k = Math.floor(s / PIECE);
    const at = s - k * PIECE;
    const { idea } = piece(k);
    if (idea === 'x' && at > ROAD.from && at < ROAD.from + ROAD.long) return 'road';
    const d = Math.abs(x - centre(s)) - half(s);
    if (d > 0.4) return 'powder';
    if (idea === 'u' || (idea === 'i' && at > 6 && at < 44 && d < -1.2 && s >= 0)) return 'ice';
    return 'groomed';
  };

  function make(k: number): Piece {
    const idea = ideaOf(k);
    const from = k * PIECE;
    const draw = (i: number) => lot(k * 64 + i, 903);
    const things: Thing[] = [];
    const wide = plan.half;
    const own: Piece = { k, idea, things, gate: null, ramp: null, bumps: draw(1) < 0.5 ? 2 : 3, herd: [] };
    // `centre` alone: the width asks for this very piece.
    const put = (kind: ThingKind, s: number, d: number, r: number, size: number, i: number) =>
      void things.push({ kind, s, x: centre(s) + d, r, size, tone: lot(k * 64 + i, 904) });
    const live = k >= 0 && from < length;
    if (live) {
      if (idea === 'r') {
        const s = from + 14;
        own.ramp = { s, x: centre(s) + (draw(2) - 0.5) * wide * 0.7, long: 8, high: 1.7, half: 2.7 };
      }
      if (idea === 'c') for (let i = 0; i < 3; i++) {
        const s = from + 10 + i * 13;
        own.herd.push({ s, middle: centre(s), wide: wide + 2.5, turn: 6.28 * draw(4 + i), pace: 0.55 + 0.2 * draw(8 + i) });
      }
      if (idea === 'v') for (let i = 0; i < 4; i++) put('chalet', from + 9 + (i >> 1) * 24 + (i % 2) * 7, (i % 2 ? 1 : -1) * (wide + 6.5 + 2 * draw(4 + i)), 2.7, 1 + 0.25 * draw(8 + i), i);
      if (idea === 's') for (let i = 0; i < 3; i++) put('snowman', from + 10 + i * 13, (draw(4 + i) * 1.5 - 0.75) * wide, 0.7, 0.9 + 0.3 * draw(8 + i), i);
      if (plan.gates && k > 0 && idea !== 'p' && idea !== 'u') {
        const side = k % 2 ? -1 : 1;
        const s = from + 38;
        own.gate = { s, x: centre(s) + side * wide * (0.2 + 0.32 * draw(12)), half: 2.1, side };
      }
    }
    // The posts of the run, on both sides.
    if (idea !== 'p') for (let i = 0; i < 2; i++) for (const side of [-1, 1]) if (idea !== 'u') put(plan.torches ? 'torch' : 'post', from + 8 + i * 24, side * (wide + 1.1), 0, 1, 14 + i);
    if (idea === 'p') return own;
    const close = idea === 'f' ? 1.8 : 3.4;
    const count = Math.round((idea === 'f' ? 30 : 17) * (plan.trees ?? 1));
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? -1 : 1;
      const share = draw(20 + i);
      const s = from + (PIECE * (i + lot(k * 64 + i, 905))) / count;
      if (idea === 'x' && s - from > ROAD.from - 5 && s - from < ROAD.from + ROAD.long + 5) continue;
      const d = side * ((idea === 'u' ? 11 : wide) + close + share * share * 46);
      // Room for the chairs of the lift, and for the chalets.
      if (Math.abs(d + wide + LIFT) < 3.2 || (idea === 'v' && Math.abs(d) < wide + 12)) continue;
      const what = lot(k * 64 + i, 906);
      if (what > 0.9) put('rock', s, d, 1, 0.8 + 1.2 * draw(20 + i), i);
      else put('pine', s, d, 0.55, 0.75 + 0.7 * lot(k * 64 + i, 907), i);
    }
    return own;
  }

  return { plan, length, centre, drift, half, soil, ground: (x, s) => soil(x, s) + rampAt(x, s), snow, piece };
}
