/**
 * Theseus and the Minotaur: behind the arch the maze rises in three terraces of warm stone with red columns, short walls and two flights of steps. A small
 * Theseus walks in it, the red thread behind him, as the ball passes the marks; the Minotaur sits at the heart of it and falls asleep. On the
 * right, the harbour: Ariadne, then the ship whose square sail opens for the departure. After Ovid, Metamorphoses VIII, 152-182: no fight, no wound, no
 * film, game or brand.
 */
import type { Color } from '../../../gl/types';
import type { Mood } from '../../../gl3d/moods';
import { plate } from '../../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { models, plainWalls } from '../cabinet';
import {
  blend, cutOf, dim, eyes, hex, hourOf, hull, lerp, moodsOf, Painter, type Pen, plankRamp, skyOf, stand, stars, times, wireRail,
} from '../kit';
import { hour, left, squash, tilt } from '../motion';
import { curve, type World } from '../physics';
import type { Place } from '../tables/types';
import {
  asleep, atSea, BACK, COLUMNS, createTail, CUES, DOLPHIN, FLIGHTS, HEART, INWARD, laid, leap, OARS, OUTWARD, rest, sailOpen, SKIES, SPOOL, spun, STAIR_WIDE, STAIRS, STUB, STUBS,
  THREAD_IN, THREAD_OUT, TIERS, TORCHES, WALK, walked, wanted, wound,
} from './theseus.journey';
import {
  CLAY, CREAM, CYPRESS, DEEP, FOAM, GOLD, HIDE, HIDE_LIGHT, HORN, INK, mazeFloor, MUZZLE, OLIVE, PALE, RED, RED_DARK, SAND, SEA, SHADE, SKIN, STONE, STONE_LIGHT, WOOD,
} from './theseus.paint';
import type { Scenery } from './types';

const BOTH = [-1, 1] as const;
const STEPS = 24;
const MOODS = moodsOf([
  hourOf(SKIES[0], [-0.5, 0.74, -0.34], [2.3, 2.06, 1.66], [0.42, 0.5, 0.56], [0.2, 0.2], [1, 0.78, 0.42], 0.96, 0.16),
  hourOf(SKIES[1], [-0.42, 0.78, -0.38], [2.36, 1.98, 1.44], [0.4, 0.46, 0.5], [0.3, 0.2], [1, 0.7, 0.34], 0.96, 0.17),
  hourOf(SKIES[2], [0.5, 0.66, -0.46], [2.24, 1.58, 1.14], [0.36, 0.36, 0.5], [0.72, 0.18], [1.1, 0.5, 0.26], 0.98, 0.2),
  hourOf(SKIES[3], [0.5, 0.7, -0.42], [2.3, 1.84, 1.4], [0.4, 0.42, 0.52], [0.7, 0.2], [1, 0.66, 0.4], 0.97, 0.17),
  hourOf(SKIES[4], [-0.44, 0.78, -0.36], [2.42, 2.2, 1.74], [0.44, 0.54, 0.6], [0.3, 0.24], [1, 0.84, 0.5], 0.95, 0.14),
], STEPS);
/** A warm night of torches, the moon on the sea. */
const EVENING: Mood = {
  ...hourOf(['0a1530', '1d2c50', '6a4552'], [-0.46, 0.74, -0.44], [0.86, 0.78, 0.84], [0.22, 0.24, 0.34], [0.7, 0.22], [0.5, 0.36, 0.32], 0.86, 0.32),
  rim: { direction: [0.65, 0.36, -0.52], color: [2.25, 1.15, 0.38] },
};
const colors = {
  body: 'stone', wood: hex('8a5a38'), brass: GOLD, shoulder: hex('a8764a'), wall: hex('c79a62'), sling: DEEP, rope: CREAM,
  flipper: hex('1f6f8e'), band: CREAM, apron: hex('7a4c30'), quiet: hex('b08a58'), arrowGlow: 0.8,
} as const;

// ---------------------------------------------------------------------------------------------------------------- the maze

