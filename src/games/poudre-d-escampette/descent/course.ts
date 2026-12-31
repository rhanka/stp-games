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

export const POWDER_EDGE = 18;
export const SNOW_BANDS = [
  ['powder', 335, .75, 850, -.55],
  ['ice', 1010, .38, 1160, .65],
  ['crust', 1325, -.7, 1570, .8],
] as const;

export function snow(x: number, s: number): Surface {
  const across = x - centre(s);
  for (let i = SNOW_BANDS.length - 1; i >= 0; i--) {
    const [surface, start, entry, end, exit] = SNOW_BANDS[i];
    if (s > start + entry * across && s < end + exit * across) return surface;
  }
  return Math.abs(across) > POWDER_EDGE ? 'powder' : 'groomed';
}

const GRADES = [[330, -.17], [850, -.14], [1170, .24], [1600, .10], [LENGTH, .19]];

export function ground(x: number, s: number): number {
  let y = -0.22 * s;
  for (const [start, grade] of GRADES) y += grade * transition(s, start);
  const across = x - centre(s);
  // Valley walls, wind rolls with a metre-scale wavelength, and shallow snow ribs.
  y += 0.0045 * across ** 2 + 0.49 * Math.sin(s / 14 + x / 8)
    + clamp((Math.abs(across) - 4) / 13, 0, 1) ** 2 * (0.95 + 0.71 * Math.sin(s / 19 + across * .22))
    + 0.072 * Math.sin(x * 1.08 + s * 0.42) * Math.sin(s * 0.69);
  for (const lip of LIPS) {
    const d = s - lip;
    if (d < -22 || d > 22) continue;
    const t = 1 - Math.abs(d) / 22;
    y += 2.85 * t ** (d <= 0 ? 2 : 3) * clamp(1 - (across / 20) ** 2, 0, 1);
  }
  return y;
}

/** Slope along a centred sample, in metres of rise per metre across or downhill. */
export function grade(x: number, s: number, span: number, across = false) {
  const dx = across ? span : 0, ds = across ? 0 : span;
  return (ground(x + dx, s + ds) - ground(x - dx, s - ds)) / (2 * span);
}

export interface Feature {
  kind: 'tree' | 'pole' | 'rock' | 'fence' | 'gate';
  x: number;
  s: number;
  size: number;
  tone: number;
}

export const STRIP = 32;
const clear = (s: number, distance: number) => LIPS.every(lip => Math.abs(s - lip) > distance);

const strips = Array.from({ length: Math.ceil(LENGTH / STRIP) + 8 }, (_, index) => {
  const k = index - 4;
  const origin = k * STRIP;
  const steep = origin >= 320 && origin < 1184;
  const features: Feature[] = [];
  const put = (kind: Feature['kind'], s: number, across: number, size: number, tone: number) => {
    features.push({ kind, s, x: centre(s) + across, size, tone });
  };
  for (const side of [-1, 1]) {
    const grove = origin + 5 + 18 * chance(k, side, 19);
    for (let i = 0; i < (steep ? 7 : 4); i++) {
      const s = clamp(grove + 19 * (chance(k, i, side * 11) - .5), origin, origin + STRIP - .01);
      const close = i < (steep ? 2 : 1) && clear(s, 23) && s > 15 && s < LENGTH - 26;
      const width = close ? 5.25 + 2 * chance(k, i, side * 19) : 11 + 32 * chance(k, i, side * 31) ** 1.5;
      put('tree', s, side * width, .56 + .58 * chance(k, i, side * 27), chance(k, i, side * 25));
    }
  }
  if (origin >= 0 && origin < LENGTH - 20) {
    const side = k % 2 ? 1 : -1;
    const s = origin + 15;
    if (clear(s, 12)) {
      put('pole', s, side * 3.25, 1, k % 2);
      if (steep) put('pole', s + 13, -side * 3.55, .9, 1 - k % 2);
      if (k % 3 === 1) put('rock', s + 7, -side * 8.1, .7 + chance(k, 2, 13) * .6, 0);
      if (k % 5 === 2) for (const across of [-4.55, 4.55]) put('gate', s, across, 1, Number(across > 0));
    }
    if (k % 4 === 2 && clear(origin + 16, 25)) {
      for (let offset = 1; offset <= 25; offset += 8) put('fence', origin + offset, side * 6.05, 1, Number(offset < 25));
    }
  }
  for (const lip of LIPS) if (lip >= origin && lip < origin + STRIP) {
    for (const side of [-1, 1]) put('gate', lip, side * 6.5, 1, 2);
  }
  return features;
});

export const featuresAt = (strip: number): readonly Feature[] => strips[strip + 4] ?? [];
export const treesAt = (strip: number): readonly Feature[] => featuresAt(strip).filter(feature => feature.kind === 'tree');

export function contactRadius(feature: Feature): number {
  switch (feature.kind) {
    case 'tree': return feature.size * .62;
    case 'rock': return feature.size * .79;
    case 'gate': return .25;
    default: return .11;
  }
}

export const treeHeight = (tree: Feature) => (5.15 + tree.tone * 1.9) * tree.size;
