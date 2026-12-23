/**
 * Twenty Thousand Leagues Under the Seas: the table lies on the sea floor, beside the submarine that the ball goes through. The first step plays in
 * a clear lagoon; then everything dives. From docs/design/pinball/pictures/twenty-thousand-leagues.mjs and section 10.2 of docs/PINBALL.md.
 * The ship is that of the book, a plain spindle of steel: no spikes, no bulging eyes.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { soup } from '../../../gl3d/surfaces';
import type { Mesh } from '../../../gl3d/shapes';
import type { Vec3 } from '../../../gl3d/types';
import { model, plainWalls } from '../cabinet';
import { across, arcOf, between, BEADS, blend, cutOf, dice, dim, field, hex, lerp, Painter, type Pen, RAD, rocks, sideAt, times, TURN } from '../kit';
import { arch, ENDED, left, smooth, squash, tilt, tremble } from '../motion';
import { curve, type World } from '../physics';
import type { Place } from '../tables/types';
import { aboard, depth, needle } from './twenty-thousand-leagues.dive';
import type { Scenery, TableView } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const SURFACE: Vec3 = [-0.34, 0.86, -0.3];
/** The first step: the light of a lagoon. */
const LAGOON: Mood = {
  key: { direction: SURFACE, color: [1.9, 2.05, 1.75], soft: 0.14 }, shadow: 0.9, sky: [0.3, 0.5, 0.56], bounce: [0.22, 0.28, 0.24],
  rim: { direction: [0.1, 0.35, -0.93], color: [0.9, 1.1, 1.05] }, window: { direction: [-0.2, 0.75, -0.6], outer: 0.84, inner: 0.985, color: [2.2, 2.6, 2.4] },
  occlusion: { radius: 0.55, strength: 0.85 }, haze: { color: [0.16, 0.6, 0.62], density: 0.14, start: 37.5, most: 1, sun: [0, 0, 0] },
  exposure: 0.98, saturation: 1.14, vignette: 0.18, shine: 0,
  backdrop: { top: [0.62, 0.98, 0.86], middle: [0.16, 0.6, 0.62], bottom: [0.1, 0.45, 0.5], horizon: 0.15, glow: { x: 0.24, y: -0.04, radius: 0.3, color: [0.7, 0.75, 0.5] } },
};
/** After the dive: a little cold light from above, and the warm one of the ship. */
const DEEP: Mood = {
  key: { direction: SURFACE, color: [0.66, 0.92, 1.02], soft: 0.16 }, shadow: 0.9, sky: [0.13, 0.25, 0.42], bounce: [0.09, 0.12, 0.17],
  rim: { direction: [0.1, 0.35, -0.93], color: [0.75, 1, 1.1] }, window: { direction: [-0.2, 0.75, -0.6], outer: 0.84, inner: 0.985, color: [1.5, 2.1, 2.1] },
  occlusion: { radius: 0.55, strength: 0.9 }, haze: { color: [0.008, 0.095, 0.17], density: 0.13, start: 34, most: 1, sun: [0, 0, 0] },
  exposure: 1.08, saturation: 1.22, vignette: 0.34, shine: 0,
  backdrop: { top: [0.04, 0.3, 0.38], middle: [0.008, 0.095, 0.17], bottom: [0.005, 0.05, 0.1], horizon: 0.17, glow: { x: 0.24, y: -0.06, radius: 0.26, color: [0.1, 0.42, 0.42] } },
};
/** Every number of two moods, mixed. */
const mix = <T>(a: T, b: T, t: number): T => (
  typeof a === 'number' ? lerp(a, b as number, t) : Array.isArray(a) ? a.map((value, i) => mix(value, (b as unknown[])[i], t))
    : Object.fromEntries(Object.entries(a as object).map(([key, value]) => [key, mix(value, (b as Record<string, unknown>)[key], t)]))
) as T;
const DEPTHS = 60;
/** From the lagoon to the deep, made once: a frame only chooses. */
const MOODS = times(DEPTHS + 1, (i) => mix(LAGOON, DEEP, i / DEPTHS));

const STEEL = hex('6d93a0');
const IRON = hex('12303c');
const COPPER = hex('d27a45');
const BRASS = hex('dba94e');
const STONE = hex('6b8488');
const SAND = hex('d6bd8a');
const ABYSS = hex('2f6470');
const FAR = hex('2f97a2');
const MARBLE = hex('c9cbb4');
const SKIN = hex('b5483f');
const LIPS = hex('ffd9c0');
const LIGHT = hex('ffb45a');
const CORALS = ['ff6a5a', 'ffab45', 'ee5a9c', 'b57ae8', 'ffd05a'].map(hex);
const colors = {
  body: 'enamel', wood: IRON, brass: BRASS, shoulder: hex('173b4c'), wall: hex('24505e'), sling: hex('c4513f'), rope: hex('e9efe6'),
  flipper: hex('f06a1f'), band: hex('fff0d8'), apron: hex('173b4c'), quiet: hex('2f7f8c'),
} as const;

const WHIRL: Place = [-0.5, 9.7];
const CLAM: Vec3 = [-3.27, 0.02, 5.74];
const VALVE: Vec3 = [0.97, 1, 1.19];
const GAUGE: Place = [-0.4, 16.4];
/** The submarine, bow to the right: the rail of the ride goes along its axis. */
const SHIP = { x: 0.15, y: 1.95, z: -0.35, turn: -0.27, long: 10, wide: 0.82 } as const;

// ---------------------------------------------------------------------------------------------------------------- floor

