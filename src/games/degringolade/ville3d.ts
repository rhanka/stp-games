/**
 * The upper town, at midnight: large, simple blocks, away from the road. A place for the time being: a real district comes behind the same interface.
 */
import { type Paint, paint, Solid } from './solid';
import type { Scenery } from './scenery';
import type { Mood } from '../../gl3d/moods';
import type { Vec3 } from '../../gl3d/types';
import { clamp, createDice, roll } from './maths';
import { between, type Place, placeAt, read, sideAt, type Track, wrap } from './track';

const NIGHT: Mood = {
  key: { direction: [-0.5, 0.75, 0.42], color: [0.75, 0.95, 1.5], soft: 0.12 },
  shadow: 0.85,
  sky: [0.24, 0.36, 0.6],
  bounce: [0.26, 0.16, 0.24],
  rim: { direction: [0.4, 0.45, -0.8], color: [0.75, 0.62, 1.05] },
  window: { direction: [0.1, 0.55, -0.83], outer: 0.9, inner: 0.99, color: [1.5, 1.4, 2.6] },
  occlusion: { radius: 0.5, strength: 0.7 },
  haze: { color: [0.055, 0.075, 0.2], density: 0.0042, start: 40, most: 0.9, sun: [0.02, 0.02, 0.05] },
  exposure: 1.1,
  saturation: 1.12,
  vignette: 0.3,
  shine: 0,
  backdrop: { top: [0.004, 0.008, 0.035], middle: [0.03, 0.045, 0.15], bottom: [0.12, 0.055, 0.16], horizon: 0.5 },
};

const INK = {
  wall: paint(0x2b2a4c),
  edge: paint(0x9fc3ff, 'matte', 1.2), pole: paint(0x15152b, 'steel'), lamp: paint(0xe8f1ff, 'matte', 2.2), sea: paint(0x0b1638, 'water'),
  accent: paint(0xff4f45, 'matte', 1.5), roof: paint(0x3b3a6e),
  houses: [paint(0x24245a), paint(0x1c2150), paint(0x2d2560), paint(0x191b42)],
  windows: [paint(0xffd9a0, 'matte', 1), paint(0x9fc3ff, 'matte', 0.85), paint(0x5d6cc4, 'matte', 0.6)],
  far: paint(0x14153a), moon: paint(0xfff1dc, 'matte', 9), star: paint(0xdfe6ff, 'matte', 6),
};
const LAMP = 24;
const ARCH = 120;

type Point = (s: number, d: number, y: number) => Vec3;
const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };

const point = (track: Track): Point => (s, d, y) => {
  placeAt(place, track, s, d, y);
  return [place.x, place.y, place.z];
};

/** The hole of the road, where the catapult has thrown everybody in the sky. */
const RAIL = 40;
const flies = (track: Track, s: number) => track.throws !== null && between(wrap(track, s), wrap(track, track.throws[0] + RAIL), track.throws[1] - 6);
const covered = (track: Track, s: number) => {
  const { tunnel } = track.circuit;
  return tunnel !== undefined && between(wrap(track, s) / track.length, tunnel[0], tunnel[1]);
};
const lampSide = (s: number): -1 | 1 => (Math.round(s / LAMP) % 2 ? 1 : -1);

/** Whether a tower with this foot leaves every other stretch of the road free. Returns how high it may go. */
function roomAt(track: Track, s: number, x: number, z: number, reach: number): number {
  let top = 1e9;
  for (let i = 0; i < track.length; i += 6) {
    const [dx, dz] = [track.x[i] - x, track.z[i] - z];
    const clear = reach + track.half[i] + 5;
    if (dx * dx + dz * dz > clear * clear) continue;
    const gap = Math.abs(wrap(track, i - s + track.length / 2) - track.length / 2);
    if (gap < 40 && dx * dx + dz * dz > (reach + track.half[i] + 1.5) ** 2) continue;
    top = Math.min(top, track.high[i] - (flies(track, i) ? 14 : 7));
  }
  return top;
}

