/**
 * What more than one table needs around its floor: a light that turns, a sky, trees, houses, the hull of a ship, waves of a theatre, smoke, eyes, and a
 * thing that follows a line. It comes with the game, through kit.ts, so that a table to come only says where they stand.
 */
import type { Color } from '../../gl/types';
import type { Mood } from '../../gl3d/moods';
import { soup } from '../../gl3d/surfaces';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { blend, dice, hex, lerp, Painter, type Pen, times, TURN } from './kit';
import { curve } from './physics';
import type { Point } from './tables/types';

/** Every number of two things of the same shape, mixed. */
const mixed = <T>(a: T, b: T, t: number): T => (
  typeof a === 'number' ? lerp(a, b as number, t) : Array.isArray(a) ? a.map((value, i) => mixed(value, (b as unknown[])[i], t))
    : Object.fromEntries(Object.entries(a as object).map(([key, value]) => [key, mixed(value, (b as Record<string, unknown>)[key], t)]))
) as T;
/** From the first mood to the last, `steps` from one to the next: made once, a frame only chooses. */
export const moodsOf = (moods: readonly Mood[], steps: number): readonly Mood[] =>
  times((moods.length - 1) * steps + 1, (i) => mixed(moods[Math.floor(i / steps)], moods[Math.min(moods.length - 1, Math.floor(i / steps) + 1)], (i % steps) / steps));

type Three = readonly [number, number, number];
/**
 * One hour of a sky: its tones from the top to the foot, where its light comes from, the colour of the light and that of the air, then the glow of the
 * sun or of the moon. What comes back from the floor follows the light, and the edges follow the air.
 */
export const hourOf = (tones: readonly string[], from: Three, light: Three, air: Three, [x, y]: readonly [number, number], glow: Three, exposure: number, vignette: number): Mood => {
  const [top, middle, bottom] = tones.map((tone) => hex(tone).slice(0, 3).map((value) => value ** 1.7) as unknown as Three);
  const some = (color: Three, k: number) => color.map((value) => value * k) as unknown as Three;
  return {
    key: { direction: from, color: light, soft: 0.1 }, shadow: 0.92, sky: air, bounce: some(light, 0.15), rim: { direction: [-from[0], 0.4, -0.8], color: some(air, 2) },
    window: { direction: [0.2, 0.75, -0.6], outer: 0.86, inner: 0.985, color: light }, occlusion: { radius: 0.5, strength: 0.85 },
    exposure, saturation: 1.12, vignette, shine: 0.1, backdrop: { top, middle, bottom, horizon: 0.24, glow: { x, y, radius: 0.3, color: glow } },
  };
};

/** Without the lights there is no backdrop either: a wall of bands behind everything, from its top to its foot. */
export const skyOf = (tones: readonly string[], z = -14) => (w: Pen) => {
  for (let i = 0; i < 12; i++) {
    const [top, low] = [15 - i * 1.6, 15 - (i + 1) * 1.6];
    const at = (i / 11) * (tones.length - 1);
    const from = Math.min(tones.length - 2, Math.floor(at));
    w.use('matte', blend(hex(tones[from]), hex(tones[from + 1]), at - from), 1);
    w.mesh(soup([-60, top, z, 60, top, z, 60, low, z, -60, low, z], times(12, (k) => (k % 3 === 1 ? 1 : 0)), [0, 3, 2, 0, 2, 1]));
  }
};

