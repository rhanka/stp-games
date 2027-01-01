/** What only this table has: its planet, trees, houses, a lighthouse, a clock, clouds. What a second table needs goes to props.ts. */
import type { Color } from '../../../gl/types';
import { plate } from '../../../gl3d/shapes';
import { soup } from '../../../gl3d/surfaces';
import { blend, dice, hex, lerp, pane, type Pen, times, TURN } from '../kit';
import { BARK, BLUEGREY, CREAM, CRIMSON, FLIP, IRON, LEATHER, OCHRE, SAND_C, SLATE, SNOW, TAN, WOOD_D } from './eighty-days.paint';

const HALF = Math.PI / 2;
/** Compact lathe helper from flat `[r, y, ...]` pairs. */
export const spin = (w: Pen, x: number, y: number, z: number, n: number, ...p: number[]) =>
  w.lathe(x, y, z, times(p.length / 2, (i): [number, number] => [p[2 * i], p[2 * i + 1]]), n);

/** A round tree, one high. */
export function tree(w: Pen, seed: number, color: Color | string) {
  w.use('wood', WOOD_D, 1);
  w.box(0, 0.18, 0, 0.09, 0.36, 0.09, 0);
  w.use('leaf', color, seed);
  w.lump(0, 0.62, 0, 0.36, Math.abs(Math.round(seed)), 8, 0.12);
}
/** A fir under the snow. */
export function fir(w: Pen, seed: number) {
  w.use('wood', WOOD_D, 1);
  w.box(0, 0.12, 0, 0.11, 0.24, 0.11, 0);
  for (let i = 0; i < 3; i++) {
    w.use('leaf', blend(FLIP, hex('4f8a68'), i / 3), seed + i);
    spin(w, 0, 0.2 + i * 0.34, 0, 8, 0.4 - i * 0.09, 0, 0.03, 0.5);
    w.use('satin', SNOW, i);
    spin(w, 0, 0.36 + i * 0.34, 0, 7, 0.27 - i * 0.06, 0, 0, 0.36);
  }
}

export const PARTS = 4;
/** Half of the depth of the planet: a wheel of land, 6 high from its axis, which goes towards the player. */
const HALF_D = 2.8;
/** How high its ground is at this depth. */
export const groundOf = (z: number) => 6 - 1.3 * Math.abs(z / HALF_D) ** 2.6;
/** The skin of that planet, a square at a time. `paint`: the ground at a share of the way round, clockwise from the top, and at a depth. `part`: which quarter of it. */
export function crust(w: Pen, part: number, paint: (share: number, z: number) => void) {
  const [around, rows] = [[96, 7], [56, 5], [40, 3]][w.cut];
  for (let i = (part * around) / PARTS; i < ((part + 1) * around) / PARTS; i++) for (let j = 0; j < rows; j++) {
    paint((i + 0.5) / around, lerp(-HALF_D, HALF_D, (j + 0.5) / rows));
    const [points, normals]: [number[], number[]] = [[], []];
    for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [a, z] = [((i + di) / around) * TURN, lerp(-HALF_D, HALF_D, (j + dj) / rows)];
      const [r, lean] = [groundOf(z), (groundOf(z - 0.05) - groundOf(z + 0.05)) / 0.1];
      points.push(Math.sin(a) * r, Math.cos(a) * r, z);
      normals.push(Math.sin(a), Math.cos(a), lean);
    }
    w.mesh(soup(points, normals, [0, 2, 1, 0, 3, 2]));
  }
}
/** Two slopes and two gables, half as wide and as deep as said, at the height `y`. */
export const roof = (w: Pen, wide: number, up: number, deep: number, y: number) => w.at(0, y, 0, () => w.mesh(plate([[-deep, 0], [deep, 0], [0, up]], 2 * wide, 0)), HALF);
const HOUSE_TONES = [OCHRE, TAN, LEATHER, SAND_C];
/** A row of houses with their roofs and chimneys. `panes`: only their windows, to light them apart. */
export function houses(w: Pen, count: number, seed: number, panes = false) {
  const chance = dice(seed);
  for (let i = 0; i < count; i++) w.at((i - (count - 1) / 2) * 0.52, 0, 0, () => {
    const [tall, tone] = [chance(0.5, 0.85), Math.floor(chance(0, 4))];
    if (panes) {
      for (const x of [-0.11, 0.11]) for (const y of [0.2, tall - 0.14]) pane(w, x, y, 0.26, 0.11, 0.15);
      return;
    }
    w.use('matte', HOUSE_TONES[tone], i);
    w.box(0, tall / 2, 0, 0.5, tall, 0.5, 0);
    w.use('satin', SLATE, i);
    roof(w, 0.27, 0.28, 0.3, tall);
    if (w.cut > 1) return;
    w.use('matte', LEATHER, 1);
    w.box(0.14, tall + 0.24, 0.05, 0.1, 0.3, 0.14, 0);
  });
}

/** A dome that swells, then ends in a point. `r`: how wide it is at the most. */
export const bulb = (w: Pen, x: number, y: number, z: number, r: number, sides: number) => spin(w, x, y, z, sides, r * 0.86, 0, r, r * 0.42, r * 0.9, r * 0.86, r * 0.52, r * 1.3, r * 0.16, r * 1.62, r * 0.05, r * 1.9, 0, r * 2.2);
/** A mountain with snow on its top, one wide at its foot. */
export function peak(w: Pen, seed: number) {
  w.use('stone', BLUEGREY, seed);
  spin(w, 0, 0, 0, 7, 1, 0, 0.62, 0.62);
  w.use('satin', SNOW, seed);
  spin(w, 0, 0, 0, 7, 0.66, 0.58, 0.34, 1.12, 0, 1.62);
}
/** A lighthouse with its stripes, two high. `light`: only its flame. */
export function lighthouse(w: Pen, light = false) {
  if (light) return spin(w, 0, 1.5, 0, 10, 0.13, 0, 0.13, 0.2, 0, 0.2);
  for (let i = 0; i < 4; i++) {
    w.use('matte', i % 2 ? CRIMSON : CREAM, i);
    spin(w, 0, 0.2 + i * 0.32, 0, 12, 0.24 - i * 0.025, i ? 0 : -0.3, 0.21 - i * 0.025, 0.32);
  }
  w.use('brass', IRON, 1);
  spin(w, 0, 1.72, 0, 12, 0.18, 0, 0, 0.2);
}

/** The face of a clock with its twelve marks, 0.54 from its middle to its edge, turned to the player. Its hands are drawn with each frame. */
export function clockFace(w: Pen) {
  w.use('matte', CREAM, 1, 0.25);
  w.at(0, 0, -0.01, () => spin(w, 0, 0, 0, 28, 0.54, 0, 0, 0.005), 0, HALF);
  w.use('matte', BARK, 1);
  for (let i = 0; i < 12; i++) w.at(0, 0, 0, () => w.box(0, 0.44, 0, i % 3 ? 0.025 : 0.05, i % 3 ? 0.08 : 0.14, 0.012, 0), 0, 0, (i * TURN) / 12);
}

/** A cloud cut out of paper. */
export function cloud(w: Pen) {
  w.use('matte', SNOW, 1);
  for (const [x, size] of [[-1.3, 0.36], [-0.7, 0.54], [0, 0.72], [0.8, 0.54]]) w.at(x, size / 2, size / 200, () => spin(w, 0, 0, 0, 12, size, 0, 0, 0.001), 0, HALF);
}
