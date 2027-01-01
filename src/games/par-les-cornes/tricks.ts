/** What a figure is worth. Doing the same one again is worth less each time; another one right after it makes the next worth more. */
export interface Trick {
  /** Half turns count by 180. */
  readonly spin: number;
  readonly flips: number;
  readonly front: boolean;
  /** Seconds that the board was held. */
  readonly grab: number;
  readonly signature: boolean;
}
/** A landed figure: `key` tells it from the others, and the page writes its name from the parts. */
export interface Award { readonly key: string; readonly trick: Trick; readonly points: number; readonly again: boolean }

const SPINS = [0, 200, 450, 750, 1150];
const spinPoints = (degrees: number) => { const halves = Math.round(degrees / 180); return SPINS[halves] ?? 1150 + (halves - 4) * 400; };
export const GRABBED = 0.2;
export const SIGNATURE = 1800;

export interface Tricked { readonly award: Award; readonly chain: number; readonly keys: readonly string[]; readonly used: Readonly<Record<string, number>> }
export function judge(trick: Trick, used: Readonly<Record<string, number>>, keys: readonly string[], chain: number): Tricked | null {
  const parts: string[] = [];
  let base = 0;
  const add = (key: string, points: number) => { parts.push(key); base += points; };
  if (trick.signature) add('signature', SIGNATURE);
  if (trick.spin >= 180) add(`spin-${trick.spin}`, spinPoints(trick.spin));
  if (trick.flips) add(`${trick.front ? 'front' : 'back'}-${trick.flips}`, 650 + (trick.flips - 1) * 750);
  if (trick.grab > GRABBED) add('grab', Math.round(220 * (1 + Math.min(0.5, (trick.grab - 0.16) * 0.7))));
  if (!base) return null;
  const key = parts.join('+'), before = used[key] ?? 0, fresh = !keys.includes(key);
  const more = Math.min(3, chain + (fresh ? Number(keys.length > 0) + Number(parts.length > 1) : 0));
  return {
    award: { key, trick, points: Math.round(Math.max(40, base / (1 + 0.65 * before)) * more), again: before > 0 },
    chain: more, keys: (fresh ? [...keys, key] : keys).slice(-3), used: { ...used, [key]: before + 1 },
  };
}
