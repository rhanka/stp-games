/**
 * The Odyssey: a painted vase has become a stage. The floor is its side, black figures on clay; around it rolls a sea of blue bands, and behind it stands
 * a great cup that turns over as a coin at each step: the sun, the eye of the Cyclops, the whirl, the olive tree of Ithaca, then the dawn. From section
 * 10.4 of docs/PINBALL.md. By day the figures are black, in the cave they are clay on black, as on the vases themselves.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import { along, blend, cutOf, dice, eyes, hex, hourOf, hull, lerp, moodsOf, Painter, type Pen, plankRamp, RAD, sideAt, skyOf, stand, stars, times, TURN, upright, wireRail } from '../kit';
import { arch, hour, left, smooth, squash, stands, tilt, tremble } from '../motion';
import { curve, LANE, type World } from '../physics';
import { BAG, CROSSING, DOG, faceOf, flip, looks, rolled, sailed, sings, SKIES, WALK, walked, wind, woven } from './odyssey.journey';
import { AXES, BLACK, BLUES, CLAY, CREAM, curls, FACES, figure, type FigureName, key, paint, pupil, SIDES, vase, weft, WINE } from './odyssey.paint';
import type { Scenery, TableView } from './types';

/** A line that turns in on itself: wool, a cheek, a wind. */
const snail = (p: Painter, x: number, z: number, size: number, wide: number, color: Color) =>
  p.path(times(10, (i) => [x + Math.cos(i * 0.7) * size * (1 - i * 0.08), z + Math.sin(i * 0.7) * size * (1 - i * 0.08)] as const), wide, color);

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [0.4, 0.84, -0.36], [2.5, 2.2, 1.75], [0.44, 0.46, 0.5], [0.2, 0.2], [0.3, 0.24, 0.12], 0.94, 0.1),
  hourOf(SKIES[1], [-0.3, 0.86, -0.4], [1.5, 1.02, 0.7], [0.3, 0.2, 0.2], [0, 0.3], [0.5, 0.16, 0.05], 1.06, 0.34),
  hourOf(SKIES[2], [-0.5, 0.78, -0.36], [1.4, 1.8, 1.75], [0.3, 0.42, 0.46], [-0.2, 0.2], [0.16, 0.24, 0.2], 0.98, 0.24),
  hourOf(SKIES[3], [-0.72, 0.52, -0.4], [2.8, 1.65, 0.85], [0.42, 0.32, 0.36], [-0.3, 0.12], [0.8, 0.36, 0.08], 0.96, 0.2),
  hourOf(SKIES[4], [0.62, 0.6, -0.5], [2.6, 1.8, 1.5], [0.48, 0.4, 0.5], [0.1, 0.12], [0.6, 0.3, 0.26], 0.98, 0.1),
], STEPS);
/** The dark theme: the sun is on the sea, the bowls of fire burn, and the night of the giant is as dark as ever. */
const LOW: Mood = {
  ...hourOf(['2b1d3c', 'b04a2c', 'ffb45c'], [-0.76, 0.44, -0.44], [1.5, 0.82, 0.5], [0.3, 0.27, 0.42], [-0.3, 0.13], [1.3, 0.55, 0.14], 0.86, 0.36),
  rim: { direction: [-0.7, 0.35, -0.5], color: [2.4, 1.1, 0.35] },
};
const EVENINGS = moodsOf([LOW, MOODS[STEPS], LOW, LOW, LOW], STEPS);

const BRONZE = hex('d99a4e');
const COAT = hex('dcc7a2');
const colors = {
  body: 'enamel', wood: BLACK, brass: hex('d99a4e'), shoulder: hex('2a1e19'), wall: BLACK, sling: WINE, rope: CREAM,
  flipper: hex('1d4f80'), band: hex('fff4dc'), apron: hex('2a1e19'), quiet: hex('c9a48c'),
} as const;

/** A figure cut out of clay, as thick as a finger, its feet at 0. */
function cutOut(w: Pen, name: FigureName, colorOf: (color: Color) => Color = (color) => color) {
  figure(name).forEach(({ outline, color }, i) => {
    w.use('satin', colorOf(color), i);
    w.mesh(plate(outline.map(([x, z]) => [x, -z] as const), 0.12 + 0.02 * i, 0));
  });
}

/** The gable of a house. */
function gable(w: Pen, y: number, half: number, tall: number, deep: number) {
  for (const [k, color] of [[1, CLAY], [0.7, BLACK]] as const) {
    w.use('satin', color, 1);
    w.mesh(plate([[-half * k, y + 0.3 * (1 - k)], [half * k, y + 0.3 * (1 - k)], [0, y + tall * (0.5 + k / 2)]], deep + 0.1 * (1 - k), 0));
  }
}

// ---------------------------------------------------------------------------------------------------------------- the sea and the cup

/** From one row to the next. On a weak device the waves are larger, and there are fewer of them. */
const GAP = [1.5, 2.2, 3.1] as const;
function roll(w: Pen) {
  const gap = GAP[w.cut];
  const [long, count] = [gap * 1.4, Math.ceil(62 / (gap * 1.4))];
  w.at(0, 0, 0, () => upright(w, (p) => {
    const from = (-count / 2) * long;
    p.fill([[from, -0.02], [-from, -0.02], [-from, gap * 1.5], [from, gap * 1.5]], BLUES[0]);
    p.line(from, gap * 0.34, -from, gap * 0.34, gap * 0.07, BLUES[1]);
    curls(p, from, count, 0, long, gap * 0.62, BLUES[1], CREAM);
  }, 0.012), 0, -0.85);
}
/** The great cup: its middle, how far it leans back, its radius. */
const CUP = { lean: -0.75, r: 3.7 } as const;
/** Its place and its size, then those for the low camera of a wide screen, that sees little over the arch: there it is small, beside the table. */
const PLACES = [[0, 0.9, -5.3, 1], [10, 1.2, 0.6, 0.34]] as const;
function rim(w: Pen) {
  w.at(0, 0, 0, () => {
    w.use('enamel', BLACK, 2);
    w.lathe(0, 0, 0, [[CUP.r * 1.33, -0.9], [CUP.r * 1.36, 0.1], [CUP.r * 1.3, 0.2], [CUP.r * 1.03, 0.05], [CUP.r * 1.02, -0.3]], 64);
  }, 0, Math.PI / 2);
  w.at(0, 0, 0.17, () => upright(w, (p) => {
    const around = (r: number) => (s: number, t: number) => [Math.cos(s * TURN) * (r - 0.54 * t), Math.sin(s * TURN) * (r - 0.54 * t)] as const;
    key(p, [40, 30, 20][w.cut], around(CUP.r * 1.265), 0.11, CLAY);
  }));
  // Two handles, as those of any cup.
  w.use('enamel', BLACK, 3);
  for (const s of [-1, 1]) w.tube(times(13, (i): Vec3 => [s * CUP.r * (1.28 + 0.46 * Math.sin((i * Math.PI) / 12) ** 0.8), 0.5 + 1.1 * Math.cos((i * Math.PI) / 12) + 0.35 * Math.sin((i * Math.PI) / 12), -0.25]), 0.24, 9);
}

