/** Steps in a second. Every duration of the rules is a whole number of steps: a run is the same whatever the pace of the pictures. */
export const RATE = 60;
export const DT = 1 / RATE;
export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** Goes from `value` to `goal` by `most` at a time. */
export const toward = (value: number, goal: number, most: number): number => (value < goal ? Math.min(goal, value + most) : Math.max(goal, value - most));

/** A sine by whole turns, right to 0.002. Only sums and products: the same bits in every browser, which Math.sin does not promise. */
export function wave(turns: number): number {
  const part = turns - Math.floor(turns);
  const half = part < 0.5 ? part * 2 : part * 2 - 1;
  const hump = half * (1 - half);
  return ((part < 0.5 ? 1 : -1) * 16 * hump) / (5 - 4 * hump);
}

/** From 0 to 1, slow at both ends. */
export const ease = (part: number): number => part * part * (3 - 2 * part);

/** The next state of a dice, one whole number from 1 to 2147483646: the generator « minstd » of Park and Miller, with its multiplier of 1993. */
export const nextDice = (dice: number): number => (dice * 48271) % 2147483647 || 1;
