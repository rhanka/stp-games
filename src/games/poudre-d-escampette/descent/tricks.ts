import type { RailKind } from './track';

export type GrabKind = 'nose' | 'tail' | 'edge' | 'cross';

export interface TrickAward {
  readonly key: string;
  readonly spinDeg: number;
  readonly flips: number;
  readonly flipDir: -1 | 0 | 1;
  readonly grab: GrabKind | null;
  readonly railKind?: RailKind | null;
  readonly basePoints: number;
  readonly points: number;
  readonly multiplier: number;
  readonly repeated: boolean;
}

export interface TrickSpec {
  readonly spinDeg: number;
  readonly flips: number;
  readonly flipDir: -1 | 0 | 1;
  readonly grab: GrabKind | null;
  readonly grabHold: number;
  readonly extra?: { readonly key: string; readonly points: number; readonly railKind?: RailKind };
}

const SPIN_POINTS: Readonly<Record<number, number>> = { 180: 200, 360: 450, 540: 750, 720: 1150 };
const GRAB_POINTS: Readonly<Record<GrabKind, number>> = { nose: 220, tail: 240, edge: 260, cross: 280 };

export const spinBase = (deg: number) =>
  deg < 180 ? 0 : SPIN_POINTS[deg] ?? (1150 + Math.round(((deg - 720) / 180) * 400));

export const grabBase = (grab: GrabKind, hold: number) =>
  Math.round(GRAB_POINTS[grab] * (1 + Math.min(0.5, Math.max(0, hold - 0.16) * 0.7)));

export const flipBase = (flips: number) =>
  flips <= 0 ? 0 : 650 + (flips - 1) * 750;

/** Computes trick value, repetition discount, and chain multiplier update (up to x6). */
export function evaluateTrick(
  spec: TrickSpec,
  usedCounts: Readonly<Record<string, number>>,
  comboKeys: readonly string[],
  comboMult: number,
): { award: TrickAward; nextMult: number; nextKeys: readonly string[]; nextCounts: Readonly<Record<string, number>> } | null {
  const parts: string[] = [];
  let base = 0;
  let variety = 0;

  if (spec.extra && spec.extra.points > 0) {
    parts.push(spec.extra.key);
    base += spec.extra.points;
    variety++;
  }
  if (spec.spinDeg >= 180) {
    parts.push(`spin-${spec.spinDeg}`);
    base += spinBase(spec.spinDeg);
    variety++;
  }
  if (spec.flips > 0) {
    parts.push(spec.flipDir < 0 ? `front-${spec.flips}` : `back-${spec.flips}`);
    base += flipBase(spec.flips);
    variety++;
  }
  const grab = spec.grab && spec.grabHold >= 0.14 ? spec.grab : null;
  if (grab) {
    parts.push(`grab-${grab}`);
    base += grabBase(grab, spec.grabHold);
    variety++;
  }
  if (!base) return null;

  const key = parts.join('+');
  const prior = usedCounts[key] ?? 0;
  const discounted = Math.max(40, Math.round(base / (1 + 0.65 * prior)));
  const isNew = !comboKeys.includes(key);
  const nextMult = Math.min(6, Math.max(1, comboMult + (isNew ? (comboKeys.length > 0 ? 1 : 0) + (variety > 1 ? 1 : 0) : 0)));

  return {
    award: {
      key,
      spinDeg: spec.spinDeg,
      flips: spec.flips,
      flipDir: spec.flipDir,
      grab,
      ...(spec.extra?.railKind ? { railKind: spec.extra.railKind } : {}),
      basePoints: base,
      points: Math.round(discounted * nextMult),
      multiplier: nextMult,
      repeated: prior > 0,
    },
    nextMult,
    nextKeys: isNew ? [...comboKeys, key] : comboKeys,
    nextCounts: { ...usedCounts, [key]: prior + 1 },
  };
}
