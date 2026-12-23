/**
 * Around the World in Eighty Days: a travelling trunk lies open on a quay, and behind it a small planet turns by a quarter at each step, with its light:
 * dawn in London, noon in India, evening on the ocean, snow, then the lamps of London again. From section 10.3 of docs/PINBALL.md. The book of
 * 1873 is told by its things and its places alone: nobody is drawn, and there is no balloon in it.
 */
import type { Color } from '../../../gl/types';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { model, models, plainWalls } from '../cabinet';
import { along, arcOf, blend, dice, dim, hex, hourOf, hull, lantern, lerp, moodsOf, Painter, palm, pane, type Pen, plankRamp, RAD, sideAt, skyOf, stand, stars, times, TURN, water, waves, wireRail } from '../kit';
import { arch, left, smooth, squash, tilt } from '../motion';
import { curve, LANE, type World } from '../physics';
import type { Place } from '../tables/types';
import { car, CROSSING, day, east, SKIES, stamped, steamer, tips, TRACK, train, way } from './eighty-days.journey';
import { BRASS, date, DAYS, GLOW, INK, INKS, IVORY, lining, MAP, onRoute, print, printAt, RED, RIM, seal, SNOW } from './eighty-days.paint';
import { archOf, bulb, clockFace, cloud, crust, fir, groundOf, houses, lighthouse, peak, roof, smoke, snow, tree } from './eighty-days.props';
import type { Scenery, TableView } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 30;
const MOODS = moodsOf([
  // Dawn, from the east, at the right.
  hourOf(SKIES[0], [0.66, 0.56, -0.5], [2.6, 1.86, 1.3], [0.42, 0.45, 0.6], [0.36, 0.12], [0.75, 0.42, 0.16], 0.96, 0.16),
  hourOf(SKIES[1], [0.12, 0.95, -0.3], [2.1, 1.84, 1.4], [0.34, 0.42, 0.5], [0, 0.3], [0.4, 0.36, 0.2], 0.95, 0.12),
  hourOf(SKIES[2], [-0.72, 0.5, -0.42], [2.7, 1.45, 0.72], [0.4, 0.34, 0.56], [-0.34, 0.1], [0.9, 0.4, 0.08], 0.98, 0.22),
  hourOf(SKIES[3], [-0.3, 0.8, -0.5], [1.5, 1.68, 1.95], [0.42, 0.49, 0.63], [-0.1, 0.2], [0.12, 0.12, 0.12], 1, 0.12),
  hourOf(SKIES[4], [0.34, 0.74, -0.52], [0.66, 0.82, 1.35], [0.22, 0.24, 0.42], [0.26, 0.3], [0.14, 0.18, 0.28], 1.08, 0.3),
], STEPS);

const LEATHER = hex('7a4a2c');
const STRAP = hex('4a2414');
const IRON = hex('2f4a45');
const NAVY = hex('1f3b5c');
const PLANK = hex('7c6e68');
const DEEP = '1b6f7e';
/** Rows of waves: height, depth. */
const WAVES = [[0.78, -0.98], [0.91, -2.05], [1.04, -2.7]] as const;
const RIVER = hex('5592a0');
const colors = {
  body: 'satin', wood: LEATHER, brass: BRASS, shoulder: hex('5b2c1a'), wall: hex('5b2c1a'), sling: NAVY, rope: IVORY,
  flipper: hex('1f5f6b'), band: hex('f6ecd9'), apron: hex('5b2c1a'), quiet: hex('b98f7c'),
} as const;

// ---------------------------------------------------------------------------------------------------------------- the planet

/** A wheel of land behind the quay. */
const PLANET = { y: -4.2, z: -5, r: 6, half: 2.8 } as const;
/** Stands something on the planet, `a` degrees after London. */
const place = (w: Pen, a: number, z: number, draw: () => void, size = 1) =>
  w.at(0, 0, 0, () => w.at(0, groundOf(PLANET.r, PLANET.half, z * 0.9) - 0.03, z * 0.9, () => w.scaled(size * 0.86, size * 0.86, size * 0.86, draw)), 0, 0, -a * RAD);

const LANDSCAPES = ['6d9a55', 'd8a23a', '1f7f8c', 'f4f8fc', '6d9a55'].map(hex);
function ground(w: Pen) {
  const chance = dice(9);
  crust(w, PLANET.r, PLANET.half, (share, z) => {
    const q = share * 4;
    const [from, near] = [Math.floor(q), Math.round(q)];
    // The end of a country, not quite straight; the river of London, then that of India.
    const t = smooth((q - from - 0.45 + 0.05 * Math.sin(z * 2)) / 0.1);
    const river = near < 2 || near > 3 ? Math.abs(q - near) < 0.42 && Math.abs(z - 1.55 - 0.25 * Math.sin(q * 9)) < 0.45 : false;
    w.use(near === 2 ? 'satin' : 'earth', dim(river ? RIVER : blend(LANDSCAPES[from], LANDSCAPES[from + 1], t), chance(0.93, 1.05)), 1);
  });
}
/** The windows of the houses, the hall and the tower: they shine at night, and all of them once the story is told. */
function lights(w: Pen) {
  w.use('matte', GLOW);
  for (const [a, z, count, seed, size] of TERRACES) place(w, a, z, () => houses(w, count, seed, true), size);
  place(w, ...TOWER, () => {
    for (const turn of [0, 1, -1]) w.at(0, 2.27, 0, () => w.at(0, 0, 0.345, () => w.lathe(0, 0, 0, [[0.235, 0], [0.235, 0.02], [0, 0.02]], 20), 0, Math.PI / 2), (turn * Math.PI) / 2);
    for (let i = 0; i < 6; i++) pane(w, -2.3 + i * 0.32, 0.42, 0.36, 0.13, 0.35);
  });
  place(w, ...CLUB, () => times(5, (i) => pane(w, -0.6 + i * 0.3, 0.39, 0.28, 0.13, 0.35)));
  place(w, ...CABIN, () => pane(w, 0.12, 0.25, 0.31, 0.16, 0.16));
  place(w, ...LIGHTHOUSE, () => lighthouse(w, true));
}
const TERRACES = [[-27, 0.4, 5, 3, 1.15], [-13, 2.54, 4, 5, 0.9], [24, 0.9, 5, 8, 1.1], [31, -1, 4, 13, 1.2], [-31, -1.4, 4, 21, 1.2]] as const;
const TOWER = [6.5, -0.3] as const;
const CLUB = [15, 2.5] as const;
const CABIN = [259, 1.4] as const;
const LIGHTHOUSE = [203, 1.2] as const;

