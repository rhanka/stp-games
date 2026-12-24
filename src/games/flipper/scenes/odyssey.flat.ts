/**
 * The Odyssey seen from above: the same vase as in 3D, the great cup that turns over beyond the arch, the bands of the sea, and the figures from the
 * side, as a painter of vases would do. Where everything is comes from odyssey.journey.ts, for both views.
 */
import type { Color } from '../../../gl/types';
import { type Brush, type FlatTable, type FlatView, PLAIN, traced } from '../flat';
import { along, arcOf, hex, times, TURN } from '../kit';
import { arch, left, smooth } from '../motion';
import table from '../tables/odyssey';
import type { Place } from '../tables/types';
import { BAG, CROSSING, DOG, faceOf, flip, hour, looks, rolled, sailed, sings, SKIES, stands, WALK, walked, wind, woven } from './odyssey.journey';
import { AXES, BLACK, BLUES, CLAY, CREAM, CURL, FACES, type FigureName, key, LOOM, paint, pupil, vase, weft, WINE } from './odyssey.paint';

/** A brush that puts what it draws somewhere, wider and taller, turned: `placing()(b, x, z, wide, tall, turn).poly(…)`. One for all, so that a frame makes nothing. */
function placing() {
  const corners: number[] = [];
  let [b, x, z, wide, tall, s, c] = [undefined as unknown as Brush, 0, 0, 1, 1, 0, 1];
  const placed = {
    poly(points: readonly number[], color: Color) {
      corners.length = points.length;
      for (let i = 0; i < points.length; i += 2) {
        const across = points[i] * wide;
        const down = points[i + 1] * tall;
        corners[i] = x + across * c - down * s;
        corners[i + 1] = z + across * s + down * c;
      }
      b.poly(corners, color);
    },
  } as Brush;
  return (brush: Brush, atX: number, atZ: number, w = 1, t = w, turn = 0): Brush => {
    b = brush;
    x = atX;
    z = atZ;
    wide = w;
    tall = t;
    s = Math.sin(turn);
    c = Math.cos(turn);
    return placed;
  };
}

const [STONE, SAND, ROCK, SEA, BRONZE, FIRE, COAT, WOOD, LEATHER] = ['cfc2a6', '978a7c', '31434a', '5d8f86', 'd99a4e', 'ff9a3c', 'dcc7a2', '7a4a2c', '5b2740'].map(hex);
const WATER = [[-40, -1, 40, -1, 40, 40, -40, 40]];
const BANDS = [-40, -6, -3].map((z) => [-40, z, 40, z, 40, 6, -40, 6]);
/** A wave: its body in two pieces, then the line of its crest. */
const BODY = [[0, 0.1, 0.22, -0.1, 0.36, -0.34, 0.46, -0.7, 0.64, -0.6, 0.66, -0.3, 1, 0.1], [0.45, -0.66, 0.57, -0.92, 0.74, -1, 0.9, -0.92, 0.99, -0.72, 0.94, -0.52, 0.6, -0.58]];
const CREST = CURL.slice(0, 10);
const CLIFF = [-1.3, 0, 1.3, 0, 0.9, -1, 0.2, -2.6, -0.3, -2.7, -0.9, -1.3];
const HOUSE = [-1.5, -2.6, 1.5, -2.6, 0, -3.4];
const BLADE = [0, 0.05, 0.3, 0.2, 0.36, 0, 0.3, -0.2, 0, -0.05];
/** On the rock, its darker side and its crack: it has to read as a stone, never as a compass. */
const SIDES = [[-0.6, 0.3, 0.6, 0.1, 0.4, 0.5, -0.3, 0.6], [-0.4, 0.2, 0, -0.1, 0, 0], [0, -0.1, 0.1, -0.1, 0, 0.3], [0, 0.2, 0, 0.3, 0.4, -0.2]];
/** The hill of the cave, from its door around to its door. */
const HILL: readonly Place[] = [[-0.95, 5.7], ...arcOf([0.05, 4.56], 1, 180, 0, 9), [1.05, 5.7]];
const SIRENS = ['siren1', 'siren2', 'siren3'] as const;
const BOTH = [-1, 1] as const;

