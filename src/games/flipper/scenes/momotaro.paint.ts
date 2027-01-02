import { arcOf, blend, hex, type Painter, times } from '../kit';
import type { Place } from '../tables/types';

export const INK = hex('152b37');
export const BLUE = hex('234666');
export const WATER = hex('32647b');
export const DEEP = hex('254e66');
export const WAKE = hex('729394');
export const PEEL = hex('e67c68');
export const BLUSH = hex('b84e50');
export const GOLD = hex('f6c37c');
export const CREAM = hex('ffe4b8');
export const WOOD = hex('774631');
export const LEAF = hex('5e835a');
export const JADE = hex('395a50');
export const BAMBOO = hex('a8ad65');
export const RIM = hex('6a5548');

const bank = (z: number) => 1.46 * Math.sin((z - 8) * 0.45) + 0.3;
export function river(p: Painter) {
  const x = (z: number, offset: number) => bank(z) + offset;
  for (const [wide, color] of [[2.25, DEEP], [1.72, WATER], [1.21, blend(DEEP, WATER, 0.62)]] as const) {
    for (let z = 1; z < 20; z++) p.fill([[x(z, -wide), z], [x(z, wide), z], [x(z + 1, wide), z + 1], [x(z + 1, -wide), z + 1]], color);
  }
  for (let i = 0; i < 32; i++) {
    const z = 2.3 + (i * 41 % 162) / 10;
    const side = ((i * 17) % 29 - 14) / 10;
    const long = 0.12 + (i % 4) * 0.13;
    p.path([[x(z, side - long), z + 0.05], [x(z, side), z], [x(z, side + long), z + 0.05]], 0.025 + (i % 3) * 0.01, WAKE);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 12; i++) {
    const z = 4.5 + i * 1.21;
    const x = (s < 0 ? 3.78 : 2.95) * s + 0.26 * Math.sin(i * 2.6);
    p.fill([[x - 0.26, z + 0.04], [x - 0.05, z - 0.13], [x + 0.24, z - 0.08], [x + 0.1, z + 0.16]], i % 3 ? DEEP : JADE);
  }
}

export function peach(p: Painter, x: number, z: number, size: number) {
  const lobe = (offset: number, width: number, color: typeof PEEL) => {
    const at: Place = [x + offset * size, z];
    p.fill(arcOf(at, size, 0, 337.5, 15).map(([px, pz]): Place => [at[0] + (px - at[0]) * width, pz]), color, at);
  };
  lobe(0.3, 0.65, BLUSH);
  lobe(-0.24, 0.69, PEEL);
  p.fill([[x, z - size * 0.74], [x + size * 0.38, z - size * 1.22], [x + size * 1.01, z - size * 1.27], [x + size * 0.65, z - size * 0.89]], LEAF);
}

/** Inlaid paw, curled monkey tail, and long barred pheasant feather. */
export function emblem(p: Painter, i: number, x: number, z: number, s: number, color = CREAM) {
  if (i === 0) {
    p.circle(x, z + s * 0.25, s * 0.44, color, 12);
    for (let toe = 0; toe < 4; toe++) p.circle(x + (toe - 1.5) * s * 0.44, z - s * (toe === 0 || toe === 3 ? 0.26 : 0.52), s * 0.16, color, 8);
  } else if (i === 1) {
    const curl = times(13, (n): Place => {
      const a = n * 0.48;
      const r = s * (0.75 - 0.045 * n);
      return [x + Math.cos(a + 1.6) * r, z + Math.sin(a + 1.6) * r];
    });
    p.path([[x + s * 0.41, z + s * 0.84], ...curl], s * 0.18, color);
  } else {
    p.fill([[x - s * 0.63, z + s * 0.84], [x - s * 0.18, z - s * 0.38], [x + s * 0.66, z - s * 0.95], [x + s * 0.36, z + s * 0.06]], color);
    for (let j = 0; j < 3; j++) p.line(x + (0.03 + 0.15 * j) * s, z + (0.06 - 0.28 * j) * s, x + (0.2 + j * 0.15) * s, z + (0.25 - 0.3 * j) * s, s * 0.045, RIM);
  }
}

