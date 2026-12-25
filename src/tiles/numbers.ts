/** The golden ratio less one: the parts after the point of its multiples are spread evenly. */
const GOLDEN = (Math.sqrt(5) - 1) / 2;
/** The same number between 0 and 1 for the same thing, each time: for a scenery that does not move from one picture to the next. */
export const hash = (n: number): number => { const turns = n * GOLDEN; return turns - Math.floor(turns); };
/** Slow, quick, slow, from 0 to 1. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
/** On an upright phone the canvas goes up to about 190 units above and below the box, never as far as this; a game draws its place there, in 2D too: `around` in the contract. */
export const BEYOND = 260;