/** Blue enamel: depths, the way of the ship, a net of light, a gauge. */
function chart(p: Painter) {
  const [shallow, water, deep, gold, line, foam] = ['2a9296', '14697f', '0a2a50', 'e2b35a', '6cc4c4', 'bfe9e4'].map(hex);
  const round = p.cut > 1 ? 30 : 72;
  const inside = (places: Place[]) => places.map(([x, z]): Place => [Math.max(-4.96, Math.min(4.96, x)), Math.min(21.3, z)]);
  p.fill([...arcOf([0, 5], 5, 180, 0, 44), [5, 21.4], [-5, 21.4]], shallow, [0, 8]);
  // Deeper and deeper towards the whirlpool.
  for (let i = 0; i < 8; i++) {
    const ring = inside(times(round, (k): Place => {
      const a = (k * TURN) / round;
      const d = 1 + 0.16 * (Math.sin(a * 2 + 1) * 0.6 + Math.sin(a * 3 + 4) * 0.5 + Math.sin(a * 5 + 2) * 0.3);
      return [WHIRL[0] + Math.cos(a) * (5.7 - i * 0.56) * d, WHIRL[1] + 1 - i * 0.14 + Math.sin(a) * (10 - i * 1.13) * d];
    }));
    const tone = i < 3 ? blend(shallow, water, (i + 1) / 3) : blend(water, deep, (i - 2) / 5);
    p.fill(ring, tone, WHIRL);
    p.path(ring, 0.035, blend(tone, line, 0.5), true);
  }
  // The net of light that waves draw on a sea floor.
  if (p.cut < 2) {
    const chance = dice(5);
    const net = times(22, (j) => times(11, (i): Place => [-5 + i + chance(-0.32, 0.32), j + chance(-0.32, 0.32)]));
    const light = blend(water, hex('4fb4c0'), 0.32);
    for (let j = 0; j < 22; j++) for (let i = 0; i < 11; i++) {
      const [x, z] = net[j][i];
      for (const to of [net[j][i + 1], net[j + 1]?.[i]]) {
        if (!to || [[x, z], to].some(([a, b]) => Math.abs(a) > 4.94 || b > 21.3 || b < 0.1 || (b < 5 && Math.hypot(a, b - 5) > 4.94)) || chance() < 0.25) continue;
        const bow: Place = [(x + to[0]) / 2 + chance(-0.12, 0.12), (z + to[1]) / 2 + chance(-0.12, 0.12)];
        p.path([[x, z], bow, to], chance(0.015, 0.05), light);
      }
    }
  }
  // The whirlpool sleeps in the middle of the chart until the last step.
  for (let arm = 0; arm < 6; arm++) spiral(p, WHIRL, arm, blend(deep, arm % 2 ? foam : gold, arm % 2 ? 0.3 : 0.5));
  p.circle(...WHIRL, 0.44, deep);
  for (const radius of [0.46, 2.02]) p.path(arcOf(WHIRL, radius, 0, 354, 59), 0.05, gold, true);
  // The way of the ship: gold dots and stops.
  const way = curve([[4, 0, 13.6], [2.9, 0, 13], [1.75, 0, 11.9], [1.9, 0, 10.2], [2.3, 0, 8.6], [1.5, 0, 7.4], [-0.2, 0, 7], [-1.7, 0, 7.6], [-2.8, 0, 9.1], [-3.1, 0, 10.6], [-2.3, 0, 12.2], [-0.6, 0, 12.75], [1, 0, 13.4]], 0.24);
  for (const [x, , z] of way) p.circle(x, z, 0.05, gold, 8);
  for (const share of [0, 0.17, 0.36, 0.55, 0.78, 1]) {
    const [x, , z] = way[Math.round(share * (way.length - 1))];
    p.circle(x, z, 0.17, gold, 16);
    p.circle(x, z, 0.1, deep, 12);
  }
  const fish = hex('7cc7c4');
  for (const [x, z, s] of [[1.7, 12.5, 0.5], [2.15, 12.8, 0.42], [1.75, 13.05, 0.36], [-1.9, 13.4, 0.42], [-2.35, 13.65, 0.34], [-2.6, 19.7, 0.5], [2.2, 19.4, 0.5]]) {
    p.fill(times(14, (i): Place => [x + Math.cos((i * TURN) / 14) * 0.5 * s, z + Math.sin((i * TURN) / 14) * 0.2 * s]), fish);
    p.fill([[x - 0.42 * s, z], [x - 0.8 * s, z - 0.22 * s], [x - 0.68 * s, z], [x - 0.8 * s, z + 0.22 * s]], fish);
  }
  // The gauge of depth: its needle moves.
  const [x, z] = GAUGE;
  p.circle(x, z, 1.24, gold, 40);
  p.circle(x, z, 1.13, hex('10303c'), 40);
  p.circle(x, z, 1.05, hex('efe4c8'), 40);
  for (let i = 0; i < 5; i++) p.path(arcOf(GAUGE, 0.74, 225 - 54 * i - 2, 225 - 54 * (i + 1) + 2, 8), 0.2, blend(hex('8fd8dc'), hex('0c3557'), i / 4));
  for (let i = 0; i <= 20; i++) {
    const [s, c] = [Math.sin((225 - 13.5 * i) * RAD), Math.cos((225 - 13.5 * i) * RAD)];
    p.line(x + c * (i % 4 ? 0.95 : 0.89), z - s * (i % 4 ? 0.95 : 0.89), x + c, z - s, i % 4 ? 0.025 : 0.05, hex('10303c'));
  }
}
/** One arm of the whirlpool, wide in its middle. */
function spiral(p: Painter, [x, z]: Place, arm: number, color: Color, from = 0.42, to = 1.97) {
  const steps = p.cut > 1 ? 13 : 26;
  const side = (wide: number) => times(steps + 1, (i): Place => {
    const t = i / steps;
    const [d, a] = [lerp(from, to, t ** 0.9), (arm * TURN) / 6 + 5.4 * Math.log(1 + 1.6 * t) + wide * (0.05 + 0.16 * Math.sin(t * Math.PI))];
    return [x + Math.cos(a) * d, z + Math.sin(a) * d];
  });
  const [a, b] = [side(-1), side(1)];
  for (let i = 0; i + 1 < a.length; i++) p.fill([a[i], a[i + 1], b[i + 1], b[i]], color);
}

// ---------------------------------------------------------------------------------------------------------------- what grows there

/** The head of a rivet. */
const stud = (w: Pen, x: number, y: number, z: number, size: number, lean = 0) => w.at(x, y, z, () => w.lathe(0, 0, 0, [[size, 0], [size * 0.7, size * 0.5], [0, size * 0.7]], 5), 0, lean);
/** A coral like a small tree. `far`: the same one with fewer sides, where only a wide screen shows it. */
function coral(w: Pen, chance: ReturnType<typeof dice>, x: number, y: number, z: number, size: number, color: Color, forks = w.cut ? 1 : 2, far = false) {
  const tip = blend(color, hex('fff2e0'), 0.55);
  const grow = (from: Vec3, way: Vec3, long: number, thick: number, more: number) => {
    const to: Vec3 = [from[0] + way[0] * long, from[1] + way[1] * long, from[2] + way[2] * long];
    w.use('ceramic', more ? color : blend(color, tip, 0.35), 1);
    w.tube([from, to], (t) => thick * (1 - 0.22 * t), far ? 3 : 5);
    if (!more) {
      w.use('ceramic', tip, 1);
      w.lump(...to, thick * 1.1, 1, far ? 3 : 5, 0);
      return;
    }
    const turn = chance(0, TURN);
    const count = chance() < 0.4 ? 3 : 2;
    for (let i = 0; i < count; i++) {
      const [a, lean] = [turn + (i * TURN) / count, chance(0.45, 0.8)];
      const next: Vec3 = [way[0] * 0.5 + Math.cos(a) * lean, 0.85, way[2] * 0.5 + Math.sin(a) * lean * 0.7];
      const k = 1 / Math.hypot(...next);
      grow(to, [next[0] * k, next[1] * k, next[2] * k], long * chance(0.68, 0.9), thick * 0.78, more - 1);
    }
  };
  grow([x, y, z], [0, 1, 0], 0.3 * size, 0.1 * size, forks);
}
/** Sponges: open tubes side by side. */
function sponge(w: Pen, chance: ReturnType<typeof dice>, x: number, y: number, z: number, size: number, color: Color, sides = 8) {
  for (let i = 0; i < 4; i++) {
    const [a, high, wide] = [i * 1.7 + x, chance(0.5, 1.1) * size, chance(0.13, 0.2) * size];
    w.use('ceramic', dim(color, chance(0.8, 1.1)), i);
    w.at(x + Math.cos(a) * 0.2 * size, y, z + Math.sin(a) * 0.2 * size, () => w.lathe(0, 0, 0, [[wide * 0.6, 0], [wide, high * 0.7], [wide * 1.15, high], [wide * 0.8, high], [0, high * 0.7]], sides), 0, 0.2 * Math.sin(a), -0.2 * Math.cos(a));
  }
}
/** A fan, flat, turned to the player. */
function fan(w: Pen, x: number, y: number, z: number, size: number, color: Color, turn: number) {
  w.at(x, y, z, () => {
    w.use('leaf', color, x);
    w.sheet((u, v) => {
      const a = (u - 0.5) * 2.5;
      const d = size * v * (1 + 0.08 * Math.sin(u * 25));
      return [Math.sin(a) * d, Math.cos(a) * d, 0.06 * size * Math.sin(u * 19) * v];
    }, 16, 1);
    w.use('ceramic', dim(color, 0.5), 1);
    for (let i = -3; i <= 3; i++) w.rod([0, 0, 0.03], [Math.sin(i * 0.36) * size * 0.92, Math.cos(i * 0.36) * size * 0.92, 0.05], 0.026 * size, 3);
  }, turn, -0.75);
}
function kelp(w: Pen) {
  const chance = dice(12);
  const stem = times(9, (i): Vec3 => [0.16 * Math.sin(i * 0.75), i / 8, 0.1 * Math.cos(i * 0.5)]);
  w.use('leaf', '4f7a34', 1);
  w.tube(stem, (t) => 0.02 * (1 - 0.5 * t), 3);
  for (let i = 1; i < 9; i++) for (const s of [-1, 1]) {
    const [x, y, z] = stem[i];
    const [long, turn] = [chance(0.5, 0.95) * (1.15 - 0.045 * i), chance(-0.7, 0.7)];
    w.use('leaf', blend(hex('4f9a55'), hex('d9dc5a'), chance()), i * 3 + s);
    w.sheet((u, v) => {
      const q = (v - 0.5) * 0.34 * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.92));
      return [x + s * u * long * Math.cos(turn), y + (0.24 * Math.sin(u * 2.7) * long + q) * 0.24, z + u * long * Math.sin(turn) + q * 0.5];
    }, 3, 1);
  }
}
function column(w: Pen, x: number, y: number, z: number, high: number, size: number, whole = true) {
  w.use('stone', MARBLE, x);
  w.box(x, y + 0.05 * size, z, 0.62 * size, 0.1 * size, 0.62 * size, 0.02);
  w.lathe(x, y + 0.1 * size, z, [[0.28 * size, 0], [0.235 * size, 0.06], [0.2 * size, high]], 16);
  w.use('stone', dim(MARBLE, 0.55), 2);
  for (let i = 0; i < 9; i++) {
    const [c, s] = [Math.cos((i * TURN) / 9), Math.sin((i * TURN) / 9)];
    w.rod([x + c * 0.234 * size, y + 0.18 * size, z + s * 0.234 * size], [x + c * 0.202 * size, y + high, z + s * 0.202 * size], 0.02 * size, 4);
  }
  if (!whole) return;
  w.use('stone', dim(MARBLE, 1.1), 5);
  w.lathe(x, y + 0.1 * size + high, z, [[0.2 * size, 0], [0.32 * size, 0.11 * size]], 16);
  w.box(x, y + 0.26 * size + high, z, 0.68 * size, 0.1 * size, 0.68 * size, 0.02);
}

