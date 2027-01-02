/**
 * The nine worlds: a toy of carved and painted wood on the ice of a fjord. A great ash stands behind the arch, and its nine globes light up as the story
 * goes; a hammer is the third flipper, a bridge of seven colours brings the ball to it, a serpent holds the table in its coils. From section 10.7 of
 * docs/PINBALL.md. No runic letters, and the hammer of the old texts, short in the handle.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import { sheet } from '../../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import { arcOf, clamp, cutOf, dice, eyes, hex, hourOf, lerp, moodsOf, Painter, type Pen, sideAt, skyOf, snow, stand, stars, times, TURN, upright } from '../kit';
import { arch, hour, left, smooth, squash, stands, tilt } from '../motion';
import { curve, type World } from '../physics';
import type { Place } from '../tables/types';
import { colored, COILS, flash, gallops, GLOBES, heaves, howls, lifts, lit, RAINBOW, RUNES, shines, SKIES, stride, WORLDS } from './norse-myths.journey';
import { BARK, DEEP, figure, type FigureName, GOLD, GREEN, ice, ICE, interlace, IRON, LIGHTS, limb, NIGHT, RED, sign, SNOW, STONE, world as globe } from './norse-myths.paint';
import type { Scenery } from './types';

// ---------------------------------------------------------------------------------------------------------------- light

const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [-0.35, 0.84, -0.4], [1.65, 2.05, 2.1], [0.32, 0.44, 0.48], [-0.1, 0.25], [0.12, 0.5, 0.32], 1.06, 0.2),
  hourOf(SKIES[1], [0.5, 0.72, -0.42], [2.6, 2, 1.75], [0.5, 0.42, 0.52], [0.25, 0.1], [0.6, 0.3, 0.24], 0.84, 0.1),
  hourOf(SKIES[2], [-0.5, 0.78, -0.36], [1.4, 1.85, 1.75], [0.32, 0.44, 0.46], [-0.2, 0.2], [0.16, 0.26, 0.22], 1, 0.22),
  hourOf(SKIES[3], [0.4, 0.8, -0.4], [1.45, 1.7, 2.3], [0.34, 0.38, 0.54], [0.3, 0.32], [0.3, 0.34, 0.5], 1.04, 0.24),
  hourOf(SKIES[4], [-0.3, 0.86, -0.36], [2, 2.25, 2], [0.4, 0.5, 0.5], [0, 0.25], [0.2, 0.62, 0.42], 1, 0.12),
], STEPS);
/** The dark theme: a night of northern lights at every step, and the embers of the forge. */
const EVENING: Mood = {
  ...hourOf(SKIES[0], [-0.35, 0.84, -0.4], [0.62, 0.95, 1], [0.2, 0.32, 0.38], [-0.1, 0.25], [0.2, 0.9, 0.55], 0.85, 0.4),
  rim: { direction: [-0.8, 0.35, -0.3], color: [2.3, 1.15, 0.4] },
};

const LEATHER = hex('7a3a24');
const colors = {
  body: 'varnish', wood: hex('4a3026'), brass: GOLD, shoulder: hex('38505e'), wall: hex('5a3a2a'), sling: RED, rope: hex('e6dcc4'),
  flipper: hex('a8382e'), band: SNOW, apron: hex('38505e'), quiet: hex('8fa9b5'),
} as const;

/** A figure cut out of wood, as thick as a finger, its feet at 0. */
const cutOut = (w: Pen, name: FigureName) => figure(name).forEach(({ outline, color }, i) => {
  w.use('satin', color, i);
  w.mesh(plate(outline.map(([x, z]) => [x, -z] as const), 0.14 + 0.03 * i, 0));
});

// ---------------------------------------------------------------------------------------------------------------- far away

