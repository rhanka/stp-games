/** The mouth and the wet fan opposite it. Heights are measured at the centre of the stream. */
export interface Jet { readonly mouth: number; readonly fan: number; readonly y: number }
export const CYCLE = 252;
export const RADIUS = 0.18;

// A swimmer has at least 0.8 m under water (weight.ts). Even at that limit
// her head clears the lower edge by 1.16 - 0.18 - (1.75 - 0.8) = 0.03 m.
export const intake = (jet: Jet) => jet.y - 1.16;

/** Allow a committed vertical jump, landing and run out (75 steps).
 * At 60 Hz, warn for 1.6 s, blow for 0.8 s and rest for 1.8 s. */
export function breath(steps: number, sea: number, jet: Jet) {
  const at = steps % CYCLE;
  return sea >= intake(jet) ? 'drowned' : at < 96 ? 'bubbles' : at < 144 ? 'blow' : 'quiet';
}

export function touches({ mouth, fan, y }: Jet, x: number, feet: number, w: number, h: number): boolean {
  return x + w / 2 > Math.min(mouth, fan) && x - w / 2 < Math.max(mouth, fan) && feet < y + RADIUS && feet + h > y - RADIUS;
}
