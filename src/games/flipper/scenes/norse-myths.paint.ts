/**
 * What is painted on the fifth table: the ice with its ash and its nine worlds, the pictures of the rune stones, the interlace. Both views draw it
 * from here, one with the painter of the floor in 3D, the other with that of src/games/flipper/flat.ts. No runic letter anywhere: pictures only.
 */
import type { Color } from '../../../gl/types';
import { type At, figureOf, paintAll } from '../figures';
import { arcOf, dice, hex, lerp, type Painter, times } from '../kit';
import type { Place } from '../tables/types';
import { WORLDS } from './norse-myths.journey';

export const [NIGHT, SNOW, GOLD, RED, GREEN, ICE, DEEP, BARK, STONE, IRON] = ['14202e', 'eef4f6', 'd3a94a', 'a8382e', '2f7a62', 'cfe0e8', '2f5a74', '6a4a38', '7a8590', '5a6470'].map(hex);
const COLORS: Readonly<Record<string, Color>> = { n: NIGHT, s: hex('76879a'), w: SNOW, g: GOLD, r: RED, e: GREEN };

/** Printed by docs/design/pinball/figures.mjs, where the places can be read. Sleipnir has no legs here: eight of them gallop apart. */
export const FIGURES = {
  horse: 'g<p6p.g,^4c<j w:n=cJaZbafeolmpootizh~e{_uXnHo>q gg|azZuUnZm`t rIpToSeJd nhujujshs',
  wolf: 's0W7Z;b<[;P@PBZG]U\\VP[P\\__dcgngojgnfucp`u^nXk>i8g3` wU][_^dZhUc gemhlhjek nlkojng',
  serpent: 'eHPVPW^Vf\\hhgmjlndsZvV|TvOzNsIjG^ wRPVPW^VeR` gYp\\s`p]n n\\r^r^o\\o',
  bolt: 'gNPZdSd[vMvH`O`',
} as const;
export type FigureName = keyof typeof FIGURES;
export const figure = (name: FigureName) => figureOf(FIGURES[name], COLORS);
export const paint = (p: Painter, name: FigureName, at: At, color?: Color) => paintAll(p, figure(name), at, color);

/** One colour for each of the nine worlds, and for its ground. */
export const LIGHTS = ['8fd3ff', 'c9b8ff', 'ff8a5a', 'ffd76a', '8fe3a0', 'f6b3c8', 'bfe9f2', 'e8c39a', 'fff0b8'].map(hex);
const GROUNDS = ['3b6f96', '5b4a8a', '7e2a22', 'a8702a', '2f7a4a', '8a4a66', '4c8496', '7a4e36', 'c98f3a'].map(hex);

/** A branch or a root: it leaves the trunk along it, then turns to its end. */
export const limb = ([x, z]: Place, [a, b]: Place, steps = 7): Place[] => times(steps, (i) => {
  const t = i / (steps - 1);
  return [lerp(x, a, t ** 1.7), lerp(z, b, t ** 0.8)];
});
/** A line that gets thinner. */
export function taper(p: Painter, line: readonly Place[], from: number, to: number, color: Color) {
  const edge = (i: number, side: number): Place => {
    const [[ax, az], [bx, bz]] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const k = (side * lerp(from, to, i / (line.length - 1))) / 2 / Math.hypot(bx - ax, bz - az);
    return [line[i][0] + (az - bz) * k, line[i][1] + (bx - ax) * k];
  };
  for (let i = 0; i + 1 < line.length; i++) p.fill([edge(i, 1), edge(i + 1, 1), edge(i + 1, -1), edge(i, -1)], color);
}
/**
 * Two ribbons that go over and under each other. `at`: the place of a share of the length and, from -1 to 1, of the width. The first ribbon, the second
 * one over it, then the first again at every other crossing: as many layers for a long one as for a short one.
 */
export function interlace(p: Painter, turns: number, at: At, wide: number, dark: Color, light: Color) {
  const steps = p.cut ? 4 : 8;
  const lay = (s: number, one: (i: number) => boolean, from: number, to: number) => {
    for (const [color, k] of [[dark, 1.8], [light, 1]] as const) for (let i = 0; i < turns; i++) if (one(i)) {
      p.path(times(to - from + 1, (n) => at((i + (from + n) / steps) / turns, s * Math.cos(Math.PI * (i + (from + n) / steps)))), wide * k, color);
    }
  };
  lay(1, () => true, 0, steps);
  lay(-1, () => true, 0, steps);
  lay(1, (i) => i % 2 > 0, steps / 4, (steps * 3) / 4);
}
/** A small round world of radius 1: its sky, its ground, a mountain or a tree on it. */
export function world(p: Painter, i: number, x: number, z: number, r: number, lit: boolean) {
  p.circle(x, z, r * 1.22, lit ? GOLD : NIGHT, 20);
  p.circle(x, z, r, lit ? LIGHTS[i] : DEEP, 20);
  const ground = lit ? GROUNDS[i] : NIGHT;
  p.fill(arcOf([x, z], r, 200, 340, 8), ground);
  if (i % 3 < 2) for (const [a, tall] of i % 3 ? [[0, 0.75]] : [[-0.3, 0.5], [0.25, 0.75]]) p.fill([[x + (a - 0.4) * r, z + 0.4 * r], [x + (a + 0.4) * r, z + 0.4 * r], [x + a * r, z + (0.4 - tall * 1.3) * r]], ground);
  else p.circle(x, z - 0.12 * r, 0.36 * r, ground, 12);
}