function lampsAndArches(solid: Solid, track: Track, at: Point, from: number, to: number): void {
  /** A beam along the road frame, between two places. */
  const beam = (color: Paint, s: number, long: number, [d0, y0]: readonly [number, number], [d1, y1]: readonly [number, number], thick: number) => {
    const across = Math.abs(d1 - d0) > Math.abs(y1 - y0) ? [0, thick] : [thick, 0];
    solid.loft(color, [[d0, y0], [d1, y1]].map(([d, y]) => [at(s, d - across[0], y - across[1]), at(s, d + across[0], y + across[1]), at(s + long, d + across[0], y + across[1]), at(s + long, d - across[0], y - across[1])]));
  };
  for (let s = Math.ceil(from / LAMP) * LAMP; s < to; s += LAMP) {
    if (flies(track, s) || covered(track, s)) continue;
    const side = lampSide(s);
    const foot = side * (sideAt(track, s, side) + 1.2);
    beam(INK.pole, s, 0.24, [foot, 0], [foot - side * 0.5, 6.4], 0.12);
    beam(INK.pole, s, 0.24, [foot - side * 0.5, 6.4], [foot - side * 2.9, 6.9], 0.09);
    beam(INK.lamp, s - 0.1, 0.44, [foot - side * 1.5, 6.55], [foot - side * 2.9, 6.8], 0.07);
  }
  for (let s = Math.ceil(from / ARCH) * ARCH; s < to; s += ARCH) {
    if (flies(track, s) || covered(track, s)) continue;
    const [left, right] = [-sideAt(track, s, -1) - 1.7, sideAt(track, s, 1) + 1.7];
    if (s === 0) continue; // there is the gantry of the start
    const high = 7.6;
    for (const foot of [left, right]) beam(INK.wall, s, 0.9, [foot, -1], [foot * 0.96, high], 0.45);
    beam(INK.wall, s, 0.9, [left * 0.96, high], [right * 0.96, high], 0.4);
    const light = INK.accent;
    beam(light, s - 0.08, 0.05, [left * 0.9, high], [right * 0.9, high], 0.1);
    for (const foot of [left, right]) beam(light, s - 0.08, 0.05, [foot * 0.985, 1], [foot * 0.955, high], 0.07);
  }
}

function tunnel(solid: Solid, track: Track, at: Point, from: number, to: number): void {
  const SIDES = 8;
  const arc = (s: number, i: number, grow: number): Vec3 => {
    const angle = (i / SIDES) * Math.PI;
    return at(s, -Math.cos(angle) * (read(track.half, s) + 2 + grow), 0.6 + Math.sin(angle) * (7.4 + grow));
  };
  for (let s = from; s < to; s += 6) {
    if (!covered(track, s)) continue;
    const end = Math.min(s + 6, to);
    const inside = at(s + 3, 0, 2);
    // A face shows the side that is away from `inside`: seen from the road, the ceiling is what lies beyond.
    for (let i = 0; i < SIDES; i++) {
      const [a, b, c, d] = [arc(s, i, 0), arc(s, i + 1, 0), arc(end, i + 1, 0), arc(end, i, 0)];
      const out = at(s + 3, 0, 40).map((v, axis) => 2 * a[axis] - inside[axis] + (v - inside[axis]) * 0) as unknown as Vec3;
      solid.face(INK.wall, out, a, b, c, d);
      solid.face(INK.houses[0], inside, arc(s, i, 1.5), arc(s, i + 1, 1.5), arc(end, i + 1, 1.5), arc(end, i, 1.5));
      const light = Math.floor(s / 6) % 4 === 0 ? INK.accent : INK.edge;
      solid.face(light, out, arc(s, i, -0.12), arc(s, i + 1, -0.12), arc(s + 0.5, i + 1, -0.12), arc(s + 0.5, i, -0.12));
    }
    if (!covered(track, s - 6)) for (let i = 0; i < SIDES; i++) {
      solid.face(INK.accent, at(s + 5, 0, 3), arc(s, i, 0), arc(s, i + 1, 0), arc(s, i + 1, 0.5), arc(s, i, 0.5));
      solid.face(INK.houses[1], at(s + 5, 0, 3), arc(s, i, 0.5), arc(s, i + 1, 0.5), arc(s, i + 1, 9), arc(s, i, 9));
    }
  }
}