/** `steps`: along each leaf; fewer for a tree that is far away. */
export function palm(w: Pen, chance: ReturnType<typeof dice>, x: number, y: number, z: number, high: number, lean: number, turn: number, size: number, steps = 9) {
  w.at(x, y, z, () => w.scaled(size, size, size, () => {
    w.use('turned', '8a6a45', x * 5);
    w.tube(times(steps, (i): Vec3 => [lean * (i / (steps - 1)) ** 2 * high, (i / (steps - 1)) * high, 0]), (t) => 0.095 - 0.035 * t + 0.012 * Math.sin(t * 50), steps - 1);
    const top = lean * high;
    for (let i = 0; i < 9; i++) {
      const a = (i * TURN) / 9 + chance(0, 0.4);
      const [long, droop] = [chance(0.85, 1.15), chance(0.5, 0.95)];
      w.use('leaf', blend(hex('4f8a34'), hex('9db84a'), chance()), i + x);
      w.sheet((u, v) => {
        const q = v * 2 - 1;
        const wide = 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95)) ** 0.8 * (0.8 + 0.2 * Math.cos(u * 40));
        const far = u * long;
        return [
          top + Math.cos(a) * far + Math.sin(a) * q * wide, high + 0.32 * Math.sin(u * 2.1) * long - droop * u * u * 0.95 - Math.abs(q) * 0.07,
          Math.sin(a) * far - Math.cos(a) * q * wide,
        ];
      }, steps, 2);
    }
    if (steps < 9) return;
    w.use('turned', '5d3a22', 2);
    for (let i = 0; i < 3; i++) w.lump(top + Math.cos(i * 2.1) * 0.1, high - 0.09, Math.sin(i * 2.1) * 0.1, 0.075, i, 8, 0.05);
  }), turn);
}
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
const PANE = soup([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
/** A window without its frame, turned to the player. */
export const pane = (w: Pen, x: number, y: number, z: number, wide: number, tall: number) => w.at(x, y, z, () => w.scaled(wide, tall, 1, () => w.mesh(PANE)));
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

/** One belt of a hull: from a height to another, how wide it is at each, its colour. */
export type Belt = readonly [from: number, to: number, low: number, high: number, color: Color];
/** A hull, its bow at +x, `long` from the middle to each end, then its deck. */
export function hull(w: Pen, long: number, wide: number, belts: readonly Belt[], deck: Color) {
  const n = w.cut > 1 ? 9 : 17;
  const line = times(n, (i) => {
    const t = (2 * i) / (n - 1) - 1;
    return [t * long, 0.2 * t * t, wide * Math.max(0, 1 - Math.abs(t) ** 3.2) ** 0.6 + 0.015, t ** 3] as const;
  });
  for (const [from, to, low, high, color] of belts) for (const s of [-1, 1]) {
    w.use('enamel', color, 2);
    w.mesh(soup(line.flatMap(([x, y, half]) => [x, y + from, s * half * low, x, y + to, s * half * high]), line.flatMap(([, , , t]) => [t, 0, s, t, 0.1, s]), times(n - 1, (i) => {
      const [p, q, r, u] = [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 3];
      return s > 0 ? [p, r, u, p, u, q] : [p, u, r, p, q, u];
    }).flat()));
  }
  w.use('wood', deck, 2);
  w.mesh(soup(line.flatMap(([x, y, half]) => [x, 0.02 + y * 0.6, -half, x, 0.02 + y * 0.6, half]), times(n * 2, () => [0, 1, 0]).flat(), times(n - 1, (i) => [2 * i, 2 * i + 1, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 2]).flat()));
}
/** Waves of a theatre, cut in wood: one long row, each 1.7 wide, that rises slowly then falls to the right. */
export function waves(w: Pen, [deep, light, foam]: readonly string[]) {
  const [count, steps, long] = [[46, 9, 1.7], [46, 4, 1.7], [24, 3, 3.2]][w.cut]; // as wide as the widest screen
  const line = times(count * steps + 1, (i) => {
    const s = Math.sin((Math.PI * (i % steps)) / steps);
    return [(i / steps - count / 2) * long + 0.2 * s ** 2, 0.42 * s ** 1.5];
  });
  const strip = (color: string, low: (y: number) => number, up: (y: number) => number, z: number) => {
    w.use('satin', color, 1);
    w.mesh(soup(
      line.flatMap(([x, y]) => [x, low(y), z, x, up(y), z]), line.flatMap(() => [0, 0.5, 0.87, 0, 0.5, 0.87]),
      times(line.length - 1, (i) => [2 * i, 2 * i + 2, 2 * i + 3, 2 * i, 2 * i + 3, 2 * i + 1]).flat(),
    ));
  };
  strip(deep, () => -1.4, (y) => y - 0.09, 0);
  strip(light, (y) => y * 0.55 - 0.42, (y) => y * 0.8 - 0.26, 0.012);
  strip(foam, (y) => y - 0.13, (y) => y, 0.006);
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
      w.box(x, y / 2 - 0.05 + low, z, size * 2, y + 0.12, 0.004, 0);
    }
  }
}
/** Draws a model at its place: turned around y, x, then z, its size, and how much it glows. */
export function stand(r: Renderer3D, show: (r: Renderer3D) => void, x: number, y: number, z: number, turnY = 0, turnX = 0, turnZ = 0, size = 1, glow = 0) {
  r.push();
  r.translate(x, y, z);
  if (turnY) r.rotateY(turnY);
  if (turnX) r.rotateX(turnX);
  if (turnZ) r.rotateZ(turnZ);
  if (size !== 1) r.scale(size);
  if (glow) r.glow(glow);
  show(r);
  r.pop();
}