function london(w: Pen) {
  const [stone, slate, gold] = [hex('d9bd86'), hex('4a4f5c'), hex('d8a23a')];
  // The clock tower, and the long hall beside it.
  place(w, ...TOWER, () => {
    w.use('stone', stone);
    w.box(0, 1, 0, 0.6, 2, 0.6, 0);
    w.box(0, 2.27, 0, 0.7, 0.6, 0.7, 0.02);
    w.use('stone', dim(stone, 0.7));
    for (const s of [-0.18, 0.18]) w.box(s, 1, 0.305, 0.1, 1.9, 0.03, 0);
    w.use('satin', slate);
    w.at(0, 2.6, 0, () => w.lathe(0, 0, 0, [[0.53, 0], [0.3, 0.31], [0.3, 0.5], [0.34, 0.5], [0, 1.15]], 4), Math.PI / 4);
    w.use('brass', gold);
    for (const s of [-1, 1]) w.cone(s * 0.3, 2.7, 0.31, 0.06, 0.28);
    w.use('stone', stone);
    w.box(-1.5, 0.36, 0, 2.3, 0.7, 0.66, 0);
    w.use('satin', slate);
    w.at(-1.5, 0, 0, () => roof(w, 1.13, 0.34, 0.36, 0.7));
    w.use('stone', dim(stone, 1.1));
    if (w.cut < 2) for (let i = 0; i < 8; i++) w.lathe(-2.62 + i * 0.32, 0, 0.34, [[0.05, 0], [0.05, 0.8], [0, 1.02]], 4);
  });
  // The great dome.
  place(w, -14, -0.6, () => {
    w.use('stone', 'f6ecd9');
    w.box(0, 0.35, 0, 1.6, 0.7, 1, 0.02);
    w.lathe(0, 0.7, 0, [[0.5, 0], [0.5, 0.12], [0.42, 0.14], [0.42, 0.6], [0.5, 0.62], [0.5, 0.67]], 16);
    w.use('satin', '77879a');
    w.lathe(0, 1.4, 0, [[0.47, 0], [0.42, 0.25], [0.27, 0.46], [0.1, 0.55], [0.1, 0.72], [0, 0.84]], 16);
  });
  // The club where the wager was made.
  place(w, ...CLUB, () => {
    w.use('stone', 'f6ecd9');
    w.box(0, 0.35, 0, 1.7, 0.7, 0.5, 0);
    w.box(0, 0.75, 0.05, 1.8, 0.09, 0.7, 0);
    for (let i = 0; i < 6; i++) w.cylinder(-0.76 + i * 0.3, 0.35, 0.34, 0.045, 0.7);
  });
  for (const [a, z, count, seed, size] of TERRACES) place(w, a, z, () => houses(w, count, seed), size);
  for (const [a, z, size] of [[-20, 1.2, 1], [-7, 0.7, 0.9], [11, 1.2, 0.8], [19, 2.6, 0.7], [-36, 1.4, 1.2], [37, 1.6, 1.1], [0.5, 2.7, 0.7]].slice(0, 7 - w.cut)) place(w, a, z, () => tree(w, a, '4f8a34'), size);
}
function india(w: Pen) {
  const [marble, rose] = [hex('f6ecd9'), hex('cf6f52')];
  // A palace of marble, with its towers and its gate.
  place(w, 90, -0.5, () => {
    w.use('stone', dim(marble, 0.9));
    w.box(0, 0.14, 0, 3.9, 0.28, 1.7, 0.02);
    w.use('stone', marble);
    w.box(0, 0.8, 0, 1.9, 1.1, 1.1, 0.02);
    w.lathe(0, 1.34, 0, [[0.5, 0], [0.5, 0.25]], 18);
    bulb(w, 0, 1.58, 0, 0.58, 20);
    for (const s of [-1, 1]) {
      w.lathe(s * 0.72, 1.34, 0.32, [[0.19, 0], [0.19, 0.3], [0.24, 0.32]], 10);
      bulb(w, s * 0.72, 1.64, 0.32, 0.23, 10);
      w.lathe(s * 1.7, 0.28, 0.55, [[0.16, 0], [0.11, 1.7], [0.18, 1.74], [0.18, 1.8]], 10);
      bulb(w, s * 1.69, 2.1, 0.54, 0.15, 10);
    }
    w.use('satin', '3a6a72');
    for (const [x, tall] of [[0, 0.86], [-0.62, 0.62], [0.62, 0.62]]) w.at(x, 0.28, 0.555, () => w.mesh(archOf(tall * 0.27, tall)));
  });
  // A temple of red stone, in steps.
  place(w, 114, 0.2, () => {
    w.use('stone', rose);
    w.box(-0.25, 0.15, 0, 1.4, 0.3, 1.3, 0.02);
    for (let i = 0; i < 7; i++) {
      w.use('stone', dim(rose, i % 2 ? 0.8 : 1.05), i);
      const k = 1 - (i / 7) ** 1.7 * 0.8;
      w.box(-0.25, 0.42 + i * 0.27, 0, 0.98 * k, 0.26, 0.98 * k, 0.03);
    }
    w.use('brass', BRASS);
    w.lathe(-0.25, 2.3, 0, [[0.14, 0], [0.16, 0.08], [0.05, 0.16], [0, 0.4]], 8);
  });
  // The palms on the plain, those behind the palace taller.
  const chance = dice(5);
  for (let i = 0; i < [11, 7, 3][w.cut]; i++) place(w, 60 + 6.5 * i, i % 2 ? 1.3 : -1.2, () => palm(w, chance, 0, 0, 0, i % 2 ? 1.5 : 2.4, chance(-0.12, 0.12), i, 1, 5));
}
function ocean(w: Pen) {
  w.use('satin', SNOW);
  const chance = dice(31);
  for (let i = 0; i < [44, 20, 12][w.cut]; i++) place(w, 137 + chance(0, 86), chance(-2.4, 2.9), () => w.tube([[-0.24, 0.03, 0], [0, 0.07, 0.03], [0.24, 0.03, 0]], (t) => 0.012 + 0.03 * Math.sin(Math.PI * t), 3), chance(0.8, 1.5));
  // A high mountain of snow over an island, and a red gate that stands in the water before it.
  place(w, 176, -1.1, () => {
    w.use('earth', '5f7f86');
    w.lathe(0, 0, 0, [[2.3, 0], [1.5, 0.55], [0.86, 1.35]], 18);
    w.use('satin', SNOW);
    w.lathe(0, 0, 0, [[0.95, 1.2], [0.4, 2.1], [0.26, 2.2], [0, 2.17]], 18);
    for (let i = 0; i < 9; i += w.cut ? 2 : 1) w.at(Math.sin(i * 0.5 - 2) * 2.1, 0.1, Math.cos(i * 0.5 - 2) * 1.6 + 0.4, () => tree(w, i, i % 2 ? '2f6a5c' : '4f8a34'));
  });
  place(w, 171, 1.75, () => {
    w.use('enamel', 'c8452f');
    for (const s of [-1, 1]) w.rod([s * 0.46, 0, 0], [s * 0.4, 0.95, 0], 0.055, 6);
    w.rod([-0.56, 0.72, 0], [0.56, 0.72, 0], 0.045, 6);
    w.tube([[-0.74, 1.07, 0], [-0.4, 1, 0], [0.4, 1, 0], [0.74, 1.07, 0]], 0.06, 6);
  });
  place(w, ...LIGHTHOUSE, () => lighthouse(w));
  for (const [a, z] of [[152, 1.6], [188, 2.4], [146, -0.6], [214, 0.2]]) place(w, a, z, () => {
    w.use('wood', '7a4a2c', a);
    w.scaled(1, 0.42, 0.42, () => w.lump(0, 0.18, 0, 0.52, 1, 10, 0));
    w.use('sail', a % 4 ? 'f3e6c8' : 'd98a4a', 2);
    w.sheet((u, v) => [-0.2 + u * 0.8 * (1 - v * 0.75), 0.3 + v * 0.85, 0.1 * Math.sin(u * 3)], 3, 3);
  });
}
function winter(w: Pen) {
  for (const [a, z, size, seed] of [[250, -1.7, 1.75, 4], [238, -1.4, 1.35, 7], [287, -1.6, 1.6, 9], [300, -0.8, 1.1, 5], [272, -2.1, 1.3, 2]]) place(w, a, z, () => peak(w, seed, SNOW), size);
  for (let i = 0; i < [14, 9, 4][w.cut]; i++) place(w, 230 + ((i * 31) % 75), 2.6 * ((i * 0.618) % 1), () => fir(w, i, SNOW));
  place(w, ...CABIN, () => {
    w.use('wood', '8a5a34');
    w.box(0, 0.27, 0, 0.9, 0.52, 0.58, 0);
    w.use('satin', SNOW);
    roof(w, 0.54, 0.38, 0.42, 0.5);
  });
}
function planet(w: Pen) {
  ground(w);
  london(w);
  india(w);
  ocean(w);
  winter(w);
}