/** Places of the kelp around the table: x, z, height. */
const FOREST = [
  [-6.6, 0.6, 4.4], [-7.5, 2.2, 5.2], [6.5, 0.2, 4.2], [7.3, 1.7, 5.4], [6.5, 4.4, 3], [7.4, 7, 3.4], [-6.4, 12.4, 1.9], [6.5, 11.6, 2], [8.4, 3.8, 4.4], [-9, 0, 5.8], [9.6, -0.4, 6],
  [-11, 3, 5], [11.6, 2.6, 5.4], [-13.4, 1, 6.2], [14, 0.4, 6.4], [-16, 4, 5], [16.8, 4.6, 5.2], [-19, 1.5, 6], [19.6, 1, 6], [12.4, 9, 3.6], [-15, 10, 3.4], [15.8, 13, 3],
] as const;

const BED = (x: number, z: number) => -0.25 + 0.14 * Math.sin(x * 0.9 + z * 0.6) + 0.1 * Math.sin(z * 1.7 - x * 0.4) - 0.13 * Math.max(0, 1.5 - z) ** 1.25;
/** The sea floor around the table, and what lies there: ruins on the left, a wreck and its garden on the right. */
function bed(w: Pen, dive = 0) {
  const rows = between(32, -15, [34, 22, 14][w.cut]);
  const wide = w.cut ? across(w.cut > 1 ? 12 : 20) : [-46, -36, ...between(-29, -5.4, 15), ...between(-4.8, 4.8, 8), ...between(5.4, 29, 15), 36, 46];
  // Sand near the table, the blue of the depths away from it: each square has its colour.
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i + 1 < wide.length; i++) {
    const [x, z] = [(wide[i] + wide[i + 1]) / 2, (rows[j] + rows[j + 1]) / 2];
    if (!w.cut && Math.abs(x) < 5 && z < 21.8 && (z > 5 || Math.hypot(x, z - 5) < 5.2)) continue;
    w.use('earth', blend(blend(SAND, w.cut > 1 && z < 2 ? FAR : ABYSS, 0.9 * smooth((Math.hypot(x, (z - 10) * 0.8) - 5) / 17)), hex('0c3a5c'), dive), 2);
    w.mesh(field([wide[i], wide[i + 1]], [rows[j], rows[j + 1]], BED, () => true));
  }
}

/** What stands outside the frame. The kelp is with `far` on the devices that let it sway. */
function around(w: Pen) {
  if (w.cut) for (let i = 0; i < FOREST.length; i++) {
    const [x, z, high] = FOREST[i];
    w.at(x, BED(x, z) - 0.1, z, () => w.scaled(0.8 + 0.05 * high, high, 0.8 + 0.05 * high, () => kelp(w)), i * 2.1);
  }
  for (const [x, z, high, size, whole] of [[-6.75, 3.7, 2.9, 1.35, 1], [-7.2, 6.4, 1.6, 1.35, 0], [-8.7, 3.2, 3.1, 1.35, 1], [-10.6, 2.7, 2.2, 1.35, 0], [-12.6, 5.6, 3, 1.35, 1]]) column(w, x, -0.2, z, high, size, whole > 0);
  w.use('stone', MARBLE, 7);
  w.at(-7.7, 3.42, 3.45, () => w.box(0, 0, 0, 3, 0.34, 0.8, 0.03), 0.25);
  w.at(-6.85, 0.1, 9.3, () => column(w, 0, 0, 0, 1.9, 1.2), 0.5, 0, 1.45);
  for (const [x, z, long, turn] of [[-10, 5.2, 4.2, 0.25], [-10.1, 5.9, 5, 0.25], [-13.5, 8.6, 2, 0.8]]) w.at(x, -0.1, z, () => w.box(0, 0, 0, long, 0.36, 0.8, 0.03), turn);
  // The ribs of an old ship.
  w.use('wood', '9a7450', 3);
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) w.tube(times(7, (k): Vec3 => [10.3 + i * 0.75, -0.3 + 2.5 * (k / 6) * (0.7 + 0.3 * Math.sin(i * 2)), 6.6 + i * 0.2 + s * 1.2 * Math.sin((k / 6) * 1.9 + 0.2)]), 0.15, 5);
  w.tube([[9.5, -0.2, 6.3], [12.5, -0.3, 7.2], [15.4, 0.5, 7.9]], 0.16, 6);
  // Rocks and corals: near the table, then wherever a wide screen shows more.
  const chance = dice(23);
  for (let i = 0; i < 62; i++) {
    const s = i % 2 ? 1 : -1;
    const far = i >= 26;
    const [x, z] = [s * (far ? chance(8, 21) : chance(6.2, 8)), far ? chance(3.5, 20) : chance(7.6, 20)];
    if (s < 0 && z < 10 && x > -14) continue; // the ruins have their room
    const y = BED(x, z);
    if (i % 3 === 1) rocks(w, [[x, z]], STONE, 0.4, 1.15, i, far ? 8 : 11);
    const [size, color] = [chance(0.8, 1.35), CORALS[i % 5]];
    if (i % 4 === 0) coral(w, chance, x + 0.4, y + 0.1, z + 0.3, size * 1.5, color, 2, far);
    else if (i % 4 === 1) sponge(w, chance, x - 0.3, y + 0.1, z + 0.35, size * 1.15, color, far ? 6 : 8);
    else if (i % 4 === 2) fan(w, x + 0.2, y + 0.1, z + 0.3, size, color, chance(-0.5, 0.5));
  }
}

// ---------------------------------------------------------------------------------------------------------------- the ship

const radiusAt = (share: number) => SHIP.wide * Math.max(0, 1 - Math.abs(share) ** 2.5) ** 0.72;
/** A place of the hull: along the axis, up around it. */
const onHull = (x: number, up: number, out = 0): Vec3 => {
  const radius = radiusAt((2 * x) / SHIP.long) + out;
  return [x, Math.sin(up) * radius, Math.cos(up) * radius];
};
/** The large window of the salon: `u` along it, `v` up. */
const pane = (u: number, v: number, out: number): Vec3 => onHull(lerp(-1.75, 1.15, u), 0.64 + (2 * v - 1) * 0.5 * Math.max(0, 1 - Math.abs(2 * u - 1) ** 5) ** 0.5, out);
const PORTS = [-3.5, -2.9, -2.3, 1.75, 2.35, 2.95, 3.5];