/** A column of the palace: narrow at its foot, red, under a black cushion. */
function pillar(w: Pen, x: number, y: number, z: number, high: number, r: number) {
  w.use('enamel', RED_DARK, 1);
  w.lathe(x, y, z, [[r * 0.72, 0], [r, high * 0.78]], 10);
  w.use('enamel', INK, 1);
  w.lathe(x, y + high * 0.76, z, [[r, 0], [r * 1.45, high * 0.09], [r * 1.35, high * 0.17], [0, high * 0.17]], 10);
}
/** The two horns of stone that stood on the roofs of Knossos. */
function horns(w: Pen, size: number) {
  w.scaled(size, size, size, () => {
    w.box(0, 0.1, 0, 1.3, 0.2, 0.32, 0.03);
    w.mesh(plate([[-0.65, 0.18], [-0.1, 0.18], [-0.42, 0.42], [-0.56, 0.95]], 0.26, 0.02));
    w.mesh(plate([[0.1, 0.18], [0.65, 0.18], [0.56, 0.95], [0.42, 0.42]], 0.26, 0.02));
  });
}
function flight(w: Pen, { x0, x1, y0, y1, z }: typeof FLIGHTS[number]) {
  w.use('stone', STONE_LIGHT, 3);
  for (let i = 0; i < STAIRS; i++) {
    const high = ((y1 - y0) * (i + 1)) / STAIRS;
    w.box(lerp(x0, x1, (i + 0.5) / STAIRS), y0 + high / 2, z, Math.abs(x1 - x0) / STAIRS, high, STAIR_WIDE, 0);
  }
}
function maze(w: Pen) {
  TIERS.forEach(({ z, y, x0, x1 }, i) => {
    const [wide, middle] = [x1 - x0, (x0 + x1) / 2];
    const low = i ? TIERS[i - 1].y : -1;
    w.use('stone', i % 2 ? STONE : SAND, i + 2);
    w.box(middle, (low + y) / 2 - 0.02, (z + BACK) / 2, wide, y - low, z - BACK, 0);
    // The pavement, darker than the walls, and the thick edge of the terrace.
    w.use('satin', SHADE, 1);
    w.box(middle, y - 0.02, (z + BACK) / 2, wide - 0.1, 0.05, z - BACK - 0.1, 0);
    w.use('stone', STONE_LIGHT, i + 5);
    w.box(middle, y + 0.03, z - 0.07, wide + 0.12, 0.26, 0.16, 0.02);
    // The left edge is open where the first flight arrives.
    const { z: gap } = FLIGHTS[0];
    for (const [near, far] of i === 1 ? [[z, gap + STAIR_WIDE / 2], [gap - STAIR_WIDE / 2, BACK]] : [[z, BACK]]) w.box(x0 + 0.05, y + 0.03, (near + far) / 2, 0.16, 0.26, near - far, 0.02);
    w.use('satin', i === 1 ? CLAY : SEA, 1);
    w.box(middle, y - 0.2, z + 0.012, wide, 0.12, 0.03, 0);
    // Dark doors between red columns.
    if (!i) return;
    for (let k = 0; k < 4; k++) {
      const x = x0 + (wide * (k + 0.5)) / 4;
      w.use('matte', INK, 0);
      w.box(x, low + 0.2, z + 0.01, 0.42, 0.42, 0.03, 0);
      if (w.cut < 2) for (const s of BOTH) pillar(w, x + s * 0.34, low, z, 0.48, 0.07); // half in the wall: Theseus passes in front
    }
  });
  for (const { tier, x, z } of STUBS) {
    w.use('stone', STONE_LIGHT, x + 9);
    w.box(x, TIERS[tier].y + STUB[1] / 2, z, ...STUB, 0.02);
  }
  for (const one of FLIGHTS) flight(w, one);
  // The hall of the Minotaur: a dark wall behind him, four columns and a lintel.
  const [hall, y] = [-2.15, TIERS[2].y];
  w.use('stone', CLAY, 2);
  w.box(hall, y + 0.8, BACK + 0.12, 4.3, 1.66, 0.24, 0);
  w.use('matte', hex('57263a'), 0);
  w.box(hall, y + 0.74, BACK + 0.26, 3.5, 1.5, 0.05, 0);
  for (const s of BOTH) for (const x of [1.95, 1.4]) pillar(w, hall + s * x, y, BACK + 0.5, 1.6, 0.16);
  w.use('stone', RED_DARK, 2);
  w.box(hall, y + 1.72, BACK + 0.36, 4.7, 0.24, 0.66, 0.03);
  w.use('satin', SEA, 1);
  w.box(hall, y + 1.72, BACK + 0.7, 4.5, 0.1, 0.02, 0);
  w.use('stone', HORN, 2);
  for (const s of BOTH) w.at(hall + s * 1.75, y + 1.84, BACK + 0.36, () => horns(w, 0.62));
  for (const [x, z, k] of [[-5.75, -3.3, 0.8], [1.4, -3.4, 0.7]] as const) w.at(x, 0.45, z, () => horns(w, k));
  // The quay, and its two steps into the water.
  w.use('stone', STONE, 6);
  w.box(2.65, -0.29, -1.75, 1.5, 1.42, 1.7, 0.03);
  w.use('satin', PALE, 1);
  w.box(2.65, 0.43, -1.75, 1.4, 0.03, 1.6, 0);
  w.use('wood', WOOD, 1);
  for (const z of [-1.1, -2.4]) w.cylinder(3.3, 0.55, z, 0.08, 0.3);
}
/** The light of the evening. */
function torches(w: Pen) {
  for (const [x, y, z] of TORCHES) {
    w.use('brass', CLAY, 1);
    w.lathe(x, y - 0.04, z, [[0.07, 0], [0.08, 0.14], [0.2, 0.28], [0.15, 0.28], [0, 0.22]], 9);
    w.use('matte', GOLD, 0, 0.9);
    w.at(x, y + 0.34, z, () => w.cone(0, 0, 0, 0.13, 0.32));
  }
}

// ---------------------------------------------------------------------------------------------------------------- the sea, the coast

