/**
 * The road and what is painted on it, in a place that gives its paints and all the rest (scenery.ts). A lap is cut in pieces of some tens of metres; each
 * one is drawn once, then shown by one call for the road and one for what stands beside it, when the eye can see it.
 */
import { bake } from '../../gl3d/bake';
import { type Model, MODEL_FLOATS } from '../../gl3d/renderer';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import type { Brick, RoadPaints, Scenery } from './scenery';
import { type Paint, paint, Solid } from './solid';
import { between, PAD, type Place, placeAt, read, roadAt, sideAt, type Track, wrap } from './track';

/** Metres of a piece, and of a step of its road. */
const PIECE = 72;
const STEP = 3;
const WHITE = paint(0xdfe4ff, 'matte', 0.55);
const RAIL = 40;

/** Of the marks over the road of a city, at night. */
export const INK: RoadPaints = {
  road: paint(0x1b1d2e, 'satin'), rough: paint(0x4a4038, 'earth'), line: paint(0xdce8ff, 'matte', 1.1), dash: paint(0x8f9ad0, 'matte', 0.7),
  kerbs: [paint(0xe23a30, 'satin', 0.4), paint(0xe8edff, 'satin', 0.35)], wall: paint(0x2b2a4c), rail: paint(0x9fc3ff, 'matte', 1.2), under: paint(0x1b1a36, 'stone'),
  accent: paint(0xff4f45, 'matte', 1.5), board: paint(0x14132a),
};
/** Whether there is a ramp from `s` to `long` metres after it: the race draws the road there. */
export const rampAt = (track: Track, s: number, long: number): boolean =>
  track.circuit.ramps.some(({ at, long: metres }) => wrap(track, s - Math.round(at * track.length) + long + 2) < metres + long + 4);

type Point = (s: number, d: number, y: number) => Vec3;
const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };

export interface Course {
  readonly track: Track;
  readonly scenery: Scenery;
  /** The piece that was made ready last. */
  warmed: number;
  readonly pieces: readonly { readonly from: number; readonly to: number; readonly name: string; readonly x: number; readonly z: number; wet: Solid | null }[];
}
/** What the eye sees: its place, the unit vector of its look on the ground, and the tangent of half of its width. */
export interface Sight { readonly x: number; readonly z: number; readonly lookX: number; readonly lookZ: number; readonly wide: number }

const point = (track: Track): Point => (s, d, y) => {
  placeAt(place, track, s, d, y);
  return [place.x, place.y, place.z];
};
/** The hole of the road, where something has thrown everybody in the sky. */
const flies = (track: Track, s: number) => track.throws !== null && between(wrap(track, s), wrap(track, track.throws[0] + RAIL), track.throws[1] - 6);

export function createCourse(track: Track, scenery: Scenery): Course {
  const all = Math.round(track.length / PIECE);
  const pieces = Array.from({ length: all }, (_, i) => {
    const [from, to] = [Math.round((i * track.length) / all), Math.round(((i + 1) * track.length) / all)];
    placeAt(place, track, (from + to) / 2);
    return { from, to, name: `${scenery.id}-${i}`, x: place.x, z: place.z, wet: null };
  });
  return { track, scenery, pieces, warmed: 0 };
}

