import type { Knot } from './path';

/** The same closed road, driven the other way, from the same first knot. */
export const backwards = (knots: readonly Knot[]): Knot[] => [knots[0], ...knots.slice(1).reverse()];