const SHORE: readonly Place[] = [[3.2, -0.2], [6.6, 1.6], [10, 7], [16, 13], [30, 19]];
const GLITTER = hex('57b3b6');
function coast(w: Pen) {
  const p = new Painter(w.cut);
  p.fill([[-60, -30], [60, -30], [60, 40], [-60, 40]], hex('c9a06a'));
  p.fill([[-60, -5.2], [-9, -5.2], [60, -5.2], [60, -30], [-60, -30]], SEA, [0, -20]);
  const far = 60;
  for (let i = 0; i + 1 < SHORE.length; i++) {
    const [[a, b], [c, d]] = [SHORE[i], SHORE[i + 1]];
    p.fill([[a, b], [c, d], [far, d], [far, b]], SEA);
  }
  p.fill([[3.2, 0.1], [60, 0.1], [60, -5.6], [3.2, -5.6]], SEA);
  const deeper = w.few(8, 3);
  for (let i = 1; i <= deeper; i++) p.fill([[-60, -6.4 - (8 * i) / deeper], [60, -6.4 - (8 * i) / deeper], [60, -30], [-60, -30]], blend(SEA, DEEP, (0.5 * i) / deeper));
  for (let i = 0; i + 1 < SHORE.length; i++) p.line(...SHORE[i], ...SHORE[i + 1], 0.3, FOAM);
  p.line(3.2, -0.2, 3.2, -5.2, 0.24, FOAM);
  p.line(-60, -5.2, 3.2, -5.2, 0.24, FOAM);
  p.rise(1);
  // Streaks of light on the water.
  for (const tone of [0, 1, 2]) for (let i = tone; i < w.few(81, 24); i += 3) {
    const near = i % 2;
    const [x, z] = near ? [4.4 + ((i * 29) % 41) * 0.5, -4.8 + ((i * 17) % 23) * 0.34] : [((i * 37) % 71) * 0.62 - 18 + (i % 5), -5.9 - ((i * 23) % 47) * 0.22];
    if (!near || z < (x - 4) * 0.9) p.fill([[x - 0.6, z], [x, z - 0.065], [x + 0.6, z], [x, z + 0.065]], tone ? GLITTER : FOAM);
  }
  w.at(0, -0.62, 0, () => p.draw(w, 'satin', 0.008));
  // Islands far away, one behind the other.
  for (let i = -8; i <= 8; i++) {
    w.use('matte', i % 2 ? hex('4f8f86') : hex('7fae8e'), 0);
    const x = i * 5.6 + 1.5 * Math.sin(i * 2.3);
    w.at(x, -0.9, -17.5 - (i % 3), () => w.scaled(3 + Math.sin(i * 1.7), 0.95 + 0.45 * Math.cos(i * 2.9), 1, () => w.lump(0, 0, 0, 1, i + 20, 12, 0.14)));
  }
}
function cypress(w: Pen, x: number, z: number, tall: number) {
  w.use('wood', WOOD, x);
  w.cylinder(x, -0.35, z, 0.12, 0.6);
  w.use('leaf', CYPRESS, x + z);
  w.at(x, tall * 0.5 - 0.25, z, () => w.scaled(0.24 * tall ** 0.6, tall * 0.5, 0.24 * tall ** 0.6, () => w.lump(0, 0, 0, 1, Math.round(tall * 9), 11, 0.1)));
}
function oliveTree(w: Pen, x: number, z: number, size: number) {
  w.at(x, -0.6, z, () => w.scaled(size, size, size, () => {
    w.use('wood', WOOD, x);
    w.tube([[0, 0, 0], [0.1, 0.4, 0], [-0.06, 0.8, 0], [0.1, 1.2, 0]], (t) => 0.16 - 0.06 * t, 6);
    for (const [a, b, c, r] of [[0, 1.5, 0, 0.62], [-0.5, 1.25, 0.1, 0.44], [0.52, 1.3, 0.05, 0.46]] as const) {
      w.use('leaf', OLIVE, a + x);
      w.lump(a, b, c, r, Math.round(r * 50), 10, 0.16);
    }
  }));
}
/** Tall jars of clay with a belt of sea. */
function jar(w: Pen, x: number, z: number, size: number) {
  w.at(x, -0.6, z, () => w.scaled(size, size, size, () => {
    w.use('ceramic', CLAY, x);
    w.lathe(0, 0, 0, [[0.22, 0], [0.44, 0.45], [0.46, 0.8], [0.26, 1.15], [0.33, 1.24], [0.2, 1.24]], 14);
    w.use('ceramic', CREAM, 1);
    w.lathe(0, 0, 0, [[0.462, 0.56], [0.478, 0.68], [0.475, 0.78]], 14);
  }));
}
function garden(w: Pen) {
  for (const [x, z, tall] of [[-7.6, -1.6, 3.6], [-8.5, -2.6, 4.2], [-9.5, -1.4, 3.3], [-7.5, -4.2, 4]] as const) cypress(w, x, z, tall);
  oliveTree(w, -6.9, 1.2, 1.25);
  oliveTree(w, -8.9, 2.2, 1.5);
  for (const [x, z, size] of [[-5.7, 0.35, 0.9], [-6.3, 0.05, 0.7], [-7.1, 4.4, 1.1]] as const) jar(w, x, z, size);
}

// ---------------------------------------------------------------------------------------------------------------- who lives here

