/** What the race paints on the road of a city: kerbs, arrows, pads, ramps, and the gantry of the start. The city draws all the rest. */
import { bake } from '../../gl3d/bake';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { type Paint, paint, Solid } from './solid';
import { between, PAD, type Place, placeAt, read, roadAt, sideAt, type Track, WEDGE, wrap } from './track';

export interface RoadPaints {
  readonly rd: Paint;
  /** Off the road, inside a barrier: the short cuts. */
  readonly rg: Paint;
  readonly ln: Paint;
  readonly ds: Paint;
  readonly kb: readonly [Paint, Paint];
  readonly wl: Paint;
  /** The rail on top of the wall: one follows it in a bend. */
  readonly rl: Paint;
  readonly un: Paint;
  /** "Look here": arrows, pads, ramps, and the boxes. */
  readonly ac: Paint;
  readonly bd: Paint;
}

/** Metres of a step of the road. */
const STEP = 3;
const WHITE = paint(0xdfe4ff, 'matte', 0.55);

/** Whether there is a ramp from `s` to `long` metres after it: the race draws the road there. */
export const rampAt = (track: Track, s: number, long: number): boolean =>
  track.circuit.ramps.some(({ at, long: metres }) => wrap(track, s - Math.round(at * track.length) + long + 2) < metres + long + 4);

type Point = (s: number, d: number, y: number) => Vec3;
const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };

const point = (track: Track): Point => (s, d, y) => {
  placeAt(place, track, s, d, y);
  return [place.x, place.y, place.z];
};

