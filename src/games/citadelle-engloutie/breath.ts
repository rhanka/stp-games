/** The mouth and the wet fan opposite it. Heights are measured at the centre of the stream. */
export interface Jet { readonly mouth: number; readonly fan: number; readonly y: number }
export const CYCLE = 252;
export const RADIUS = 0.18;

/** At 60 Hz, bubbles for 0.9 s, a blow for 0.8 s, silence for 2.5 s. */
export function breath(steps: number, sea: number, jet: Jet) {
  const at = steps % CYCLE;
  return sea >= jet.y ? 'drowned' : at < 54 ? 'bubbles' : at < 102 ? 'blow' : 'quiet';
}

export function touches({ mouth, fan, y }: Jet, x: number, feet: number, w: number, h: number): boolean {
  return x + w / 2 > Math.min(mouth, fan) && x - w / 2 < Math.max(mouth, fan) && feet < y + RADIUS && feet + h > y - RADIUS;
}