/** The ash and its nine globes: the place and the size, then those for the low camera of a wide screen, that sees little over the arch. */
const PLACES = [[0, 0.2, -5.4, 1.75], [10, 0, 0.6, 0.95]] as const;
const LEAN = -0.62;
function ash(w: Pen) {
  w.use('ceramic', SNOW, 3);
  w.scaled(1.7, 0.4, 0.9, () => w.lump(0, -2.6, 0, 1, 3, 16, 0.06));
  w.use('turned', BARK, 3);
  w.tube([[0, -2.4, 0], [0.06, -1.6, 0], [-0.05, -0.9, 0], [0, -0.3, 0]], (t) => 0.42 - 0.14 * t, 12);
  for (const s of [-1, 1]) for (const k of [0.5, 1]) w.tube([[s * 0.2, -1.8, 0.1], [s * (0.4 + 0.3 * k), -2.15, 0.2 * k], [s * (0.7 + 0.7 * k), -2.45, 0.3 * k]], (t) => 0.17 - 0.1 * t, 7);
  for (const [i, end] of GLOBES.entries()) w.tube(limb([(i - 4) * 0.05, -0.7], end, 6).map(([x, y]): Vec3 => [x, y, 0]), (t) => 0.15 - 0.1 * t, 6);
  // Its leaves are behind the globes: no branch is hidden.
  const chance = dice(4);
  for (let i = 0; i < 17; i++) {
    const [a, far] = [Math.PI * (i / 16), i % 2 ? 1.35 : 2.05];
    w.use('leaf', ['3f7a5a', '5b9a68', '2f6a58'][i % 3], i);
    w.scaled(1, 1, 0.55, () => w.lump(-Math.cos(a) * far * 1.12, 0.25 + Math.sin(a) * far * 0.62, -0.5, chance(0.48, 0.62), i, 9, 0.16));
  }
}
const globes = (w: Pen, count: number) => {
  for (const [i, [x, y]] of GLOBES.entries()) {
    const on = i < count;
    w.use('ceramic', on ? LIGHTS[i] : '3a4c5c', i, on ? 0.55 : 0);
    w.lump(x, y, 0.22, on ? 0.25 : 0.2, i, 14, 0);
    w.use('brass', GOLD, 1);
    w.at(x, y, 0.22, () => w.lathe(0, 0, 0, [[on ? 0.27 : 0.22, -0.02], [on ? 0.29 : 0.24, 0], [on ? 0.27 : 0.22, 0.02]], 14), 0.4, 0.5);
  }
};
/** Peaks one after the other, each one a little before the last, with snow on them. */
const ridge = (w: Pen, seed: number, tall: number, foot: number, colors: readonly string[]) => upright(w, (p) => {
  const chance = dice(seed);
  const [even, odd] = colors.map(hex);
  for (let i = 0; i < 25; i++) {
    const [x, high, half] = [(i - 12) * 2.1 + chance(-0.4, 0.4), tall * chance(0.6, 1), chance(1.7, 2.4)];
    p.fill([[x - half, 1.6], [x - half, -foot], [x + half, -foot], [x + half, 1.6], [x + 0.2, -high]], i % 2 ? odd : even);
    const at = (s: number, k: number): Place => [lerp(x + 0.2, x + s * half, k), lerp(-high, 1.6, k)];
    p.fill([at(-1, 0.32), at(-0.4, 0.24), at(0.1, 0.36), at(0.5, 0.25), at(1, 0.34), [x + 0.2, -high]], SNOW, at(0, 0.1));
  }
}, 0.012);
/** Black water around the table, floes on it. */
function fjord(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -11], [60, -11], [60, 40], [-60, 40]], hex('163245'));
  p.rise(1);
  const chance = dice(12);
  for (let i = 0; i < 64; i++) {
    const [x, z, r] = [(i % 2 ? 1 : -1) * (6.6 + 13 * chance() ** 1.6), -2 + (i / 64) * 27, chance(0.45, 1.15)];
    p.fill(times(7, (k): Place => [x + Math.cos(k * 0.9) * r * chance(0.8, 1.2), z + Math.sin(k * 0.9) * r * 0.75]), i % 3 ? ICE : SNOW);
  }
  w.at(0, -0.62, 0, () => p.draw(w, 'satin', 0.01));
}
/** A curtain of light, one wide, one high in its middle, its foot at 0. */
const CURTAINS = [26, 12, 8].map((steps) => sheet((u, v) => [u - 0.5, v * (0.12 + 0.88 * Math.sin(Math.PI * u) ** 0.7) * (0.9 + 0.1 * Math.sin(u * 31)), 0.05 * Math.sin(u * 19) + 0.03 * Math.sin(u * 43)], steps, 1));
const VEIL: [number, number, number, number] = [0, 0, 0, 0];
const TINTS = ['5fe0a8', '8a7ae0', '6fd8d0'].map(hex);

// ---------------------------------------------------------------------------------------------------------------- what the ball meets

