import { chance } from '../../../core/random';
import { clamp } from '../maths';

export const LENGTH = 1920;
export const HALF_WIDTH = 23;
export const LIPS = [565, 1260] as const;
export type Surface = 'groomed' | 'powder' | 'ice' | 'crust';

export function centre(s: number): number {
  return 10 * Math.sin(s / 130) + 4 * Math.sin(s / 48);
}

// Integral of a smooth step. The grade changes over 42 metres.
function transition(s: number, start: number): number {
  const t = clamp((s - start) / 42, 0, 1);
  return 42 * t ** 3 * (1 - t / 2) + Math.max(0, s - start - 42);
}

export function snow(x: number, s: number): Surface {
  const across = x - centre(s);
  if (s > 1010 + 0.38 * across && s < 1160 + 0.65 * across) return 'ice';
  if (s > 1325 - 0.7 * across && s < 1570 + 0.8 * across) return 'crust';
  if ((s > 335 + 0.75 * across && s < 850 - 0.55 * across) || Math.abs(across) > 18) return 'powder';
  return 'groomed';
}

export function ground(x: number, s: number): number {
  let y = -0.22 * s - 0.17 * transition(s, 330) - 0.14 * transition(s, 850)
    + 0.24 * transition(s, 1170) + 0.10 * transition(s, 1600) + 0.19 * transition(s, LENGTH);
  const across = x - centre(s);
  // Valley walls, wind rolls with a metre-scale wavelength, and shallow snow ribs.
  y += 0.0045 * across ** 2 + 0.33 * Math.sin(s / 17 + x / 7)
    + 0.072 * Math.sin(x * 1.08 + s * 0.42) * Math.sin(s * 0.69);
  for (const lip of LIPS) {
    const d = s - lip;
    if (d < -22 || d > 22) continue;
    const t = 1 - Math.abs(d) / 22;
    y += 2.85 * t ** (d <= 0 ? 2 : 3) * clamp(1 - (across / 20) ** 2, 0, 1);
  }
  return y;
}

export interface Tree { x: number; s: number; size: number; tone: number }

export const STRIP = 32;
const strips: readonly Tree[][] = Array.from({ length: Math.ceil(LENGTH / STRIP) + 8 }, (_, index) => {
  const k = index - 4;
  const dense = k * STRIP > 650 && k * STRIP < 1010 || k * STRIP > 1350;
  return Array.from({ length: dense ? 18 : 11 }, (_, i) => {
    const s = (k + chance(k, i, 19)) * STRIP;
    const side = i % 2 ? -1 : 1;
    const inside = dense && i < 4 && !LIPS.some((lip) => Math.abs(s - lip) < 35) && Math.abs(s - LENGTH) > 28;
    const x = centre(s) + side * (inside ? 8 + 10 * chance(k, i, 36) : 20 + 49 * chance(k, i, 31) ** 1.65);
    return { x, s, size: 0.54 + chance(k, i, 22) * 0.75, tone: chance(k, i, 25) };
  });
});

export const treesAt = (strip: number): readonly Tree[] => strips[strip + 4] ?? [];