/** Broad, furry and gentle: he sits with his hands on his knees. His neck is at [0, 1.14, 0.1]. */
function beast(w: Pen) {
  w.use('fur', HIDE, 2);
  w.at(0, 0.62, 0, () => w.scaled(0.74, 0.7, 0.56, () => w.lump(0, 0, 0, 1, 4, 14, 0.05)));
  for (const s of BOTH) {
    w.at(s * 0.46, 0.24, 0.42, () => w.scaled(0.28, 0.25, 0.44, () => w.lump(0, 0, 0, 1, 5, 10, 0.03)));
    w.tube([[s * 0.6, 0.98, 0.08], [s * 0.84, 0.66, 0.3], [s * 0.58, 0.46, 0.62]], (t) => 0.19 - 0.05 * t, 8);
    w.lump(s * 0.56, 0.46, 0.66, 0.17, 2, 8, 0.03);
  }
  w.use('fur', HIDE_LIGHT, 1);
  w.at(0, 0.6, 0.24, () => w.scaled(0.48, 0.5, 0.42, () => w.lump(0, 0, 0, 1, 6, 12, 0.03)));
  w.use('ceramic', INK, 1);
  for (const s of BOTH) w.at(s * 0.47, 0.18, 0.84, () => w.scaled(0.24, 0.17, 0.14, () => w.lump(0, 0, 0, 1, 1, 9, 0)));
}
/** His head, from the neck: awake, or its eyes closed. */
function head(w: Pen, sleeps: boolean) {
  w.use('fur', HIDE, 3);
  w.at(0, 0.36, 0, () => w.scaled(0.58, 0.54, 0.5, () => w.lump(0, 0, 0, 1, 3, 15, 0.03)));
  for (const s of BOTH) w.at(s * 0.66, 0.4, 0, () => w.scaled(0.28, 0.12, 0.16, () => w.lump(0, 0, 0, 1, 2, 8, 0)), 0, 0, -0.35 * s);
  w.use('fur', RED_DARK, 1);
  w.at(0, 0.84, 0.08, () => w.scaled(0.3, 0.2, 0.3, () => w.lump(0, 0, 0, 1, 7, 9, 0.22)));
  w.use('satin', MUZZLE, 1);
  w.at(0, 0.16, 0.42, () => w.scaled(0.4, 0.27, 0.27, () => w.lump(0, 0, 0, 1, 2, 12, 0)));
  w.use('ceramic', INK, 1);
  for (const s of BOTH) w.lump(s * 0.15, 0.2, 0.66, 0.055, 1, 6, 0);
  if (sleeps) for (const s of BOTH) w.tube([[s * 0.11, 0.45, 0.49], [s * 0.22, 0.4, 0.49], [s * 0.34, 0.46, 0.45]], 0.035, 5);
  else eyes(w, 0.22, 0.47, 0.44, 0.13, CREAM, INK);
  w.use('brass', GOLD, 1);
  w.tube(times(9, (i): Vec3 => [0.13 * Math.cos((i * Math.PI) / 8), 0.02 - 0.15 * Math.sin((i * Math.PI) / 8), 0.68]), 0.03, 5);
  for (const s of BOTH) {
    w.use('ceramic', HORN, 1);
    w.tube([[s * 0.34, 0.68, 0], [s * 0.72, 0.74, 0.02], [s * 1, 0.94, 0.08], [s * 1.06, 1.28, 0.16]], (t) => 0.17 - 0.13 * t, 9);
    w.use('brass', GOLD, 1);
    w.lump(s * 1.06, 1.28, 0.16, 0.06, 1, 7, 0);
  }
}
/** A doll of wood in a long dress or a short one. */
function doll(w: Pen, dress: Color, belt: Color, hair: Color, long: number) {
  w.use('skin', SKIN, 1);
  for (const s of BOTH) w.cylinder(s * 0.08, 0.14, 0, 0.05, 0.28);
  w.use('satin', dress, 1);
  w.lathe(0, 0, 0, [[0.24, 0.34 - long], [0.13, 0.5], [0.16, 0.7], [0, 0.78]], 11);
  w.use('brass', belt, 1);
  w.lathe(0, 0, 0, [[0.15, 0.46], [0.16, 0.52], [0.13, 0.54]], 11);
  w.use('skin', SKIN, 2);
  w.lump(0, 0.92, 0.01, 0.17, 1, 10, 0);
  w.rod([-0.14, 0.66, 0], [-0.22, 0.48, 0.18], 0.045, 5);
  w.rod([0.14, 0.66, 0], [0.22, 0.48, 0.18], 0.045, 5);
  w.use('fur', hair, 1);
  w.at(0, 0.99, -0.04, () => w.scaled(0.19, 0.16, 0.18, () => w.lump(0, 0, 0, 1, 5, 9, 0.08)));
}
const theseus = (w: Pen) => doll(w, DEEP, GOLD, WOOD, 0.08);
function ariadne(w: Pen) {
  doll(w, CREAM, RED, INK, 0.32);
  w.use('fur', INK, 1);
  w.at(0, 0.74, -0.13, () => w.scaled(0.15, 0.26, 0.08, () => w.lump(0, 0, 0, 1, 5, 8, 0.05)));
}

// ---------------------------------------------------------------------------------------------------------------- the ship

function ship(w: Pen) {
  hull(w, 1.85, 0.62, [[-0.66, -0.1, 0.62, 0.96, DEEP], [-0.1, 0.06, 0.97, 1.03, GOLD], [0.06, 0.12, 1.03, 1.04, RED]], WOOD);
  w.use('enamel', DEEP, 1);
  // The stern bends over the helmsman; the bow goes up.
  w.tube(times(9, (i): Vec3 => [-1.6 - 0.5 * Math.sin(i * 0.38), 0.72 - 0.62 * Math.cos(i * 0.38), 0]), (t) => 0.15 - 0.08 * t, 7);
  w.tube([[1.7, 0.08, 0], [1.96, 0.5, 0], [1.9, 0.94, 0]], (t) => 0.14 - 0.07 * t, 7);
  w.use('brass', GOLD, 1);
  w.lump(1.9, 0.98, 0, 0.1, 1, 8, 0);
  for (const s of BOTH) {
    w.use('ceramic', CREAM, 1);
    w.at(1.34, -0.14, s * 0.47, () => w.scaled(0.18, 0.12, 0.05, () => w.lump(0, 0, 0, 1, 1, 9, 0)));
    w.use('ceramic', INK, 1);
    w.lump(1.36, -0.14, s * 0.52, 0.06, 1, 7, 0);
    w.use('wood', hex('c98d4e'), 1);
    for (let i = 0; i < 4; i++) w.rod([-0.95 + i * 0.5, 0.1, s * 0.5], [-1.15 + i * 0.5, -0.56, s * 1.2], 0.035, 5);
  }
  w.use('wood', WOOD, 3);
  w.cylinder(0.05, 1.35, 0, 0.065, 2.7);
}
/** One unit high under its yard, across the ship; the view pulls it down to its full height. */
function sail(w: Pen) {
  const at = (u: number, v: number): Vec3 => [0.14 + 0.36 * Math.sin(Math.PI * v) * (0.4 + 0.6 * Math.sin(Math.PI * u)), -v, (u - 0.5) * 2.1];
  w.use('wood', WOOD, 3);
  w.rod([0.06, 0.03, -1.15], [0.06, 0.03, 1.15], 0.06, 6);
  w.use('satin', CREAM, 2);
  w.sheet((u, v) => at(u, v), 10, 8);
  w.sheet((u, v) => at(1 - u, v), 10, 8);
  w.use('satin', RED, 1);
  for (const [a, b] of [[0.06, 0.2], [0.43, 0.57], [0.8, 0.94]]) {
    const band = (u: number, v: number, off: number): Vec3 => { const [x, y, z] = at(lerp(a, b, u), v); return [x + off, y, z]; };
    w.sheet((u, v) => band(u, v, 0.02), 3, 8);
    w.sheet((u, v) => band(1 - u, v, -0.02), 3, 8);
  }
}