/** `over`: only what lies on a road that somebody else has drawn. */
function road(over: boolean, solid: Solid, wet: Solid, INK: RoadPaints, foot: number, track: Track, at: Point, from: number, to: number): void {
  const under = (s: number): Vec3 => at(s, 0, -500);
  for (let s = from; s < to; s += STEP) {
    if (flies(track, s) && flies(track, s + STEP)) continue;
    // A ramp ends on a step: the face before it stops just under it.
    let end = Math.min(s + STEP, to);
    if (roadAt(track, end - 0.01) - roadAt(track, end) > 0.9) end -= 0.01;
    const [halfA, halfB] = [read(track.half, s), read(track.half, end)];
    const steep = track.slope[Math.floor(wrap(track, (s + end) / 2))] > 0.1 || track.circuit.ramps.some(({ at: share, long }) => between(wrap(track, s), Math.round(share * track.length) - 2, Math.round(share * track.length) + long));
    const strip = (color: Paint, a: number, b: number, c = a, d = b) =>
      (color === INK.road ? wet : solid).face(color, under(s), at(s, a, 0), at(s, b, 0), at(end, d, 0), at(end, c, 0));
    if (track.pads.length && s < STEP) for (let i = 0; i < 12; i++) { // the finish line
      const w = halfA / 6;
      strip(i % 2 ? WHITE : INK.board, -halfA + i * w, -halfA + (i + 1) * w);
    } else if (steep && !flies(track, s)) {
      strip(Math.floor(s / STEP) % 2 ? INK.accent : INK.board, -halfA, halfA, -halfB, halfB);
    } else if (!over) {
      const dash = Math.floor(s / STEP) % 3 === 0;
      strip(INK.road, -halfA + 0.55, -0.12, -halfB + 0.55, -0.12);
      strip(dash ? INK.dash : INK.road, -0.12, 0.12);
      strip(INK.road, 0.12, halfA - 0.55, 0.12, halfB - 0.55);
      for (const side of [-1, 1]) {
        strip(INK.line, side * (halfA - 0.55), side * (halfA - 0.3), side * (halfB - 0.55), side * (halfB - 0.3));
        strip(INK.road, side * (halfA - 0.3), side * halfA, side * (halfB - 0.3), side * halfB);
      }
    }
    const bend = read(track.bend, s);
    const kerb = Math.abs(bend) > 1 / 95 && !steep ? 0.8 : 0;
    for (const side of [-1, 1]) {
      if (kerb) strip(INK.kerbs[Math.floor(s / STEP) % 2], side * halfA, side * (halfA + kerb), side * halfB, side * (halfB + kerb));
      const [edgeA, edgeB] = [sideAt(track, s, side) + 0.95, sideAt(track, end, side) + 0.95].map((edge) => edge * side);
      if (!over) strip(edgeA * side > halfA + 3 ? INK.rough : INK.road, side * (halfA + kerb), edgeA, side * (halfB + kerb), edgeB);
      const wide = side * 0.35;
      const inside = at(s, edgeA + wide * 0.5, 0.1);
      const wall = (color: Paint, low: number, high: number, out: number) =>
        solid.face(color, out ? at(s, 0, 0.2) : inside, at(s, edgeA + out, low), at(end, edgeB + out, low), at(end, edgeB + out, high), at(s, edgeA + out, high));
      if (!over) {
      wall(INK.wall, 0, 0.5, 0);
      wall(INK.rail, 0.5, 0.68, 0);
      solid.face(INK.wall, under(s), at(s, edgeA, 0.68), at(end, edgeB, 0.68), at(end, edgeB + wide, 0.68), at(s, edgeA + wide, 0.68));
      wall(INK.under, -Math.max(foot, 0.4), 0.68, wide);
      }
      // Arrows of light on the outside of a bend: they say where it goes, and how hard.
      if (Math.abs(bend) > 1 / 75 && bend * side < 0 && Math.floor(s / STEP) % 2 === 0) {
        const foot = edgeA + wide * 0.4;
        const corner = (along: number, high: number) => at(s + along, foot, high);
        solid.face(INK.board, at(s, foot * 2, 1), corner(0.1, 0.9), corner(4.6, 0.9), corner(4.6, 2.5), corner(0.1, 2.5));
        solid.face(INK.board, at(s, 0, 1), corner(0.1, 0.9), corner(4.6, 0.9), corner(4.6, 2.5), corner(0.1, 2.5));
        const front = (along: number, high: number) => at(s + along, foot - side * 0.06, high);
        for (const tilt of [0, 1]) {
          const [a, b] = [tilt ? 2.35 : 1.05, 1.7];
          solid.face(INK.accent, at(s, foot * 2, 1), front(1.2, a), front(2.2, a), front(3.5, b), front(2.5, b));
        }
      }
    }
    // The end of a ramp: its face, for who looks back.
    if (track.high[Math.floor(wrap(track, end))] - track.high[(Math.floor(wrap(track, end)) + 1) % track.length] > 0.9) {
      solid.face(INK.board, at(s, 0, 0), at(end, -halfB, 0), at(end, halfB, 0), at(end, halfB, -3.5), at(end, -halfB, -3.5));
    }
  }
}


function pads(solid: Solid, INK: RoadPaints, track: Track, at: Point, from: number, to: number): void {
  for (const pad of track.pads) {
    if (pad.s < from || pad.s >= to) continue;
    for (let i = 0; i < 3; i++) for (const side of [-1, 1]) {
      const s = pad.s + i * 2.2;
      solid.face(INK.accent, at(s, 0, -50), at(s, pad.d + side * PAD.half, 0.05), at(s + 1.1, pad.d + side * PAD.half, 0.05), at(s + 2.6, pad.d, 0.05), at(s + 1.5, pad.d, 0.05));
    }
  }
}