// ---------------------------------------------------------------------------------------------------------------- the scenery of the steps

function olive(w: Pen, seed: number, size: number) {
  w.scaled(size, size, size, () => {
    w.use('turned', '2a1e19', seed);
    w.tube([[0, 0, 0], [0.08, 0.3, 0], [-0.04, 0.6, 0], [0.1, 0.95, 0]], (t) => 0.13 - 0.06 * t, 6);
    const chance = dice(seed);
    for (let i = 0; i < 5 - w.cut; i++) {
      w.use('leaf', blend(hex('6f8558'), hex('a3b184'), chance()), seed + i);
      w.lump(0.36 * Math.cos(i * 2.4), 1.05 + 0.2 * (i % 2), 0.3 * Math.sin(i * 2.4), 0.36, seed + i, 9, 0.16);
    }
  });
}
/** A column of the oldest kind, one high. */
function column(w: Pen, x: number, z: number, tall: number, color: Color | string = CREAM) {
  w.use('stone', color, x * 3);
  w.lathe(x, 0, z, [[0.15, 0], [0.11, tall * 0.88], [0.18, tall * 0.94], [0.18, tall], [0, tall]], 10);
}
/** The floating island of Aeolus, its wall of bronze around it. */
function island(w: Pen) {
  w.use('earth', 'b9763f', 3);
  w.lathe(0, -0.9, 0, [[0.5, 0], [1.5, 0.75], [1.75, 0.95], [1.6, 1.05], [0, 1.1]], 16);
  w.use('brass', BRONZE, 2);
  w.lathe(0, 0.1, 0, [[1.5, 0], [1.46, 0.5], [1.38, 0.5], [1.4, 0]], 20);
  for (let i = 0; i < 12; i++) w.box(Math.cos((i * TURN) / 12) * 1.43, 0.66, Math.sin((i * TURN) / 12) * 1.43, 0.24, 0.16, 0.24, 0);
  w.at(0, 0.3, 0, () => {
    w.use('stone', CREAM, 1);
    w.box(0, 0.1, 0, 1.7, 0.2, 1.1, 0);
    for (let i = 0; i < 4; i++) column(w, -0.66 + i * 0.44, 0.38, 1.15);
    w.use('satin', WINE, 1);
    w.box(0, 0.66, -0.1, 1.3, 0.95, 0.6, 0);
    gable(w, 1.15, 0.95, 0.6, 1.05);
  });
  w.at(1.1, 0.2, 0.5, () => olive(w, 3, 0.8));
}
/** A hill with sheep in a line, as they go home. */
function flock(w: Pen) {
  w.use('satin', '5a3420', 1);
  w.mesh(plate([[-6.4, -1.4], [6.4, -1.4], ...times(15, (i) => [6.4 - i * 0.914, 0.12 * Math.sin(i * 1.7) + 0.35 * Math.sin((i / 14) * Math.PI)] as const)], 0.2, 0));
  for (const [x, size] of [[-5.6, 1], [-3.2, 1.05], [2.6, 1.05], [5.1, 1]] as const) w.at(x, 0.1 + 0.3 * Math.cos(x * 0.25), 0.1, () => w.scaled(size, size, size, () => {
    cutOut(w, 'ram', () => (x < -4 || x > 4 ? CLAY : CREAM));
    w.use('satin', BLACK, 1);
    w.mesh(plate([[0.92, 0.78], [1.05, 0.9], [1.3, 0.75], [1.45, 0.85], [1.42, 1], [1.22, 1.22], [1.05, 1.3]], 0.14, 0));
    w.at(0, 0, 0.075, () => upright(w, (p) => {
      snail(p, 0.92, -1.12, 0.3, 0.1, WINE);
      for (let i = 0; i < 6; i++) snail(p, -0.7 + (i % 3) * 0.5 + (i > 2 ? 0.14 : 0), i > 2 ? -1.05 : -0.72, 0.15, 0.045, WINE);
    }));
  }));
}
/** Two cliffs that lean towards each other. */
function cliffs(w: Pen) {
  for (const s of [-1, 1]) w.at(s * 5.1, -0.9, 0, () => {
    w.use('stone', '31434a', s + 3);
    w.mesh(plate([[-1.6, 0], [1.5, 0], [1.2, 0.9], [1.35 - s * 0.35, 1.7], [0.7 - s * 0.5, 2.3], [0.45 - s * 0.6, 3.4], [-0.1 - s * 0.6, 3.7], [-0.5 - s * 0.4, 2.7], [-1.1, 2.1], [-1.2, 1]], 0.7, w.cut ? 0 : 0.08));
    w.use('stone', '4c656b', s + 5);
    w.at(s * 0.7, 0, 0.55, () => w.mesh(plate([[-1.2, 0], [1.2, 0], [1, 0.8], [0.4, 1.3], [0.1, 1.9], [-0.5, 1.5], [-0.9, 0.7]], 0.5, w.cut ? 0 : 0.08)));
  });
}
/** One neck of Scylla, two high, with a head of a puppy: she barks as one. */
function neck(w: Pen) {
  w.use('ceramic', '5d8f86', 2);
  const line = times(8, (i): Vec3 => [0.24 * Math.sin(i * 0.75), i * 0.25, 0.03 * i * i * 0.4]);
  w.tube(line, (t) => 0.19 - 0.07 * t, 8);
  w.use('satin', CREAM, 1);
  if (w.cut < 2) for (let i = 1; i < 7; i++) w.lathe(line[i][0], line[i][1] - 0.02, line[i][2], [[0.2 - 0.0095 * i, 0], [0.2 - 0.0095 * i, 0.04]], 8);
  const [x, y, z] = line[7];
  w.at(x, y + 0.1, z, () => {
    w.use('ceramic', '6fa397', 3);
    w.lump(0, 0.05, 0, 0.26, 3, 12, 0);
    w.scaled(1, 0.7, 1.3, () => w.lump(0, -0.08, 0.2, 0.16, 4, 10, 0));
    w.use('ceramic', '4c656b', 3);
    for (const s of [-1, 1]) w.scaled(0.45, 1, 0.8, () => w.lump(s * 0.54, 0.02, -0.02, 0.2, 5, 8, 0));
    w.lump(0, 0, 0.42, 0.05, 1, 7, 0);
    eyes(w, 0.11, 0.17, 0.18, 0.075, CREAM, BLACK);
  });
}
/** Black ground with a line of clay, as under the figures of a vase. */
function step(w: Pen, wide: number) {
  w.use('enamel', BLACK, 1);
  w.box(0, -0.8, 0, wide, 1.6, 1.2, 0);
  w.use('satin', CLAY, 1);
  w.box(0, -0.14, 0.02, wide + 0.03, 0.09, 1.22, 0);
}
/** The house of Ithaca: Penelope at her loom on the right, on the left the man who draws the great bow. */
function home(w: Pen) {
  w.at(5, -0.2, 0, () => {
    step(w, 4.6);
    for (const x of [-1.95, 1.95]) column(w, x, 0.2, 2.9, CREAM);
    w.use('satin', WINE, 1);
    w.box(0, 3, 0.1, 4.5, 0.24, 0.8, 0);
    gable(w, 3.12, 2.35, 0.88, 0.7);
    // The loom stands, its cloth hangs.
    w.use('wood', '5a3420', 1);
    for (const x of [-1.6, -0.5]) w.box(x, 1.15, 0.3, 0.1, 2.3, 0.1, 0);
    w.box(-1.05, 2.3, 0.3, 1.5, 0.12, 0.14, 0);
    for (let i = 0; i < 6; i++) {
      w.use('cloth', [CREAM, WINE, CREAM, BLUES[1], CREAM, WINE][i], 1);
      w.box(-1.05, 2.12 - i * 0.2, 0.32, 0.86, 0.2, 0.04, 0);
    }
    w.at(0.35, 0, 0.45, () => cutOut(w, 'weaver'));
  });
  w.at(-5.1, -0.2, 0.2, () => {
    step(w, 3.2);
    w.scaled(1.25, 1.25, 1.25, () => {
      cutOut(w, 'archer');
      w.use('brass', BRONZE, 1);
      w.tube(times(9, (i): Vec3 => [0.86 + 0.42 * Math.cos((i - 4) * 0.36), 1.65 + (i - 4) * 0.27, 0.1]), 0.045, 6);
      w.use('satin', CREAM, 1);
      for (const s of [-1, 1]) w.rod([0.92, 1.65 + s * 1.08, 0.1], [-0.05, 1.67, 0.12], 0.014, 4);
      w.use('wood', '5a3420', 1);
      w.rod([-0.05, 1.67, 0.13], [1.75, 1.67, 0.13], 0.025, 5);
      w.use('steel', 'd8dde2', 1);
      w.at(1.75, 1.67, 0.13, () => w.cone(0, 0.1, 0, 0.07, 0.22), 0, 0, -Math.PI / 2);
    });
  });
}
/** A wind blows, its cheeks round. Both of its sides are the same. */
function gale(w: Pen) {
  cutOut(w, 'wind');
  for (const s of [-1, 1]) w.at(0, 0, 0.09 * s, () => upright(w, (p) => {
    snail(p, s * 0.16, 0.12, 0.17, 0.045, WINE);
    p.path([[s * -0.02, -0.4], [s * 0.14, -0.55], [s * 0.36, -0.52]], 0.06, BLACK);
    p.circle(s * 0.2, -0.32, 0.085, BLACK, 12);
  }), s < 0 ? Math.PI : 0);
}

