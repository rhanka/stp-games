/**
 * What more than one table needs around its floor: a light that turns, a sky, trees, houses, the hull of a ship, waves of a theatre, smoke, and a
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
const PANE = soup([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
/** A window without its frame, turned to the player. */
export const pane = (w: Pen, x: number, y: number, z: number, wide: number, tall: number) => w.at(x, y, z, () => w.scaled(wide, tall, 1, () => w.mesh(PANE)));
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
/** The water under a row of waves that stands at this height. It never moves, so only the crests are drawn at each frame. */
export const water = (w: Pen, deep: string, y: number, z: number) => {
  w.use('satin', deep, 1);
  w.mesh(soup([-41, y - 1.4, z, 41, y - 1.4, z, 41, y - 0.16, z, -41, y - 0.16, z], times(4, () => [0, 0.5, 0.87]).flat(), [0, 1, 2, 0, 2, 3]));
};
/** The crests of a theatre, cut in wood: one long row, each 1.7 wide, that rises slowly then falls to the right. */
export function waves(w: Pen, [deep, light, foam]: readonly string[]) {
  const [count, steps, long] = [[46, 6, 1.7], [30, 3, 2.6], [24, 2, 3.2]][w.cut]; // as wide as the widest screen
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
  strip(deep, () => -0.26, (y) => y - 0.09, 0);
  strip(light, (y) => y * 0.55 - 0.42, (y) => y * 0.8 - 0.26, 0.012);
  strip(foam, (y) => y - 0.13, (y) => y, 0.006);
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

const FLAKE: Glint = [1, 1, 1, 0];
/** Falls over the table and what is behind it. */
export function snow(r: Renderer3D, cold: number, time: number) {
  FLAKE[3] = 0.85 * cold;
  if (cold > 0) for (let i = 0; i < 46; i++) {
    // The golden ratio less one: its multiples, without their whole part, are spread evenly.
    const fall = (i * 0.618 + time * (0.13 + 0.02 * (i % 4))) % 1;
    r.halo(((i * 37) % 53) / 2.9 - 9 + 0.3 * Math.sin(time + i), 7 - 7 * fall, ((i * 23) % 47) / 4.6 - 5, 0.13 + 0.05 * (i % 3), FLAKE);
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
/** The two eyes of a face that looks towards +z. */
export function eyes(w: Pen, across: number, y: number, z: number, size: number, white: Color, black: Color) {
  for (const s of [-1, 1]) {
    w.use('ceramic', white, 1);
    w.lump(s * across, y, z, size, 1, 8, 0);
    w.use('ceramic', black, 1);
    w.lump(s * across, y + 0.01, z + size * 0.8, size * 0.55, 1, 6, 0);
  }
}
