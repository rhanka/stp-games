export const DT = 1 / 60;
export const clamp = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value);
/** 0 before 0, 1 after 1, flat at both ends. */
export const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
/** What is left of a gap after `dt`, whatever the pace of the frames. */
export const near = (value: number, goal: number, speed: number, dt = DT): number => value + (goal - value) * (1 - Math.exp(-speed * dt));

/** Always the same number from 0 to 1 for the same three. Only for the slopes and the run of the day, which must stay what they are: what is drawn takes `chance` of core/random.ts.
 * Known numbers: 374761393 and 668265263 are primes of xxHash (Yann Collet), 0x5bd1e995 is the multiplier of MurmurHash2 (Austin Appleby). 1442695041 and 1274126177: origin not found. */
export function chance(a: number, b: number, seed: number): number {
  let hash = (Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(seed, 1442695041)) | 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash = Math.imul(hash ^ (hash >>> 16), 0x5bd1e995);
  return ((hash ^ (hash >>> 15)) >>> 0) / 4294967296;
}
