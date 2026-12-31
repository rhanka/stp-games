import type { RailKind } from './track';

export type GrabKind = 'nose' | 'tail' | 'edge' | 'cross';

export interface TrickAward {
  readonly key: string;
  readonly spinDeg: number;
  readonly flips: number;
  readonly flipDir: -1 | 0 | 1;
  readonly grab: GrabKind | null;
  readonly railKind: RailKind | null;
  readonly basePoints: number;
  readonly points: number;
  readonly multiplier: number;
  readonly repeated: boolean;
}

const SPIN_POINTS: Readonly<Record<number, number>> = { 180: 200, 360: 450, 540: 750, 720: 1150 };
const GRAB_POINTS: Readonly<Record<GrabKind, number>> = { nose: 220, tail: 240, edge: 260, cross: 280 };

export function spinBase(deg: number): number {
  if (deg < 180) return 0;
  return SPIN_POINTS[deg] ?? (1150 + Math.round(((deg - 720) / 180) * 400));
}

export function grabBase(grab: GrabKind, holdSeconds: number): number {
  const holdBonus = 1 + Math.min(0.5, Math.max(0, holdSeconds - 0.16) * 0.7);
  return Math.round(GRAB_POINTS[grab] * holdBonus);
}

export function flipBase(flips: number): number {
  if (flips <= 0) return 0;
  return flips === 1 ? 650 : 650 + (flips - 1) * 750;
}

export function railBase(kind: RailKind, distance: number, kinked: boolean): number {
  if (distance < 1.2) return 0;
  if (kind === 'box') return Math.round(180 + distance * 16);
  if (kind === 'rail-kink') return Math.round((kinked ? 440 : 280) + distance * 28);
  return Math.round(260 + distance * 22);
}

/**
 * Computes trick value, repetition discount, and chain multiplier update.
 * A chain of different tricks increases the multiplier up to x6; repeated tricks pay less.
 */
export function evaluateTrick(
  spec: { spinDeg: number; flips: number; flipDir: -1 | 0 | 1; grab: GrabKind | null; grabHold: number; railKind: RailKind | null; railDist: number; railKinked: boolean },
  usedCounts: Readonly<Record<string, number>>,
  comboKeys: readonly string[],
  comboMult: number,
): { award: TrickAward; nextMult: number; nextKeys: readonly string[]; nextCounts: Readonly<Record<string, number>> } | null {
  const parts: string[] = [];
  let base = 0;
  let variety = 0;

  if (spec.railKind) {
    const pts = railBase(spec.railKind, spec.railDist, spec.railKinked);
    if (pts > 0) {
      parts.push(spec.railKind);
      base += pts;
      variety++;
    }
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
  if (spec.grab && spec.grabHold >= 0.14) {
    parts.push(`grab-${spec.grab}`);
    base += grabBase(spec.grab, spec.grabHold);
    variety++;
  }

  if (base === 0 || parts.length === 0) return null;

  const key = parts.join('+');
  const prior = usedCounts[key] ?? 0;
  const repeated = prior > 0;
  const discount = 1 / (1 + 0.65 * prior);
  const discounted = Math.max(40, Math.round(base * discount));

  const isNewInChain = !comboKeys.includes(key);
  const stepUp = isNewInChain ? (comboKeys.length > 0 ? 1 : 0) + (variety > 1 ? 1 : 0) : 0;
  const nextMult = Math.min(6, Math.max(1, comboMult + stepUp));
  const points = Math.round(discounted * nextMult);
  const nextKeys = isNewInChain ? [...comboKeys, key] : comboKeys;
  const nextCounts = { ...usedCounts, [key]: prior + 1 };

  return {
    award: {
      key,
      spinDeg: spec.spinDeg,
      flips: spec.flips,
      flipDir: spec.flipDir,
      grab: spec.grab && spec.grabHold >= 0.14 ? spec.grab : null,
      railKind: spec.railKind,
      basePoints: base,
      points,
      multiplier: nextMult,
      repeated,
    },
    nextMult,
    nextKeys,
    nextCounts,
  };
}
