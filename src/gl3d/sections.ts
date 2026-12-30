/**
 * Solids lofted from cross-sections along x, for hulls, keels and the like. A section is its place on the axis
 * and its outline across it; nothing here knows what the outline means, so any game can use it.
 */
import { Pen } from './loft';
import type { Point2 } from './shapes';

/** One cross-section of a solid lofted along x: `at` on the axis, `outline` a closed ring in the (z, y) plane. */
export type Section = readonly [at: number, outline: readonly Point2[]];

/** Positive when the ring runs counterclockwise in the (z, y) plane. */
const area = (outline: readonly Point2[]): number =>
  outline.reduce((sum, [z, y], i) => sum + z * outline[(i + 1) % outline.length][1] - y * outline[(i + 1) % outline.length][0], 0);

/**
 * Lofts `sections` along x into one role of `pen`, with the caps of `Pen.loft`. Every outline is a closed ring in
 * the (z, y) plane, given in either direction (they are all turned counterclockwise here), and every section has
 * the same number of points, in the same order. The first and the last rings are capped by a fan from their first
 * point, so they must be convex; the rings between them may be concave, as the open cockpit of a hull is.
 */
export function loftSections<Role extends string>(pen: Pen<Role>, role: Role, sections: readonly Section[]): void {
  pen.use(role).loft(...sections.map(([at, outline]) => {
    const ring = area(outline) < 0 ? [...outline].reverse() : outline;
    return ring.map(([z, y]) => [at, y, z]);
  }));
}

/**
 * The closed ring of a solid symmetric about z = 0, from its half on the starboard side: `half` runs from one point
 * of the centreline (z = 0) to another, and the ring comes back along the mirrored half, without repeating the ends.
 */
export function symmetric(half: readonly Point2[]): Point2[] {
  return [...half, ...half.slice(1, -1).reverse().map(([z, y]): Point2 => [-z, y])];
}