function hull(w: Pen) {
  const { long, wide } = SHIP;
  const count = w.cut > 1 ? 10 : 18;
  w.at(0, 0, 0, () => {
    for (let i = 0; i < count; i++) {
      const [a, b] = [-1 + (2 * i) / count, -1 + (2 * (i + 1)) / count];
      w.use('steel', dim(STEEL, 0.5 + 0.09 * ((i * 7) % 4)), i * 1.7);
      if (w.cut > 1) w.lathe(0, 0, 0, [[radiusAt(a), (a * long) / 2], [radiusAt(b), (b * long) / 2]], 26);
      else w.lathe(0, 0, 0, [[radiusAt(a) + 0.018, (a * long) / 2], [radiusAt((a + b) / 2) + 0.018, ((a + b) * long) / 4], [radiusAt(b) + 0.018, (b * long) / 2 - 0.02], [radiusAt(b) - 0.004, (b * long) / 2]], 26);
    }
  }, 0, 0, -Math.PI / 2);
  // Lines of rivets where two plates meet, on the side that is seen.
  w.use('brass', BRASS, 3);
  if (!w.cut) for (let i = 2; i < count - 1; i++) for (const up of [-0.35, 0.15, 1.2]) {
    const x = (-1 + (2 * i) / count) * long / 2 + 0.07;
    if (up > 1 || x < -1.9 || x > 1.3) stud(w, ...onHull(x, up, 0.02), 0.045, Math.PI / 2 - up);
  }
  w.tube([...times(25, (i) => pane(i / 24, 1, 0.04)), ...times(25, (i) => pane(1 - i / 24, 0, 0.04))], 0.05, 6, true);
  for (const x of PORTS) w.at(...onHull(x, 0.62), () => w.lathe(0, -0.02, 0, [[0.15, 0], [0.15, 0.06], [0.1, 0.06], [0.1, 0.02]], 14), 0, Math.PI / 2 - 0.62);
  // Platform and its rail, the cage of the pilot, the lantern.
  w.use('steel', dim(STEEL, 0.4), 5);
  w.box(0.1, wide + 0.02, 0, 4.3, 0.12, 0.62, 0.04);
  w.lathe(1.55, wide + 0.06, 0, [[0.29, 0], [0.28, 0.22], [0.18, 0.36], [0, 0.4]], 18);
  w.lathe(-1.35, wide + 0.06, 0, [[0.19, 0], [0.17, 0.1], [0.06, 0.13], [0.06, 0.2]], 14);
  w.use('brass', BRASS, 2);
  for (const s of [-1, 1]) {
    w.rod([-1.9, wide + 0.36, s * 0.27], [2.1, wide + 0.36, s * 0.27], 0.018, 5);
    for (let x = -1.9; x <= 2.11; x += 0.5) w.rod([x, wide + 0.06, s * 0.27], [x, wide + 0.36, s * 0.27], 0.018, 5);
  }
  // Spur, planes, rudder.
  w.use('steel', 'b8c4ca', 1);
  w.at(long / 2 - 0.05, 0, 0, () => w.lathe(0, -0.25, 0, [[0.14, 0], [0.09, 0.25], [0, 0.95]], 6), 0, 0, -Math.PI / 2);
  w.use('steel', dim(STEEL, 0.6), 4);
  for (const s of [-1, 1]) w.box(0.6, -0.1, s * (wide + 0.16), 0.95, 0.06, 0.5, 0.02);
  w.box(-long / 2 + 0.05, 0, 0, 0.5, 1, 0.06, 0.02);
}
/** What gives light: the salon with its organ and its lamp, the small windows, the cage. Dark until somebody has knocked. */
function windows(w: Pen) {
  w.use('matte', LIGHT);
  w.sheet((u, v) => pane(u, v, 0.022), 22, 5);
  for (const x of PORTS) w.at(...onHull(x, 0.62), () => w.lathe(0, 0, 0, [[0.102, 0], [0.095, 0.035], [0, 0.045]], 12), 0, Math.PI / 2 - 0.62);
  for (const a of [-0.9, 0, 0.9]) w.lump(1.55 + Math.sin(a) * 0.25, SHIP.wide + 0.23, Math.cos(a) * 0.25, 0.07, 1, 8, 0);
  w.use('matte', 'fff0c8');
  w.lump(...pane(0.38, 0.64, 0.05), 0.075, 1, 8, 0);
}
/** Dark shapes before the light: the bars, an organ, shelves. */
function salon(w: Pen) {
  w.use('matte', '4a2412', 1);
  for (let i = 0; i < 7; i++) w.tube([pane(0.56 + i * 0.03, 0.08, 0.035), pane(0.56 + i * 0.03, 0.36 + 0.5 * Math.sin(((i + 0.5) / 7) * Math.PI), 0.035)], 0.028, 5);
  for (const v of [0.3, 0.55]) w.tube([pane(0.07, v, 0.035), pane(0.2, v, 0.035)], 0.022, 5);
  w.use('brass', BRASS, 1);
  for (const u of [0.25, 0.5, 0.79]) w.tube(times(6, (i) => pane(u, i / 5, 0.045)), 0.026, 5);
}
/** One of the two iron shutters of the salon. */
const shutter = (side: number) => (w: Pen) => {
  w.use('steel', dim(STEEL, 0.55), side);
  w.sheet((u, v) => pane(0.5 * (u + side), v, 0.05), 12, 4);
  w.use('brass', BRASS, 1);
  for (let i = 0; i < 5; i++) for (const v of [0.12, 0.88]) stud(w, ...pane(0.5 * (0.12 + i * 0.19 + side), v, 0.06), 0.04, 1);
};
function screw(w: Pen) {
  w.use('brass', BRASS, 6);
  w.lump(0, 0, 0, 0.12, 1, 9, 0);
  for (let i = 0; i < 4; i++) w.at(0, 0, 0, () => w.at(0, 0.34, 0, () => w.scaled(0.7, 1.25, 0.2, () => w.lump(0, 0, 0, 0.24, 1, 9, 0)), 0.7), 0, (i * Math.PI) / 2);
}

/** The ramp to the hatch: plates of steel, brass rails, small lights. */
function ramp(w: Pen, path: Vec3[]) {
  const half = 0.55;
  for (let i = 0; i + 1 < path.length; i++) {
    const [p, q] = [path[i], path[i + 1]];
    const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const flat = Math.hypot(dx, dz);
    w.use('steel', dim(hex('86b0bb'), i % 2 ? 0.5 : 0.8), i);
    w.at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, () => w.box(0, -0.045, 0, half * 2 + (i < 3 ? 0.34 - i * 0.12 : 0), 0.08, Math.hypot(flat, dy) * 0.94, 0), Math.atan2(dx, dz), -Math.atan2(dy, flat));
  }
  for (const s of [-1, 1]) {
    const edge = path.map((place, i): Vec3 => {
      const [nx, nz] = sideAt(path, i);
      return [Math.min(4.12, place[0] + nx * s * half), place[1], place[2] + nz * s * half];
    }).slice(1);
    w.use('brass', BRASS, 2);
    for (const y of [0, 0.36]) w.tube(w.thin(edge).map(([x, up, z]) => [x, up + y, z]), 0.05, 6);
    edge.forEach(([x, y, z], i) => i % 3 === 0 && w.rod([x, y, z], [x, y + 0.36, z], 0.036, 5));
    path.forEach(([x, y, z], i) => {
      if (y < 0.35 || (y > 1.1 && z > -0.2) || i % 3) return; // a ball rolls under the high part
      w.use('steel', IRON, i);
      w.rod([x + s * 0.42, 0, z], [x + s * 0.42, y - 0.05, z], 0.06, 6);
    });
  }
}

// ---------------------------------------------------------------------------------------------------------------- what moves