/** Towers: a row near the road, lower, and a row behind it, taller. Their feet are lost far below in the mist. */
function town(solid: Solid, track: Track, at: Point, from: number, to: number, seed: number): void {
  const dice = createDice(seed * 7919 + 5);
  const pick = <T>(all: readonly T[]): T => all[Math.floor(roll(dice) * all.length)];
  for (const side of [-1, 1]) for (const row of [0, 1]) for (let s = from + 3 + roll(dice) * 6; s < to; s += row ? 26 : 19) {
    const [long, deep] = [(row ? 17 : 12) + roll(dice) * 5, (row ? 17 : 11) + roll(dice) * 6];
    const edge = sideAt(track, s, side) + (row ? 34 + roll(dice) * 22 : 6 + roll(dice) * 7);
    const ground = read(track.high, s);
    const [mx, , mz] = at(s, side * (edge + deep / 2), 0);
    const wanted = ground + (row ? 12 + roll(dice) ** 2 * 44 : roll(dice) < 0.35 ? -4 - roll(dice) * 5 : 3 + roll(dice) * 13);
    const high = Math.min(wanted, roomAt(track, s, mx, mz, Math.hypot(long, deep) / 2));
    const low = Math.max(-2, ground - 46);
    if (high < low + 8 || flies(track, s)) {
      if (high < low + 8) continue;
    }
    placeAt(place, track, s, 0);
    const { wayX, wayZ } = place;
    const corner = (along: number, out: number, y: number): Vec3 => {
      const [a, o] = [along * long - long / 2, side * (out * deep - deep / 2)];
      return [mx + wayX * a - wayZ * o, y, mz + wayZ * a + wayX * o];
    };
    const wall = pick(INK.houses);
    const inside: Vec3 = [mx, (low + high) / 2, mz];
    const shape = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
    for (let i = 0; i < 4; i++) {
      const [[a, b], [c, d]] = [shape[i], shape[(i + 1) % 4]];
      solid.face(wall, inside, corner(a, b, low), corner(c, d, low), corner(c, d, high), corner(a, b, high));
    }
    solid.face(INK.roof, inside, ...shape.map(([a, b]) => corner(a, b, high)));
    // Lit windows, on the side of the road and on the one that who comes sees.
    const glass = pick(INK.windows);
    const other = pick(INK.windows);
    const lit = 0.25 + roll(dice) * 0.35;
    const top = high - 1.6;
    for (const face of [0, 1]) {
      const span = face ? deep : long;
      const columns = Math.floor(span / (row ? 4.4 : 3.1));
      for (let y = top; y > Math.max(low, ground - 16) && y > top - 46; y -= row ? 5.4 : 3.4) for (let i = 0; i < columns; i++) {
        if (roll(dice) > lit) continue;
        const [u0, u1] = [(i + 0.28) / columns, (i + 0.78) / columns];
        const spot = (u: number, high: number) => (face ? corner(-0.006, u, high) : corner(u, -0.008, high));
        solid.face(roll(dice) < 0.8 ? glass : other, inside, spot(u0, y - 1.5), spot(u1, y - 1.5), spot(u1, y), spot(u0, y));
      }
    }
    // Some roofs are underlined with light.
    if (row || roll(dice) < 0.4) {
      const line = roll(dice) < 0.35 ? INK.accent : INK.edge;
      for (let i = 0; i < 4; i++) {
        const [[a, b], [c, d]] = [shape[i], shape[(i + 1) % 4]];
        const out = (u: number) => u + (u - 0.5) * 0.02;
        solid.face(line, inside, corner(out(a), out(b), high - 0.35), corner(out(c), out(d), high - 0.35), corner(out(c), out(d), high), corner(out(a), out(b), high));
      }
    }
    // A long sign, now and then: a bar, two bars, a ladder. No word: the town has its own signs.
    if (!row && roll(dice) < 0.45 && high > ground + 5) {
      const kind = Math.floor(roll(dice) * 3);
      const [base, tall] = [high - 1 - Math.min(9, high - ground), Math.min(9, high - ground)];
      const bar = (u0: number, u1: number, y0: number, y1: number) => solid.face(INK.accent, inside, corner(u0, -0.12, y0), corner(u1, -0.12, y0), corner(u1, -0.12, y1), corner(u0, -0.12, y1));
      if (kind === 0) bar(0.04, 0.09, base, base + tall);
      else if (kind === 1) for (const u of [0.05, 0.14]) bar(u, u + 0.04, base, base + tall);
      else for (let i = 0; i < 6; i++) bar(0.04, 0.24 - (i % 2) * 0.08, base + (i * tall) / 6, base + (i * tall) / 6 + 0.45);
    }
  }
}