export function child(p: Painter, x: number, z: number, s: number) {
  p.fill([[x - 0.65 * s, z + 0.65 * s], [x - 0.2 * s, z - 0.05 * s], [x + 0.2 * s, z - 0.05 * s], [x + 0.65 * s, z + 0.65 * s], [x, z + 0.9 * s]], PEEL);
  p.circle(x, z - 0.29 * s, s * 0.42, CREAM, 14);
  p.fill([[x - 0.39 * s, z - 0.35 * s], [x - 0.3 * s, z - 0.63 * s], [x, z - 0.73 * s], [x + 0.37 * s, z - 0.55 * s], [x + 0.35 * s, z - 0.39 * s]], INK);
  for (const d of [-1, 1]) p.circle(x + d * s * 0.15, z - s * 0.27, s * 0.04, INK, 8);
}

/** Side-on figures for the flat view, with the same colours as the carvings. */
export function portrait(p: Painter, figure: number) {
  if (figure === 0) {
    for (const x of [-0.16, 0.14]) {
      p.line(x, -0.72, x, -0.07, 0.22, BLUE);
      p.line(x, -0.06, x + 0.13, -0.06, 0.11, GOLD);
    }
    p.path([[-0.36, -0.67], [-0.29, -1.08], [0.26, -1.08], [0.36, -0.68]], 0.17, CREAM);
    p.fill([[-0.22, -1.13], [0.19, -1.13], [0.27, -0.61], [-0.26, -0.61]], CREAM);
    p.line(-0.12, -1.1, 0.19, -0.82, 0.055, BLUE);
    p.line(-0.26, -0.72, 0.24, -0.72, 0.11, PEEL);
    p.circle(0.01, -1.34, 0.22, GOLD);
    p.path([[-0.19, -1.35], [-0.13, -1.52], [0.11, -1.54], [0.21, -1.43]], 0.094, INK);
    p.circle(0.105, -1.35, 0.023, INK);
  } else if (figure === 1) {
    for (const x of [-0.31, 0.22]) p.line(x, -0.44, x + 0.055, -0.07, 0.13, GOLD);
    p.path([[-0.32, -0.48], [-0.56, -0.6], [-0.54, -0.8], [-0.37, -0.75]], 0.11, PEEL);
    p.line(-0.32, -0.44, 0.28, -0.52, 0.31, WOOD);
    p.circle(0.34, -0.63, 0.21, PEEL);
    p.fill([[0.17, -0.68], [0.22, -0.97], [0.36, -0.75], [0.49, -0.93], [0.53, -0.64]], PEEL);
    p.line(0.31, -0.56, 0.59, -0.57, 0.13, CREAM);
    p.circle(0.58, -0.6, 0.055, INK);
    p.circle(0.43, -0.66, 0.034, INK);
  } else if (figure === 2) {
    p.path([[-0.26, -0.38], [-0.14, -0.65], [0.23, -0.58], [0.34, -0.23]], 0.16, WOOD);
    p.path([[-0.26, -0.42], [-0.18, -0.17], [-0.02, -0.11]], 0.14, RIM);
    p.circle(0.13, -0.67, 0.24, WOOD);
    p.circle(0.28, -0.66, 0.14, PEEL);
    p.circle(0.33, -0.7, 0.031, INK);
  } else {
    for (const x of [-0.11, 0.1]) p.line(x, -0.34, x + 0.035, -0.1, 0.05, GOLD);
    p.fill([[-0.86, -0.57], [-0.23, -0.38], [0.07, -0.47], [-0.27, -0.57]], RIM);
    p.line(-0.23, -0.38, 0.17, -0.44, 0.24, JADE);
    p.line(0.11, -0.4, 0.3, -0.68, 0.16, JADE);
    p.circle(0.34, -0.7, 0.108, BLUSH);
    p.circle(0.38, -0.72, 0.026, INK);
    p.fill([[0.43, -0.74], [0.55, -0.7], [0.42, -0.66]], CREAM);
  }
}