// ---------------------------------------------------------------------------------------------------------------- the quay

/** A trunk or a case: straps, corners, labels. */
function luggage(w: Pen, wide: number, tall: number, deep: number, color: Color, seed: number) {
  w.use('satin', color, seed);
  w.box(0, tall / 2, 0, wide, tall, deep, 0.07);
  w.use('satin', STRAP, seed);
  for (const s of [-0.28, 0.28]) w.box(s * wide, tall / 2, 0, 0.13, tall + 0.03, deep + 0.03, 0);
  w.box(0, tall * 0.72, 0, wide + 0.02, 0.04, deep + 0.02, 0);
  // The cases of the trolley move: they are small, and simple.
  if (w.cut > 1 || wide < 1) return;
  w.use('brass', BRASS, seed);
  const k = Math.min(0.16, tall * 0.2);
  for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) w.box(x * (wide / 2 - k * 0.38), y * (tall - k * 0.76) + k * 0.38, z * (deep / 2 - k * 0.38), k, k, k, 0);
  const chance = dice(seed);
  for (let i = 0; i < 3; i++) w.at(lerp(-0.36, 0.36, (i + chance(0.2, 0.8)) / 3) * wide, tall, chance(-0.22, 0.22) * deep, () => label(w, i + seed), chance(-0.5, 0.5));
}
/** The label of a hotel or of a line: a round or a square of paper, and what was printed on it. */
function label(w: Pen, i: number) {
  w.use('satin', ['e9d9b0', 'd8a23a', IVORY][i % 3], i);
  if (i % 3) w.cylinder(0, 0, 0, 0.27, 0.025);
  else w.box(0, 0, 0, 0.5, 0.025, 0.52, 0);
  const p = new Painter(w.cut);
  seal(p, i % 3, undefined, INKS[(i + 1) % 3]);
  w.at(0, 0.015, 0, () => p.draw(w, 'satin', 0.001));
}
/** A street lamp of iron, and its height. Its light is drawn with those of the night. */
const LAMP = 3.1;
function post(w: Pen) {
  const tall = LAMP;
  w.use('satin', IRON);
  w.lathe(0, 0, 0, [[0.24, 0], [0.24, 0.12], [0.12, 0.2], [0.1, 0.5], [0.13, 0.55], [0.055, 0.65], [0.05, tall - 0.12], [0.12, tall]], 10);
  w.rod([-0.26, tall - 0.3, 0], [0.26, tall - 0.3, 0], 0.03, 5);
  w.at(0, tall, 0, () => {
    w.lathe(0, 0.44, 0, [[0.28, 0], [0.1, 0.17], [0.05, 0.2], [0.05, 0.26], [0, 0.32]], 6);
    w.use('matte', 'ffe6a8', 0, 0.35);
    w.lathe(0, 0, 0, [[0.1, 0], [0.2, 0.44], [0, 0.44]], 6);
  });
}
/** Street lamps along the quay: x, z. */
const POSTS = [[-6.5, 0.2], [6.85, 0.6], [-11.5, 0], [12, 0], [-17.5, 0], [18, 0]] as const;
function quay(w: Pen) {
  const chance = dice(17);
  const [from, wide] = [-1.35, w.cut > 1 ? 4 : 1.02];
  // Planks to the horizon of a wide screen; under the trunk there is nothing to see.
  for (let x = -46; x < 46; x += wide) {
    w.use('wood', dim(PLANK, chance(0.7, 1.1)), chance(0, 60));
    const middle = x + wide / 2;
    const end = w.cut < 2 && Math.abs(middle) < 4.5 ? 5.2 - Math.sqrt(26 - middle * middle) : 34;
    w.box(middle, -0.12, (from + end) / 2, wide - 0.05, 0.2, end - from, 0);
  }
  w.use('wood', dim(PLANK, 0.5));
  w.box(0, -0.45, from - 0.1, 92, 0.75, 0.28, 0);
}
/** What stands outside the frame: the other street lamps, the luggage, the bollards, the palms. */
function around(w: Pen) {
  for (const [x, z] of POSTS.slice(2)) w.at(x, 0, z, () => post(w));
  // Luggage, on both sides of the table: x, y, z, its turn, then its size.
  const tones = ['2f6a5c', 'b5793c', 'a8322a', 'a5672f', '2a4a6e', '7a4a2c'].map(hex);
  [
    [-7.3, 0, 9.6, 0.25, 2, 1.1], [-7.1, 1.1, 9.5, -0.15, 1.4, 0.56], [-6.75, 0, 12.4, 0.1, 1.3, 0.7], [7.4, 0, 10.6, -0.3, 2.1, 1], [7.2, 0, 13.4, 0.35, 1.4, 0.8], [-9.9, 0, 11.6, 0.6, 2.2, 1.2],
    [10.6, 0, 9, -0.2, 2.3, 1.3], [10.4, 1.3, 9.1, 0.3, 1.5, 0.6]
  ].forEach(([x, y, z, turn, long, tall], i) => w.at(x, y, z, () => luggage(w, long, tall, 0.5 + long / 3, tones[i % 6], i + 3), turn));
  // The bollards of the quay.
  for (const x of [-9, 9.4, -14.6, 15, 21, -21]) {
    w.use('satin', '23282c');
    w.lathe(x, 0, -0.6, [[0.36, 0], [0.24, 0.12], [0.2, 0.5], [0.36, 0.64], [0.34, 0.74], [0, 0.84]], 14);
    w.use('fur', 'd9c39a');
    w.lathe(x, 0.16, -0.6, [[0.33, 0], [0.33, 0.23]], 14);
  }
  for (const [x, z, seed, tall] of [[-8.5, 4, 3, 3], [-8.9, 6.2, 6, 2.4], [-10.6, 4.4, 9, 3.4]]) palm(w, dice(seed), x, 0, z, tall / 1.4, 0.1, seed, 1.4);
}

// ---------------------------------------------------------------------------------------------------------------- the line, the train, the ships

