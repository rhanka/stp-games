/** Deterministic generator (mulberry32, Tommy Ettinger, 2017, CC0): the same seed always gives the same sequence in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Always the same number in [0, 1) for the same ones, in the same order: the variety of what is only drawn. Two numbers must be 0.01 apart to count as different. */
export const chance = (...parts: number[]): number => parts.reduce((seed, part) => createRandom(seed * 4294967296 + Math.round(part * 100))(), 0);

/** Integer in [0, limit). */
export function randomInt(random: () => number, limit: number): number {
  return Math.floor(random() * limit);
}

/** Shuffled copy (Fisher-Yates). */
export function shuffled<T>(random: () => number, items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(random, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
