import type { Color } from './types';

/** The same light with more colour in it: `amount` 0 changes nothing. */
export function vivify(color: Color, amount: number): Color {
  const grey = 0.3 * color[0] + 0.59 * color[1] + 0.11 * color[2];
  const at = (i: 0 | 1 | 2) => Math.min(1, Math.max(0, color[i] + (color[i] - grey) * amount));
  return [at(0), at(1), at(2), color[3]];
}
