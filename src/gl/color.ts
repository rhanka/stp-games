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

/**
 * The options of a rounded box. They are kept, so that a frame of the game makes no object: a drawing has a few sizes, always the same.
 * With the colours, which every game loads: a file of its own weighed more than what it holds.
 */
const kept = new Map<number, { radius: number; stroke?: number }>();

export function roundOf(radius: number, stroke = 0): { radius: number; stroke?: number } {
  const key = radius * 1000 + stroke;
  let options = kept.get(key);
  if (!options) kept.set(key, (options = stroke ? { radius, stroke } : { radius }));
  return options;
}