/** Sleepers and rails, on brackets of iron that lean on the walls and on the trunk: the ball rolls under them. */
function trestle(w: Pen) {
  const line = TRACK.points.filter((_, i) => TRACK.at[i] > 1.1);
  const last = line.length - 1;
  const chance = dice(2);
  for (let i = 0; i < 2 * last; i += w.cut ? 2 * w.cut + 2 : 1) {
    const [a, b] = [line[i >> 1], line[(i + 1) >> 1]];
    const [nx, nz] = sideAt(line, i >> 1);
    w.use('wood', dim(hex('8a6a45'), chance(0.74, 1.14)), chance(0, 30));
    w.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.05, (a[2] + b[2]) / 2, () => w.box(0, 0, 0, 0.075, 0.05, 0.74, 0), Math.atan2(nx, nz));
  }
  const edge = (out: number, up: number) => w.thin(line.map(([x, y, z], i): Vec3 => [x + sideAt(line, i)[0] * out, y + up, z + sideAt(line, i)[1] * out]), 14);
  w.use('steel', 'b9c0c8');
  for (const s of [-0.2, 0.2]) w.tube(edge(s, 0), 0.03, w.cut > 1 ? 3 : 4);
  w.use('satin', IRON);
  for (const s of [-0.3, 0.3]) w.tube(edge(s, -0.12), 0.045, w.cut > 1 ? 3 : 4);
  // Brackets: to the wall of the elephant first, then to the edge of the trunk, then to that of the sledge.
  for (let i = 2; i < last; i += w.cut ? 6 : 4) {
    const [x, y, z] = line[i];
    const far = Math.hypot(x, z - 5);
    const near = x < -2.8 && z > 2.6;
    const [out, up] = near ? [4, 0.8] : [5.3, 0.84];
    const foot: Vec3 | undefined = near || z < 4 ? [(x / far) * out, up, 5 + ((z - 5) / far) * out] : x > 2.6 && z > 5.6 && z < 7.7 ? [3.2, 0.42, z] : undefined;
    const [nx, nz] = sideAt(line, i);
    if (foot && near) w.rod([foot[0], 0.42, foot[2]], foot, 0.05, 5); // over the ball
    if (foot) for (const s of [-0.26, 0.26]) w.rod([x + nz * s, y - 0.12, z - nx * s], [foot[0] + 2 * nz * s, foot[1], foot[2] - 2 * nx * s], 0.04, 4);
  }
  // Buffers at the end.
  const [x, y, z] = line[last];
  w.use('enamel', RED);
  w.box(x, y + 0.16, z, 0.72, 0.13, 0.12, 0.02);
}
/** The engine, its chimney ahead: +x is forward. */
function engine(w: Pen) {
  const [green, black, gold] = [hex('2f6a5c'), hex('23282c'), hex('e0b86a')];
  w.use('enamel', black);
  w.box(0.02, 0.2, 0, 1.13, 0.09, 0.5, 0.02);
  w.use('enamel', green);
  w.at(-0.12, 0.45, 0, () => w.lathe(0, 0, 0, [[0.2, 0], [0.2, 0.66], [0, 0.66]], 16), 0, 0, -Math.PI / 2);
  w.box(-0.34, 0.47, 0, 0.36, 0.5, 0.5, 0.03);
  w.use('enamel', black);
  w.box(-0.36, 0.77, 0, 0.5, 0.06, 0.6, 0.02);
  w.lathe(0.4, 0.6, 0, [[0.08, 0], [0.075, 0.24], [0.17, 0.42], [0.17, 0.46], [0.1, 0.46], [0.09, 0.3]], 14);
  w.at(0.54, 0.45, 0, () => w.lathe(0, 0, 0, [[0.215, 0], [0.215, 0.04], [0, 0.06]], 16), 0, 0, -Math.PI / 2);
  w.use('brass', gold);
  w.lathe(0.06, 0.63, 0, [[0.12, 0], [0.12, 0.08], [0.08, 0.17], [0, 0.2]], 12);
  for (const x of [-0.02, 0.26]) w.at(x, 0.45, 0, () => w.lathe(0, 0, 0, [[0.22, 0], [0.2, 0.03]], 16), 0, 0, -Math.PI / 2);
  // What pushes the snow and the cows aside.
  w.use('enamel', RED);
  for (const s of [-1, 0, 1]) w.rod([0.55, 0.2, s * 0.2], [0.8, 0.06, s * 0.08], 0.03, 4);
}
/** A wagon with low sides: the ball sits in it. Wider than the ball, and of another colour than the floor: it is seen all around. */
function wagon(w: Pen) {
  w.use('enamel', '2f8f96');
  w.box(0, 0.12, 0, 1.1, 0.07, 0.94, 0.01);
  for (const s of [-1, 1]) {
    w.box(s * 0.53, 0.27, 0, 0.05, 0.26, 0.94, 0.01);
    w.box(0, 0.27, s * 0.46, 1.1, 0.25, 0.05, 0.01);
  }
  w.use('brass', BRASS);
  for (const s of [-1, 1]) w.box(0, 0.4, s * 0.46, 1.1, 0.03, 0.07, 0);
}
/** Two wheels and their axle. */
function wheels(w: Pen) {
  for (const s of [-1, 1]) w.at(0, 0, s * 0.25, () => {
    w.use('enamel', RED);
    const sides = w.cut ? 7 : 12;
    w.tube(times(sides, (i): Vec3 => [Math.cos((i * TURN) / sides) * 0.13, Math.sin((i * TURN) / sides) * 0.13, 0]), 0.026, 4, true);
    for (let i = 0; i < 3; i++) w.at(0, 0, 0, () => w.box(0, 0, 0, 0.25, 0.025, 0.025, 0), 0, 0, (i * Math.PI) / 3);
  });
  w.use('steel', '8a949e');
  w.rod([0, 0, -0.26], [0, 0, 0.26], 0.025, 5);
}
/** The paddle steamer, bow at +x, its deck at 0: the ball stands behind the funnel. */
function ship(w: Pen) {
  hull(w, 1.4, 0.45, [[-0.62, -0.2, 0.6, 0.92, hex('a8322a')], [-0.2, 0.06, 0.93, 1, hex('23282c')], [0.06, 0.12, 1, 1, IVORY]], hex('c08a5a'));
  // Cabins, funnel, masts, the boxes of the wheels.
  w.use('enamel', IVORY);
  w.box(0.42, 0.2, 0, 0.8, 0.32, 0.5, 0.03);
  w.box(0.65, 0.44, 0, 0.3, 0.18, 0.36, 0.02);
  w.use('satin', '7a4a2c');
  w.box(0.42, 0.375, 0, 0.89, 0.035, 0.6, 0);
  w.use('enamel', 'c8452f');
  w.lathe(0.3, 0.38, 0, [[0.15, 0], [0.14, 0.6]], 16);
  w.use('enamel', '23282c');
  w.lathe(0.3, 1, 0, [[0.145, 0], [0.16, 0.05], [0.14, 0.18], [0.1, 0.18], [0.1, 0.1]], 16);
  for (const s of [-1, 1]) {
    w.use('enamel', IVORY);
    w.at(0.12, 0.02, s * 0.56, () => w.lathe(0, -0.09, 0, [[0.4, 0], [0.4, 0.18], [0, 0.18]], 20), 0, (s * Math.PI) / 2);
    w.use('brass', BRASS);
    w.tube(times(13, (i): Vec3 => [0.12 + Math.cos((i * TURN) / 12) * 0.39, 0.02 + Math.sin((i * TURN) / 12) * 0.39, s * 0.66]), 0.03, 4);
  }
  w.use('wood', 'a5672f');
  w.rod([1, 0, 0], [0.95, 1.5, 0], 0.03, 5);
  w.rod([-1.12, 0, 0], [-1.2, 1.3, 0], 0.03, 5);
  w.use('sail', IVORY);
  w.sheet((u, v) => [lerp(1, 1.35, u * (1 - v)), lerp(0.36, 1.32, v) + 0.1 * u * (1 - v), 0.09 * Math.sin(u * 3) * (1 - v)], 3, 3);
  w.use('cloth', RED);
  w.sheet((u, v) => [-1.2 - u * 0.4, 1.06 + v * 0.25, 0.04 * Math.sin(u * 6)], 4, 1);
}
// ---------------------------------------------------------------------------------------------------------------- what stands around the ball