/** Glass that has no light yet. */
const FROSTED = ['a9c3cf', '93b1c0'];
/** Seven strips of glass from one end of the way to the other, between two rails of gold. */
function rainbow(w: Pen, line: readonly Vec3[], lit: number) {
  const wide = ([x, y, z]: Vec3) => lerp(1.75, 1.1, clamp(Math.hypot(x - line[0][0], y, z - line[0][2]) / 1.2));
  // Lower the glass slightly on steep descents so it stays tangent under the vertical-radius ball all the way into the gate.
  const slope = (a: Vec3, b: Vec3) => {
    const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
    return flat > 1e-4 ? 0.37 * (Math.hypot(flat, b[1] - a[1]) / flat - 1) : 0;
  };
  const dip = (i: number) => Math.max(
    i > 0 ? slope(line[i - 1], line[i]) : 0,
    i + 1 < line.length ? slope(line[i], line[i + 1]) : 0,
  );
  const on = (i: number, k: number, up: number): Vec3 => {
    const [nx, nz] = sideAt(line, i);
    const out = k * wide(line[i]);
    return [line[i][0] + nx * out, Math.max(0.02, line[i][1] - dip(i)) + up, line[i][2] + nz * out];
  };
  const at = (v: number) => Math.round(v * (line.length - 1));
  for (let i = 0; i < 7; i++) {
    w.use('enamel', i < lit ? RAINBOW[i] : FROSTED[i % 2], i);
    w.mesh(sheet((u, v) => on(at(v), (i + u) / 7 - 0.5, 0.004), 1, line.length - 1)); // all its places on a weak device too, as the wires
  }
  for (const s of [-0.5, 0.5]) {
    w.use('brass', GOLD, 2);
    w.tube(w.thin(line.map((_, i) => on(i, s, 0.26))), 0.05, 6);
    w.use('varnish', colors.wall, 1);
    w.tube(w.thin(line.map((_, i) => on(i, s, 0.06))), 0.07, 6); // a ball on the floor passes under it
    for (let i = 2; i < line.length; i += 5) w.rod(on(i, s, 0), on(i, s, 0.27), 0.04, 5);
  }
}
/** The hammer: its handle is short, its head as long on one side as on the other, an interlace on it. Along +x, as a flipper. */
function hammer(w: Pen) {
  w.use('brass', GOLD, 1);
  w.lathe(0, 0.02, 0, [[0.3, 0], [0.3, 0.12], [0.24, 0.42], [0.24, 0.5], [0.1, 0.56], [0, 0.56]], 18);
  w.use('varnish', LEATHER, 2);
  w.rod([0.1, 0.27, 0], [1.4, 0.27, 0], 0.17, 9);
  w.use('brass', GOLD, 1);
  for (const x of [0.4, 0.7, 1]) w.rod([x, 0.27, 0], [x + 0.07, 0.27, 0], 0.19, 9);
  w.use('steel', IRON, 3);
  w.box(1.62, 0.31, 0, 0.8, 0.56, 0.66, 0.1);
  w.use('brass', GOLD, 2);
  for (const z of [-0.3, 0.3]) w.box(1.62, 0.31, z, 0.84, 0.6, 0.09, 0.03);
  w.at(1.62, 0.6, 0, () => {
    const p = new Painter(w.cut);
    interlace(p, 2, (s, t) => [0.26 * t, -0.24 + 0.48 * s], 0.06, NIGHT, GOLD);
    p.draw(w, 'satin', 0.002);
  });
}
/** One of the three stones: round at its top, its picture cut in it. */
function stone(w: Pen, i: number) {
  w.use('stone', STONE, i + 2);
  w.mesh(plate([[-0.31, -0.05], [0.31, -0.05], [0.3, 0.62], [0.2, 0.85], [0, 0.94], [-0.2, 0.85], [-0.3, 0.62]], 0.18, 0.03));
  w.at(0, 0, 0.1, () => upright(w, (p) => {
    p.path(arcOf([0, -0.62], 0.24, 0, 180, 8), 0.04, RED);
    for (const s of [-1, 1]) p.line(s * 0.24, -0.63, s * 0.24, -0.1, 0.04, RED);
    p.rise(1);
    sign(p, i, 0, -0.44, 0.44, SNOW);
  }));
}
/** A giant of frost, up to his chest: a wide face of ice, a beard of icicles. His brows are apart: they go down. */
function giant(w: Pen) {
  w.use('stone', '6fa3ba', 1);
  w.lathe(0, 0, 0, [[0.6, 0], [0.6, 0.3], [0.54, 0.4], [0.42, 0.5]], 16);
  w.use('ceramic', 'bfe0ea', 2);
  w.scaled(1, 0.95, 0.9, () => w.lump(0, 0.68, 0, 0.46, 4, 16, 0.07));
  w.use('ceramic', SNOW, 1);
  for (let i = 0; i < 5; i++) w.at((i - 2) * 0.15, 0.56, 0.34 - 0.03 * Math.abs(i - 2), () => w.cone(0, 0.08, 0, 0.11, 0.62 - 0.1 * Math.abs(i - 2)), 0, 2.7);
  for (let i = 0; i < 5; i++) w.at((i - 2) * 0.15, 1.02 - 0.03 * Math.abs(i - 2), -0.05, () => w.cone(0, 0.14, 0, 0.11, 0.48), 0, 0, (2 - i) * 0.22);
  eyes(w, 0.17, 0.76, 0.36, 0.09, SNOW, NIGHT);
  w.use('ceramic', '8fc4d6', 1);
  w.lump(0, 0.62, 0.44, 0.09, 2, 8, 0);
}
/** A coil of the serpent that comes out of the ice and goes back, `half` wide: scales on it, a belly of gold. */
function coil(w: Pen, half: number, high: number, thick: number) {
  const bow = times(13, (i): Vec3 => [-half * Math.cos((i * Math.PI) / 12), high * Math.sin((i * Math.PI) / 12) - 0.15, 0]);
  w.use('ceramic', GREEN, 2);
  w.tube(w.thin(bow, 6), thick, 9);
  w.use('satin', GOLD, 1);
  for (let i = 1; i < 12; i += w.cut > 1 ? 2 : 1) {
    const [x, y] = bow[i];
    w.at(x, y, 0, () => w.lathe(0, -0.03, 0, [[thick + 0.012, 0], [thick + 0.03, 0.03], [thick + 0.012, 0.06]], 9), 0, 0, Math.PI / 2 - Math.atan2(high * Math.cos((i * Math.PI) / 12), half * Math.sin((i * Math.PI) / 12)) + Math.PI / 2);
  }
}
/** Iron on a stump, a horn at one end, embers beside it. The ball hits its face, towards +z. */
function anvil(w: Pen) {
  w.use('turned', BARK, 5);
  w.lathe(0, 0, 0, [[0.5, 0], [0.44, 0.1], [0.42, 0.4], [0, 0.42]], 14);
  w.use('steel', IRON, 2);
  w.box(0, 0.5, 0, 0.5, 0.2, 0.3, 0.04);
  w.box(0, 0.7, 0, 0.95, 0.24, 0.42, 0.05);
  w.at(0.47, 0.72, 0, () => w.cone(0, 0.2, 0, 0.15, 0.42), 0, 0, -Math.PI / 2);
  w.use('matte', 'ff8a2a', 1, 1.2);
  for (let i = 0; i < 5; i++) w.lump(-0.55 + 0.12 * (i % 2), 0.07, -0.3 + 0.14 * i, 0.09, i, 7, 0.2);
}
/** One of the two goats that draw the chariot of the thunder: he looks towards +z, and lowers his horns. */
function goat(w: Pen) {
  w.use('ceramic', 'd9d2c6', 2);
  w.scaled(0.75, 0.75, 1.1, () => w.lump(0, 0.62, -0.42, 0.44, 3, 14, 0.06));
  for (const s of [-1, 1]) w.rod([s * 0.18, 0, -0.1], [s * 0.18, 0.4, -0.2], 0.075, 7);
  w.scaled(0.8, 0.9, 1.25, () => w.lump(0, 0.86, 0.02, 0.24, 2, 12, 0));
  w.use('satin', SNOW, 1);
  w.at(0, 0.6, 0.3, () => w.cone(0, 0, 0, 0.1, 0.34), 0, Math.PI);
  for (const s of [-1, 1]) {
    w.use('brass', GOLD, 1);
    w.tube(times(7, (i): Vec3 => [s * (0.1 + 0.035 * i), 0.98 + 0.34 * Math.sin(i * 0.42), 0.02 - 0.42 * (1 - Math.cos(i * 0.42))]), (t) => 0.075 - 0.05 * t, 7);
  }
  eyes(w, 0.12, 0.86, 0.2, 0.055, SNOW, NIGHT);
}