/** What sailors took for a monster: a dome of iron plates that comes out of the sand, with a round window. */
const EYE = { at: [0, 0.6, 0.5] as Vec3, lean: 0.82 };
const DOME: [number, number][] = [[0.72, 0], [0.74, 0.1], [0.7, 0.36], [0.56, 0.68], [0.32, 0.88], [0, 0.95]];
function plates(w: Pen) {
  const chance = dice(4);
  // Each plate its own iron: two rows of them, then the top.
  const at = (turn: number, row: number, out = 0): Vec3 => {
    const [i, k] = [Math.min(DOME.length - 2, Math.floor(row)), row - Math.min(DOME.length - 2, Math.floor(row))];
    const radius = lerp(DOME[i][0], DOME[i + 1][0], k) + out;
    return [Math.sin(turn) * radius, lerp(DOME[i][1], DOME[i + 1][1], k) + out * 0.6, Math.cos(turn) * radius];
  };
  for (const [from, to, count] of [[0, 2, 7], [2, 4, 5]]) for (let i = 0; i < count; i++) {
    w.use('steel', dim(hex('7fa3af'), chance(0.62, 1.1)), i);
    w.sheet((u, v) => at(((i + u + from * 0.25) * TURN) / count, lerp(from, to, v)), 4, 2);
  }
  w.use('steel', '9fbcc5', 9);
  w.lathe(0, 0, 0, [DOME[4], DOME[5]], 16);
  w.use('brass', BRASS, 3);
  for (const row of [0.4, 2, 4]) w.tube(times(28, (i) => at((i * TURN) / 28, row, 0.005)), 0.03, 5, true);
  if (w.cut < 2) for (const [row, count] of [[1.2, 14], [3, 10]]) for (let i = 0; i < count; i++) {
    const turn = ((i + 0.5) * TURN) / count;
    w.at(0, 0, 0, () => stud(w, ...at(0, row, 0.01), 0.055, 1.1), turn);
  }
  w.at(...EYE.at, () => w.lathe(0, -0.1, 0, [[0.29, 0], [0.29, 0.14], [0.2, 0.14], [0.2, 0.09]], 20), 0, EYE.lean);
}
function shell(w: Pen, way: 1 | -1) {
  const at = (u: number, v: number, lift: number): Vec3 => {
    const a = (u - 0.5) * 2.75;
    const rib = Math.cos(a * 9);
    const d = v * (1 + 0.022 * rib);
    return [Math.sin(a) * d * 0.98, way * (0.36 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.055 * rib * v) + lift, 0.1 + Math.cos(a) * d * 0.92];
  };
  const columns = w.few(44, 24);
  w.use('ceramic', way > 0 ? 'e6c3a4' : 'b99b84', 2);
  w.sheet((u, v) => at(u, v, way * 0.05), columns, 5);
  w.use('ceramic', 'f9dfe0', 4);
  w.sheet((u, v) => at(u, v * 0.98, 0), columns, 4);
  w.use('ceramic', '9a63d8', 6, 0.12);
  w.tube(times(columns + 1, (i) => at(i / columns, 0.95, 0)), 0.055, 5);
}
function jelly(color: string) {
  return (w: Pen) => {
    const base = hex(color);
    const pale = blend(base, hex('ffffff'), 0.35);
    w.use('ceramic', base, 1, 0.2);
    w.lathe(0, 0, 0, [[0.34, 0.6], [0.56, 0.5], [0.66, 0.58], [0.64, 0.76], [0.54, 0.98], [0.36, 1.14], [0.16, 1.21], [0, 1.23]], 22);
    w.use('matte', blend(base, hex('ffffff'), 0.6), 1, 0.5);
    if (w.cut < 2) for (let i = 0; i < 5; i++) w.at(Math.cos(i * TURN / 5) * 0.27, 1.13, Math.sin(i * TURN / 5) * 0.27, () => w.scaled(1, 0.4, 1, () => w.lump(0, 0, 0, 0.1, 1, 6, 0)));
    w.use('ceramic', pale, 2, 0.3);
    w.tube(times(w.cut > 1 ? 14 : 28, (i): Vec3 => [Math.cos((i * TURN) / (w.cut > 1 ? 14 : 28)) * 0.62, 0.55 + 0.05 * Math.cos(i * 1.57), Math.sin((i * TURN) / (w.cut > 1 ? 14 : 28)) * 0.62]), 0.055, 4, true);
    for (let i = 0; i < 9; i++) {
      const a = (i * TURN) / 9;
      w.tube(w.thin(times(5, (k): Vec3 => [Math.cos(a + 0.1 * Math.sin(k * 2 + i)) * (0.5 - 0.02 * k), 0.56 - k * 0.12, Math.sin(a + 0.1 * Math.sin(k * 2 + i)) * (0.5 - 0.02 * k)]), 1), (t) => 0.055 - 0.03 * t, 4);
    }
  };
}
/** Fingers in a cup. */
function anemone(w: Pen) {
  w.use('ceramic', 'd9527a', 2);
  w.lathe(0, 0, 0, [[0.5, 0], [0.4, 0.16], [0.46, 0.36], [0.34, 0.42], [0, 0.36]], 18);
  const fingers = w.few(28, 14);
  for (let i = 0; i < fingers; i++) {
    const [a, d] = [i * 2.399, Math.sqrt((i + 0.5) / fingers)];
    const [c, s, high] = [Math.cos(a) * d, Math.sin(a) * d, 0.62 - 0.22 * d * d];
    w.use('ceramic', blend(hex('5fae4c'), hex('b9e06a'), 0.3 + 0.4 * (i % 3) / 2), i);
    w.tube([[c * 0.36, 0.34, s * 0.36], [c * 0.52, 0.34 + high * 0.6, s * 0.52], [c * 0.72, 0.34 + high, s * 0.72]], (t) => 0.085 - 0.02 * t, 4);
    w.use('ceramic', 'f3ffb0', 1, 0.35);
    w.lump(c * 0.72, 0.34 + high, s * 0.72, 0.09, 1, 5, 0);
  }
}
/** An arm of the squid along a line, its suckers turned to the player. */
function limb(w: Pen, places: readonly Vec3[], thick: number, thin: number, step: number) {
  const line = curve(places, step);
  const last = line.length - 1;
  const wide = (t: number) => lerp(thick, thin, t ** 0.85);
  w.use('ceramic', SKIN, 2);
  w.tube(line, wide, 8);
  w.use('ceramic', LIPS, 3);
  if (w.cut < 2) for (let i = 1; i < last; i++) {
    const [r, [nx, nz]] = [wide(i / last), sideAt(line, i)];
    const [x, y, z] = line[i];
    for (const s of [-0.4, 0.4]) w.at(x + s * r * Math.abs(nz) * 0.9, y + s * r * Math.abs(nx) * 0.5, z + r * 0.86, () => w.lathe(0, 0, 0, [[r * 0.36, 0], [r * 0.3, r * 0.12], [0, r * 0.03]], 7), 0, Math.PI / 2);
  }
}
function squid(w: Pen) {
  w.use('ceramic', SKIN, 4);
  w.at(0, 0, 0, () => w.scaled(1, 1.75, 0.9, () => w.lump(0, 0.75, 0, 1.15, 6, 20, 0.05)), 0, 0, 0.12);
  w.use('ceramic', dim(SKIN, 1.35), 5);
  if (w.cut < 2) for (let i = 0; i < 9; i++) w.lump(Math.sin(i * 2.4) * 0.7, 1.6 + (i % 5) * 0.32, 0.86 - 0.06 * (i % 5), 0.1 + 0.03 * (i % 3), 1, 6, 0);
  for (const s of [-1, 1]) {
    w.use('ceramic', 'ffe9b0', 1, 0.5);
    w.lump(s * 0.62, 0.55, 0.78, 0.36, 1, 14, 0);
    w.use('ceramic', '10131c', 1);
    w.at(s * 0.58, 0.53, 1.1, () => w.scaled(1.5, 0.75, 0.4, () => w.lump(0, 0, 0, 0.16, 1, 10, 0)));
  }
}
function fishOf(w: Pen) {
  w.use('steel', 'bfe6e4', 1, 0.1);
  w.scaled(1.7, 0.75, 0.36, () => w.lump(0, 0, 0, 0.11, 1, 6, 0)); // some pixels long, twenty of them
  w.sheet((u, v) => [0.15 + u * 0.14, (v - 0.5) * (0.05 + 0.2 * u), 0], 1, 1);
}

/** Without the lights there is no backdrop either: the water behind the ship, from the surface down. */
const water = (from: string, to: string) => (w: Pen) => times(12, (i) => {
  const [top, low] = [15 - i * 1.6, 15 - (i + 1) * 1.6];
  w.use('matte', blend(hex(from), hex(to), i / 11), 1);
  w.mesh(soup([-60, top, -14, 60, top, -14, 60, low, -14, -60, low, -14], times(12, (k) => (k % 3 === 1 ? 1 : 0)), [0, 3, 2, 0, 2, 1]));
});

/** Shafts of light that fall from the surface, on an upright sheet: some thin veils on each other. */
function rays(veils: number): Mesh {
  const chance = dice(77);
  const points: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i < 17; i++) {
    const [x, wide, low] = [-22 + i * 2.7 + chance(-1, 1), chance(0.35, 1.1), -6];
    for (let k = 1; k <= veils; k++) {
      const first = points.length / 3;
      const [top, foot] = [wide * 0.45 * (k / veils), wide * (0.4 + k / veils)];
      points.push(x - top, 13, 0, x + top, 13, 0, x + 7 + foot, low, 0, x + 7 - foot, low, 0);
      indices.push(first, first + 3, first + 2, first, first + 2, first + 1);
    }
  }
  return soup(points, points.map((_, i) => (i % 3 === 2 ? 1 : 0)), indices);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const JELLIES = [['jelly1', 'ff4f9e'], ['jelly2', '6f82ff'], ['jelly3', '22d3e0']] as const;
const RAY: [number, number, number, number] = [0.6, 1, 0.94, 0.05];
const GLASS: Color = [0.62, 0.95, 1, 0.34];
const BUBBLE: Color = [0.62, 0.95, 1, 0.75];
const FOAM: Color = [0.8, 1, 1, 0.5];
const WARM: [number, number, number, number] = [1, 0.62, 0.25, 0];
const NACRE = hex('fbf6ee');
const PINK: Color = [1, 0.85, 0.95, 0.5];
const BEAM: [number, number, number, number] = [0.75, 1, 1, 0];

