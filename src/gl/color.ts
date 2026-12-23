import type { Color } from './types';

/** An opaque colour as a style sheet writes it: `0xfffaf0`. */
export const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];

export function withAlpha(color: Color, alpha: number): Color {
  return [color[0], color[1], color[2], alpha];
}

/** Linear mix: `amount` 0 gives `a`, 1 gives `b`. */
export function mix(a: Color, b: Color, amount: number): Color {
  const at = (i: 0 | 1 | 2 | 3) => a[i] + (b[i] - a[i]) * amount;
  return [at(0), at(1), at(2), at(3)];
}

/** The same light with more colour in it: `amount` 0 changes nothing. */
export function vivify(color: Color, amount: number): Color {
  const grey = 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
  const at = (i: 0 | 1 | 2) => Math.min(1, Math.max(0, color[i] + (color[i] - grey) * amount));
  return [at(0), at(1), at(2), color[3]];
}

/** Relative luminance of an opaque colour, from 0 to 1, as in WCAG 2. */
export function luminance(color: Color): number {
  const linear = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
}

/** Contrast ratio of two opaque colours, from 1 to 21, as in WCAG 2. */
export function contrast(a: Color, b: Color): number {
  const first = luminance(a);
  const second = luminance(b);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}
