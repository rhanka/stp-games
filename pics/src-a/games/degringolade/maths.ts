/** Numbers of the rules. Nothing here comes from the engine of the browser when two of them could answer differently. */
export const DT = 1 / 60;
const PI = Math.PI;

export const clamp = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value);
export const sign = (value: number): number => (value > 0 ? 1 : value < 0 ? -1 : 0);
/** `Math.hypot` may differ by its last bit from one browser to the next. */
export const length = (a: number, b: number): number => Math.sqrt(a * a + b * b);

/** The only sine of the rules, for the same reason. */
export function sin(x: number): number {
  x -= 2 * PI * Math.round(x / (2 * PI));
  if (x > PI / 2) x = PI - x;
  else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 - q / 39916800)))));
}
export const cos = (x: number): number => sin(x + PI / 2);

/** The generator of the site (mulberry32), with its state in plain sight: it is a part of the race. */
export interface Dice { state: number }
export const createDice = (seed: number): Dice => ({ state: seed >>> 0 });
export function roll(dice: Dice): number {
  dice.state = (dice.state + 0x6d2b79f5) >>> 0;
  let t = dice.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
