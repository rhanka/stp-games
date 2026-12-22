/** Seed of the first round of a test: derived from its name, or the value of E2E_SEED to try another one. */
export function seedOf(name: string, chosen?: string): number {
  if (chosen) {
    const seed = Number(chosen);
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error(`E2E_SEED is not a 32-bit number: ${chosen}`);
    return seed;
  }
  let hash = 0x811c9dc5; // FNV-1a
  for (const byte of new TextEncoder().encode(name)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash;
}