/** The pictures of the three rune stones, 1 wide, around their middle: a hammer with a short handle, a horse, a wave. */
export function sign(p: Painter, i: number, x: number, z: number, size: number, color: Color) {
  const at: At = (a, b) => [x + a * size, z + b * size];
  if (i === 0) {
    p.fill([at(-0.42, 0.1), at(0.42, 0.1), at(0.42, 0.42), at(0.14, 0.52), at(-0.14, 0.52), at(-0.42, 0.42)], color);
    p.line(...at(0, 0.15), ...at(0, -0.45), 0.17 * size, color);
    p.circle(...at(0, -0.45), 0.12 * size, color, 10);
  } else if (i === 1) {
    for (const shape of figure('horse').slice(0, 2)) for (const face of shape.faces) p.fill(face.map(([a, b]) => at(a * 0.27, b * 0.27 + 0.3)), color);
    for (let k = 0; k < 8; k++) p.line(...at(-0.24 + (k % 4) * 0.13 + (k > 3 ? 0.03 : 0), 0.04), ...at(-0.36 + k * 0.1, 0.42), 0.045 * size, color);
  } else for (const z0 of [-0.2, 0.15]) p.path(times(9, (k) => at(-0.45 + k * 0.1125, z0 - 0.14 * Math.sin(k * 1.57))), 0.13 * size, color);
}

/** The floor: ice over deep water, with cracks; the ash carved in it, from its roots to its crown. */
export function ice(p: Painter) {
  const fine = p.cut < 2;
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 44 : 22), [5, 21.4], [-5, 21.4]], ICE, [0, 8]);
  p.rise(1);
  // Where the ice is thin, the water shows, more and more.
  const chance = dice(8);
  for (const [k, color] of [[1, hex('b3cedb')], [0.72, hex('97bccd')]] as const) for (const [x, z, r] of [[-3.1, 9.9, 1.3], [2.6, 7.6, 1.5], [3, 13, 1.1], [-3.7, 14, 1], [0.4, 6.7, 1.2], [2.6, 18.2, 1.3], [-3.4, 18, 1.1]]) {
    p.fill(times(9, (i): Place => {
      const far = r * k * chance(0.75, 1.1);
      return [Math.max(-4.95, x + Math.cos(i * 0.698) * far), z + Math.sin(i * 0.698) * far];
    }), color, [x, z]);
  }
  // Cracks run over it.
  for (const line of [[-4.9, 8.7, -3.4, 9.3, -2.9, 10.6, -1.8, 11], [4.1, 6.4, 2.8, 7.4, 2.4, 9, 3.3, 10.4], [-4.9, 16.8, -3.2, 17.4, -2.4, 19], [1.4, 19.4, 2.4, 17.6, 4.1, 17.2]]) {
    for (let i = 0; i + 3 < line.length; i += 2) p.line(line[i], line[i + 1], line[i + 2], line[i + 3], 0.045, SNOW);
  }
  // The dark ground under the arch, its interlace of gold.
  p.rise(1);
  const under = (s: number, r: number): Place => [Math.cos(Math.PI * (1 - s)) * r, 5 - Math.sin(Math.PI * (1 - s)) * r];
  const bow = fine ? 40 : 20;
  for (let i = 0; i < bow; i++) p.fill([under(i / bow, 4.95), under((i + 1) / bow, 4.95), under((i + 1) / bow, 4.05), under(i / bow, 4.05)], NIGHT);
  p.rise(1);
  interlace(p, fine ? 22 : 12, (s, t) => under(s, 4.5 + 0.26 * t), 0.09, NIGHT, GOLD);
  // The ash: roots, trunk, crown; a leaf by each branch.
  p.rise(1);
  for (const leaves of [false, true]) for (const [i, end] of WORLDS.entries()) {
    const line = limb(i < 4 ? [-0.4, 14.2] : [-0.4, 12.8], end, fine ? 9 : 7);
    if (!leaves) taper(p, line, 0.3, 0.1, DEEP);
    else if (i > 3) for (const [k, s] of [[0.45, 1], [0.6, -1], [0.75, 1], [0.88, -1]]) {
      const [x, z] = line[Math.round(k * (line.length - 1))];
      p.fill([[x, z], [x + s * 0.18, z - 0.24], [x + s * 0.46, z - 0.22], [x + s * 0.3, z - 0.02]], GREEN);
    }
  }
  p.fill([[-0.72, 14.4], [-0.62, 13.5], [-0.66, 12.6], [-0.14, 12.6], [-0.18, 13.5], [-0.08, 14.4]], DEEP);
  p.rise(1);
  for (const [i, [x, z]] of WORLDS.entries()) world(p, i, x, z, 0.33, false);
  // Mountains under the snow rise from the foot.
  for (const snow of [false, true]) for (let i = 0; i < 9; i++) {
    const [x, tall] = [-4.4 + i * 1, [1.5, 2.2, 1.3][i % 3]];
    if (!snow) p.fill([[x - 0.62, 21.4], [x + 0.62, 21.4], [x, 21.4 - tall]], DEEP);
    else p.fill([[x - 0.23, 21.4 - tall * 0.63], [x, 21.4 - tall * 0.55], [x + 0.23, 21.4 - tall * 0.63], [x, 21.4 - tall]], SNOW);
  }
  // The lane of the launcher.
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], NIGHT);
  p.rise(1);
  interlace(p, fine ? 18 : 10, (s, t) => [4.62 + 0.2 * t, 6 + 14 * s], 0.07, NIGHT, GOLD);
}