// ---------------------------------------------------------------------------------------------------------------- on the table

/** Two horns of stone over an island of small walls: the heart of the maze, which the ball goes round. */
function heart(w: Pen) {
  const from = (k: number) => HEART.map(([x, z]): Place => [-1.1 + (x + 1.1) * k, 5.05 + (z - 5.05) * k]);
  w.use('stone', STONE_LIGHT, 3);
  w.slab(from(1.02), 0.25, 0.5, 0.03);
  w.use('enamel', RED_DARK, 1);
  w.slab(from(0.72), 0.5, 0.04, 0);
  w.use('stone', HORN, 2);
  w.at(-1.1, 0.52, 5.3, () => horns(w, 0.72), 0, -0.85);
}
/** A short red column with a black cushion: every ball jumps off it. */
function column(w: Pen) {
  w.use('stone', STONE_LIGHT, 2);
  w.lathe(0, 0, 0, [[0.56, 0], [0.56, 0.12], [0.46, 0.18]], 18);
  w.use('enamel', RED, 2);
  w.lathe(0, 0, 0, [[0.36, 0.16], [0.46, 0.66]], 18);
  w.use('enamel', INK, 1);
  w.lathe(0, 0, 0, [[0.44, 0.64], [0.56, 0.76], [0.55, 0.9], [0.42, 0.96]], 18);
  w.use('brass', GOLD, 1);
  w.lathe(0, 0, 0, [[0.47, 0.6], [0.5, 0.64], [0.46, 0.68]], 18);
  w.use('stone', STONE_LIGHT, 1);
  w.lathe(0, 0, 0, [[0.44, 0.95], [0.44, 1], [0.33, 1.01]], 18);
  w.use('enamel', RED, 1);
  w.lathe(0, 0, 0, [[0.34, 1], [0.3, 1.05], [0, 1.07]], 18);
}
/** A mark of pale stone across the way, flat, with one, two or three pips. */
const [LIT, UNLIT] = [dim(hex('ffd400'), 0.42), dim(STONE, 0.5)]; // the sun is on them: darker than they look, as the lamps
function mark(w: Pen, pips: number, tone: Color, glow: number) {
  const p = new Painter(w.cut);
  p.fill([[-0.82, -0.26], [0.82, -0.26], [0.82, 0.26], [-0.82, 0.26]], INK);
  p.fill([[-0.77, -0.2], [0.77, -0.2], [0.77, 0.2], [-0.77, 0.2]], tone);
  for (let i = 0; i < pips; i++) {
    const x = (i - (pips - 1) / 2) * 0.3;
    p.fill([[x, -0.17], [x + 0.12, 0], [x, 0.17], [x - 0.12, 0]], RED_DARK);
  }
  for (const s of BOTH) p.fill([[s * 0.77, -0.2], [s * 0.58, 0], [s * 0.77, 0.2]], INK);
  w.at(0, 0.024, 0, () => p.draw(w, 'satin', 0.003, glow));
}
/** A knot of the thread, flat on the floor. */
function knot(w: Pen) {
  w.use('fur', RED, 1);
  w.tube(times(25, (i): Vec3 => { const a = (i * Math.PI) / 12; return [0.2 * Math.sin(a) + 0.16 * Math.sin(2 * a), 0.05, 0.3 * Math.cos(a) * Math.sin(a) + 0.06 * Math.cos(a)]; }), 0.045, 6);
}
/** An oar that stands on its blade's end, its foot at the origin. */
function oar(w: Pen) {
  w.use('wood', hex('c98d4e'), 2);
  w.box(0, 0.44, 0, 0.84, 0.72, 0.1, 0.03);
  w.use('enamel', SEA, 1);
  w.box(0, 0.44, 0.045, 0.66, 0.5, 0.05, 0.01);
  w.use('enamel', CREAM, 1);
  w.at(0, 0.44, 0.08, () => w.scaled(0.24, 0.15, 0.03, () => w.lump(0, 0, 0, 1, 1, 10, 0)));
  w.use('enamel', INK, 1);
  w.at(0, 0.44, 0.1, () => w.scaled(0.1, 0.1, 0.03, () => w.lump(0, 0, 0, 1, 1, 8, 0)));
  w.use('wood', WOOD, 2);
  w.cylinder(0, 0.95, 0, 0.07, 0.34);
}
function spool(w: Pen) {
  w.use('fur', RED, 2);
  w.lump(0, 0, 0, 0.46, 2, 15, 0);
  w.use('fur', RED_DARK, 1);
  for (let k = 0; k < 5; k++) w.at(0, 0, 0, () => w.tube(times(17, (i): Vec3 => [0.46 * Math.cos((i * Math.PI) / 8), 0, 0.46 * Math.sin((i * Math.PI) / 8)]), 0.028, 5, false), k * 0.7, 0.3 + k * 0.5, k * 0.4);
}
function dolphin(w: Pen) {
  w.use('ceramic', hex('2f7fb0'), 1);
  w.tube([[-0.62, 0.02, 0], [-0.36, 0.2, 0], [0, 0.3, 0], [0.34, 0.2, 0], [0.56, 0.02, 0]], (t) => 0.06 + 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.95)) ** 0.8, 10);
  w.mesh(plate([[-0.62, 0.02], [-0.86, 0.16], [-0.78, -0.02], [-0.9, -0.2]], 0.07, 0.01));
  w.mesh(plate([[-0.1, 0.46], [-0.24, 0.68], [0.1, 0.5]], 0.06, 0.01));
  w.rod([0.5, 0.06, 0], [0.74, -0.06, 0], 0.07, 7);
  w.use('ceramic', CREAM, 1);
  w.at(0.02, 0.14, 0, () => w.scaled(0.42, 0.13, 0.17, () => w.lump(0, 0, 0, 1, 1, 10, 0)));
  w.use('ceramic', INK, 1);
  for (const s of BOTH) w.lump(0.42, 0.18, s * 0.13, 0.04, 1, 6, 0);
}
function beacon(w: Pen) {
  w.use('matte', INK, 0);
  w.mesh(plate([[0, 0], [0.6, 0.58], [0.26, 0.58], [0.26, 1], [-0.26, 1], [-0.26, 0.58], [-0.6, 0.58]], 0.12, 0));
  w.use('matte', GOLD, 0, 1.4);
  w.at(0, 0, 0.08, () => w.mesh(plate([[0, 0.11], [0.45, 0.54], [0.16, 0.54], [0.16, 0.9], [-0.16, 0.9], [-0.16, 0.54], [-0.45, 0.54]], 0.06, 0)));
}