// ---------------------------------------------------------------------------------------------------------------- the ship, the ram

const MAST = 0.44;
/** Bow at +x, the deck at 0. The ball stands on the planks, before the sail. */
function ship(w: Pen) {
  hull(w, 1.65, 0.6, [[-0.66, -0.12, 0.62, 0.96, BLACK], [-0.12, -0.01, 0.96, 1, CLAY], [-0.01, 0.025, 1, 1.03, BLACK]], hex('c08a55'));
  w.use('enamel', BLACK, 1);
  // The stern bends over as the tail of a fish; the beak is before the bow.
  w.tube(times(10, (i): Vec3 => [-1.42 - 0.5 * Math.sin(i * 0.36), 0.62 - 0.6 * Math.cos(i * 0.36), -0.5 * Math.sin(i * 0.16)]), (t) => 0.14 - 0.07 * t, 7);
  w.use('enamel', BLACK, 1);
  w.tube([[1.5, 0.1, 0], [1.72, 0.5, 0], [1.66, 0.85, 0]], (t) => 0.12 - 0.05 * t, 7);
  w.use('brass', BRONZE, 1);
  w.at(1.6, -0.3, 0, () => w.cone(0, 0.2, 0, 0.13, 0.5), 0, 0, -Math.PI / 2);
  // The mast stands before the ball, which rolls in from the plank.
  w.use('wood', '5a3420', 1);
  w.rod([MAST, 0, -0.42], [MAST, 2.75, -0.42], 0.05, 7);
  w.rod([MAST - 1.05, 2.55, -0.4], [MAST + 1.05, 2.55, -0.4], 0.045, 6);
  w.use('satin', CREAM, 1);
  for (const s of [-1, 1]) w.rod([MAST + s * 0.98, 2.5, -0.42], [s * 1.5, 0.3, 0], 0.016, 4);
  // An eye to find the way.
  w.at(1.16, -0.16, 0.42, () => upright(w, (p) => {
    p.circle(0, 0, 0.21, CREAM, 18);
    p.circle(0.03, 0.01, 0.11, BLACK, 14);
  }), 0.62);
}
/** Its sail, stripes of wine and cream: from the yard down, swollen towards the player. */
function sail(w: Pen) {
  for (let i = 0; i < 8; i++) {
    w.use('sail', i % 2 ? CREAM : 'a92a3c', i);
    w.sheet((u, v) => {
      const across = (i + u) / 8 - 0.5;
      return [across * (1.95 - 0.12 * Math.sin(v * Math.PI)), -1.62 * v, 0.34 * Math.sin(v * 2.6) * (1 - 2.2 * across * across)];
    }, 1, 7);
  }
}
/** A ram of clay, its head towards +x, high enough for a ball to walk under it. */
function ram(w: Pen) {
  w.use('ceramic', CREAM, 2);
  w.at(0, 1.06, 0, () => w.scaled(1.45, 0.8, 0.95, () => w.lump(0, 0, 0, 0.5, 2, 16, 0.12)));
  w.use('ceramic', BLACK, 3);
  w.at(1, 1.36, 0, () => w.scaled(1.3, 0.95, 0.85, () => w.lump(0, 0, 0, 0.26, 5, 12, 0)), 0, 0, -0.45);
  for (const s of [-1, 1]) {
    w.use('brass', BRONZE, 2);
    w.at(0.84, 1.48, s * 0.2, () => w.tube(times(12, (i): Vec3 => [-Math.sin(i * 0.52) * (0.32 - 0.018 * i), Math.cos(i * 0.52) * (0.32 - 0.018 * i) - 0.1, s * 0.026 * i]), (t) => 0.1 - 0.07 * t, 7));
    w.use('ceramic', CREAM, 1);
    w.lump(1.14, 1.46, s * 0.17, 0.055, 1, 7, 0);
  }
}
/** One of its legs, from the hip down. */
const leg = (w: Pen) => {
  w.use('ceramic', BLACK, 1);
  w.lathe(0, -1.02, 0, [[0.075, 0], [0.07, 0.12], [0.055, 0.2], [0.09, 1.02]], 8);
};