/** `over`: only what lies on a road that somebody else has drawn. */
function road(over: boolean, solid: Solid, INK: RoadPaints, track: Track, at: Point, from: number, to: number): void {
  const under = (s: number): Vec3 => at(s, 0, -500);
  for (let s = from; s < to; s += STEP) {
    // A ramp ends on a step: the face before it stops just under it.
    let end = Math.min(s + STEP, to);
    if (roadAt(track, end - 0.01) - roadAt(track, end) > 0.9) end -= 0.01;
    const [halfA, halfB] = [read(track.half, s), read(track.half, end)];
    const steep = track.slope[Math.floor(wrap(track, (s + end) / 2))] > 0.1 || track.circuit.ramps.some(({ at: share, long }) => between(wrap(track, s), Math.round(share * track.length) - 2, Math.round(share * track.length) + long));
    const strip = (color: Paint, a: number, b: number, c = a, d = b) =>
      solid.fa(color, under(s), at(s, a, 0), at(s, b, 0), at(end, d, 0), at(end, c, 0));
    if (track.pads.length && s < STEP) for (let i = 0; i < 12; i++) { // the finish line
      const w = halfA / 6;
      strip(i % 2 ? WHITE : INK.bd, -halfA + i * w, -halfA + (i + 1) * w);
    } else if (steep && !track.circuit.streets) {
      strip(Math.floor(s / STEP) % 2 ? INK.ac : INK.bd, -halfA, halfA, -halfB, halfB);
    } else if (!over) {
      const dash = Math.floor(s / STEP) % 3 === 0;
      strip(INK.rd, -halfA + 0.55, -0.12, -halfB + 0.55, -0.12);
      strip(dash ? INK.ds : INK.rd, -0.12, 0.12);
      strip(INK.rd, 0.12, halfA - 0.55, 0.12, halfB - 0.55);
      for (const side of [-1, 1]) {
        strip(INK.ln, side * (halfA - 0.55), side * (halfA - 0.3), side * (halfB - 0.55), side * (halfB - 0.3));
        strip(INK.rd, side * (halfA - 0.3), side * halfA, side * (halfB - 0.3), side * halfB);
      }
    }
    const bend = read(track.bend, s);
    // Point across the approach before a named turn. A forward chevron
    // here would direct the driver into the rail on the unused branch.
    if (track.circuit.streets) {
      if (s % 9) continue;
      const turn = track.circuit.streets.turns.find(([t]) => wrap(track, t - s) < 24);
      if (turn) {
        const d = turn[1] * Math.min(1.5, halfA * 0.5);
        if (wrap(track, turn[0] - s) >= 4) for (const side of [-1, 1]) {
          const end = s + side * 2.3;
          solid.fa(INK.ac, under(s), at(end, -d, 0), at(end, -d * 0.46, 0), at(s, d, 0), at(s, d * 0.46, 0));
        }
      } else if (Math.abs(bend) > 1 / 90) for (const side of [-1, 1]) {
        const d = side * Math.min(1.55, halfA * 0.5);
        solid.fa(INK.ac, under(s), at(s, d, 0), at(s + 0.8, d, 0), at(s + 2.5, 0, 0), at(s + 1.7, 0, 0));
      }
      continue;
    }
    const kerb = Math.abs(bend) > 1 / 95 && !steep ? 0.8 : 0;
    for (const side of [-1, 1]) {
      if (kerb) strip(INK.kb[Math.floor(s / STEP) % 2], side * halfA, side * (halfA + kerb), side * halfB, side * (halfB + kerb));
      const [edgeA, edgeB] = [sideAt(track, s, side) + 0.95, sideAt(track, end, side) + 0.95].map((edge) => edge * side);
      if (!over) strip(edgeA * side > halfA + 3 ? INK.rg : INK.rd, side * (halfA + kerb), edgeA, side * (halfB + kerb), edgeB);
      const wide = side * 0.35;
      const inside = at(s, edgeA + wide * 0.5, 0.1);
      const wall = (color: Paint, low: number, high: number, out: number) =>
        solid.fa(color, out ? at(s, 0, 0.2) : inside, at(s, edgeA + out, low), at(end, edgeB + out, low), at(end, edgeB + out, high), at(s, edgeA + out, high));
      if (!over) {
      wall(INK.wl, 0, 0.5, 0);
      wall(INK.rl, 0.5, 0.68, 0);
      solid.fa(INK.wl, under(s), at(s, edgeA, 0.68), at(end, edgeB, 0.68), at(end, edgeB + wide, 0.68), at(s, edgeA + wide, 0.68));
      wall(INK.un, -0.4, 0.68, wide);
      }
      // Arrows of light on the outside of a bend: they say where it goes, and how hard.
      if (Math.abs(bend) > 1 / 75 && bend * side < 0 && Math.floor(s / STEP) % 2 === 0) {
        const foot = edgeA + wide * 0.4;
        const corner = (along: number, high: number) => at(s + along, foot, high);
        solid.fa(INK.bd, at(s, foot * 2, 1), corner(0.1, 0.9), corner(4.6, 0.9), corner(4.6, 2.5), corner(0.1, 2.5));
        solid.fa(INK.bd, at(s, 0, 1), corner(0.1, 0.9), corner(4.6, 0.9), corner(4.6, 2.5), corner(0.1, 2.5));
        const front = (along: number, high: number) => at(s + along, foot - side * 0.06, high);
        for (const tilt of [0, 1]) {
          const [a, b] = [tilt ? 2.35 : 1.05, 1.7];
          solid.fa(INK.ac, at(s, foot * 2, 1), front(1.2, a), front(2.2, a), front(3.5, b), front(2.5, b));
        }
      }
    }
    // The end of a ramp: its face, for who looks back.
    if (track.high[Math.floor(wrap(track, end))] - track.high[(Math.floor(wrap(track, end)) + 1) % track.length] > 0.9) {
      solid.fa(INK.bd, at(s, 0, 0), at(end, -halfB, 0), at(end, halfB, 0), at(end, halfB, -3.5), at(end, -halfB, -3.5));
    }
  }
}


