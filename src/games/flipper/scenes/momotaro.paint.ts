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