/** The gantry of the start: what one drives under three times. */
function gantry(solid: Solid, INK: RoadPaints, track: Track, at: Point): void {
  const beam = (color: Paint, s: number, long: number, low: Vec3, high: Vec3) =>
    solid.loft(color, [s, s + long].map((along) => [at(along, low[0], low[1]), at(along, high[0], low[1]), at(along, high[0], high[1]), at(along, low[0], high[1])]));
  const [left, right] = [-sideAt(track, 0, -1) - 1.4, sideAt(track, 0, 1) + 1.4];
  for (const foot of [left, right]) beam(INK.wall, 0, 1, [foot - 0.5, -0.5, 0], [foot + 0.5, 7.4, 0]);
  beam(INK.board, -0.2, 1.4, [left - 0.5, 7.4, 0], [right + 0.5, 9.2, 0]);
  // Two rows of squares along the board, and a light under it.
  const wide = (right - left) / 24;
  for (const side of [-0.26, 1.21]) for (let i = 0; i < 24; i++) for (const row of [0, 1]) if ((i + row) % 2) beam(WHITE, side, 0.05, [left + i * wide, 7.7 + row * 0.6, 0], [left + (i + 1) * wide, 8.3 + row * 0.6, 0]);
  beam(INK.accent, -0.3, 0.12, [left, 7.32, 0], [right, 7.46, 0]);
}

/** Kerbs, arrows, pads, ramps and the gantry of a whole lap, 3 cm over the road of a city: one model, one call. */
export function drawMarks(r3: Renderer3D, track: Track, ink: RoadPaints): void {
  r3.still(`${track.circuit.id}-marks`, bake, (into) => {
    const solid = new Solid();
    const on = point(track);
    const at: Point = (s, d, y) => on(s, d, y + 0.05);
    road(true, solid, solid, ink, 0, track, at, 0, track.length);
    for (const { at: share, long } of track.circuit.ramps) {
      const s = Math.round(share * track.length);
      road(false, solid, solid, ink, 0, track, at, s - 9, s + long + 9);
    }
    pads(solid, ink, track, at, 0, track.length);
    gantry(solid, ink, track, at);
    solid.draw(into);
  }, 0);
}

/** One model after another, in one. */
function joined(one: Model, two: Model): Model {
  const vertices = new Float32Array(one.vertices.length + two.vertices.length);
  // As whole numbers: some of these bits are not those of a number, and a copy as floats may change them.
  new Uint32Array(vertices.buffer).set(new Uint32Array(one.vertices.buffer, one.vertices.byteOffset, one.vertices.length));
  new Uint32Array(vertices.buffer).set(new Uint32Array(two.vertices.buffer, two.vertices.byteOffset, two.vertices.length), one.vertices.length);
  const indices = new Uint32Array(one.indices.length + two.indices.length);
  indices.set(one.indices);
  const first = one.vertices.length / MODEL_FLOATS;
  for (let i = 0; i < two.indices.length; i++) indices[one.indices.length + i] = two.indices[i] + first;
  return { vertices, indices };
}

/** What a place gives, by one call, with what the race draws in the same model. */
function show(r3: Renderer3D, name: string, make: () => Brick, own?: (into: Renderer3D) => void): void {
  let ready: Model | null = null;
  r3.still(name, (batches) => (ready ? joined(bake(batches), ready) : bake(batches)), (into) => {
    own?.(into);
    const brick = make();
    if (typeof brick === 'function') brick(into);
    else ready = brick;
  }, 0);
}

/** What the eye can see of the course. With `warm`, one more piece is made ready in each frame: before the start, when nobody waits for it. */
export function drawCourse(r3: Renderer3D, course: Course, sight: Sight, s: number, clock: number, warm: boolean): void {
  const { track, scenery, pieces } = course;
  const { id, road: ink, wet, foot } = scenery;
  const at = point(track);
  show(r3, `${id}-horizon`, () => scenery.horizon(track));
  if (warm) course.warmed = (course.warmed + 1) % pieces.length;
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    const { from, to, name, x, z } = piece;
    const [dx, dz] = [x - sight.x, z - sight.z];
    const deep = dx * sight.lookX + dz * sight.lookZ;
    const aside = Math.abs(dx * sight.lookZ - dz * sight.lookX);
    const seen = deep > -70 && deep < 520 && aside < Math.max(0, deep) * sight.wide + 85;
    if (!seen && !(warm && i === course.warmed)) continue;
    // Far or near, in the order of the lap: a piece changes once when one comes to it.
    const far = wrap(track, from - s + 2 * PIECE) > 4 * PIECE;
    show(r3, far ? `${name}-far` : name, () => scenery.build(track, from, to, far), (into) => {
      const solid = new Solid();
      const surface = wet > 0 ? new Solid() : solid;
      road(false, solid, surface, ink, foot, track, at, from, to);
      pads(solid, ink, track, at, from, to);
      if (i === 0) gantry(solid, ink, track, at);
      solid.draw(into);
      if (wet > 0) piece.wet ??= surface;
    });
    if (wet > 0) {
      if (scenery.mirror && !far) show(r3, `${name}-mirror`, () => scenery.mirror!(track, from, to));
      piece.wet?.draw(r3, 1 - wet);
    }
  }
  scenery.live(r3, track, s, clock);
}