/** A ramp on the right half of the road, and on the left half arrows that go on: one sees from afar that there are two ways. */
function forked(solid: Solid, INK: RoadPaints, track: Track, at: Point): void {
  const { fork } = track;
  if (!fork) return;
  const { s: foot, long, from, water, back } = fork;
  const end = foot + long - 0.02;
  const edge = (s: number) => sideAt(track, s, 1) + 0.9;
  const under = at(foot, 0, -50);
  const count = 7;
  for (let i = 0; i < count; i++) {
    const [a, b] = [i, i + 1].map((k) => foot + ((end - foot) * k) / count);
    const color = i % 2 ? INK.ac : INK.bd;
    solid.fa(color, under, at(a, from + WEDGE, 0), at(a, edge(a), 0), at(b, edge(b), 0), at(b, from + WEDGE, 0));
    solid.fa(INK.bd, under, at(a, from, 0), at(a, from + WEDGE, 0), at(b, from + WEDGE, 0), at(b, from, 0));
  }
  solid.fa(INK.bd, at(foot, 3, 0), at(end, from, 0), at(end, from + WEDGE, 0), at(end, edge(end), 0), at(end + 0.1, edge(end), 0), at(end + 0.1, from, 0));
  const last = foot + water[0] + water[1];
  // A sign on one mast, over the ramp only: one reads it from the other end of the pier.
  const mast = edge(foot) + 0.7;
  const beam = (color: Paint, a: number, b: number, low: number, high: number, long: number) =>
    solid.lo(color, [foot - 3, foot - 3 + long].map((s) => [at(s, a, low), at(s, b, low), at(s, b, high), at(s, a, high)]));
  beam(INK.wl, mast - 0.35, mast + 0.35, -0.5, 8.6, 0.7);
  beam(INK.bd, from + 0.5, mast, 5, 8.4, 0.4);
  for (let k = 0; k < 3; k++) for (const side of [-1, 1]) {
    const middle = from + 0.5 + ((mast - from - 0.8) * (k + 0.5)) / 3;
    const y = (d: number, high: number) => at(foot - 3.06, middle + d * side, high);
    solid.fa(INK.ac, at(foot + 20, 0, 6), y(0, 7.2), y(0, 7.95), y(1.1, 6.6), y(1.1, 5.85));
  }
  // The line between the two ways, then along the water.
  for (let s = foot - 36; s < last; s += 3) solid.fa(INK.ln, under, at(s, from - 0.35, 0.02), at(s, from - 0.05, 0.02), at(s + (s < foot ? 1.8 : 3), from - 0.05, 0.02), at(s + (s < foot ? 1.8 : 3), from - 0.35, 0.02));
  for (let s = foot - 34; s < last; s += 8) for (const side of [-1, 1]) {
    solid.fa(INK.ln, under, at(s, back + side * 1.5, 0.03), at(s + 1.2, back + side * 1.5, 0.03), at(s + 3.2, back, 0.03), at(s + 2, back, 0.03));
  }
}

function pads(solid: Solid, INK: RoadPaints, track: Track, at: Point, from: number, to: number): void {
  for (const pad of track.pads) {
    if (pad.s < from || pad.s >= to) continue;
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
      const s = pad.s + i * 2.2;
      solid.fa(INK.ac, at(s, 0, -50), at(s, pad.d + side * PAD.half, 0.05), at(s + 1.1, pad.d + side * PAD.half, 0.05), at(s + 2.6, pad.d, 0.05), at(s + 1.5, pad.d, 0.05));
    }
  }
}

/** The gantry of the start: what one drives under three times. */
function gantry(solid: Solid, INK: RoadPaints, track: Track, at: Point): void {
  const beam = (color: Paint, s: number, long: number, low: Vec3, high: Vec3) =>
    solid.lo(color, [s, s + long].map((along) => [at(along, low[0], low[1]), at(along, high[0], low[1]), at(along, high[0], high[1]), at(along, low[0], high[1])]));
  const [left, right] = [-sideAt(track, 0, -1) - 1.4, sideAt(track, 0, 1) + 1.4];
  for (const foot of [left, right]) beam(INK.wl, 0, 1, [foot - 0.5, -0.5, 0], [foot + 0.5, 7.4, 0]);
  beam(INK.bd, -0.2, 1.4, [left - 0.5, 7.4, 0], [right + 0.5, 9.2, 0]);
  // Two rows of squares along the board, and a light under it.
  const wide = (right - left) / 24;
  for (const side of [-0.26, 1.21]) for (let i = 0; i < 24; i++) for (const row of [0, 1]) if ((i + row) % 2) beam(WHITE, side, 0.05, [left + i * wide, 7.7 + row * 0.6, 0], [left + (i + 1) * wide, 8.3 + row * 0.6, 0]);
  beam(INK.ac, -0.3, 0.12, [left, 7.32, 0], [right, 7.46, 0]);
}

/** Kerbs, arrows, pads, ramps and the gantry of a whole lap, 3 cm over the road of a city: one model, one call. */
export function drawMarks(r3: Renderer3D, track: Track, ink: RoadPaints): void {
  r3.still(`${track.circuit.id}-marks`, bake, (into) => {
    const solid = new Solid();
    const on = point(track);
    const at: Point = (s, d, y) => on(s, d, y + 0.05);
    road(true, solid, ink, track, at, 0, track.length);
    for (const { at: share, long } of track.circuit.ramps) {
      const s = Math.round(share * track.length);
      road(false, solid, ink, track, at, s - 9, s + long + 9);
    }
    forked(solid, ink, track, at);
    pads(solid, ink, track, at, 0, track.length);
    gantry(solid, ink, track, at);
    solid.dr(into);
  }, 0);
}
