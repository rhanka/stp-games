/** The same number between 0 and 1 for the same thing, each time: for a scenery that does not move from one picture to the next. */
export const hash = (n: number): number => ((n * 2654435761) >>> 0) / 4294967296;
/** Slow, quick, slow, from 0 to 1. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
/** On an upright phone a flat view goes as far above and below its box; a game draws its place there too. */
export const BEYOND = 260;
