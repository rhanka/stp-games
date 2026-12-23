/** What only this table has: its planet, trees, houses, a lighthouse, a clock, smoke, snow. What a second table needs goes to props.ts. */
import type { Color } from '../../../gl/types';
import { soup } from '../../../gl3d/surfaces';
import type { Renderer3D } from '../../../gl3d/types';
import { blend, dice, type Glint, hex, lerp, pane, type Pen, times, TURN } from '../kit';

/** A round tree, one high. */
export function tree(w: Pen, seed: number, color: Color | string) {
  w.use('wood', '6a4a32', 1);
  w.box(0, 0.18, 0, 0.09, 0.36, 0.09, 0);
  w.use('leaf', color, seed);
  w.lump(0, 0.62, 0, 0.36, Math.abs(Math.round(seed)), 8, 0.12);
}
/** A fir under the snow. */
export function fir(w: Pen, seed: number, snow: Color) {
  w.use('wood', '5f4634', 1);
  w.box(0, 0.12, 0, 0.11, 0.24, 0.11, 0);
  for (let i = 0; i < 3; i++) {
    w.use('leaf', blend(hex('2f6a55'), hex('4f8a68'), i / 3), seed + i);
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
export const roof = (w: Pen, wide: number, up: number, deep: number, y: number) => w.at(0, y, 0, () => w.mesh(soup(
  [-wide, 0, deep, wide, 0, deep, wide, up, 0, -wide, up, 0, wide, 0, -deep, -wide, 0, -deep, -wide, up, 0, wide, up, 0, wide, 0, deep, wide, 0, -deep, wide, up, 0, -wide, 0, -deep, -wide, 0, deep, -wide, up, 0],
  [...times(4, () => [0, deep, up]), ...times(4, () => [0, deep, -up]), ...times(3, () => [1, 0, 0]), ...times(3, () => [-1, 0, 0])].flat(),
  [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 8, 9, 10, 11, 12, 13],
)));
/** A row of houses with their roofs and chimneys. `panes`: only their windows, to light them apart. */
export function houses(w: Pen, count: number, seed: number, panes = false) {
  const chance = dice(seed);
  for (let i = 0; i < count; i++) w.at((i - (count - 1) / 2) * 0.52, 0, 0, () => {
    const [tall, tone] = [chance(0.5, 0.85), Math.floor(chance(0, 4))];
    if (panes) {
      for (const x of [-0.11, 0.11]) for (const y of [0.2, tall - 0.14]) pane(w, x, y, 0.26, 0.11, 0.15);
      return;
    }
    w.use('matte', ['a4553a', 'c08a5a', '8c4a3a', 'd8c3a0'][tone], i);
    w.box(0, tall / 2, 0, 0.5, tall, 0.5, 0);
    w.use('satin', '4a4f5c', i);
    roof(w, 0.27, 0.28, 0.3, tall);
    if (w.cut > 1) return;
    w.use('matte', '7c4030', 1);
    w.box(0.14, tall + 0.24, 0.05, 0.1, 0.3, 0.14, 0);
  });
}

/** A dome that swells, then ends in a point. `r`: how wide it is at the most. */
export const bulb = (w: Pen, x: number, y: number, z: number, r: number, sides = 14) => w.lathe(x, y, z, [[r * 0.86, 0], [r, r * 0.42], [r * 0.9, r * 0.86], [r * 0.52, r * 1.3], [r * 0.16, r * 1.62], [r * 0.05, r * 1.9], [0, r * 2.2]], sides);
/** An arch with a point, flat, turned to the player. */
export const archOf = (half: number, tall: number) => {
  const line = [[-half, 0], [half, 0], [half, tall * 0.6], [half * 0.72, tall * 0.8], [0, tall], [-half * 0.72, tall * 0.8], [-half, tall * 0.6]];
  return soup(line.flatMap(([x, y]) => [x, y, 0]), line.flatMap(() => [0, 0, 1]), times(5, (i) => [0, i + 1, i + 2]).flat());
};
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
    w.use('matte', i % 2 ? 'b3261e' : 'f3e6c8', i);
    w.lathe(0, 0.2 + i * 0.32, 0, [[0.24 - i * 0.025, i ? 0 : -0.3], [0.215 - i * 0.025, 0.32]], 12);
  }
  w.use('brass', '2f4a45', 1);
  w.lathe(0, 1.46, 0, [[0.22, 0], [0.22, 0.05], [0.12, 0.05]], 12);
  w.lathe(0, 1.72, 0, [[0.18, 0], [0, 0.2]], 12);
}

/** The face of a clock with its twelve marks, turned to the player. Its hands are drawn with each frame. */
export function clockFace(w: Pen, radius: number) {
  w.use('matte', 'fff3d4', 1, 0.25);
  w.at(0, 0, -0.01, () => w.lathe(0, 0, 0, [[radius, 0], [0, 0.005]], 28), 0, Math.PI / 2);
  w.use('matte', '2a1c18', 1);
  for (let i = 0; i < 12; i++) w.at(0, 0, 0, () => w.box(0, radius * 0.82, 0, i % 3 ? 0.025 : 0.05, radius * (i % 3 ? 0.15 : 0.26), 0.012, 0), 0, 0, (i * TURN) / 12);
}

/** A cloud cut out of paper, in two tones. */
export function cloud(w: Pen) {
  for (const [tone, low, z] of [['c9cfdf', -0.12, 0], ['fdf8f0', 0, 0.02]] as const) {
    w.use('matte', tone, 1);
    for (const [x, y, size] of [[-1.3, 0, 0.42], [-0.7, 0.22, 0.6], [0, 0.36, 0.78], [0.8, 0.2, 0.6], [1.4, 0, 0.4]]) {
      w.at(x, y + low, z + 0.004 * size, () => w.mesh(soup(
        times(15, (i) => (i ? [Math.cos(((i - 1) * Math.PI) / 13) * size, Math.sin(((i - 1) * Math.PI) / 13) * size * 0.9, 0] : [0, 0, 0])).flat(),
        times(15, () => [0, 0.3, 0.95]).flat(), times(13, (i) => [0, i + 1, i + 2]).flat(),
      )));
      pane(w, x, y / 2 - 0.05 + low, z + 0.002, size * 2, y + 0.12);
    }
  }
}
const PUFF: Glint = [1, 0.98, 0.95, 0];
/** Puffs that rise from a funnel, bend to the left and fade. `share`: how much of them is seen. */
export function smoke(r: Renderer3D, x: number, y: number, z: number, time: number, count: number, size: number, share = 0.55) {
  for (let i = 0; i < count; i++) {
    const t = (time * 0.55 + i / count) % 1;
    PUFF[3] = share * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.12));
    r.halo(x - t * 0.9 * size, y + t * 1.5 * size, z - 0.2 * t, (0.45 + 1.5 * t) * size, PUFF);
  }
}

const FLAKE: Glint = [1, 1, 1, 0];
/** Falls over the table and what is behind it. */
export function snow(r: Renderer3D, cold: number, time: number) {
  FLAKE[3] = 0.85 * cold;
  if (cold > 0) for (let i = 0; i < 46; i++) {
    const fall = (i * 0.618 + time * (0.13 + 0.02 * (i % 4))) % 1;
    r.halo(((i * 37) % 53) / 2.9 - 9 + 0.3 * Math.sin(time + i), 7 - 7 * fall, ((i * 23) % 47) / 4.6 - 5, 0.13 + 0.05 * (i % 3), FLAKE);
  }
}