/** A straight piece of thread between two places. */
function strand(r: Renderer3D, ax: number, ay: number, az: number, bx: number, by: number, bz: number, thick: number) {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  const flat = Math.hypot(dx, dz);
  r.push();
  r.translate(ax + dx / 2, ay + dy / 2, az + dz / 2);
  r.rotateY(Math.atan2(dx, dz));
  if (dy) r.rotateX(-Math.atan2(dy, flat));
  r.box(0, 0, 0, thick, thick * 0.6, Math.hypot(flat, dy) + thick * 0.6, RED, 0);
  r.pop();
}

const FIRE: [number, number, number, number] = [1, 0.62, 0.26, 0];
const GLOW: [number, number, number, number] = [1, 0.84, 0.5, 0];
const SHIP_AT: Vec3 = [5.15, -0.18, -2.1];
const MINOTAUR: Vec3 = [-2.15, TIERS[2].y, -3.15];
const [TORCH_DAY, TORCH_NIGHT]: readonly Vec3[] = [[0.5, 0.3, 0.12], [3.2, 1.75, 0.62]];

export function theseusTable(world: World): Scenery {
  const { byId } = world;
  const gangway = curve(byId.ship.def.path!.slice(0, 7), 0.3);
  const tail = createTail();
  const hall = { at: [-2.15, 3, -1.9] as Vec3, color: [...TORCH_DAY] as [number, number, number], reach: 2.6 };
  const quay = { at: [2.4, 1.5, -1] as Vec3, color: [...TORCH_DAY] as [number, number, number], reach: 1.6 };
  const skies = Object.values(models(Object.fromEntries(SKIES.map((tones, n) => [`sky ${n}`, skyOf(tones, -21)]))));
  const show = models({
    coast, torches,
    beast, awake: (w) => head(w, false), asleep: (w) => head(w, true), theseus, ariadne, ship, sail,
    column, oar, spool, dolphin, beacon, knot,
    next1: (w) => mark(w, 1, LIT, 0.3), next2: (w) => mark(w, 2, LIT, 0.3), next3: (w) => mark(w, 3, LIT, 0.3),
    later1: (w) => mark(w, 1, UNLIT, 0), later2: (w) => mark(w, 2, UNLIT, 0), later3: (w) => mark(w, 3, UNLIT, 0),
  });
  const NEXT = [show.next1, show.next2, show.next3];
  const LATER = [show.later1, show.later2, show.later3];

  return {
    mood: MOODS[0],
    floorRGB: [22, 14, 6],
    moodAt(view, cut) {
      if (view.dark) return EVENING;
      const now = hour(view);
      return MOODS[cut ? STEPS * Math.round(now) : Math.round(STEPS * now)];
    },
    lamps: [hall, quay],
    trail: GOLD,
    colors,
    open: ['ship'],
    parts: Object.keys(world.table.parts).concat('spool', 'wave'),
    floor: mazeFloor,
    still(w, room = true) {
      // The key of the maze on the frame.
      const trim = new Painter(w.cut);
      for (const s of BOTH) for (let i = 0; i < [18, 12, 7][w.cut]; i++) {
        const [x, z] = [s * 5.31, 5.9 + (i * 14.8) / ([18, 12, 7][w.cut] - 1)];
        trim.fill([[x - 0.17, z - 0.15], [x + 0.17, z - 0.15], [x + 0.17, z + 0.15], [x - 0.17, z + 0.15]], i % 2 ? SEA : CLAY);
      }
      w.at(0, 0.862, 0, () => trim.draw(w, 'satin', 0.001));
      plainWalls(w, { ...world, table: { ...world.table, walls: world.table.walls!.slice(0, 3) } }, { colors });
      heart(w);
      maze(w);
      if (room) garden(w);
      else {
        // In the room of the choice there is no sea: the ship lies on a shelf of its own.
        w.use('wood', colors.wood, 1);
        w.box(SHIP_AT[0], -0.9, -1.3, 3.6, 0.5, 2.9, 0.05);
      }
      for (const [x, z] of [[-5, 6.4], [-4, 6.4], [3.2, 6.2], [4.2, 6.2]]) pillar(w, x, 0.34, z, 0.62, 0.1);
      w.use('stone', STONE, 2);
      for (const s of BOTH) w.at(3.975 * s - 0.4, 0.42, 12.465, () => w.box(0, 0, 0, 1.5, 0.84, 0.12, 0.04), -0.7 * s);
      w.use('wood', WOOD, 2);
      w.cylinder(SPOOL[0], 0.15, SPOOL[1], 0.06, 0.3);
      plankRamp(w, gangway, 1.1, hex('b67f48'), CREAM, 2, 1.72);
      // The third leg stands before the ball of thread: nearer to the end it would go through it.
      wireRail(w, byId.ship.def.path!.slice(4), GOLD, [0.546, 0.765, 0.86], { x: -5, height: 0.85 }, undefined, 15);
    },
    around(w) {
      for (const [x, z, tall] of [[-11.5, 0.6, 4], [-13, -1.5, 4.6], [-15.5, 2.6, 4.4]] as const) cypress(w, x, z, tall);
      for (const [x, z, size] of [[-10.6, 4.4, 1.7], [-13.8, 7.2, 2], [-10.2, 10.5, 1.6], [-15.4, 12.6, 2]] as const) oliveTree(w, x, z, size);
      for (const [x, z, size] of [[-8.3, 7.6, 1.3], [-9.2, 8.1, 1]] as const) jar(w, x, z, size);
    },
    far: {
      state: (view) => (view.dark ? 8 : Math.round(hour(view))),
      draw(r, view) {
        if (r.level === 'plain') stand(r, skies[view.dark ? 2 : Math.min(4, Math.round(hour(view)))], 0, -5, 0);
        stand(r, show.coast, 0, 0, 0);
        stars(r, view.dark ? 0.9 : 0, view.time);
      },
    },
    draw(r, view) {
      const { time } = view;
      const sleep = asleep(view);
      const walk = walked(view);
      const sea = atSea(view);

      // The Minotaur at the heart of the maze. Asleep, his head lies on his shoulder and he breathes slowly.
      const breath = 1 + (sleep > 0.9 ? 0.03 : 0.015) * Math.sin(time * (sleep > 0.9 ? 1.5 : 2.6));
      const [mx, my, mz] = MINOTAUR;
      r.push();
      r.translate(mx, my, mz);
      r.scale(1.16, 1.16 * breath, 1.16);
      show.beast(r);
      stand(r, sleep > 0.5 ? show.asleep : show.awake, 0.16 * sleep, 1.12 - 0.2 * sleep, 0.16, 0.14 * Math.sin(time * 0.7) * (1 - sleep), -0.32 + 0.12 * sleep, -0.42 * sleep);
      r.pop();
      stand(r, show.torches, 0, 0, 0, 0, 0, 0, 1, view.dark ? 1 : 0);
      FIRE[3] = view.dark ? 0.75 : 0.3;
      for (const [x, y, z] of TORCHES) r.halo(x, y + 0.36, z, view.dark ? 1.5 : 0.8, FIRE);

      // Theseus and the thread behind him, from the quay to where he stands. Both are on the ship in the last chapter.
      const far = walk * (WALK.length - 1);
      const near = Math.min(WALK.length - 2, Math.floor(far));
      r.material('fur', 1);
      for (let i = 0; i <= near && walk > 0; i++) {
        const [a, b] = [WALK[i], WALK[i + 1]];
        const k = Math.min(1, far - i);
        if (k > 0.02) strand(r, a[0], a[1] + 0.07, a[2], lerp(a[0], b[0], k), lerp(a[1], b[1], k) + 0.07, lerp(a[2], b[2], k), 0.11);
      }
      const aboard = view.step === 3 || view.told >= 0;
      const [sx, sy, sz] = SHIP_AT;
      const [shipX, shipZ, turn] = [sx + 1.2 * sea, sz - 3.4 * sea, -0.18 + 0.5 * sea];
      const roll = 0.035 * Math.sin(time * 1.2);
      if (!aboard) {
        const [a, b] = [WALK[near], WALK[near + 1]];
        const k = far - near;
        stand(r, show.theseus, lerp(a[0], b[0], k), lerp(a[1], b[1], k) + 0.05 * Math.abs(Math.sin(far * 1.6)), lerp(a[2], b[2], k), walk > 0 ? Math.atan2(b[0] - a[0], b[2] - a[2]) + (view.step === 2 ? Math.PI : 0) : 0.3, 0, 0, 1.2);
        stand(r, show.ariadne, 2.85, 0.45, -1.75, -0.2, 0, 0, 1.2);
      }
      r.push();
      r.translate(shipX, sy + 0.04 * Math.sin(time * 1.2 + 1), shipZ);
      r.rotateY(turn);
      r.rotateZ(roll);
      show.ship(r);
      if (aboard) {
        stand(r, show.theseus, 0.85, 0.1, 0.08, 0.3, 0, 0, 1.15);
        stand(r, show.ariadne, -0.72, 0.1, 0.1, 0, 0, 0, 1.15);
      }
      r.push();
      r.translate(0.05, 2.47, 0);
      r.rotateY(-1.05);
      r.scale(0.35 + 0.65 * sailOpen(view), lerp(0.14, 1.62, sailOpen(view)), 1);
      show.sail(r);
      r.pop();
      r.pop();

      // The marks of the way, the next one in gold, and a red knot on those that are behind the ball.
      const way = view.step === 1 ? INWARD : OUTWARD;
      if (view.told < 0 && (view.step === 1 || view.step === 2)) {
        let next = true;
        for (let i = 0; i < 3; i++) {
          const { id, at: [x, z] } = way[i];
          const todo = view.left(id) > 0;
          if (todo) stand(r, (next ? NEXT : LATER)[i], x, 0, z);
          else if (view.step === 1) stand(r, show.knot, x, 0, z);
          if (todo) next = false;
        }
      }
      // The thread on the floor: behind the ball on the way in, in front of it on the way out; and what the ball has just unrolled.
      r.material('fur', 1);
      for (let i = 0; i < 3; i++) {
        const [come, go] = [laid(view, i), rest(view, i)];
        if (come > 0.01) piece(r, THREAD_IN[i], THREAD_IN[i + 1], come);
        if (go > 0.01) piece(r, THREAD_OUT[i + 1], THREAD_OUT[i], go);
      }
      const count = tail.see(view);
      for (let i = 0; i + 1 < count; i++) {
        const [a, b] = [tail.places[i], tail.places[i + 1]];
        strand(r, a.x, 0.035, a.z, b.x, 0.035, b.z, 0.1 * (1 - i / count) + 0.03);
      }

      for (const { id, at: [x, z], turn: way2 } of OARS) {
        const up = view.up(id);
        if (up > 0.01) stand(r, show.oar, x, -0.9 * (1 - up), z, way2, -2 * tilt(view.age(id)) - 0.5 * (1 - up), 0, 1, 0.5 * left(view.age(id), 0.25));
      }
      for (const { id, at: [x, z] } of COLUMNS) {
        const age = view.age(id);
        const tall = squash(age);
        r.push();
        r.translate(x, 0, z);
        r.scale(1.5 - tall / 2, tall, 1.5 - tall / 2);
        r.glow(0.3 * left(age, 0.25));
        show.column(r);
        r.pop();
      }
      stand(r, show.spool, SPOOL[0], 0.6, SPOOL[1], 0, spun(view), 0.4, 0.84 * wound(view), 0.3 * left(view.age('spool'), 0.3));
      const jump = leap(view);
      if (!view.arcade) stand(r, show.dolphin, DOLPHIN[0], 0.52 + 0.5 * jump, DOLPHIN[1], 2.4, 0, 0.1 + 0.5 * jump, 0.72, 0.2 * jump);

      const cue = wanted(view);
      if (cue) {
        const [x, y, z] = CUES[cue];
        const bob = 0.08 * Math.sin(time * 4.5);
        stand(r, show.beacon, x, y + bob, z, 0, 0, 0, 0.8);
        GLOW[3] = 0.3;
        r.halo(x, y + 0.5 + bob, z, 1, GLOW);
      }
      const night = view.dark && !cutOf(r.level);
      const flicker = 0.96 + 0.04 * Math.sin(time * 9.1);
      for (let i = 0; i < 3; i++) hall.color[i] = quay.color[i] = (night ? TORCH_NIGHT[i] : TORCH_DAY[i]) * flicker;
    },
    icon(w, step) {
      w.use('enamel', SEA, 1);
      w.cylinder(0, 0.03, 0, 0.44, 0.05);
      const p = new Painter(w.cut);
      if (step === 0) {
        p.circle(-0.04, 0, 0.26, RED, 16);
        for (const k of [-0.12, 0, 0.12]) p.line(-0.22, k - 0.08, 0.14, k + 0.08, 0.035, CREAM);
        p.line(0.18, 0.1, 0.36, 0.22, 0.05, RED);
      } else if (step === 1) {
        p.fill([[-0.16, -0.08], [0.16, -0.08], [0.1, 0.26], [-0.1, 0.26]], CREAM);
        for (const s of BOTH) p.fill([[s * 0.12, -0.08], [s * 0.3, -0.12], [s * 0.34, -0.34], [s * 0.2, -0.2]], CREAM);
        p.circle(0, 0.18, 0.1, CLAY, 10);
      } else if (step === 2) {
        p.path(times(21, (i): Place => { const a = (i * Math.PI) / 10; return [0.3 * Math.sin(a), 0.34 * Math.sin(a) * Math.cos(a)]; }), 0.08, RED);
      } else {
        p.fill([[-0.3, 0.12], [0.3, 0.12], [0.18, 0.28], [-0.18, 0.28]], WOOD);
        p.fill([[-0.2, -0.28], [0.2, -0.28], [0.24, 0.06], [-0.24, 0.06]], CREAM);
        p.line(0, -0.28, 0, 0.06, 0.08, RED);
      }
      w.at(0, 0.058, 0, () => p.draw(w, 'satin', 0.001));
    },
    settled(view) {
      const on = OARS.reduce((sum, { id }, i) => sum + (view.on(id) && view.up(id) > 0.99 ? 1 << i : 0), 0);
      return on + 8 * view.step + 64 * (sailOpen(view) > 0.99 ? 1 : 0) + 128 * (atSea(view) > 0.99 ? 1 : 0) + 256 * (asleep(view) > 0.99 ? 1 : 0);
    },
  };
}
/** How much of a piece of the floor thread is there, from its first place. */
function piece(r: Renderer3D, [ax, az]: Place, [bx, bz]: Place, share: number) {
  strand(r, ax, 0.045, az, lerp(ax, bx, share), 0.045, lerp(az, bz, share), 0.13);
}