// ---------------------------------------------------------------------------------------------------------------- what the ball meets

/** The cave of the Cyclops: a hill cut open, black inside, so that the ball is seen in it. */
function cave(w: Pen) {
  // A belt of stone around the wall, higher at the back: up its outer side, over its edge, down inside. Three beds of rock are seen in it.
  const line = curve([[-0.9, 0.5, 5.8], [-0.88, 0.8, 5], [-0.83, 1.5, 4.36], [-0.45, 1.95, 4], [0.05, 2, 3.68], [0.55, 1.95, 4], [0.93, 1.5, 4.36], [0.98, 0.8, 5], [1, 0.5, 5.8]], 0.22);
  const beds = ['8a6f58', 'c9a48c', '8a6f58', 'dcc7a2', '6b5444'].map(hex);
  const profile = [[0.16, 0], [0.17, 0.34], [0.17, 0.62], [0.12, 0.86], [0, 1], [-0.12, 0.8], [-0.14, 0]] as const;
  for (let k = 0; k < 6; k++) {
    w.use('stone', beds[Math.min(4, k)], k);
    w.sheet((u, v) => {
      const i = Math.min(line.length - 1, Math.round(u * (line.length - 1)));
      const [nx, nz] = sideAt(line, i);
      const [out, up] = [lerp(profile[k][0], profile[k + 1][0], v), lerp(profile[k][1], profile[k + 1][1], v)];
      const rough = 1 + 0.09 * Math.sin(i * 1.7 + k) + 0.05 * Math.sin(i * 3.1);
      return [line[i][0] - nx * out * rough, line[i][1] * up * rough, line[i][2] - nz * out * rough];
    }, line.length - 1, 1);
  }
  w.use('matte', BLACK, 1);
  w.slab([[-0.86, 5.75], [-0.82, 4.4], [0.05, 3.7], [0.92, 4.4], [0.96, 5.75]], 0.012, 0.02, 0);
}
/** Round, one side of it darker, with a crack. */
function boulder(w: Pen) {
  w.use('stone', 'cfc2a6', 4);
  w.at(0, 0, -0.17, () => w.lathe(0, 0, 0, [[0.74, 0], [0.8, 0.08], [0.8, 0.26], [0.72, 0.34], [0, 0.36]], 24), 0, Math.PI / 2);
  w.at(0, 0, 0.2, () => upright(w, (p) => SIDES.forEach((side, k) => p.fill(times(side.length / 2, (i) => [side[2 * i], side[2 * i + 1]] as const), k ? BLACK : hex('978a7c')))));
}
/** A rock that sings: two wings, a black foot. Its mouth opens apart. */
function siren(w: Pen) {
  w.use('enamel', BLACK, 2);
  w.lathe(0, 0, 0, [[0.6, 0], [0.62, 0.08], [0.52, 0.18], [0.4, 0.34], [0.36, 0.42]], 24);
  w.use('satin', CLAY, 1);
  w.lathe(0, 0.1, 0, [[0.61, 0], [0.62, 0.03], [0.58, 0.06]], 24);
  w.use('stone', COAT, 3);
  w.scaled(1.08, 1.1, 0.95, () => w.lump(0, 0.76, 0, 0.5, 6, 18, 0.05));
  // Two wings, three feathers each, held up as arms.
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    w.use('satin', [CREAM, WINE, CREAM][i], 2);
    w.at(s * 0.46, 0.92 - 0.02 * i, 0.06 - 0.05 * i, () => w.mesh(plate([[0, -0.07], [s * 0.3, -0.05], [s * 0.42, 0.06], [s * 0.28, 0.08], [0, 0.07]], 0.05, 0)), 0, -0.5, s * (0.1 + 0.5 * i));
  }
  // Its eyes are closed: it sings.
  w.at(0, 1.06, 0.45, () => upright(w, (p) => {
    for (const s of [-1, 1]) {
      p.path(times(7, (i) => [s * 0.2 - 0.11 * Math.cos((i * Math.PI) / 6), 0.02 - 0.1 * Math.sin((i * Math.PI) / 6)] as const), 0.055, BLACK);
    }
  }), 0, -0.8);
}
function mouth(w: Pen) {
  w.use('satin', WINE, 1);
  w.lathe(0, 0, 0, [[0.17, 0], [0.13, 0.05], [0.11, 0.02]], 16);
  w.use('matte', BLACK, 1);
  w.lathe(0, 0, 0, [[0.125, 0.015], [0, 0.02]], 16);
}
/** A ring turned to the player. */
const hoop = (count: number, radius: number, y: number) => times(count, (i): Vec3 => [Math.cos((i * TURN) / count) * radius, y + Math.sin((i * TURN) / count) * radius, 0]);
/** A double axe on its post, the ring of its handle up. */
function axe(w: Pen) {
  w.use('wood', '5a3420', 2);
  w.rod([0, -0.4, 0], [0, 1.1, 0], 0.055, 8);
  w.use('brass', BRONZE, 1);
  // One outline for both blades: twelve axes stand at the same time.
  w.mesh(plate([[-0.16, 0.8], [0.16, 0.8], [0.34, 0.62], [0.44, 0.92], [0.34, 1.22], [0.16, 1.04], [-0.16, 1.04], [-0.34, 1.22], [-0.44, 0.92], [-0.34, 0.62]], 0.06, w.cut ? 0 : 0.015));
  w.tube(hoop(w.cut > 1 ? 6 : 9, 0.09, 1.2), 0.025, 5, true);
}
/** The bag where the winds sleep: ox leather, a cord of silver. */
function bag(w: Pen) {
  w.use('satin', '5b2740', 3);
  w.lathe(0, 0, 0, [[0.34, 0], [0.56, 0.16], [0.6, 0.42], [0.46, 0.72], [0.2, 0.9], [0.15, 0.98], [0.24, 1.1], [0.27, 1.2], [0.12, 1.24], [0, 1.2]], 22);
  w.use('steel', 'd8dde2', 1);
  w.at(0, 0.96, 0, () => w.tube(hoop(12, 0.185, 0), 0.05, 5, true), 0, Math.PI / 2);
  w.use('satin', BLACK, 1);
  for (let i = 0; i < 5; i++) w.at(0, 0.44, 0, () => w.at(0, 0, 0.61, () => upright(w, (p) => snail(p, 0, 0, 0.15, 0.035, CREAM))), (i - 2) * 0.62);
}
/** Argos, the old dog. He lies with his head on his paws, towards +z. */
function dog(w: Pen) {
  w.use('ceramic', COAT, 2);
  w.scaled(0.8, 0.72, 1.3, () => w.lump(0, 0.42, -0.1, 0.4, 3, 14, 0.03));
  for (const s of [-1, 1]) w.tube([[s * 0.2, 0.18, 0.2], [s * 0.2, 0.08, 0.5], [s * 0.18, 0.07, 0.74]], 0.075, 7);
  w.use('satin', CLAY, 1);
  w.at(0, 0.44, 0.3, () => w.lathe(0, 0, 0, [[0.23, 0], [0.24, 0.06]], 14), 0, 0.9);
}
function head(w: Pen) {
  w.use('ceramic', COAT, 3);
  w.lump(0, 0, 0, 0.23, 2, 14, 0);
  w.scaled(0.8, 0.75, 1.4, () => w.lump(0, -0.06, 0.16, 0.14, 4, 10, 0));
  for (const s of [-1, 1]) {
    w.use('ceramic', '6b5444', 2);
    w.scaled(0.5, 1, 0.8, () => w.lump(s * 0.44, -0.02, -0.04, 0.18, 5, 9, 0));
  }
  eyes(w, 0.1, 0.1, 0.16, 0.05, CREAM, BLACK);
  w.lump(0, 0, 0.38, 0.045, 1, 7, 0);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const WARM: [number, number, number, number] = [1, 0.62, 0.24, 0];
/** Across the table, on both shoulders. */
const BOWLS = [-4.55, 3.75] as const;
const AIR: [number, number, number, number] = [1, 0.98, 0.9, 0];
/** Seconds that a slow device may need to draw its still picture again. */
const SETTLES = 2;
const nightOf = (now: number) => 1 - Math.min(1, Math.abs(now - 1) / 0.8);
/** How rough the sea is: the most in the strait. */
const roughOf = (now: number) => 1 + 0.8 * Math.max(0, 1 - Math.abs(now - 2));
/** The legs of the ram: where, and which ones go together. Wide enough for the ball to come in between them. */
const FEET = [[-0.36, -0.47, 0], [-0.36, 0.47, Math.PI], [0.36, -0.47, Math.PI], [0.36, 0.47, 0]] as const;
const BOTH = [-1, 1] as const;
/** Where the dolphins leap: across, along, and to which side. */
const LEAPS = [[-6.7, 9.6, 1], [6.5, 13, -1], [-5.6, 0.2, 1]] as const;
const [FLAME, EMBERS] = [[2.6, 1.15, 0.35], [1.5, 0.8, 0.4]];

export function odyssey(world: World): Scenery {
  const { byId } = world;
  const sirens = ['siren1', 'siren2', 'siren3'].map((id) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1] }));
  const ramp = curve(byId.plank.def.path!, 0.3);
  const fire = { at: [-0.5, 0.9, 4.9] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 1.7 };
  const near = { at: [-0.4, 2.6, 13] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 4.4 };
  const at: [number, number, number, number] = [0, 0, 0, 0];
  const gaze: [number, number] = [0, 0];

  const show = models({
    roll, rim, island, flock, cliffs, home, neck, gale, ship, sail, leg, boulder, siren, mouth, axe, bag, dog, head,
    ram: (w) => w.at(0, 0.18, 0, () => ram(w)),
    dolphin: (w) => cutOut(w, 'dolphin'),
    oar: (w) => {
      w.use('wood', 'c08a55', 1);
      w.rod([0, 0, 0], [0, -0.75, 0.62], 0.025, 4);
      w.box(0, -0.8, 0.66, 0.1, 0.2, 0.05, 0);
    },
    iris: (w) => upright(w, pupil, 0.012),
    gust: (w) => {
      w.use('matte', 'ffffff', 1, 0.4);
      w.slab([[-0.6, 0], [0.4, -0.03], [0.6, 0], [0.4, 0.03]], 0, 0.02, 0);
    },
    foam: (w) => {
      const p = new Painter(w.cut);
      p.circle(0, 0, 0.46, BLUES[0], 20);
      for (let i = 0; i < 3; i++) p.path(times(9, (k) => [Math.cos(i * 2.09 + k * 0.42) * (0.06 + 0.05 * k), Math.sin(i * 2.09 + k * 0.42) * (0.06 + 0.05 * k)] as const), 0.06, CREAM);
      p.draw(w, 'satin', 0.002);
    },
    tail: (w) => {
      w.use('ceramic', COAT, 1);
      w.tube([[0, 0, 0], [0.05, 0.12, -0.14], [0, 0.32, -0.2]], (t) => 0.06 - 0.035 * t, 6);
    },
    face: (w) => w.scaled(CUP.r * 1.03, CUP.r * 1.03, 1, () => upright(w, FACES[shown], 0.008, 0.12)),
    cloth: (w) => {
      const p = new Painter(w.cut);
      for (let i = 0; i < rows; i++) weft(p, i);
      p.draw(w, 'satin', 0.0006);
    },
  });
  let [shown, rows, turned] = [0, 0, -SETTLES];
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));
  const settings = [show.island, show.flock, show.cliffs, show.home];
  const cloth: typeof show.cloth = (r) => show.cloth(r, rows);

  /** Its middle leans back, and turns over as a coin: its edge never comes out of the rim. */
  const onCup = (r: Renderer3D, turn: number, show: () => void) => {
    const { clear, width, height } = r.free;
    const [x, y, z, size] = PLACES[+(clear === true && width > height)];
    r.push();
    r.translate(x, y, z);
    r.rotateX(CUP.lean);
    r.scale(size);
    r.translate(0, 0, -CUP.r * Math.abs(Math.sin(turn)));
    r.rotateY(turn);
    show();
    r.pop();
  };
  /** What a step changes behind the ship: the face of the cup, then the scenery. It rests in the still picture, and leaves it while it changes. */
  const cup = (r: Renderer3D, view: TableView) => {
    const now = hour(view);
    const time = r.keeps ? 0 : view.time;
    const setting = Math.min(3, Math.round(now));
    const low = -3.4 * (1 - stands(now, setting));
    onCup(r, flip(now), () => {
      if (shown === 2) r.rotateZ(-view.time * 0.5);
      show.face(r, shown);
    });
    if (setting === 0) stand(r, show.island, 5.2, 0.85 + low + 0.08 * Math.sin(time * 1.1), -2.3, -0.3, -0.25);
    else stand(r, settings[setting], 0, 0.8 + low, setting === 1 ? -3 : -2.6, 0, -0.35);
  };
  return {
    mood: MOODS[0], lamps: [fire, near], trail: hex('ffe0a0'), colors,
    moodAt: (view) => (view.dark ? EVENINGS : MOODS)[Math.round(STEPS * hour(view))],
    open: ['shore'],
    parts: ['bag', 'dog', ...Object.keys(world.table.parts).slice(2)],
    floor: vase,
    shoulders(w) {
      // On the right the great bow, on the left its quiver.
      w.use('brass', BRONZE, 1);
      w.tube(times(13, (i): Vec3 => [3.98 - 0.42 * Math.sin((i * Math.PI) / 12) ** 0.7, 0.52, 13.6 + i * 0.25]), (t) => 0.035 + 0.045 * Math.sin(t * Math.PI), 7);
      w.use('satin', CREAM, 1);
      w.rod([4.05, 0.52, 13.62], [4.05, 0.52, 16.58], 0.016, 4);
      w.use('satin', WINE, 1);
      w.rod([-4.6, 0.62, 14.9], [-4.6, 0.62, 16.4], 0.19, 9);
      w.use('brass', BRONZE, 1);
      for (const z of [14.92, 15.6, 16.3]) w.rod([-4.6, 0.62, z], [-4.6, 0.62, z + 0.08], 0.21, 9);
      for (const x of BOWLS) w.lathe(x, 0.44, 17.4, [[0.16, 0], [0.06, 0.08], [0.07, 0.18], [0.27, 0.32], [0.24, 0.32], [0, 0.24]], 14);
      w.use('wood', '5a3420', 1);
      for (const x of [-4.7, -4.6, -4.5]) w.rod([x, 0.66, 14.9], [x, 0.66, 14.1], 0.018, 4);
    },
    still(w, room = true) {
      if (!room) {
        // Display shelf at the ship's resting berth.
        const [[x, y, z]] = CROSSING.points;
        w.use('wood', colors.wood);
        w.box(x, (y - 1.02) / 2, z + 0.35, 2.6, y + 0.16, 1.55, 0.06);
      }
      // The key around the frame.
      const strip = (at2: (s: number, t: number) => readonly [number, number], count: number) => {
        const p = new Painter(w.cut);
        for (let i = 0; i < 24; i++) p.fill([at2(i / 24, -0.35), at2((i + 1) / 24, -0.35), at2((i + 1) / 24, 1.35), at2(i / 24, 1.35)], BLACK);
        p.rise(1);
        key(p, count, at2, 0.06, CLAY);
        w.at(0, 0.858, 0, () => p.draw(w, 'satin', 0.002));
      };
      const count = [26, 18, 12][w.cut];
      for (const s of [-1, 1]) strip((a, t) => [s * (5.18 + 0.26 * t), 21 - 16 * a], count);
      strip((a, t) => [Math.cos(Math.PI * (1 - a)) * (5.18 + 0.26 * t), 5 - Math.sin(Math.PI * (1 - a)) * (5.18 + 0.26 * t)], count);
      plainWalls(w, world, { colors });
      cave(w);
      // The plates that the ball hits: what is behind them answers.
      w.use('enamel', BRONZE, 1);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      plankRamp(w, ramp, 1.05, hex('b9824e'), CREAM, 1, 1.75);
      wireRail(w, byId.shore.def.path!, BRONZE, [0.393, 0.57, 0.75], { x: LANE, height: 0.55 }, undefined, 2);
    },
    // Islands, on both sides of a wide screen: columns and olive trees.
    around(w) {
      for (const [x, z, turn] of [[-10.6, 6, 0.3], [11.2, 5, -0.3], [-14.5, 13, 0.8], [14.8, 13.4, -0.6]]) w.at(x, -0.35, z, () => {
        w.use('earth', 'b9763f', x);
        w.scaled(2.3, 0.5, 1.7, () => w.lump(0, 0, 0, 1, 3, 18, 0.08));
        for (let i = 0; i < 3; i++) column(w, -1 + i * 0.62, -0.5, 1.3 + 0.5 * i);
        w.at(1.1, 0.35, -0.2, () => olive(w, 3, 1.5));
      }, turn);
    },
    far: {
      state(view) {
        const now = hour(view);
        if (now % 1) turned = view.time;
        shown = faceOf(now);
        return Math.round(STEPS * now) + (now % 1 ? 0.5 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        const time = r.keeps ? 0 : view.time;
        if (r.level === 'plain') stand(r, skies[view.dark && Math.round(now) !== 1 ? 3 : Math.round(now)], 0, -5, 0);
        stars(r, nightOf(now), time);
        // The fires of the evening, in their bowls.
        WARM[3] = 0.7;
        if (view.dark) for (const x of BOWLS) for (let i = 0; i < 3; i++) r.halo(x + 0.03 * Math.sin(time * 7 + i + x), 0.84 + 0.15 * i, 17.4, 0.9 - 0.25 * i, WARM);
        // Bands of blue that roll: each goes round by itself, a little after the one before it. In a picture that is kept, they rest.
        const gap = GAP[cutOf(r.level)];
        const rough = roughOf(now);
        for (let z = -0.5 - gap * Math.ceil(2.4 / gap), i = 0; z < 24; z += gap, i++) {
          const a = time * 0.9 + i * 1.9;
          // Under the floor where it crosses the table.
          const base = z < -1 ? 0.5 : z < 0 ? 0.2 : -0.47 * gap - 0.1;
          stand(r, show.roll, 0.34 * gap * Math.sin(a) + (i % 2) * gap * 0.7, base + (z < 0 ? 0.09 * rough : 0.05) * Math.cos(a), z, 0, 0, 0, 1, i % 2 ? 0.1 : 0);
        }
        onCup(r, 0, () => show.rim(r));
        if (!(now % 1) && shown !== 2) cup(r, view);
      },
    },
    draw(r, view) {
      const { time, told } = view;
      const now = hour(view);
      const blows = wind(view);
      const night = nightOf(now);
      const rough = roughOf(now);
      const setting = Math.min(3, Math.round(now));
      const up = stands(now, setting);
      if (now % 1 || shown === 2 || (r.keeps && time - turned < SETTLES)) cup(r, view);
      if (shown === 1) {
        looks(view, gaze);
        onCup(r, flip(now), () => stand(r, show.iris, gaze[0] * CUP.r, -gaze[1] * CUP.r, 0.06, 0, 0, 0, CUP.r * 1.03, 0.12));
      }
      if (!view.arcade) {
        // On a sea that stays still, foam goes by.
        if (r.keeps) for (let i = 0; i < 12; i++) {
          const u = (time * 0.08 + i * 0.29) % 1;
          stand(r, show.gust, (i % 2 ? 7.4 : -8.2) + 3 * Math.sin(i * 2.6) + u * 1.6, -0.35, 1.5 + ((i * 7) % 12) * 1.5, 0, 0, 0, 1.3 * arch(u));
        }
        if (setting === 2) for (let i = 0; i < 6; i++) {
          const sway = Math.sin(time * 1.3 + i * 1.1);
          stand(r, show.neck, -6.35 - 0.5 * (i % 2), -0.5 + 3.2 * (up - 1) + 0.1 * sway, 2 + 1.5 * i, 0.7 + 0.25 * sway, 0.15, -0.16 + 0.1 * sway, 1.25);
        }
        if (now > 0.3 && now < 1.8) for (const s of BOTH) {
          const mine = Math.max(0, blows * -s);
          stand(r, show.gale, s * 6.2, 1.5 - 3.6 * (1 - smooth(1.3 - 1.8 * Math.abs(now - 1))) + 0.12 * Math.sin(time * 1.4 + s), 0.7, s > 0 ? Math.PI : 0, s * 0.3, 0, 0.72 + 0.16 * mine, 0.15 * mine);
        }
        for (let i = 0; i < LEAPS.length; i++) {
          const t = (time * 0.32 + i * 0.37) % 1;
          if (t > 0.6 || now > (i > 1 ? 0.3 : 1.6) && now < 2.6) continue; // not before the cheeks of a wind, nor among the rocks
          const k = t / 0.6;
          const leap = LEAPS[i];
          stand(r, show.dolphin, leap[0] + leap[2] * (k - 0.5), -0.7 + 1.9 * arch(k), leap[1], leap[2] < 0 ? Math.PI : 0, -0.35 * leap[2], 0.9 - 1.8 * k, 0.62);
        }
      }

      // The ship, its sail swollen by the wind, its oars.
      along(CROSSING, sailed(view), at);
      const sails = view.riding('ship') ? 1 : 0;
      r.push();
      r.translate(at[0], at[1], at[2]);
      r.rotateY(at[3] * 0.6);
      r.rotateZ(2.5 * RAD * rough * Math.sin(time * 1.5));
      show.ship(r);
      r.push();
      r.translate(MAST, 2.55, -0.36);
      r.scale(1, 1, 0.5 + 0.25 * Math.sin(time * 1.1) + 0.45 * sails);
      show.sail(r);
      r.pop();
      for (let i = 0; i < 6; i++) stand(r, show.oar, -0.95 + i * 0.34, -0.05, 0.5, 0, 0.25 * Math.cos(time * 3), 0.42 * Math.sin(time * 3) * (0.35 + 0.65 * sails));
      r.pop();

      // The cave: its rock rolls up the hill, a fire is lit, the ram comes out with its ball.
      const open = rolled(view);
      const shaken = view.on('rock') ? tremble(view.age('rock')) : 0;
      stand(r, show.boulder, 0.05 + 0.5 * arch(open), 0.8 + 1.65 * smooth(open * 1.3), 5.6 - 2.2 * open, 0, -0.3 - 0.35 * open, -2.4 * open + 3 * shaken, 1 - 0.22 * open);
      const flame = open * (0.85 + 0.15 * Math.sin(time * 9) * Math.sin(time * 5.3));
      WARM[3] = 0.75 * flame;
      if (open > 0) for (let i = 0; i < 3; i++) r.halo(-0.62 + 0.04 * Math.sin(time * 7 + i), 0.25 + 0.16 * i, 4.62, 0.95 - 0.24 * i, WARM);
      const went = walked(view);
      along(WALK, went, at);
      const steps = view.riding('ram') || (went > 0.05 && went < WALK.long) ? went * 5 : 0;
      // It leaps over a ball that rolls in, and stands over it once it lies in the hole.
      let hop = smooth(left(view.age('cave'), 0.3));
      for (const { x, z, rail, hole } of view.balls) if (!rail && !hole) hop = Math.max(hop, smooth(2.6 - 1.6 * Math.hypot(x - 0.05, z - 4.9)));
      r.push();
      r.translate(at[0], at[1] - 0.1 + 0.05 * Math.abs(Math.sin(steps)) + 0.75 * hop, at[2]);
      r.rotateY(at[3]);
      show.ram(r);
      for (const foot of FEET) stand(r, show.leg, foot[0], 1.04, foot[1], 0, 0, 0.45 * Math.sin(steps + foot[2]));
      r.pop();

      for (const { id, x, z } of sirens) {
        const age = view.age(id);
        const size = squash(age);
        const song = sings(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - size / 2, size, 1.5 - size / 2);
        r.rotateY(-0.08 * x);
        r.glow(0.3 * left(age, 0.3));
        show.siren(r);
        stand(r, show.mouth, 0, 0.72, 0.52, 0, 1.15, 0, 0.8 + 0.7 * song + 0.05 * Math.sin(time * 2 + x));
        r.pop();
        AIR[3] = 0.6 * left(age, 0.7);
        if (age < 0.7) for (let i = 0; i < 2; i++) r.halo(x + 0.25 * Math.sin(age * 9 + i * 3), 1.3 + age * (1.6 + i * 0.7), z + 0.4, 0.5, AIR);
      }

      // Twelve axes come up at the end, and ring one after the other.
      const rung = view.age('axes');
      for (let i = 0; i < 12; i++) {
        const pair = i >> 1;
        const tall = smooth(stands(now, 3) * 1.6 - pair * 0.12);
        const ring = rung - pair * 0.04;
        if (tall > 0) stand(r, show.axe, AXES[i][0], -1.35 * (1 - tall), AXES[i][1], 0.39, 0, ring > 0 ? 0.1 * left(ring, 0.7) * Math.sin(ring * 40) : 0, 1.12, 0.25 * left(Math.max(0, ring), 0.5));
      }

      // The bag swells at each hit, then the winds are out and it lies flat.
      const slept = now < 1 ? 1 - smooth(now * 2) : 0;
      const hits = view.age('bag');
      const full = 1 + 0.1 * Math.sin(time * 1.6) * slept + 0.2 * left(hits, 0.5);
      r.push();
      r.translate(BAG[0], 0, BAG[1]);
      r.rotateZ(-0.12 * tilt(hits) * 8);
      r.scale(0.9 * full, (0.55 + 0.4 * slept) * (1 + 0.15 * left(hits, 0.4)), 0.9 * full);
      show.bag(r);
      r.pop();
      // The four winds fly out of it, then one after the other they push the ball: strokes over the floor.
      const freed = now > 0 && now < 1 ? now : 0;
      const force = Math.abs(blows);
      for (let i = 0; i < 24; i++) {
        if (freed > 0) {
          const a = i * 0.52 + 6 * freed;
          const far = 1 + (5 + (i % 6) * 1.1) * freed;
          stand(r, show.gust, -2.4 + Math.cos(a) * far, 0.6 + 2 * freed, 9.5 - 3 * freed + Math.sin(a) * far * 0.6, -a - Math.PI / 2, 0, 0, arch(freed));
        } else if (force > 0.02) {
          const way = Math.sign(blows);
          const u = (((i * 0.618 + way * time * 0.6) % 1) + 1) % 1;
          stand(r, show.gust, -4.6 + 8.4 * u, 0.1, 5.4 + ((i * 7) % 24) * 0.42, 0, 0, 0, force * Math.min(1, 6 * u, 6 - 6 * u));
        }
      }

      // The dog lifts his head when the ball comes. When his master is there he stands up, and his tail says it.
      const glad = told >= 0 ? smooth((told - 0.3) / 0.6) : 0;
      const met = view.age('dog');
      r.push();
      r.translate(DOG[0], 0.2 * glad, DOG[1]);
      r.rotateY(-0.12);
      r.rotateX(-0.25 * glad);
      r.scale(0.95);
      show.dog(r);
      stand(r, show.head, 0, 0.42 + 0.16 * Math.max(glad, left(met, 0.8)), 0.56, 0.12 * Math.sin(time * 0.7), 0.25 - 0.4 * Math.max(glad, left(met, 0.8)));
      stand(r, show.tail, 0, 0.4, -0.58, 0, 0, glad * 0.7 * Math.sin(time * 14));
      r.pop();

      rows = woven(now);
      if (rows > 0) stand(r, cloth, 0, 0.03, 0);
      const caught = view.age('strait');
      stand(r, show.foam, -4.5, 0.03, 6.4, time * (setting === 2 ? 5 : 1.2), 0, 0, 0.9 + 0.35 * left(caught, 0.8));

      for (let i = 0; i < 3; i++) {
        fire.color[i] = FLAME[i] * flame;
        near.color[i] = EMBERS[i] * (view.dark ? (cutOf(r.level) ? 0 : 1.3) : night);
      }
    },
    icon(w, step) {
      w.use('enamel', CREAM, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) curls(p, -0.3, 1, 0.24, 0.6, 0.5, BLUES[0]);
      else if (step === 1) paint(p, 'ram', (x, z) => [x * 0.25, z * 0.25 + 0.18]);
      else if (step === 2) {
        paint(p, 'ship', (x, z) => [x * 0.16, z * 0.16 + 0.18]);
        p.fill([[-0.18, 0.08], [0.18, 0.08], [0.18, -0.24], [-0.18, -0.24]], WINE);
      } else {
        p.line(0, 0.32, 0, -0.3, 0.06, BLACK);
        for (const s of [-1, 1]) p.fill([[0, -0.05], [s * 0.26, 0.08], [s * 0.3, -0.1], [s * 0.26, -0.28], [0, -0.15]], WINE);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const riding = (view.riding('ship') ? 2 : view.age('ship') < 2.6 ? 1 : 0) + 3 * (view.riding('ram') ? 2 : view.age('ram') < 1.8 ? 1 : 0);
      return riding + 9 * (+view.on('rock') + 2 * view.step + (view.since < 2.4 ? 20 : 0) + (view.told > 0.9 ? 40 : 0));
    },
  };
}