export function twentyThousandLeagues(world: World): Scenery {
  const { byId } = world;
  const plateOf = (id: string) => {
    const [a, b] = byId[id].def.p!;
    return { id, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, turn: Math.atan2(a[1] - b[1], b[0] - a[0]) };
  };
  const arms = ['arm1', 'arm2', 'arm3', 'arm4'].map(plateOf);
  const [garden, flower] = ['coral', 'anemone'].map(plateOf);
  const [x0, z0] = byId.plates.def.at!;
  const hump = { x: x0, z: z0 };
  const jellies = JELLIES.map(([id, color]) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], show: model(id, jelly(color)) }));
  const tube = curve(byId.lock.def.path!, 0.24).filter(([, y]) => y > 0.86);
  // Drawn as rocks.
  const [, clamRocks] = world.table.walls!.map(({ p }) => p);
  /** The glass of the lock and the light of the surface, made at the first frame that needs them: without the lights of the scene, then with them. */
  const glasses: Mesh[] = [];
  const shafts: Mesh[] = [];
  const salonLamp = { at: [-0.4, 2, 1.4] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 1.7 };
  const pearlLamp = { at: [-2.95, 0.9, 6.7] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 0.7 };

  const show = {
    windows: model('windows', windows), left: model('shutter left', shutter(0)), right: model('shutter right', shutter(1)), screw: model('screw', screw),
    plates: model('plates', plates),
    eye: model('eye', (w) => {
      w.use('matte', 'ffe08a');
      w.lathe(0, 0, 0, [[0.2, 0], [0.14, 0.05], [0, 0.07]], 16);
      w.use('matte', '1a1410');
      w.lump(0, 0.05, 0, 0.07, 1, 8, 0);
    }),
    lid: model('lid', (w) => {
      w.use('steel', '9dbdc6', 1);
      w.lathe(0, 0, 0, [[0.23, 0], [0.21, 0.04], [0, 0.07]], 16);
    }),
    shell: model('shell', (w) => shell(w, 1)),
    coral: model('coral', (w) => {
      const chance = dice(8);
      for (let i = 0; i < 5; i++) coral(w, chance, -0.56 + i * 0.28, 0, -0.16 - 0.14 * (i % 2), chance(1.25, 1.55), CORALS[[0, 1, 2, 0, 4][i]]);
      w.use('stone', STONE, 3);
      for (let i = 0; i < 5; i++) w.at(-0.56 + i * 0.28, 0, -0.14, () => w.scaled(0.2, 0.16, 0.2, () => w.lump(0, 0, 0, 1, i, 8, 0.2)));
      w.use('brass', BRASS, 1);
      w.rod([-0.74, 0.3, 0.03], [0.74, 0.3, 0.03], 0.045);
    }),
    anemone: model('anemone', anemone),
    arm: model('arm', (w) => limb(w, [[-0.3, -0.3, 0], [-0.31, 0.2, 0], [-0.24, 0.62, 0], [0.04, 0.86, 0], [0.28, 0.7, 0.02], [0.24, 0.46, 0.05], [0.08, 0.5, 0.07]], 0.19, 0.07, 0.16)),
    limb: model('limb', (w) => limb(w, [[0, -3, 0], [-0.5, 0.2, 0.1], [0.1, 1.9, 0.8], [1.2, 1.7, 1.9], [1.5, 0.6, 2.7], [1.05, -0.2, 3], [0.5, 0, 3.1], [0.6, 0.5, 3]], 0.42, 0.08, [0.45, 0.72, 0.8][w.cut])),
    squid: model('squid', squid),
    fish: model('fish', fishOf),
    kelp: model('kelp', kelp),
    clear: model('clear water', water('d9f5e6', '2f97a2')), dark: model('dark water', water('3f9fae', '0b3a56')),
    // Without the lights of the scene, the sand itself has the blue of the deep.
    shallow: model('clear sand', (w) => bed(w)), sunk: model('dark sand', (w) => bed(w, 0.62)),
    needle: model('needle', (w) => {
      w.use('enamel', 'd8361f', 1);
      w.slab([[0.84, 0], [0, 0.085], [-0.3, 0], [0, -0.085]], 0.03, 0.03, 0.01);
      w.use('brass', BRASS, 1);
      w.lathe(0, 0.03, 0, [[0.14, 0], [0.12, 0.04], [0, 0.05]], 14);
    }),
    whirl: model('whirl', (w) => {
      const p = new Painter(w.cut);
      p.circle(0, 0, 2, hex('083a58'), 40);
      for (let arm = 0; arm < 6; arm++) spiral(p, [0, 0], arm, hex(arm % 2 ? '7fe3e6' : 'e9fbf8'), 0.3, 1.98);
      p.circle(0, 0, 0.44, hex('020c16'), 24);
      p.draw(w, 'satin', 0.0004, 0.12);
    }),
    foam: model('foam', (w) => {
      w.use('ceramic', 'f2ffff', 1, 0.25);
      for (let arm = 0; arm < 3; arm++) w.tube(times(15, (i): Vec3 => {
        const [a, d] = [arm * (TURN / 3) + i * 0.13, 1.92 - i * 0.05];
        return [Math.cos(a) * d, 0.02, Math.sin(a) * d];
      }), (t) => 0.02 + 0.075 * Math.sin(Math.PI * t), 6);
    }),
  };

  /** Seconds since the step `n` was done, or -1. */
  const since = (view: TableView, n: number) => (view.told >= 0 ? (n === 3 ? view.told : ENDED) : view.step > n ? (view.step === n + 1 ? view.since : ENDED) : -1);

  return {
    mood: LAGOON, lamps: [salonLamp, pearlLamp], trail: hex('8fe8f2'), colors, bubbles: true,
    moodAt: (view) => MOODS[Math.round(DEPTHS * depth(view))],
    shine: (view) => 0.2 + 0.2 * depth(view),
    covered: 12,
    parts: ['hatch', 'salon', 'lock', 'plates', 'clam', 'pearl', 'jelly1', 'jelly2', 'jelly3', 'arm1', 'arm2', 'arm3', 'arm4', 'swirl', 'maelstrom', 'coral', 'anemone'],
    floor: chart,
    shoulders(w) {
      const chance = dice(3);
      for (const m of [-1, 1]) {
        const x = m < 0 ? -4.62 : 3.82;
        coral(w, chance, x, 0.42, 13.75, 1.25, CORALS[m < 0 ? 1 : 3]);
        sponge(w, chance, x, 0.42, 14.75, 0.62, CORALS[m < 0 ? 2 : 4]);
        fan(w, x, 0.42, 15.9, 0.42, CORALS[m < 0 ? 3 : 0], m * 0.3);
      }
    },
    still(w) {
      if (w.cut < 2) bed(w);
      // The frame of a ship: iron ribs with their rivets.
      const rib = (x: number, z: number, turn: number) => w.at(x, 0, z, () => {
        w.use('brass', COPPER, x + z);
        w.box(0, 0.46, 0, 0.7, 0.94, 0.3, 0);
        w.use('brass', BRASS, 1);
        if (w.cut < 2) for (const dx of [-0.2, 0.2]) w.lathe(dx, 0.93, 0, [[0.085, 0], [0.065, 0.05], [0, 0.07]], 7);
      }, turn);
      for (const s of [-1, 1]) for (let z = 6.4; z < 20.6; z += 2.35) rib(s * 5.37, z, 0);
      for (let a = 14; a < 170; a += 19) rib(Math.cos(a * RAD) * 5.37, 5 - Math.sin(a * RAD) * 5.37, a * RAD);

      const { table } = world;
      plainWalls(w, { ...world, table: { ...table, walls: table.walls!.filter(({ p }) => p !== clamRocks) } }, { colors });
      const chance = dice(8);
      // Low rocks along the walls: x, z, and the way of the wall. Thin, so that the ball has its room on both sides.
      const reef: [number, number, number][] = [
        ...[5.2, 5.9, 6.6, 7.3, 8].map((z): [number, number, number] => [-4, z, 90]), [-3.86, 8.6, -56], [-3.6, 8.98, -56],
        ...times(6, (i): [number, number, number] => [Math.cos((172 - i * 8) * RAD) * 4, 5 - Math.sin((172 - i * 8) * RAD) * 4, 82 - i * 8]),
      ];
      for (let i = 0; i + 1 < clamRocks.length; i++) {
        const [[ax, az], [bx, bz]] = [clamRocks[i], clamRocks[i + 1]];
        const [count, turn] = [Math.ceil(Math.hypot(bx - ax, bz - az) / 0.5), Math.atan2(az - bz, bx - ax) / RAD];
        for (let k = 0; k < count; k++) reef.push([lerp(ax, bx, (k + 0.5) / count), lerp(az, bz, (k + 0.5) / count), turn]);
      }
      reef.forEach(([x, z, turn], i) => {
        w.use('stone', blend(STONE, hex('3d6470'), chance()), chance(0, 50));
        w.at(x, 0, z, () => w.scaled(0.36, 0.42, 0.15, () => w.lump(0, 0.3, 0, 0.8, i, 9, 0.15)), turn * RAD);
        if (w.cut > 1 && i % 4) return;
        if (i % 2 === 0) coral(w, chance, x, 0.4, z, chance(0.7, 0.95), CORALS[i % 5], 1);
        else if (i % 4 === 1) sponge(w, chance, x, 0.4, z, 0.34, CORALS[(i + 1) % 5]);
      });
      // The gate of Atlantis.
      column(w, -5.14, 0, 6.4, 0.95, 0.5);
      column(w, -3.96, 0, 6.4, 0.95, 0.42);
      w.use('stone', MARBLE, 7);
      w.box(-4.53, 1.2, 6.4, 1.6, 0.18, 0.36, 0.03);

      w.at(SHIP.x, SHIP.y, SHIP.z, () => {
        hull(w);
        salon(w);
      }, SHIP.turn);
      ramp(w, curve(byId.hatch.def.path!, 0.3));
      // The hoops of the glass tube, and its feet on the frame.
      w.use('brass', BRASS, 4);
      for (let i = 1; i < tube.length; i += w.cut > 1 ? 10 : 6) {
        const [[x, y, z], [nx, nz]] = [tube[i], sideAt(tube, i)];
        w.tube(times(14, (k): Vec3 => [x + nx * 0.42 * Math.cos((k * TURN) / 14), y + 0.34 + 0.42 * Math.sin((k * TURN) / 14), z + nz * 0.42 * Math.cos((k * TURN) / 14)]), 0.036, 4, true);
        if (i % 12 === 1 && z > 2) w.rod([x - 0.4, y + 0.3, z], [-5.2, 0.84, z], 0.05);
      }
      for (const s of [-1, 1]) w.tube(w.thin(tube.map(([x, y, z], i): Vec3 => [x + sideAt(tube, i)[0] * 0.42 * s, y + 0.34, z + sideAt(tube, i)[1] * 0.42 * s])), 0.03, 5);
      // Where the jellyfish stand, and the lower half of the clam.
      for (const { x, z } of jellies) {
        w.use('brass', BRASS, 1);
        w.lathe(x, 0, z, [[0.6, 0], [0.6, 0.05], [0.5, 0.08], [0.46, 0.04]], 24);
      }
      w.at(...CLAM, () => w.scaled(...VALVE, () => shell(w, -1)), 0.36);
      const [[ax, az], [bx, bz]] = byId.clam.def.p!;
      w.use('ceramic', 'b79be0', 3);
      w.tube(times(7, (i): Vec3 => [lerp(ax, bx, i / 6), 0.03, lerp(az, bz, i / 6)]), 0.07, 5);
    },
    around,
    far: {
      // The rays hang still in a still picture, and get weaker with the depth.
      state: (view) => Math.round(10 * depth(view)),
      draw(r, view) {
        const { time, told } = view;
        const deep = depth(view);
        const plain = r.level === 'plain';
        if (plain) for (const part of deep > 0.5 ? [show.dark, show.sunk] : [show.clear, show.shallow]) part(r);
        else if (r.level !== 'low') for (let i = 0; i < FOREST.length; i++) {
          const [x, z, high] = FOREST[i];
          r.push();
          r.translate(x, BED(x, z) - 0.1, z);
          r.rotateY(i * 2.1);
          r.rotateZ(0.07 * Math.sin(time * 0.7 + i));
          r.scale(0.8 + 0.05 * high, high, 0.8 + 0.05 * high);
          show.kelp(r);
          r.pop();
        }
        // Light that falls from the surface; it turns with the sea at the end.
        const light = (shafts[plain ? 0 : 1] ??= rays(plain ? 2 : 5));
        const [wild, squall] = [since(view, 2), smooth(since(view, 2) / 2)];
        for (let i = 0; i < 2; i++) {
          r.push();
          r.translate((i ? 1.3 : 0) + Math.sin(time * 0.17 + i * 2) * 0.7, 0, i ? -4.6 : -7);
          if (wild >= 0 && told < 0) r.rotateZ(0.1 * squall * Math.sin(time * 0.9 + i));
          r.material('matte');
          r.glow(0.9);
          RAY[3] = lerp(0.075, 0.032, deep) * (0.8 + 0.2 * Math.sin(time * 0.5 + i * 2.4)) * (plain ? 2.5 : 1);
          r.mesh(light, 0, 0, 0, RAY);
          r.pop();
        }
      },
    },
    draw(r, view) {
      const { time, told } = view;
      const deep = depth(view);
      const knocked = view.left('plates') === 0 || view.step > 0 || told >= 0 ? 1 : 0;
      const plain = r.level === 'plain';

      // The ship: its lights come on when somebody has knocked, and the shutters of the salon open when it dives.
      const inside = view.riding('salon');
      const lit = knocked * (0.5 + 0.5 * deep);
      const open = view.step > 0 || told >= 0 ? 1 : knocked && inside ? aboard(view, inside.wait / 0.7) : 0;
      r.push();
      r.translate(SHIP.x, SHIP.y, SHIP.z);
      r.rotateY(SHIP.turn);
      r.push();
      r.glow(1.05 * lit);
      show.windows(r);
      r.pop();
      for (const s of [-1, 1]) {
        r.push();
        r.translate(s * 1.28 * open, 0, 0);
        r.scale(1, 1 + 0.02 * open, 1 + 0.02 * open);
        (s < 0 ? show.left : show.right)(r);
        r.pop();
      }
      r.push();
      r.translate(-SHIP.long / 2 - 0.3, 0, 0);
      r.rotateX(time * (inside ? 6 : 1.4));
      show.screw(r);
      r.pop();
      // The lantern, and its beam: it turns to the left when a shadow passes.
      const search = smooth(since(view, 1));
      r.halo(-1.35, SHIP.wide + 0.42, 0, 1.7 + 0.9 * deep, BUBBLE);
      BEAM[3] = 0.16 * knocked * (0.35 + 0.65 * deep);
      for (let i = 1; i < 12; i++) r.halo(-1.35 + lerp(1, -1, search) * i * 0.62, SHIP.wide + 0.42 + i * lerp(0.05, 0.1, search), 0.02 * i, 0.55 + i * 0.16, BEAM);
      r.pop();
      WARM[3] = 0.42 * lit * (0.4 + 0.6 * open);
      r.halo(-0.35, 2.1, 0.5, 4.6, WARM);
      for (let i = 0; i < 3; i++) salonLamp.color[i] = [2.4, 1.25, 0.42][i] * lit * (0.25 + 0.75 * open);

      // The squid: shapes in the haze behind the ship, then its arms over it, then nothing.
      const near = told >= 0 ? 0 : view.step === 2 ? smooth(view.since / 1.4) : view.step === 3 ? 1 - smooth(view.since / 1.8) : 0;
      // Far away at first: 1 in the second step, then it comes.
      const away = view.step === 1 && told < 0 ? 1 : 1 - near;
      const risen = view.step === 1 && told < 0 ? smooth(view.since / 3) : near;
      if (risen > 0) {
        r.push();
        r.translate(0.8 * away, -6.5 * (1 - risen) - 2.4 * away, -7 * away * risen);
        r.push();
        r.translate(-1.5 + 0.1 * Math.sin(time * 0.4), 2.1 + 0.12 * Math.sin(time * 0.7), -3.2);
        r.scale(1.05);
        show.squid(r);
        r.pop();
        for (let i = 0; i < 4; i++) {
          r.push();
          r.translate([-5, -2.6, 1.6, 4.6][i], [1.9, 2.5, 2.6, 1.7][i] + 0.1 * Math.sin(time * 0.8 + i * 1.7), [-1.6, -2.7, -2.7, -2][i]);
          r.rotateY([0.35, -0.3, -0.5, 2.4][i] + 0.08 * Math.sin(time * 0.6 + i));
          r.rotateZ(0.06 * Math.sin(time * 0.9 + i * 2));
          r.scale([0.95, 1, 0.9, 0.85][i]);
          show.limb(r);
          r.pop();
        }
        r.pop();
      }

      // Life around: a shoal, bubbles.
      if (r.level === 'high' || r.level === 'medium') {
        for (let i = 0; i < 20; i++) {
          const a = time * 0.16 + i * 0.11 + (i % 5) * 0.03;
          r.push();
          r.translate(5.2 + Math.cos(a) * (4.4 + (i % 4) * 0.35), 4.1 + 0.5 * Math.sin(a * 2 + i) + (i % 3) * 0.28, -3.6 + Math.sin(a) * 1.6);
          r.rotateY(Math.PI / 2 - a);
          show.fish(r);
          r.pop();
        }
      }
      const rush = inside && knocked && view.step === 0 ? 1 : told >= 0 ? 1 - smooth((told - 1.6) / 1.5) : 0;
      for (let i = 0; i < 16 + 30 * rush; i++) {
        const [x, z] = i < 16 ? [((i * 37) % 13) - 6.5, -1.8 + ((i * 17) % 40) / 10 - 1.2] : [((i * 29) % 97) / 9 - 5.4, ((i * 13) % 60) / 10 - 1];
        const up = (((i * 0.618) % 1) + time * (i < 16 ? 0.07 + (i % 4) * 0.02 : 0.5)) % 1;
        r.halo(x + 0.12 * Math.sin(time * 2 + i), 0.4 + 5.6 * up, z, 0.14 + 0.05 * (i % 3), BUBBLE);
      }

      // The back of the monster: a light runs over it at each knock, then an eye opens.
      const knock = view.age('plates');
      r.push();
      r.translate(hump.x, 0, hump.z);
      r.scale(1.5 - squash(knock) / 2, squash(knock), 1.5 - squash(knock) / 2);
      r.glow(0.3 * left(knock, 0.4));
      show.plates(r);
      r.push();
      r.translate(...EYE.at);
      r.rotateX(EYE.lean);
      r.push();
      r.glow(0.9 * knocked);
      show.eye(r);
      r.pop();
      const lift = knocked * (view.step === 0 ? smooth(view.reached('plates') / 0.4) : 1);
      r.translate(0.36 * lift, 0.05, -0.1 * lift);
      r.rotateY(-1.4 * lift);
      show.lid(r);
      r.pop();
      r.pop();
      if (knock < 0.4) for (let i = -2; i <= 2; i++) r.halo(hump.x + i * 0.3, 0.8, hump.z, 1, FOAM);
      if (knocked) r.halo(hump.x, 0.75, hump.z + 0.5, 1.7, FOAM);

      for (let i = 0; i < jellies.length; i++) {
        const { id, x, z, show: bell } = jellies[i];
        const age = view.age(id);
        const size = squash(age);
        r.push();
        r.translate(x, 0.04 * Math.sin(time * 1.3 + i * 2) + 0.03, z);
        r.scale(1.5 - size / 2, size, 1.5 - size / 2);
        r.rotateY(i + 0.2 * Math.sin(time * 0.5 + i));
        r.glow(0.12 * deep + 0.5 * left(age, 0.25));
        bell(r);
        r.pop();
      }

      // The clam opens on its pearl.
      const shut = view.up('clam');
      const wide = lerp(54, 11, shut) * RAD + tremble(view.age('clam'));
      const glow = 1 - shut;
      r.push();
      r.translate(...CLAM);
      r.rotateY(0.36);
      r.scale(...VALVE);
      r.push();
      r.translate(0, 0.1, 0);
      r.rotateX(-wide);
      show.shell(r);
      r.pop();
      if (glow > 0) { // nothing of it is seen in a shut shell, as in the flat view
        r.translate(0, 0.14, 0.56);
        r.glow(0.15 + 0.4 * glow);
        r.material('ceramic', 1);
        r.scale(0.26);
        r.mesh(BEADS[cutOf(r.level)], 0, 0, 0, NACRE);
      }
      r.pop();
      if (glow > 0) r.halo(-3.05, 0.45, 6.15, 2.6 * glow, PINK);
      for (let i = 0; i < 3; i++) pearlLamp.color[i] = [1.2, 0.95, 1.05][i] * glow;

      const [struck, petted] = [view.age('coral'), view.age('anemone')];
      r.push();
      r.translate(garden.x, 0, garden.z);
      r.rotateY(garden.turn + Math.PI);
      r.rotateX(-0.6 * tilt(struck));
      r.scale(1, 1 + 0.12 * arch(struck / 0.5), 1);
      r.glow(0.35 * left(struck, 0.5));
      show.coral(r);
      r.pop();
      for (let i = 0; i < 3; i++) {
        const along = (i - 1) * 0.44 + 0.05;
        r.push();
        r.translate(flower.x + along * Math.cos(flower.turn) + 0.09, 0, flower.z - along * Math.sin(flower.turn) - 0.29);
        r.rotateY(i * 2);
        r.rotateX(0.05 * Math.sin(time * 1.1 + i * 2));
        const size = [0.56, 0.62, 0.44][i] * (2 - squash(petted));
        r.scale(size, size * squash(petted) ** 3, size);
        r.glow(0.3 * left(petted, 0.2));
        show.anemone(r);
        r.pop();
      }

      // Four arms come out of the floor. One that is pushed back bends away, then goes.
      for (let i = 0; i < arms.length; i++) {
        const { id, x, z, turn } = arms[i];
        const up = view.up(id);
        if (up <= 0) continue;
        r.push();
        r.translate(x, -1.3 * (1 - up), z);
        r.rotateY(turn);
        r.rotateX(-25 * RAD * (view.on(id) ? 0 : 1 - up) + 0.05 * Math.sin(time * 1.6 + i * 2));
        r.scale(1.18);
        show.arm(r);
        r.pop();
      }

      // The gauge goes from the lagoon to the deep, and mad in the whirlpool.
      r.push();
      r.translate(GAUGE[0], 0.03, GAUGE[1]);
      r.rotateY(needle(view));
      show.needle(r);
      r.pop();
      if (view.on('swirl')) {
        const grown = smooth(view.since / 0.8);
        r.push();
        r.translate(WHIRL[0], 0.03, WHIRL[1]);
        r.scale(grown, 1, grown);
        r.push();
        r.rotateY(-time * 2.2);
        show.whirl(r);
        r.pop();
        for (let i = 0; i < 2; i++) {
          r.push();
          r.rotateY(-time * (3 + i * 1.6));
          r.scale(1 - 0.42 * i, 1, 1 - 0.42 * i);
          show.foam(r);
          r.pop();
        }
        r.pop();
      }

      // The glass of the lock is drawn last: it is seen through.
      let glass = glasses[plain ? 0 : 1];
      if (!glass) {
        const points: number[] = [];
        const normals: number[] = [];
        const indices: number[] = [];
        const sides = plain ? 6 : 10;
        const line = tube.filter((_, i) => i % (plain ? 4 : 2) === 0 || i === tube.length - 1);
        line.forEach(([x, y, z], i) => {
          const [nx, nz] = sideAt(line, i);
          for (let k = 0; k < sides; k++) {
            const [c, s] = [Math.cos((k * TURN) / sides), Math.sin((k * TURN) / sides)];
            points.push(x + nx * 0.4 * c, y + 0.34 + 0.4 * s, z + nz * 0.4 * c);
            normals.push(nx * c, s, nz * c);
            if (i === 0) continue;
            const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)];
            indices.push(a - sides, a, b, a - sides, b, b - sides);
          }
        });
        glass = glasses[plain ? 0 : 1] = soup(points, normals, indices);
      }
      r.push();
      r.material('glass');
      r.glow(0.1);
      r.mesh(glass, 0, 0, 0, GLASS);
      r.pop();
    },
    icon(w, step) {
      w.use('enamel', 'f7e3b4', 1);
      if (step === 0) {
        w.slab(times(20, (i): Place => [Math.cos((i * TURN) / 20) * 0.42, Math.sin((i * TURN) / 20) * 0.2]), 0.02, 0.05, 0.015);
        w.use('enamel', '16202c', 1);
        w.cylinder(0, 0.06, 0, 0.12, 0.04);
      } else if (step === 1) {
        w.use('enamel', 'f2a8a0', 1);
        for (let i = -2; i <= 2; i++) w.at(0, 0.03, 0.3, () => w.slab([[-0.03, 0], [0.03, 0], [0.11, -0.56], [0, -0.66], [-0.11, -0.56]], 0, 0.05, 0.015), -i * 0.4);
        w.use('ceramic', 'fff8ee', 1, 0.3);
        w.lump(0, 0.08, 0.06, 0.13, 1, 10, 0);
      } else if (step === 2) {
        w.use('enamel', 'e8604c', 1);
        w.tube(times(16, (i): Vec3 => [Math.sin(i * 0.42) * (0.34 - i * 0.012), 0.05, 0.36 - i * 0.045]), (t) => 0.12 - 0.08 * t, 7);
      } else for (let arm = 0; arm < 3; arm++) w.tube(times(12, (i): Vec3 => [Math.cos(arm * 2.09 + i * 0.27) * (0.06 + i * 0.03), 0.05, Math.sin(arm * 2.09 + i * 0.27) * (0.06 + i * 0.03)]), (t) => 0.03 + 0.03 * Math.sin(Math.PI * t), 6);
    },
    settled(view) {
      let state = view.up('clam') > 0.5 ? 1 : 0;
      for (let i = 0; i < arms.length; i++) if (view.on(arms[i].id)) state += 2 << i;
      return state + (view.step > 0 ? 32 : 0);
    },
  };
}