type Glint = [number, number, number, number];
const PUFF: Glint = [1, 0.98, 0.95, 0];
/** Puffs that rise from a funnel, bend to the left and fade. `share`: how much of them is seen. */
export function smoke(r: Renderer3D, x: number, y: number, z: number, time: number, count: number, size: number, share = 0.55) {
  for (let i = 0; i < count; i++) {
    const t = (time * 0.55 + i / count) % 1;
    PUFF[3] = share * Math.sin(Math.PI * Math.min(1, t * 1.4 + 0.12));
    r.halo(x - t * 0.9 * size, y + t * 1.5 * size, z - 0.2 * t, (0.45 + 1.5 * t) * size, PUFF);
  }
}

const STAR: Glint = [0.9, 0.95, 1, 0];
/** Far behind the table, as many as the night lets see: from 0 to 1. */
export function stars(r: Renderer3D, night: number, time: number) {
  if (night > 0) for (let i = 0; i < 34; i++) {
    STAR[3] = night * (0.5 + 0.35 * Math.sin(time * 1.3 + i * 2.7));
    r.halo(((i * 47) % 61) / 1.6 - 19, 3.4 + ((i * 29) % 37) / 6, -13, 0.2 + 0.13 * (i % 3), STAR);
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

/** A line in space, and the distance from its start at each point. */
export interface Track { readonly points: readonly Point[]; readonly at: readonly number[]; readonly long: number }
export const trackOf = (path: readonly Point[]): Track => {
  const points = curve(path);
  let long = 0;
  const at = points.map((p, i) => (i ? (long += Math.hypot(...p.map((value, k) => value - points[i - 1][k]))) : 0));
  return { points, at, long };
};
/** Writes the place at this distance, then the angle of the way there, seen from above. */
export function along({ points, at }: Track, distance: number, into: [number, number, number, number]) {
  let i = 0;
  while (i < at.length - 2 && at[i + 1] < distance) i++;
  const [a, b] = [points[i], points[i + 1]];
  const t = (distance - at[i]) / (at[i + 1] - at[i]);
  for (let k = 0; k < 3; k++) into[k] = lerp(a[k], b[k], t);
  into[3] = Math.atan2(a[2] - b[2], b[0] - a[0]);
  return into;
}

/** A flat picture that stands up, drawn as one of the floor: x to the right, z down. */
export const upright = (w: Pen, draw: (p: Painter) => void, step = 0.004, glow = 0) => {
  const p = new Painter(w.cut);
  draw(p);
  w.at(0, 0, 0, () => p.draw(w, 'satin', step, glow, true), 0, Math.PI / 2);
};
/** A line that turns in on itself: wool, a cheek, a wind. */
export const snail = (p: Painter, x: number, z: number, size: number, wide: number, color: Color) =>
  p.path(times(10, (i) => [x + Math.cos(i * 0.7) * size * (1 - i * 0.08), z + Math.sin(i * 0.7) * size * (1 - i * 0.08)] as const), wide, color);
/** The two eyes of a face that looks towards +z. */
export function eyes(w: Pen, across: number, y: number, z: number, size: number, white: Color, black: Color) {
  for (const s of [-1, 1]) {
    w.use('ceramic', white, 1);
    w.lump(s * across, y, z, size, 1, 8, 0);
    w.use('ceramic', black, 1);
    w.lump(s * across, y + 0.01, z + size * 0.8, size * 0.55, 1, 6, 0);
  }
}
