/** What only this table has: its planet, trees, houses, a lighthouse, a clock, clouds. What a second table needs goes to props.ts. */
import type { Color } from '../../../gl/types';
import { plate } from '../../../gl3d/shapes';
import { soup } from '../../../gl3d/surfaces';
import { blend, dice, hex, lerp, pane, type Pen, TURN } from '../kit';

/** A round tree, one high. */
export function tree(w: Pen, seed: number, color: Color | string) {
  w.use('wood', '5f4634', 1);
  w.box(0, 0.18, 0, 0.09, 0.36, 0.09, 0);
  w.use('leaf', color, seed);
  w.lump(0, 0.62, 0, 0.36, Math.abs(Math.round(seed)), 8, 0.12);
}
/** A fir under the snow. */
export function fir(w: Pen, seed: number, snow: Color) {
  w.use('wood', '5f4634', 1);
  w.box(0, 0.12, 0, 0.11, 0.24, 0.11, 0);
  for (let i = 0; i < 3; i++) {
    w.use('leaf', blend(hex('2f6a5c'), hex('4f8a68'), i / 3), seed + i);
    w.lathe(0, 0.2 + i * 0.34, 0, [[0.4 - i * 0.09, 0], [0.03, 0.5]], 8);
    w.use('satin', snow, i);
    w.lathe(0, 0.36 + i * 0.34, 0, [[0.27 - i * 0.06, 0], [0, 0.36]], 7);
  }
}

/** How high the ground is at this depth of a small planet: a wheel of land, its axis towards the player. */
export const groundOf = (radius: number, half: number, z: number) => radius - 1.3 * Math.abs(z / half) ** 2.6;
/** The skin of that planet, a square at a time. `paint`: the ground at a share of the way round, clockwise from the top, and at a depth. */
export function crust(w: Pen, radius: number, half: number, paint: (share: number, z: number) => void) {
  const [around, rows] = [[96, 7], [56, 5], [40, 3]][w.cut];
  for (let i = 0; i < around; i++) for (let j = 0; j < rows; j++) {
    paint((i + 0.5) / around, lerp(-half, half, (j + 0.5) / rows));
    const [points, normals]: [number[], number[]] = [[], []];
    for (const [di, dj] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const [a, z] = [((i + di) / around) * TURN, lerp(-half, half, (j + dj) / rows)];
      const [r, lean] = [groundOf(radius, half, z), (groundOf(radius, half, z - 0.05) - groundOf(radius, half, z + 0.05)) / 0.1];
      points.push(Math.sin(a) * r, Math.cos(a) * r, z);
      normals.push(Math.sin(a), Math.cos(a), lean);
    }
    w.mesh(soup(points, normals, [0, 2, 1, 0, 3, 2]));
  }
}
/** Two slopes and two gables, half as wide and as deep as said, at the height `y`. */
export const roof = (w: Pen, wide: number, up: number, deep: number, y: number) => w.at(0, y, 0, () => w.mesh(plate([[-deep, 0], [deep, 0], [0, up]], 2 * wide, 0)), Math.PI / 2);
/** A row of houses with their roofs and chimneys. `panes`: only their windows, to light them apart. */
export function houses(w: Pen, count: number, seed: number, panes = false) {
  const chance = dice(seed);
  for (let i = 0; i < count; i++) w.at((i - (count - 1) / 2) * 0.52, 0, 0, () => {
    const [tall, tone] = [chance(0.5, 0.85), Math.floor(chance(0, 4))];
    if (panes) {
      for (const x of [-0.11, 0.11]) for (const y of [0.2, tall - 0.14]) pane(w, x, y, 0.26, 0.11, 0.15);
      return;
    }
    w.use('matte', ['a5672f', 'c08a5a', '7a4a2c', 'd9bd86'][tone], i);
    w.box(0, tall / 2, 0, 0.5, tall, 0.5, 0);
    w.use('satin', '4a4f5c', i);
    roof(w, 0.27, 0.28, 0.3, tall);
    if (w.cut > 1) return;
    w.use('matte', '7a4a2c', 1);
    w.box(0.14, tall + 0.24, 0.05, 0.1, 0.3, 0.14, 0);
  });
}

/** A dome that swells, then ends in a point. `r`: how wide it is at the most. */
export const bulb = (w: Pen, x: number, y: number, z: number, r: number, sides = 14) => w.lathe(x, y, z, [[r * 0.86, 0], [r, r * 0.42], [r * 0.9, r * 0.86], [r * 0.52, r * 1.3], [r * 0.16, r * 1.62], [r * 0.05, r * 1.9], [0, r * 2.2]], sides);
/** An arch with a point, flat, turned to the player. */
export const archOf = (half: number, tall: number) => plate([[-half, 0], [half, 0], [half, tall * 0.6], [half * 0.72, tall * 0.8], [0, tall], [-half * 0.72, tall * 0.8], [-half, tall * 0.6]], 0.02, 0);
/** A mountain with snow on its top, one wide at its foot. */
export function peak(w: Pen, seed: number, snow: Color) {
  w.use('stone', '77879a', seed);
  w.lathe(0, 0, 0, [[1, 0], [0.62, 0.62]], 7);
  w.use('satin', snow, seed);
  w.lathe(0, 0, 0, [[0.66, 0.58], [0.34, 1.12], [0, 1.62]], 7);
}
/** A lighthouse with its stripes, two high. `light`: only its flame. */
export function lighthouse(w: Pen, light = false) {
  if (light) return w.lathe(0, 1.5, 0, [[0.13, 0], [0.13, 0.2], [0, 0.2]], 10);
  for (let i = 0; i < 4; i++) {
    w.use('matte', i % 2 ? 'a8322a' : 'f6ecd9', i);
    w.lathe(0, 0.2 + i * 0.32, 0, [[0.24 - i * 0.025, i ? 0 : -0.3], [0.21 - i * 0.025, 0.32]], 12);
  }
  w.use('brass', '2f4a45', 1);
  w.lathe(0, 1.46, 0, [[0.22, 0], [0.22, 0.05], [0.12, 0.05]], 12);
  w.lathe(0, 1.72, 0, [[0.18, 0], [0, 0.2]], 12);
}

/** The face of a clock with its twelve marks, turned to the player. Its hands are drawn with each frame. */
export function clockFace(w: Pen, radius: number) {
  w.use('matte', 'f6ecd9', 1, 0.25);
  w.at(0, 0, -0.01, () => w.lathe(0, 0, 0, [[radius, 0], [0, 0.005]], 28), 0, Math.PI / 2);
  w.use('matte', '3a1c14', 1);
  for (let i = 0; i < 12; i++) w.at(0, 0, 0, () => w.box(0, radius * 0.82, 0, i % 3 ? 0.025 : 0.05, radius * (i % 3 ? 0.15 : 0.26), 0.012, 0), 0, 0, (i * TURN) / 12);
}

/** A cloud cut out of paper, in two tones. */
export function cloud(w: Pen) {
  for (const [tone, low] of [['c9cfdf', 0], ['f4f8fc', 0.12]] as const) {
    w.use('matte', tone, 1);
    for (const [x, size] of [[-1.3, 0.36], [-0.7, 0.54], [0, 0.72], [0.8, 0.54], [1.4, 0.34]]) w.at(x, size / 2 + low, low / 6 + size / 200, () => w.lathe(0, 0, 0, [[size, 0], [0, 0.001]], 16), 0, Math.PI / 2);
  }
}