/** The bumpers: a street lamp, a lantern of paper and an oil lamp, each on the same round foot. */
const LAMPS = [
  (w: Pen) => {
    w.use('brass', BRASS);
    w.lathe(0, 0.44, 0, [[0.3, 0], [0.3, 0.05], [0.2, 0.1]], 8);
    w.lathe(0, 1, 0, [[0.4, 0], [0.42, 0.05], [0.16, 0.24], [0.1, 0.26], [0.1, 0.33], [0, 0.38]], 8);
  },
  (w: Pen) => {
    w.use('satin', '3a1c14');
    w.lathe(0, 0.44, 0, [[0.24, 0], [0.24, 0.08]], 12);
    w.lathe(0, 1.2, 0, [[0.24, 0], [0.23, 0.08], [0.05, 0.1], [0.05, 0.18], [0, 0.2]], 12);
    w.use('satin', 'c8452f');
    for (const y of [[0.62, 0.77, 0.94, 1.1], [0.72, 1], [0.86]][w.cut]) {
      const sides = w.cut ? 12 : 18;
      w.tube(times(sides, (i): Vec3 => [Math.cos((i * TURN) / sides) * (0.46 - 1.3 * (y - 0.86) ** 2), y, Math.sin((i * TURN) / sides) * (0.46 - 1.3 * (y - 0.86) ** 2)]), 0.014, 3, true);
    }
  },
  (w: Pen) => w.at(0, 0.4, 0, () => w.scaled(1.9, 1.7, 1.9, () => lantern(w, 0, 0, 0, BRASS, TINTS[2]))),
];
const SHADES: ((w: Pen) => void)[] = [
  (w) => w.lathe(0, 0.5, 0, [[0.22, 0], [0.35, 0.53]], 8),
  (w) => w.lathe(0, 0.5, 0, [[0.24, 0], [0.4, 0.14], [0.46, 0.36], [0.4, 0.6], [0.24, 0.7]], 18),
];
const TINTS = ['ffe6a8', 'ff9a5a', 'fff0c8'].map(hex);
function foot(w: Pen) {
  w.use('enamel', '7a2430');
  w.lathe(0, 0, 0, [[0.6, 0], [0.62, 0.06], [0.56, 0.14], [0.5, 0.3], [0.42, 0.4], [0.3, 0.44]], 26);
  w.use('brass', BRASS);
  w.lathe(0, 0.1, 0, [[0.6, 0], [0.62, 0.035], [0.58, 0.07]], 26);
}
function stampOf(n: number) {
  return (w: Pen) => {
    const oval = (k: number): Place[] => times(18, (i) => [Math.cos((i * TURN) / 18) * 0.26 * k, Math.sin((i * TURN) / 18) * 0.42 * k]);
    // A plate, from the floor to its top, with the picture on its face.
    w.use('enamel', INKS[n], n);
    w.box(0, 0.24, 0, 0.5, 0.5, 0.12, 0.02);
    w.at(0, 0.46, 0, () => w.slab(oval(1), 0, 0.12, 0.02), 0, Math.PI / 2);
    w.use('enamel', IVORY);
    w.at(0, 0.5, 0.052, () => w.slab(oval(0.8), 0, 0.03, 0.005), 0, Math.PI / 2);
    const p = new Painter(w.cut);
    seal(p, n);
    w.at(0, 0.5, 0.072, () => w.scaled(1.15, 1, 1.35, () => p.draw(w, 'satin', 0.001)), 0, Math.PI / 2);
  };
}
const HIDE = hex('8d8378');
/** An elephant of carved wood, its head towards +x; the trunk moves. */
function elephant(w: Pen) {
  w.use('turned', HIDE);
  w.scaled(1.26, 1, 0.9, () => w.lump(0, 1, 0, 0.6, 2, 18, 0.02));
  for (const [x, z] of [[-0.45, -0.3], [-0.45, 0.3], [0.4, -0.3], [0.4, 0.3]]) {
    w.lathe(x, 0, z, [[0.2, 0], [0.19, 0.2], [0.2, 0.7], [0.23, 0.9]], 12);
  }
  w.at(0.86, 1.32, 0, () => w.scaled(0.93, 1.05, 0.9, () => w.lump(0, 0, 0, 0.42, 5, 16, 0.02)));
  for (const s of [-1, 1]) {
    w.use('turned', dim(HIDE, 0.86));
    w.at(0.72, 1.34, s * 0.31, () => w.sheet((u, v) => {
      const a = (v - 0.5) * 2.7;
      return [-u * 0.32 * Math.cos(a) - 0.05, -0.06 + Math.sin(a) * 0.42 * u, s * (0.04 + u * 0.34 + 0.06 * Math.sin(v * 9) * u)];
    }, 4, 8));
    w.use('ceramic', 'f6ecd9');
    w.tube([[1.13, 1.1, s * 0.16], [1.34, 0.98, s * 0.2], [1.52, 1.06, s * 0.19]], (t) => 0.05 - 0.035 * t, 6);
    w.use('ceramic', '180d10');
    w.lump(1.13, 1.46, s * 0.27, 0.05, 1, 8, 0);
  }
  w.use('turned', HIDE);
  w.rod([-0.76, 1.15, 0], [-0.88, 0.62, 0], 0.03, 5);
  // The cloth and the seat for two travellers.
  w.use('cloth', RED);
  w.at(0, 1, 0, () => w.sheet((u, v) => {
    const a = (v - 0.5) * 3.2;
    return [(u - 0.5) * 0.95, Math.cos(a) * 0.63, Math.sin(a) * 0.585];
  }, 6, 12));
  w.use('wood', '7a4a2c');
  w.box(0, 1.77, 0, 0.72, 0.2, 0.58, 0.03);
  for (const x of [-0.32, 0.33]) for (const z of [-0.26, 0.26]) w.cylinder(x, 2.04, z, 0.022, 0.5);
  w.use('cloth', 'd8a23a');
  w.at(0, 2.26, 0, () => w.lathe(0, 0, 0, [[0.56, 0], [0.4, 0.16], [0, 0.3]], 8), Math.PI / 8);
}
/** The trunk, from the head: straight down at 0. */
function trunk(w: Pen) {
  w.use('turned', HIDE);
  w.tube([[0, 0, 0], [0.16, -0.14, 0], [0.24, -0.42, 0], [0.24, -0.74, 0], [0.34, -0.92, 0], [0.5, -0.93, 0]], (t) => 0.16 - 0.09 * t, 9);
}
/** Snow, firs, and the way of the sledge. */
function slope(w: Pen) {
  w.use('satin', SNOW);
  w.at(7, 0, 5, () => w.scaled(1.3, 0.42, 2.1, () => w.lump(0, 0, 0, 1, 4, 20, 0.05)));
  w.at(8.5, 0, 3.6, () => w.scaled(1.3, 0.6, 1.4, () => w.lump(0, 0, 0, 1, 7, 16, 0.07)));
  for (const [x, y, z, size] of [[8.3, 0.4, 3.4, 1.5], [9.2, 0.3, 4.5, 1.2], [7.7, 0.25, 2.7, 1]]) w.at(x, y, z, () => w.scaled(size, size, size, () => fir(w, x, SNOW)));
}
function sledge(w: Pen) {
  w.use('wood', 'a5672f');
  for (let i = 0; i < 4; i++) w.box(-0.02, 0.22, -0.24 + i * 0.16, 1.15, 0.05, 0.13, 0);
  w.use('steel', '8a949e');
  for (const s of [-1, 1]) {
    w.tube([[-0.6, 0.05, s * 0.3], [0.5, 0.05, s * 0.3], [0.73, 0.12, s * 0.3], [0.78, 0.28, s * 0.3]], 0.03, 5);
  }
  w.use('wood', '7a4a2c');
  w.rod([0.12, 0.2, 0], [0.12, 1.95, 0], 0.035, 6);
  w.rod([0.12, 0.55, 0], [-0.72, 0.6, 0], 0.025, 5);
  w.use('sail', 'f6ecd9');
  w.sheet((u, v) => [0.1 - u * lerp(0.8, 0.12, v), lerp(0.6, 1.86, v), 0.2 * Math.sin(u * 2.8) * (1 - 0.5 * v)], 6, 6);
  w.use('cloth', '3f6a86');
  w.box(-0.32, 0.33, 0, 0.4, 0.18, 0.4);
}
/** The gong hangs from its frame. */
function gongFrame(w: Pen) {
  w.use('enamel', 'a8322a');
  for (const s of [-1, 1]) w.rod([s * 0.66, 0, 0], [s * 0.7, 1.36, 0], 0.06, 8);
  w.tube([[-0.92, 1.42, 0], [-0.6, 1.34, 0], [0.6, 1.34, 0], [0.92, 1.42, 0]], 0.065, 8);
}
function gong(w: Pen) {
  w.at(0, -0.76, 0, () => {
    w.use('brass', 'd98a4a');
    w.lathe(0, -0.045, 0, [[0.5, 0], [0.52, 0.02], [0.52, 0.07], [0.46, 0.09], [0.2, 0.085], [0.17, 0.13], [0, 0.15]], 28);
  }, 0, Math.PI / 2);
}
/** The trolley of the porter. */
function trolley(w: Pen) {
  w.use('wood', '8a5a34');
  w.box(0, 0.24, 0, 1.36, 0.07, 0.6, 0);
  w.use('satin', IRON);
  for (const x of [-0.46, 0.46]) for (const z of [-0.26, 0.26]) w.at(x, 0.13, z, () => w.lathe(0, -0.03, 0, [[0.12, 0], [0.12, 0.06], [0, 0.06]], 12), 0, Math.PI / 2);
  w.tube([[-0.68, 0.26, -0.24], [-0.74, 1.02, -0.24], [-0.74, 1.02, 0.24], [-0.68, 0.26, 0.24]], 0.03, 5);
  w.at(-0.3, 0.28, 0, () => luggage(w, 0.72, 0.44, 0.52, NAVY, 43));
  w.at(0.38, 0.28, 0, () => luggage(w, 0.5, 0.36, 0.5, BRASS, 45));
  w.at(-0.22, 0.72, 0, () => luggage(w, 0.56, 0.3, 0.42, RED, 47));
}
/** The clock of the station: its dial over the leaves of the calendar. */
const CLOCK = { at: [-2.65, 0.84, 0.3] as Vec3, turn: 0.1 } as const;
function clock(w: Pen) {
  w.use('satin', IRON);
  for (const s of [-1, 1]) w.rod([s * 0.56, 0, 0], [s * 0.54, 1.02, 0], 0.055, 8);
  w.box(0, 0.6, 0, 1.36, 0.94, 0.22, 0.04);
  w.at(0, 1.66, 0, () => w.lathe(0, -0.13, 0, [[0.56, 0], [0.6, 0.05], [0.6, 0.2], [0.53, 0.26], [0.53, 0.2]], 28), 0, Math.PI / 2);
  w.lathe(0, 2.24, 0, [[0.12, 0], [0.05, 0.1], [0, 0.26]], 8);
  // Two leaves of the calendar.
  w.use('satin', '23282c');
  for (const s of [-1, 1]) w.box(s * 0.31, 0.62, 0.115, 0.56, 0.78, 0.03, 0.02);
  w.use('brass', BRASS);
  for (const y of [0.2, 1.06]) w.box(0, y, 0.13, 1.3, 0.035, 0.04, 0);
}
// ---------------------------------------------------------------------------------------------------------------- the scene