/** Made once when a round opens. */
export function odysseyFlat(): FlatTable {
  const move = placing();
  const at = (x: number, z: number): Place => [x, z];
  const drawn = (name: FigureName, color?: Color) => traced((p) => paint(p, name, at, color));
  const [ram, pale, dolphin, hull, archer, weaver, gale] = [drawn('ram', CREAM), drawn('ram', CLAY), drawn('dolphin'), drawn('ship'), drawn('archer'), drawn('weaver'), drawn('wind')];
  const faces = FACES.map(traced);
  const iris = traced(pupil);
  const rim = traced((p) => {
    const round = (r: number) => (s: number, t: number): Place => [Math.cos(s * TURN) * (r - 0.145 * t), Math.sin(s * TURN) * (r - 0.145 * t)];
    p.circle(0, 0, 1.33, BLACK, 90);
    key(p, 26, round(1.265), 0.03, CLAY);
  });
  const wefts = times(LOOM.rows, (row) => traced((p) => weft(p, row)));
  const skies = SKIES.map((tones) => tones.map(hex));
  const curl = (b: Brush, x: number, z: number, long: number, tall: number) => {
    const brush = move(b, x, z, long, tall);
    for (const body of BODY) brush.poly(body, BLUES[1]);
    for (let i = 0; i + 1 < CREST.length; i++) b.line(x + CREST[i][0] * long, z - CREST[i][1] * tall, x + CREST[i + 1][0] * long, z - CREST[i + 1][1] * tall, 0.07, CREAM);
  };
  /** The great cup turns over as a coin. It is over the arch, or beside the table on a wide screen: one of the two is drawn. */
  const cup = (b: Brush, view: FlatView, x: number, z: number, r: number) => {
    const now = hour(view);
    const shown = faceOf(now);
    const thin = r * Math.max(0.02, Math.cos(flip(now)));
    for (const s of BOTH) b.disc(x + s * r * 1.5, z - 0.2 * r, 0.3 * r, BLACK, 0.1 * r);
    rim(move(b, x, z, r));
    faces[shown](move(b, x, z, thin, r, shown === 2 ? view.time * 0.5 : 0));
    if (shown !== 1) return;
    looks(view, gaze);
    iris(move(b, x + gaze[0] * thin, z + gaze[1] * r, thin, r));
  };
  const spot: [number, number, number, number] = [0, 0, 0, 0];
  const gaze: [number, number] = [0, 0];
  const RIM = arcOf([0, 0], 0.62, 0, 324, 9);

  return {
    ...PLAIN, far: hex(SKIES[0][0]), around: BLUES[0], floor: CLAY, ink: BLACK, frame: BLACK, trim: hex('b9763f'), shoulder: hex('2a1e19'), wall: hex('4a3830'), target: BRONZE,
    drop: WINE, door: SAND, bumper: STONE, bumperTop: STONE, sling: WINE, flipper: hex('1d4f80'), band: hex('fff4dc'), ramp: hex('b9824e'), wire: BRONZE, hole: BLACK, trail: hex('ffe0a0'),
    zone: [1, 1, 1, 0], // the wind shows itself
    behind(b, view) {
      const now = hour(view);
      const { time } = view;
      const from = Math.min(3, Math.floor(now));
      for (let i = 0; i < 3; i++) b.poly(BANDS[i], b.mix(skies[from][i], skies[from + 1][i], now - from));
      if (!view.wide) cup(b, view, 0, -1.9, 2.7);
      b.poly(WATER[0], BLUES[0]);
      for (let i = 0; i < 24; i++) {
        const z = -0.6 + i * 1.45;
        const a = time * 0.9 + i * 1.9;
        const x = 0.5 * Math.sin(a) + (i % 2) * 1.05;
        b.line(-40, z + 0.42, 40, z + 0.42, 0.09, BLUES[1]);
        // Nothing to see under the cabinet. Below it there is water only on a narrow screen.
        const wide = i < 16 ? 11 : 5;
        for (let k = -wide; k < wide; k++) if (i < 2 || i > 15 || Math.abs(x + k * 2.1 + 1) > 4.6) curl(b, x + k * 2.1, z + 0.06 * Math.cos(a), 2.1, 0.85);
      }
      if (view.wide) cup(b, view, 11.4, 4.5, 1.6);
      // What stands beside the arch, from one step to the next, then goes down under the sea.
      const setting = Math.min(3, Math.round(now));
      const up = stands(now, setting);
      const foot = 2.2;
      if (up > 0) {
        if (setting === 0) {
          b.line(4.7, foot, 6.9, foot, 0.5 * up, SAND);
          b.line(4.8, foot - 0.45 * up, 6.8, foot - 0.45 * up, 0.5 * up, BRONZE);
          for (let i = 0; i < 4; i++) b.line(5.2 + i * 0.4, foot - 0.7 * up, 5.2 + i * 0.4, foot - 1.7 * up, 0.14, CREAM);
          move(b, 5.8, foot + 0.9 * up, 0.62, up).poly(HOUSE, CLAY);
        } else if (setting === 1) {
          for (const s of BOTH) (s < 0 ? ram : pale)(move(b, s * 5.75, foot + 0.35, 0.75 * -s, 0.75 * up));
        } else if (setting === 2) {
          for (const s of BOTH) move(b, s * 5.8, foot + 0.3, -s * 0.9, up).poly(CLIFF, ROCK);
          for (let i = 0; i < 6; i++) {
            const z = 3.2 + i * 1.05;
            const x = -6.5 + 0.5 * up + 0.12 * Math.sin(time * 1.3 + i * 1.1);
            b.line(-7, z + 0.5, x, z, 0.24 * up, SEA);
            b.disc(x, z, 0.27 * up, SEA);
            b.disc(x + 0.1, z - 0.06, 0.09 * up, CREAM);
            b.disc(x + 0.13, z - 0.06, 0.045 * up, BLACK);
          }
        } else {
          for (const s of BOTH) b.line(s * 5.9 - 1.2, foot + 0.1, s * 5.9 + 1.2, foot + 0.1, 0.24, BLACK);
          archer(move(b, -5.9, foot, 0.85, 0.85 * up));
          b.line(-5, foot - 0.5 * up, -5, foot - 2.3 * up, 0.08, BRONZE);
          b.line(-5.94, foot - 1.42 * up, -4.4, foot - 1.42 * up, 0.05, WOOD);
          for (const s of BOTH) b.line(5.9 + s * 1.05, foot, 5.9 + s * 1.05, foot - 2.2 * up, 0.17, CREAM);
          move(b, 5.9, foot, 0.85, 0.85 * up).poly(HOUSE, CLAY);
          for (let i = 0; i < 4; i++) b.line(5, foot - (0.8 + i * 0.3) * up, 5.55, foot - (0.8 + i * 0.3) * up, 0.3 * up, i % 2 ? WINE : CREAM);
          weaver(move(b, 6, foot, 0.8, 0.8 * up));
        }
      }
      const blows = wind(view);
      const share = smooth(1.3 - 1.8 * Math.abs(now - 1));
      if (now > 0.3 && share > 0) for (const s of BOTH) gale(move(b, s * 6.1, 5, -s * 0.52 * share * (1 + 0.2 * Math.max(0, -s * blows)), 0.56 * share));
      if (now < 1.6 || now > 2.6) for (let i = 0; i < 2; i++) {
        const k = Math.min(1, ((time * 0.32 + i * 0.37) % 1) / 0.6);
        const s = i ? -1 : 1;
        if (k < 1) dolphin(move(b, s * -6.4 + s * (k - 0.5), 10 + i * 4 - 0.8 * arch(k), 0.5 * s, 0.5, s * (k - 0.5) * 1.6));
      }
    },
    ground: traced(vase),
    things(b, view) {
      const { time, told } = view;
      const now = hour(view);
      for (let i = 0; i < woven(now); i++) wefts[i](b);
      // The whirl in the strait.
      const spin = time * (Math.round(now) === 2 ? 5 : 1.2);
      b.disc(-4.5, 6.4, 0.44 + 0.12 * left(view.age('strait'), 0.8), BLUES[0]);
      for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) {
        const a = spin + i * 2.09 + k * 0.7;
        const d = 0.06 + 0.09 * k;
        b.line(-4.5 + Math.cos(a) * d, 6.4 + Math.sin(a) * d, -4.5 + Math.cos(a + 0.7) * (d + 0.09), 6.4 + Math.sin(a + 0.7) * (d + 0.09), 0.06, CREAM);
      }
      // The hill, its fire, its rock that rolls over it.
      for (let i = 0; i + 1 < HILL.length; i++) b.line(HILL[i][0], HILL[i][1], HILL[i + 1][0], HILL[i + 1][1], 0.36, i % 2 ? SAND : STONE);
      const open = rolled(view);
      if (open > 0) b.disc(-0.55, 4.6, 0.2 + 0.04 * Math.sin(time * 9), b.withAlpha(FIRE, open));
      const size = 1 - 0.22 * open;
      const rx = 0.05 + 0.5 * arch(open);
      const rz = 5.6 - 2.4 * open;
      b.disc(rx, rz, 0.78 * size, BLACK);
      b.disc(rx, rz, 0.72 * size, STONE);
      for (let i = 0; i < 4; i++) move(b, rx, rz, size, size, -2.4 * open).poly(SIDES[i], i ? BLACK : SAND);

      for (const id of SIRENS) {
        const x = table.parts[id].at[0];
        const z = table.parts[id].at[1];
        const song = sings(view.age(id));
        for (const s of BOTH) {
          for (let k = 0; k < 3; k++) b.line(x + s * 0.5, z - 0.05, x + s * 0.85, z - 0.05 - 0.2 * k, 0.1, k === 1 ? WINE : CREAM);
          b.line(x + s * 0.2 - 0.1, z - 0.14, x + s * 0.2 + 0.1, z - 0.14, 0.07, BLACK);
        }
        b.disc(x, z + 0.2, 0.14 + 0.1 * song, WINE);
        b.disc(x, z + 0.2, 0.09 + 0.1 * song, BLACK);
      }

      // The axes come up two by two, and ring.
      for (let i = 0; i < AXES.length; i++) {
        const pair = i >> 1;
        const tall = smooth(stands(now, 3) * 1.6 - pair * 0.12);
        if (tall === 0) continue;
        const ring = view.age('axes') - pair * 0.04;
        const turn = 0.39 + (ring > 0 ? 0.3 * left(ring, 0.7) * Math.sin(ring * 40) : 0);
        for (const s of BOTH) move(b, AXES[i][0], AXES[i][1], s * 1.1 * tall, 1.1 * tall, -turn).poly(BLADE, BRONZE);
        b.disc(AXES[i][0], AXES[i][1], 0.09 * tall, WOOD);
      }

      // The bag swells; the wind that is out of it, in strokes; the dog who knows his master.
      const slept = now < 1 ? 1 - smooth(now * 2) : 0;
      const full = (0.36 + 0.12 * slept) * (1 + 0.1 * Math.sin(time * 1.6) * slept + 0.3 * left(view.age('bag'), 0.5));
      b.disc(BAG[0], BAG[1], full + 0.04, BLACK);
      b.disc(BAG[0], BAG[1], full, LEATHER);
      b.disc(BAG[0], BAG[1], 0.17, CREAM, 0.05);
      const blows = wind(view);
      const force = Math.abs(blows);
      if (force > 0.02) for (let i = 0; i < 24; i++) {
        const u = (((i * 0.618 + Math.sign(blows) * time * 0.6) % 1) + 1) % 1;
        const half = 0.5 * force * Math.min(1, 6 * u, 6 - 6 * u);
        const x = -4.6 + 8.4 * u;
        const z = 5.4 + ((i * 7) % 24) * 0.42;
        b.line(x - half, z, x + half, z, 0.05, CREAM);
      }
      const glad = told >= 0 ? smooth((told - 0.3) / 0.6) : 0;
      const wag = 0.25 * glad * Math.sin(time * 14);
      const lift = 0.12 * Math.max(glad, left(view.age('dog'), 0.8));
      b.line(DOG[0], 11.2, DOG[0] + wag, 10.8, 0.1, COAT);
      b.line(DOG[0], 11.3, DOG[0], 11.7, 0.42, COAT);
      b.disc(DOG[0], 12.08 - lift, 0.27, COAT);
      for (const s of BOTH) {
        b.line(DOG[0] + s * 0.24, 11.92 - lift, DOG[0] + s * 0.32, 12.22 - lift, 0.15, WOOD);
        b.disc(DOG[0] + s * 0.1, 12.04 - lift, 0.045, BLACK);
      }
      b.disc(DOG[0], 12.22 - lift, 0.07, BLACK);

      // The ram over its ball, and the ship before its sail: a ball is drawn after them.
      const went = walked(view);
      along(WALK, went, spot);
      const step = view.riding('ram') || (went > 0.05 && went < WALK.long) ? 0.05 * Math.abs(Math.sin(went * 5)) : 0;
      ram(move(b, spot[0], spot[2] + 0.4 - step, -0.85, 0.85));
      const horn = spot[0] - 0.8;
      for (let i = 0; i + 1 < RIM.length; i++) b.line(horn + RIM[i][0] * 0.38 * (1 - i * 0.08), spot[2] - 0.55 - step + RIM[i][1] * 0.38 * (1 - i * 0.08), horn + RIM[i + 1][0] * 0.38 * (0.92 - i * 0.08), spot[2] - 0.55 - step + RIM[i + 1][1] * 0.38 * (0.92 - i * 0.08), 0.08, WINE);
      along(CROSSING, sailed(view), spot);
      const x = spot[0];
      const z = spot[2];
      const swing = Math.sin(time * 3) * (view.riding('ship') ? 0.3 : 0.1);
      b.line(x, z, x, z - 2, 0.08, WOOD);
      for (let i = 0; i < 8; i++) b.line(x - 0.7 + i * 0.2, z - 1.9, x - 0.7 + i * 0.2 + 0.08, z - 0.65, 0.2, i % 2 ? CREAM : WINE);
      b.line(x - 0.85, z - 1.92, x + 0.85, z - 1.92, 0.08, WOOD);
      for (let i = 0; i < 6; i++) b.line(x - 0.8 + i * 0.3, z + 0.35, x - 0.95 + i * 0.3 + swing, z + 0.85, 0.05, WOOD);
      hull(move(b, x, z + 0.42, 0.78));
      b.disc(x + 1.35, z + 0.4, 0.1, CREAM);
      b.disc(x + 1.36, z + 0.4, 0.05, BLACK);
    },
  };
}