// ---------------------------------------------------------------------------------------------------------------- the scene

const BOTH = [-1, 1] as const;
/** Where the anvil and the goat stand, behind the plates that the ball hits. */
const [ANVIL, GOAT] = [[-4.6, 11.98], [3.82, 11.82]] as const;
const [WELL, EMBERS]: readonly Vec3[] = [[0.3, 0.75, 1.3], [1.5, 0.7, 0.25]];
const GLOW: [number, number, number, number] = [0.3, 0.7, 1, 0];
const AMBER: [number, number, number, number] = [1, 0.8, 0.25, 0];

export function norseMyths(world: World): Scenery {
  const { byId } = world;
  const middle = (id: string) => {
    const [[ax, az], [bx, bz]] = byId[id].def.p!;
    return { id, x: (ax + bx) / 2, z: (az + bz) / 2, turn: Math.atan2(az - bz, bx - ax) };
  };
  const runes = RUNES.map(middle);
  const coils = ['coil1', 'coil2'].map(middle);
  const giants = ['giant1', 'giant2', 'giant3'].map((id) => ({ id, x: byId[id].def.at![0], z: byId[id].def.at![1], size: (byId[id].def.r ?? 0.62) / 0.6 }));
  const [wx, wz] = byId.well.def.at!;
  const way = curve(byId.bifrost.def.path!, 0.3);
  const near = { at: [wx, 1.1, wz + 0.4] as Vec3, color: [0, 0, 0] as [number, number, number], reach: 3 };
  const fire = { at: [ANVIL[0] + 0.3, 0.9, ANVIL[1]] as Vec3, color: [...EMBERS] as [number, number, number], reach: 2.2 };
  const across: [number, number] = [0, 0];

  const show = models({
    ash, goat, anvil, giant,
    near: (w) => ridge(w, 5, 1.5, -2.5, ['3d5a6c', '34505f']),
    high: (w) => ridge(w, 9, 3.6, -5, ['2a4256', '223a4e']),
    globes: (w) => globes(w, count),
    bridge: (w) => rainbow(w, way, bright),
    loop: (w) => coil(w, 1, 1.35, 0.4),
    hump: (w) => {
      coil(w, 0.4, 0.72, 0.16);
      w.use('ceramic', GREEN, 3);
      w.mesh(plate(times(9, (i) => [-0.42 * Math.cos((i * Math.PI) / 8), 0.7 * Math.sin((i * Math.PI) / 8) - 0.15] as const), 0.14, 0));
    },
    crack: (w) => {
      const p = new Painter(w.cut);
      const star = (k: number, color: Color) => p.fill(times(12, (i): Place => [Math.cos((i * TURN) / 12) * k * (i % 2 ? 0.75 : 1), Math.sin((i * TURN) / 12) * 0.5 * k * (i % 2 ? 0.7 : 1)]), color);
      star(0.72, SNOW);
      star(0.6, DEEP);
      p.draw(w, 'satin', 0.003);
    },
    worlds: (w) => {
      const p = new Painter(w.cut);
      for (let i = 0; i < count; i++) globe(p, i, WORLDS[i][0], WORLDS[i][1], 0.33, true);
      p.draw(w, 'satin', 0.0004, 0.25);
    },
    serpent: (w) => cutOut(w, 'serpent'),
    horse: (w) => cutOut(w, 'horse'),
    wolf: (w) => cutOut(w, 'wolf'),
    bolt: (w) => {
      w.use('matte', 'fff2b0', 1, 1.4);
      w.mesh(plate(figure('bolt')[0].outline.map(([x, z]) => [x, -z] as const), 0.06, 0));
    },
    hoof: (w) => {
      w.use('satin', SNOW, 1);
      w.box(0, -0.4, 0, 0.13, 0.8, 0.09, 0);
      w.use('satin', NIGHT, 1);
      w.box(0.02, -0.84, 0, 0.18, 0.13, 0.11, 0);
    },
    brow: (w) => {
      w.use('ceramic', SNOW, 2);
      for (const s of BOTH) w.at(s * 0.18, 0, 0, () => w.box(0, 0, 0, 0.27, 0.1, 0.16, 0.03), 0, 0, s * 0.24);
    },
    gate: (w) => {
      for (let i = 0; i < 5; i++) {
        w.use('wood', i % 2 ? '7a4b2f' : '8a5a38', i);
        w.box((i - 2) * 0.21, 0.4, 0, 0.2, 0.78, 0.08, 0);
      }
      w.use('steel', IRON, 1);
      for (const y of [0.2, 0.6]) w.box(0, y, 0, 1.05, 0.07, 0.11, 0);
    },
    ...Object.fromEntries(RUNES.map((id, i) => [id, (w: Pen) => stone(w, i)])),
    marks: (w) => {
      const p = new Painter(w.cut);
      runes.forEach(({ x, z }, i) => {
        if (struck & (1 << i)) sign(p, i, x + 0.16, z + 0.62, 0.52, hex('0f6f96'));
      });
      p.draw(w, 'matte', 0.002, 0.5);
    },
  }) as Record<string, (r: Renderer3D, state?: unknown) => void>;
  let [count, struck, bright] = [0, 0, 0];
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones)]))));

  return {
    mood: MOODS[0], lamps: [near, fire], trail: hex('9fe8ff'), colors,
    moodAt: (view) => view.dark ? EVENING : MOODS[Math.round(STEPS * hour(view))],
    parts: Object.keys(world.table.parts).concat('anvil', 'goat'),
    paddle: hammer,
    floor: ice,
    shoulders(w) {
      // A drinking horn on each side.
      for (const s of BOTH) {
        const line = times(9, (i): Vec3 => [-0.4 + s * (4.2 - 0.38 * Math.sin((i * Math.PI) / 9)), 0.56, 16.3 - i * 0.28]);
        w.use('ceramic', 'd8c39a', 2);
        w.tube(line, (t) => 0.2 - 0.17 * t, 9);
        w.use('brass', GOLD, 1);
        w.tube([line[0], [line[0][0], 0.56, 16.42]], 0.23, 10);
        w.tube([line[4], line[5]], 0.13, 8);
      }
    },
    still(w, room = true) {
      // The interlace on the frame.
      const strip = (at: (s: number, t: number) => Place, turns: number) => {
        const p = new Painter(w.cut);
        interlace(p, turns, at, 0.055, NIGHT, GOLD);
        w.at(0, 0.862, 0, () => p.draw(w, 'satin', 0.001));
      };
      for (const s of BOTH) strip((a, t) => [s * (5.31 + 0.13 * t), 5 + 16 * a], [34, 20, 12][w.cut]);
      strip((a, t) => [Math.cos(Math.PI * a) * (5.31 + 0.13 * t), 5 - Math.sin(Math.PI * a) * (5.31 + 0.13 * t)], [34, 20, 12][w.cut]);
      plainWalls(w, world, { colors });
      if (room) fjord(w);
      // The foot of an old root between the giants, and the well under it.
      w.use('turned', BARK, 4);
      w.lathe(0.35, 0, 3.7, [[1, 0], [0.92, 0.2], [0.84, 0.46], [0.7, 0.52], [0, 0.5]], 20);
      w.use('wood', 'b98a5a', 2);
      w.lathe(0.35, 0.5, 3.7, [[0.66, 0], [0.64, 0.02], [0, 0.03]], 18);
      for (const s of BOTH) {
        w.use('turned', BARK, 5);
        w.tube([[0.35 + s * 0.5, 0.35, 4.2], [0.35 + s * 0.56, 0.12, 4.45], [0.35 + s * 0.52, -0.05, 4.8]], (t) => 0.13 - 0.06 * t, 7);
      }
      for (let i = 0; i < 9; i++) {
        const a = (i * TURN) / 9;
        w.use('stone', STONE, i);
        w.at(wx + Math.cos(a) * 0.56, 0.03, wz + Math.sin(a) * 0.56, () => w.box(0, 0, 0, 0.18, 0.1, 0.32, 0.03), -a);
      }
      w.use('matte', '1a6fc0', 1, 0.5);
      w.cylinder(wx, 0.012, wz, 0.5, 0.02);
      // Two posts with a carved head, beside the gate where the bridge comes down.
      for (const x of [-3.98, -2.75]) {
        w.use('varnish', colors.wall, 3);
        w.lathe(x, 0, 7.3, [[0.13, 0], [0.1, 0.1], [0.1, 1.05]], 9);
        w.use('brass', GOLD, 1);
        w.at(x, 1.1, 7.3, () => w.mesh(plate([[-0.12, -0.08], [0.1, -0.1], [0.16, 0.08], [0.36, 0.12], [0.34, 0.24], [0.1, 0.3], [-0.06, 0.42], [-0.14, 0.2]], 0.12, 0)), x < -3 ? 0 : Math.PI);
      }
      // The plates that the ball hits: what is behind them answers.
      w.use('enamel', IRON, 1);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
    },
    // Firs under the snow, on both sides of a wide screen.
    around(w) {
      const chance = dice(6);
      for (const [x, z] of [[-9.6, 4], [-11.8, 7], [-10, 12], [-13.4, 15], [12.8, 7], [10.4, 10], [13.6, 14], [-15.5, 9], [16, 9]]) w.at(x, -0.6, z, () => w.scaled(1.2, chance(1.1, 1.6), 1.2, () => {
        w.use('ceramic', SNOW, 1);
        w.scaled(1.5, 0.3, 1.2, () => w.lump(0, 0, 0, 1, 3, 14, 0.06));
        w.use('turned', BARK, 1);
        w.rod([0, 0, 0], [0, 0.8, 0], 0.13, 6);
        for (let i = 0; i < 3; i++) {
          w.use('leaf', '2f6a58', i);
          w.lathe(0, 0.55 + i * 0.6, 0, [[0.95 - i * 0.24, 0], [0, 1]], 9);
          w.use('ceramic', SNOW, 1);
          w.lathe(0, 0.9 + i * 0.6, 0, [[0.6 - i * 0.16, 0.02], [0, 0.72]], 9);
        }
      }));
    },
    far: {
      state(view) {
        const now = hour(view);
        count = lit(now);
        return Math.round(STEPS * now) + (now % 1 ? 0.5 : 0);
      },
      draw(r, view) {
        const now = hour(view);
        const time = r.keeps ? 0 : view.time;
        if (r.level === 'plain') stand(r, skies[view.dark ? 0 : Math.round(now)], 0, -5, 0);
        stars(r, view.dark ? 1 : 1 - smooth(1.4 - 1.4 * Math.abs(now - 1.4)), time);
        stand(r, show.high, 0, 0.6, -8.6, 0, -0.2);
        // Three curtains of light, each one drawn three times, lower and lower: strongest at the foot.
        const open = view.dark ? 1.3 : Math.max(0.16, 1 - now, now - 3);
        for (let i = 0; i < 9; i++) {
          const k = i % 3;
          for (let c = 0; c < 3; c++) VEIL[c] = TINTS[k][c];
          VEIL[3] = 0.17 * open * (0.85 + 0.15 * Math.sin(time * 1.1 + i));
          r.push();
          r.translate((k - 1) * 6.4 + 0.3 * Math.sin(time * 1.05 + k * 2), 2.2 + 0.5 * k, -7.6 + 0.2 * i);
          r.rotateX(-0.2);
          r.rotateY(0.25 * (1 - k));
          r.scale(10, (1.7 + 1.5 * Math.floor(i / 3)) * (0.7 + 0.5 * open), 6);
          r.material('matte');
          r.glow(0.9);
          r.mesh(CURTAINS[cutOf(r.level)], 0, 0, 0, VEIL);
          r.pop();
        }
        const { clear, width, height } = r.free;
        const [x, y, z, size] = PLACES[+(clear === true && width > height)];
        stand(r, show.ash, x, y, z, 0, LEAN, 0, size);
        stand(r, () => show.globes(r, count), x, y, z, 0, LEAN, 0, size);
        stand(r, show.near, 0.9, 0.35, -2.7, 0, -0.35);
      },
    },
    draw(r, view) {
      const { time } = view;
      const now = hour(view);
      if (!view.arcade) {
        // Sleipnir goes round behind the hills, faster than the wind; close to the table when the ball has followed him.
        const [at, seen] = gallops(time, across);
        const call = left(view.age('horse'), 1.6);
        r.push();
        r.translate(at * 7.5, 0.6 - 1.6 * (1 - seen) + 0.14 * Math.abs(Math.sin(time * 9)) + 0.5 * arch(call), -3.7);
        r.rotateX(-0.35);
        r.rotateZ(0.06 * Math.sin(time * 9));
        r.scale(0.85 + 0.2 * arch(call));
        show.horse(r);
        for (let i = 0; i < 8; i++) stand(r, show.hoof, (i % 4 > 1 ? 0.35 : -0.95) + 0.3 * (i % 2), 1, i > 3 ? -0.07 : 0.07, 0, 0, stride(time, i));
        r.pop();

        // The serpent: around the table at its step, its head far away.
        const deep = stands(now, 2);
        if (deep > 0) {
          for (let i = 0; i < COILS.length; i++) stand(r, show.loop, COILS[i][0], -0.75 - 1.7 * (1 - deep * heaves(time, i)), COILS[i][1], Math.PI / 2 - 0.12, 0, 0, 0.95);
          const looks = 0.12 * Math.sin(time * 0.8);
          stand(r, show.serpent, 4.3, -0.5 - 2.6 * (1 - deep), -1.7, Math.PI + looks, 0.3, 0.05 * Math.sin(time * 1.3), 1.25);
        }
      }

      for (const { id, x, z, turn } of coils) {
        const up = view.up(id);
        if (up <= 0) continue;
        const hit = view.age(id);
        stand(r, show.crack, x, 0.02, z, turn, 0, 0, up);
        stand(r, show.hump, x, -0.95 * (1 - up) - 0.25 * arch(hit / 0.5), z, turn, -2.5 * tilt(hit), 0, 1, 0.4 * left(hit, 0.3));
      }

      const cold = stands(now, 3);
      if (!view.arcade) {
        // The wolf of the winter runs beside the ball: a shadow, two eyes.
        if (cold > 0) {
          const howl = howls(view);
          stand(r, show.wolf, -6.75 + 0.1 * Math.sin(time * 1.1), -0.6 - 2.6 * (1 - cold), 6.2, 0.3, -0.25, 0.35 * smooth(howl * 2), 1.15);
          AMBER[3] = cold * (0.55 + 0.3 * howl);
          if (howl < 0.2) for (const s of BOTH) r.halo(-5.5 + 0.06 * s, 0.98, 5.9, 0.35, AMBER);
        }
        snow(r, cold * (view.told < 0 ? 1 : 0.35), time);
      }

      count = lit(now);
      if (count) stand(r, () => show.worlds(r, count), 0, 0.022, 0);
      const strike = flash(view);
      if (!view.arcade && strike > 0) stand(r, show.bolt, -5.2, 1.6, -2.6, 0, -0.4, 0, 1.3 + 0.4 * strike, strike);
      struck = 0;
      runes.forEach(({ id, x, z, turn }, i) => {
        const up = view.up(id);
        if (!view.on(id) || now >= 1) struck |= 1 << i;
        if (up > 0) stand(r, show[id], x, 0.03 - 0.9 * (1 - up), z, turn, (up - 1) * 0.6, 0, 1, 0.5 * left(view.age(id), 0.3));
      });
      if (struck) stand(r, () => show.marks(r, struck), 0, 0.022, 0);

      for (const { id, x, z, size } of giants) {
        const age = view.age(id);
        const tall = squash(age);
        const cross = left(age, 0.8);
        r.push();
        r.translate(x, 0, z);
        r.scale((1.5 - tall / 2) * size, tall * size, (1.5 - tall / 2) * size);
        r.rotateY(-0.08 * x);
        r.glow(0.3 * left(age, 0.3));
        show.giant(r);
        stand(r, show.brow, 0, 0.93 - 0.08 * cross, 0.38, 0, -0.2);
        r.pop();
      }

      // The bridge gets its colours after the first step, and shines when a ball has crossed.
      bright = colored(view);
      r.push();
      r.glow(shines(view) * (view.riding('bifrost') ? 1.5 : 1));
      show.bridge(r, bright);
      r.pop();
      // Its gate goes up before the ball, then down.
      stand(r, show.gate, -3.38, 0.03 + 0.78 * lifts(view), 7.32);

      const rung = view.age('anvil');
      stand(r, show.anvil, ANVIL[0], -0.08 * arch(rung / 0.2), ANVIL[1], 0.7, 0, 0, 0.92, 0.7 * left(rung, 0.35));
      const butts = left(view.age('goat'), 0.45);
      stand(r, show.goat, GOAT[0] - 0.1 * butts, 0.26, GOAT[1], -0.75, 0.3 * arch(butts) + 0.03 * Math.sin(time * 1.7), 0, 0.72);

      // The well: a light that breathes, more when the ball has drunk.
      const drunk = left(view.age('well'), 1.5);
      const calls = 0.35 + 0.35 * cold + 0.3 * drunk;
      GLOW[3] = 0.5 * calls * (0.85 + 0.15 * Math.sin(time * 2));
      r.halo(wx, 0.35, wz, 1.7 + drunk, GLOW);
      for (let i = 0; i < 3; i++) {
        near.color[i] = WELL[i] * calls;
        fire.color[i] = EMBERS[i] * (view.dark && !cutOf(r.level) ? 2.5 : 1) * (0.95 + 0.05 * Math.sin(time * 8)) + 1.5 * left(rung, 0.3);
      }
    },
    icon(w, step) {
      w.use('enamel', SNOW, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) sign(p, 0, 0, 0, 0.6, NIGHT);
      else if (step === 1) for (let i = 0; i < 7; i++) p.path(arcOf([0, 0.2], 0.38 - i * 0.04, 0, 180, 10), 0.042, hex(RAINBOW[i]));
      else if (step === 2) for (const shape of figure('serpent')) for (const face of shape.faces) p.fill(face.map(([x, z]): Place => [x * 0.27 - 0.1, z * 0.27 + 0.3]), shape.color);
      else for (const i of [0, 1, 2]) p.circle(0, 0, 0.34 - i * 0.11, [STONE, DEEP, LIGHTS[0]][i], 20);
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled: (view) => 2 * view.step + (view.since < 2.4 ? 20 : 0) + (view.told > 0.9 ? 40 : 0),
  };
}