/** The harbour, the towers of the other shore, and the rings of light that the thrown karts go through. */
function buildFar(track: Track): Solid {
  const solid = new Solid();
  const at = point(track);
  let [x, z] = [0, 0];
  for (let i = 0; i < track.length; i++) [x, z] = [x + track.x[i] / track.length, z + track.z[i] / track.length];
  const R = 1500;
  solid.face(INK.sea, [x, -500, z], [x - R, 0, z - R], [x + R, 0, z - R], [x + R, 0, z + R], [x - R, 0, z + R]);
  const dice = createDice(77);
  for (let i = 0; i < 70; i++) {
    const angle = (i / 70) * Math.PI * 2;
    const [far, wide, high] = [560 + roll(dice) * 160, 24 + roll(dice) * 26, 40 + roll(dice) ** 2 * 150];
    const [cx, cz] = [x + Math.sin(angle) * far, z - Math.cos(angle) * far];
    const [tx, tz] = [Math.cos(angle), Math.sin(angle)];
    const corner = (u: number, y: number, back = 0): Vec3 => [cx + tx * u * wide + Math.sin(angle) * back, y, cz + tz * u * wide - Math.cos(angle) * back];
    const inside = corner(0, high / 2, 40);
    solid.face(INK.far, inside, corner(-0.5, -1), corner(0.5, -1), corner(0.5, high), corner(-0.5, high));
    for (let y = high - 6; y > 6; y -= 9) for (let j = 0; j < 5; j++) if (roll(dice) < 0.4) {
      const u = -0.42 + j * 0.18;
      solid.face(INK.windows[roll(dice) < 0.5 ? 0 : 1], inside, corner(u, y, -0.5), corner(u + 0.1, y, -0.5), corner(u + 0.1, y + 3, -0.5), corner(u, y + 3, -0.5));
    }
  }
  // The moon, cut by hand, and stars.
  const [mx, my, mz, R2] = [x - 420, 470, z - 1050, 62];
  const disc = (r: number, back: number): Vec3[] => Array.from({ length: 14 }, (_, i) => [mx + Math.cos((i / 14) * Math.PI * 2) * r, my + Math.sin((i / 14) * Math.PI * 2) * r, mz + back]);
  solid.loft(INK.moon, [disc(R2, 0), disc(R2 * 0.8, 20)]);
  for (let i = 0; i < 150; i++) {
    const [turn, up] = [roll(dice) * Math.PI * 2, 0.16 + roll(dice) * 0.9];
    const [sx, sy, sz] = [x + Math.sin(turn) * Math.cos(up) * 1500, Math.sin(up) * 1500, z - Math.cos(turn) * Math.cos(up) * 1500];
    const r = 1.3 + roll(dice) * 2;
    const [ax, az] = [Math.cos(turn) * r, Math.sin(turn) * r];
    solid.face(INK.star, [sx * 2 - x, sy * 2, sz * 2 - z], [sx - ax, sy, sz - az], [sx, sy - r, sz], [sx + ax, sy, sz + az], [sx, sy + r, sz]);
  }
  if (track.throws) {
    const [from, to] = track.throws;
    const long = wrap(track, to - from);
    for (const share of [0.32, 0.5, 0.68, 0.86]) {
      const s = from + share * long;
      const ring = (i: number, r: number) => at(s, Math.cos((i / 16) * Math.PI * 2) * r, 1 + Math.sin((i / 16) * Math.PI * 2) * r);
      for (let i = 0; i < 16; i++) for (const back of [-3, 3]) solid.face(INK.accent, at(s + back, 0, 1), ring(i, 9), ring(i + 1, 9), ring(i + 1, 9.7), ring(i, 9.7));
    }
  }
  return solid;
}


interface Lamp { readonly s: number; readonly at: Vec3; readonly ground: Vec3 }
/** Heads of the lamps of a track, for their light on the road. */
function lampsOf(track: Track): Lamp[] {
  const at = point(track);
  const lamps: Lamp[] = [];
  for (let s = 0; s < track.length - LAMP / 2; s += LAMP) {
    if (flies(track, s) || covered(track, s)) continue;
    const side = lampSide(s);
    lamps.push({ s, at: at(s, side * (sideAt(track, s, side) - 1.4), 6.6), ground: at(s, side * (read(track.half, s) - 2), 0.05) });
  }
  return lamps;
}
const lit = new WeakMap<Track, Lamp[]>();

export const VILLE: Scenery = {
  id: 'ville',
  mood: NIGHT,
  wet: 0,
  foot: 34,
  road: {
    road: paint(0x1b2130, 'satin'), rough: paint(0x4a4038, 'earth'), line: paint(0xdce8ff, 'matte', 1.1), dash: paint(0x8f9ad0, 'matte', 0.7),
    kerbs: [paint(0xe23a30, 'satin', 0.4), paint(0xe8edff, 'satin', 0.35)], wall: paint(0x2b2a4c), rail: INK.edge, under: paint(0x1b1a36, 'stone'), accent: INK.accent, board: paint(0x14132a),
  },
  build(track, from, to) {
    const solid = new Solid();
    const at = point(track);
    lampsAndArches(solid, track, at, from, to);
    tunnel(solid, track, at, from, to);
    town(solid, track, at, from, to, from + 1);
    return (into) => solid.draw(into);
  },
  horizon(track) {
    const solid = buildFar(track);
    return (into) => solid.draw(into);
  },
  live(r3, track, s) {
    let lamps = lit.get(track);
    if (!lamps) lit.set(track, (lamps = lampsOf(track)));
    const { color } = INK.lamp;
    for (const lamp of lamps) {
      const far = wrap(track, lamp.s - s + 20);
      if (far > 190) continue;
      const near = clamp((190 - far) / 60, 0, 1);
      r3.halo(lamp.at[0], lamp.at[1], lamp.at[2], 3.4, [color[0], color[1], color[2], 0.5 * near]);
      r3.halo(lamp.ground[0], lamp.ground[1], lamp.ground[2], 11, [0.55, 0.68, 1, 0.17 * near], true);
    }
  },
};