const CLOUD: Color = [1, 1, 1, 0.55];
const WARM: [number, number, number, number] = [1, 0.72, 0.32, 0];
const SUN: [number, number, number, number] = [1, 0.84, 0.5, 0];
const MOON: [number, number, number, number] = [0.92, 0.95, 1, 0];
const RING: Color = [1, 0.8, 0.4, 0.5];

/** How much of the night is there, of the return, and of the lamps: every one is lit for the return. */
const nightOf = (view: TableView) => smooth((way(view) - 3.3) / 0.6);
const homeOf = ({ told }: TableView) => (told >= 0 ? smooth(told / 0.8) : 0);
const litOf = (view: TableView) => Math.max(
  0.12 * (1 - smooth(way(view) / 0.5)), nightOf(view) * (0.7 + 0.3 * homeOf(view)), 0.55 * (1 - Math.min(1, Math.abs(way(view) - 2) / 0.5)),
);

/** Seconds that a slow device may need to draw its still picture again. */
const SETTLES = 2;

export function eightyDays(world: World): Scenery {
  const { byId } = world;
  const plateOf = (id: string) => {
    const [a, b] = byId[id].def.p!;
    return { id, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  };
  const stamps = ['stamp1', 'stamp2', 'stamp3'].map((id, n) => ({ ...plateOf(id), show: model(id, stampOf(n)) }));
  // What changes with the story, in one model: the leaves of the calendar, and the pages where the stamps print.
  let [today, printed] = [1, 0];
  const papers = model('papers', (w) => {
    const painted = (paint: (p: Painter) => void) => {
      const p = new Painter(w.cut);
      paint(p);
      p.draw(w, 'matte', 0.0008, 0.35);
    };
    w.at(...CLOCK.at, () => w.at(0, 0.62, 0.15, () => painted((p) => date(p, today)), 0, Math.PI / 2), CLOCK.turn);
    w.at(0, 0.06, 0, () => painted((p) => stamps.forEach((_, i) => (printed >> i) % 2 && print(p, i))));
  });
  const [bell, porter] = ['gong', 'porter'].map(plateOf);
  // The ends of the left target go the other way.
  bell.turn += Math.PI;
  const lanterns = ['lantern1', 'lantern2', 'lantern3'].map((id, n) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], show: model(id, (w) => {
    foot(w);
    LAMPS[n](w);
    w.use('matte', TINTS[n], 0, 0.45);
    SHADES[n]?.(w);
  }) }));
  const WAY = hex('c08a5a');
  /** The bridge at the end of the quay stands up while the train passes, but never under a ball. */
  const ramp = curve(byId.quay.def.path!, 0.3);
  const hinge = ramp.findIndex(([, , z]) => z < 2.35);
  const quayLamp = { at: [-0.4, 2.2, 2.4] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 3.4 };
  const nearLamp = { at: [-0.4, 2.4, 13.6] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 4.2 };
  const at: [number, number, number, number] = [0, 0, 0, 0];

  const show = models({
    planet, lights, ship, engine, wagon, wheels, trunk, sledge, gong, trolley, cloud,
    wave: (w) => waves(w, [DEEP, '3f9da3', 'eef8f2']),
    bridge(w) {
      const [x, y, z] = ramp[hinge];
      w.at(-x, -y, -z, () => plankRamp(w, ramp.slice(hinge), 0.96, WAY, IVORY));
    },
    hand(w) {
      w.use('brass', 'f0c060');
      w.slab([[0.075, -0.16], [0.02, 1], [-0.02, 1], [-0.075, -0.16]], 0.05, 0.03, 0);
    },
    dot(w) {
      w.use('matte', 'ff5a3a');
      w.lathe(0, 0, 0, [[0.075, 0], [0, 0.025]], 6);
    },
  });
  /** The planet turns by itself, then stays with what turns until the still picture has it. */
  let turned = -SETTLES;
  const globe = (r: Renderer3D, round: number, lit: number) => {
    stand(r, show.planet, 0, PLANET.y, PLANET.z, 0, 0, round * 90 * RAD);
    stand(r, show.lights, 0, PLANET.y, PLANET.z, 0, 0, round * 90 * RAD, 1, 1.1 * lit);
  };
  const skies = SKIES.map((tones, n) => model(`sky ${n}`, skyOf(tones)));

  return {
    mood: MOODS[0], lamps: [quayLamp, nearLamp], trail: hex('ffd38a'), colors, covered: 12,
    moodAt: (view) => MOODS[Math.round(STEPS * way(view))],
    // Not the first two, the lanes: they have no shape.
    parts: ['gong', 'porter', ...Object.keys(world.table.parts).slice(2)],
    floor: lining,
    shoulders(w) {
      // Labels of the hotels and of the lines, stuck on the leather, and the straps with their buckles.
      for (let i = 0; i < 8; i++) w.at(i % 2 ? -4.62 : 3.82, 0.45, 13.75 + 0.43 * (i - (i % 2)), () => label(w, i), 0.5 * Math.sin(i * 2));
    },
    still(w) {
      quay(w);
      for (const [y, z] of WAVES) water(w, DEEP, y, z - 0.01);
      for (const [x, z] of POSTS.slice(0, 2)) w.at(x, 0, z, () => post(w));
      // The trunk: straps over its edge, corners of brass.
      for (const s of [-1, 1]) for (const z of [7.6, 11, 17]) {
        w.use('satin', STRAP, z);
        w.box(s * 5.31, 0.44, z, 0.7, 0.9, 0.42, 0.02);
        w.use('brass', BRASS);
        w.box(s * 5.31, 0.9, z, 0.3, 0.04, 0.54, 0.01);
      }
      for (let a = 24; a < 170; a += w.cut > 1 ? 44 : 22) w.at(Math.cos(a * RAD) * 5.31, 0.44, 5 - Math.sin(a * RAD) * 5.31, () => {
        w.use('brass', BRASS, a);
        w.box(0, 0, 0, 0.67, 0.89, 0.2, 0.01);
      }, a * RAD);

      plainWalls(w, world, { colors });
      // The platform: a ring of brass around the way down, and a roof of iron and glass over the wagon that waits.
      const [sx, sz] = byId.station.def.at!;
      w.use('brass', BRASS);
      w.lathe(sx, 0, sz, [[0.68, 0], [0.68, 0.03], [0.6, 0.05], [0.54, 0.03]], 28);
      w.use('matte', '180d10');
      w.cylinder(sx, 0.012, sz, 0.55, 0.012);
      // Posts on the wall of the elephant.
      w.use('satin', IRON);
      for (const [x, z] of [[-3.98, 4.9], [-3.86, 3.95]]) {
        w.rod([x, 0.4, z], [x, 2.14, z], 0.05, 7);
      }
      for (let i = 0; i < 6; i++) {
        w.use('cloth', i % 2 ? '2f6a5c' : 'f3e6c8', 1);
        w.sheet((u, v) => [u - 4.3, 2.2 - 0.32 * u * u + 0.06 * Math.sin(u * 3), 3.4 + 0.317 * (i + v)], 5, 1);
        w.box(-3.3, 1.89, 3.56 + 0.317 * i, 0.02, 0.14, 0.3, 0);
      }

      w.use('brass', 'f0c060');
      w.lathe(MAP[0], 0.04, MAP[1], [[0.2, 0], [0.16, 0.05], [0, 0.07]], 18); // low: a ball rolls over it
      trestle(w);
      plankRamp(w, ramp.slice(0, hinge + 1), 1.1, WAY, IVORY, 1, 1.75);
      w.use('wood', '5f4634');
      ramp.slice(0, hinge + 1).forEach(([x, y, z], i) => {
        if (y < 0.4 || y > 1.12 || i % 3) return; // a ball rolls under the high part
        for (const s of [-1, 1]) w.rod([x + s * 0.44, 0, z], [x + s * 0.44, y - 0.05, z], 0.07, 6);
      });
      wireRail(w, byId.coast.def.path!, hex('e0b86a'), [0.4, 0.62, 0.8], { x: LANE, height: 0.55 });
      slope(w);
      w.at(-6.6, 0, 5.05, () => {
        w.use('earth', 'c99a55');
        w.scaled(1.4, 0.1, 1.15, () => w.lump(0, 0, 0, 1, 3, 18, 0.03));
      });
      w.at(-6.6, 0.06, 5.05, () => w.scaled(0.88, 0.88, 0.88, () => elephant(w)), -0.75);
      w.at(bell.x, 0, bell.z, () => w.scaled(1.15, 1.15, 1.15, () => gongFrame(w)), bell.turn);
      w.at(...CLOCK.at, () => {
        clock(w);
        w.at(0, 1.66, 0.1, () => clockFace(w, 0.54));
      }, CLOCK.turn);
      for (const { x, z } of lanterns) {
        w.use('brass', BRASS);
        w.lathe(x, 0, z, [[0.7, 0], [0.7, 0.02], [0.62, 0.03]], 26);
      }
    },
    around,
    far: {
      // The planet that turns changes the light too, so the scenery is drawn again for both together. At rest it is a part of the scenery.
      state(view) {
        const round = way(view);
        if (round % 1) turned = view.time;
        printed = 0;
        for (let i = 0; i < stamps.length; i++) if (stamped(view, stamps[i].id)) printed |= 1 << i;
        return Math.round(STEPS * round) + (round % 1 ? 0.5 : 0) + 200 * Math.round(4 * homeOf(view)) + 1000 * printed;
      },
      draw(r, view) {
        const { time } = view;
        const [round, plain, night, lit] = [way(view), r.level === 'plain', nightOf(view), litOf(view)];
        if (plain) stand(r, skies[Math.round(round)], 0, -6, 0); // down to the waves

        stars(r, night, time);
        // The sun goes over the planet from the east, at the right, to the west; then the moon rises.
        const sun = Math.min(round, 2.6);
        const angle = lerp(28, 152, Math.min(1, sun / 2)) * RAD;
        const day3 = round < 3.2 ? 1 - smooth((round - 2.2) / 0.5) : 0;
        if (day3 > 0) {
          SUN[3] = 0.85 * day3;
          const [x, y] = [Math.cos(angle) * 8.6, 0.6 + Math.sin(angle) * 5.2];
          for (const size of [2.2, 3.4, 6.4]) r.halo(x, y, -12.6, size, SUN);
        }
        if (night > 0) {
          MOON[3] = night;
          for (const size of [1.2, 1.5, 1.7, 4]) r.halo(4.9, 5.1, -12.6, size, MOON);
        }
        if (!(round % 1)) globe(r, round, lit);
        // The leaves of the calendar, the pages, and the days that have passed on the map.
        today = day(view);
        r.push();
        papers(r, today + 100 * printed);
        r.pop();
        for (let i = 0; i < 80; i++) {
          if ((i * 360) / 79 > east(round) + 0.01) break;
          stand(r, show.dot, DAYS[i][0], 0.045, DAYS[i][1], 0, 0, 0, 1, 0.5);
        }
        // The street lamps of the quay.
        if (lit > 0.05) for (const [x, z] of plain || (r.level === 'low' && !r.keeps) ? POSTS.slice(0, 2) : POSTS) for (const size of [1.5, 3.4, 6]) {
          WARM[3] = (size > 5 ? 0.34 : 0.62) * lit;
          r.halo(x, size > 5 ? 0.06 : LAMP + 0.24, z, size, WARM, size > 5);
        }
      },
    },
    draw(r, view) {
      const { time } = view;
      const [round, plain, night, home, lit] = [way(view), r.level === 'plain', nightOf(view), homeOf(view), litOf(view)];
      if (!plain) for (let i = 0; i < 5; i++) stand(r, show.cloud, ((i * 9.7 + time * 0.12) % 44) - 22, 3.6 + ((i * 2) % 3) * 1.5, -11 - i * 0.1, 0, 0, 0, 1 + 0.25 * (i % 3), 0.6 * (1 - night));
      if (round % 1 || (r.keeps && time - turned < SETTLES)) globe(r, round, lit);

      // Waves of a theatre, in three rows that go to and fro. The steamer passes between them.
      for (let i = 0; i < 3; i++) stand(r, show.wave, 0.5 * Math.sin(time * 0.8 + i * 2.1) + i * 0.6, WAVES[i][0] + 0.05 * Math.sin(time * 1.1 + i), WAVES[i][1]);
      const sails = view.riding('steamer') ? 1 : view.age('steamer') < 2.4 ? 0.6 : 0;
      along(CROSSING, steamer(view), at);
      const [bx, by, bz] = at;
      r.push();
      r.translate(bx + 0.72, by, bz);
      r.rotateY(0.45 * at[3] * (bx > 3 ? 1 : 0.3));
      r.rotateZ(2 * RAD * Math.sin(time * 1.7));
      show.ship(r);
      stand(r, show.wheels, 0.12, -0.05, 0, 0, 0, -time * (0.8 + 5 * sails), 2.55);
      r.pop();
      smoke(r, bx + 1, by + 1.25, bz, time * (1 + sails), sails ? 7 : 4, 0.85);

      // The train: its wheels turn with the way. The wagon has its ball from the station to the floor, and leans there to let it out.
      const gone = train(view);
      const rides = view.riding('train');
      for (let i = 0; i < 2; i++) {
        car(gone, i, at);
        r.push();
        r.translate(at[0], at[1] + 0.16, at[2]);
        r.rotateY(at[3]);
        for (const x of i ? [-0.34, 0.02, 0.4] : [-0.3, 0.3]) stand(r, show.wheels, x, 0, 0, 0, 0, -gone / 0.15);
        stand(r, i ? show.engine : show.wagon, 0, -0.04, 0, 0, i ? 0 : -0.55 * tips(view));
        r.pop();
      }
      smoke(r, at[0] + 0.4 * Math.cos(at[3]), at[1] + 1.15, at[2] - 0.4 * Math.sin(at[3]), time * (rides ? 2 : 1), rides || view.age('station') < 1.4 ? 6 : 3, 0.62); // more of it with the whistle

      // The bridge stands up before the engine, and lies down after it.
      const [hx, hy, hz] = ramp[hinge];
      const comes = view.riding('quay');
      const up = (rides ? smooth(rides.wait / 0.45) : 1 - smooth((view.age('train') - 2) / 0.6)) * (comes ? 1 - smooth(comes.s / 5) : smooth(view.age('quay') * 2 - 2));
      stand(r, show.bridge, hx, hy, hz, 0, 1.2 * up);

      // The map: the hand that goes round the pole, the traveller.
      const lon = east(round);
      r.push();
      r.translate(MAP[0], 0.04, MAP[1]);
      r.rotateY(lon * RAD);
      r.scale(1, 1, RIM - 0.42);
      show.hand(r);
      r.pop();
      const [px, pz] = onRoute(lon);
      stand(r, show.dot, px, 0.07, pz, 0, 0, 0, 2.6);

      // The hands of the clock.
      r.push();
      r.translate(...CLOCK.at);
      r.rotateY(CLOCK.turn);
      for (let i = 0; i < 2; i++) {
        r.push();
        r.translate(0, 1.66, 0.13);
        r.rotateZ(-(i ? lon * RAD * 12 : lon * RAD) - time * (i ? 0.1 : 0.0083));
        r.box(0, i ? 0.18 : 0.11, 0, 0.045, i ? 0.44 : 0.3, 0.02, INK, 0);
        r.pop();
      }
      r.pop();

      for (let i = 0; i < stamps.length; i++) {
        const { id, x, z, turn, show: plate } = stamps[i];
        const stands = view.up(id);
        if (stands > 0) stand(r, plate, x, 0, z, turn, (1 - stands) * 1.4); // it falls towards the passport, as a stamp does
        const wet = left(view.reached(id), 0.5);
        if (wet > 0) r.halo(printAt(i)[0], 0.1, printAt(i)[1], 1.6 * wet, RING, true);
      }
      for (let i = 0; i < lanterns.length; i++) {
        const { id, x, z, show: lamp } = lanterns[i];
        const age = view.age(id);
        const size = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - size / 2, size, 1.5 - size / 2);
        r.glow(0.5 * left(age, 0.3));
        lamp(r);
        r.pop();
        WARM[3] = 0.2 + 0.4 * lit + 0.5 * left(age, 0.3);
        r.halo(x, 0.86, z, 1.9, WARM);
      }

      // The gong swings three times, in a ring of light.
      const struck = view.age('gong');
      stand(r, show.gong, bell.x, 1.52, bell.z, bell.turn, -0.3 + 12 * RAD * left(struck, 1.4) * Math.cos(struck * 13.5), 0, 1.2, 0.5 * left(struck, 0.6));
      if (struck < 0.6) r.halo(bell.x, 0.66, bell.z, 1.6 + 3 * (struck / 0.6), RING);

      const pushed = arch(view.age('porter') / 0.5);
      stand(r, show.trolley, porter.x + 0.12 * pushed, 0, porter.z - 0.32 - 0.12 * pushed, porter.turn, -0.4 * tilt(view.age('porter')), 0, 0.8); // clear of the lane of the launcher

      // The elephant lifts its trunk.
      const met = view.age('elephant');
      const lift = met < 1.6 ? smooth(met / 0.4) * (1 - smooth((met - 1) / 0.6)) : 0;
      r.push();
      r.translate(-6.6, 0.06, 5.05);
      r.rotateY(-0.75);
      r.scale(0.88);
      stand(r, show.trunk, 1.14, 1.32, 0, 0, 0, 1.5 * lift + 0.05 * Math.sin(time * 0.9));
      r.pop();

      // The sledge goes along the slope, then comes back.
      const slid = view.age('sledge');
      const run = slid < 2.6 ? smooth(slid / 0.7) * (1 - smooth((slid - 1.2) / 1.4)) : 0;
      stand(r, show.sledge, 6.75, 0.44, 5.9 - 1.8 * run, 1.75, 0.05 * Math.sin(time * 1.4) - 0.1 * run);
      if (run > 0) for (let i = 0; i < 5; i++) r.halo(6.6 + 0.14 * (i % 3), 0.5, 6.7 - 1.6 * run + 0.18 * i, 0.5, CLOUD);
      // Snow falls while the planet shows its white side.
      snow(r, 1 - Math.min(1, Math.abs(round - 3) / 0.55), time);

      for (let i = 0; i < 3; i++) {
        quayLamp.color[i] = [2.3, 1.35, 0.55][i] * night * (0.8 + 0.4 * home);
        nearLamp.color[i] = [1.5, 0.95, 0.42][i] * night * (0.8 + 0.4 * home);
      }
    },
    icon(w, step) {
      w.use('enamel', IVORY);
      w.cylinder(0, 0.03, 0, 0.42, 0.05);
      const p = new Painter(w.cut);
      if (step > 2) {
        p.path(arcOf([0, 0], 0.34, 0, 342, 19), 0.05, INK, true);
        p.line(0, 0, 0, -0.26, 0.05, INK);
        p.line(0, 0, 0.17, 0.1, 0.05, INK);
      } else seal(p, 2 - step, (x, z) => [x * 1.6, z * 1.6]);
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      let state = 0;
      for (const { id } of stamps) state = 2 * state + +view.on(id);
      for (const id of ['train', 'steamer']) state = 4 * state + (view.riding(id) ? 2 : view.age(id) < 2.4 ? 1 : 0);
      return state;
    },
  };
}
