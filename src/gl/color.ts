import type { Color } from './types';

export function withAlpha(color: Color, alpha: number): Color {
  return [color[0], color[1], color[2], alpha];
}

/** Linear mix: `amount` 0 gives `a`, 1 gives `b`. */
export function mix(a: Color, b: Color, amount: number): Color {
  const at = (i: 0 | 1 | 2 | 3) => a[i] + (b[i] - a[i]) * amount;
  return [at(0), at(1), at(2), at(3)];
}
