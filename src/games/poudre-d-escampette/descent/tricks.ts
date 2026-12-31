import type { Renderer } from '../../../core/contract';
import { formatNumber } from '../../../core/i18n';
import { clamp } from '../maths';
import type { Ride } from './rules';
import type { RailKind } from './track';

export type GrabKind = 'nose' | 'tail' | 'edge' | 'cross';

export interface TrickLabels {
  readonly grabs: Readonly<Record<GrabKind, string>>;
  readonly frontflip: string;
  readonly backflip: string;
}

export type TrickFormatter = (award: TrickAward, labels: TrickLabels) => string;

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

const SPIN: Readonly<Record<number, number>> = { 180: 200, 360: 450, 540: 750, 720: 1150 };
const GRAB: Readonly<Record<GrabKind, number>> = { nose: 220, tail: 240, edge: 260, cross: 280 };

export const spinBase = (deg: number) => deg < 180 ? 0 : SPIN[deg] ?? 1150 + Math.round(((deg - 720) / 180) * 400);
export const grabBase = (grab: GrabKind, hold: number) => Math.round(GRAB[grab] * (1 + Math.min(.5, Math.max(0, hold - .16) * .7)));
export const flipBase = (flips: number) => flips <= 0 ? 0 : 650 + (flips - 1) * 750;

/** Computes trick value, repetition discount, and chain multiplier update (up to x6). */
export function evaluateTrick(
  spec: TrickSpec,
  usedCounts: Readonly<Record<string, number>>,
  comboKeys: readonly string[],
  comboMult: number,
) {
  const parts: string[] = [];
  let base = 0;
  const add = (k: string, pts: number) => { parts.push(k); base += pts; };
  if (spec.extra && spec.extra.points > 0) add(spec.extra.key, spec.extra.points);
  if (spec.spinDeg >= 180) add(`spin-${spec.spinDeg}`, spinBase(spec.spinDeg));
  if (spec.flips > 0) add(`${spec.flipDir < 0 ? 'front' : 'back'}-${spec.flips}`, flipBase(spec.flips));
  const grab = spec.grab && spec.grabHold >= .14 ? spec.grab : null;
  if (grab) add(`grab-${grab}`, grabBase(grab, spec.grabHold));
  if (!base) return null;

  const key = parts.join('+'), prior = usedCounts[key] ?? 0;
  const isNew = !comboKeys.includes(key);
  const nextMult = Math.min(6, Math.max(1, comboMult + (isNew ? Number(comboKeys.length > 0) + Number(parts.length > 1) : 0)));
  const award: TrickAward = {
    key, spinDeg: spec.spinDeg, flips: spec.flips, flipDir: spec.flipDir, grab,
    ...(spec.extra?.railKind ? { railKind: spec.extra.railKind } : {}),
    basePoints: base, points: Math.round(Math.max(40, Math.round(base / (1 + .65 * prior))) * nextMult),
    multiplier: nextMult, repeated: prior > 0,
  };
  return {
    award, nextMult,
    nextKeys: isNew ? [...comboKeys, key] : comboKeys,
    nextCounts: { ...usedCounts, [key]: prior + 1 },
  };
}

export function formatTrickName({ spinDeg, flips, flipDir, grab }: TrickAward, labels: TrickLabels): string {
  const base = flipDir < 0 ? labels.frontflip : labels.backflip;
  return [
    spinDeg >= 180 ? `${spinDeg}°` : '',
    flips > 0 ? (flips > 1 ? `${flips}× ${base}` : base) : '',
    grab ? labels.grabs[grab] : '',
  ].filter(Boolean).join(' + ');
}

/** Draws the bottom-right trick callout or active combo multiplier once tricks begin. */
export function drawTrickBadge(
  r: Renderer, ride: Readonly<Ride>, width: number, y: number,
  labels: TrickLabels, formatTrick: TrickFormatter = formatTrickName,
) {
  if (ride.lastTrick && ride.trickAge < 2) {
    const a = clamp(1 - Math.max(0, ride.trickAge - 1.45) / .55, 0, 1);
    const title = formatTrick(ride.lastTrick, labels);
    const value = `+${formatNumber(ride.lastTrick.points)}${ride.lastTrick.multiplier > 1 ? ` ×${ride.lastTrick.multiplier}` : ''}`;
    const boxW = Math.min(width - 134, clamp(Math.max(title.length * 7.4, value.length * 8.4) + 22, 120, 208));
    const bx = width - 12 - boxW;
    r.rect(bx, y - 4, boxW, 47, [.07, .16, .23, .92 * a], { radius: 9 });
    r.text(title, bx + boxW - 10, y + 14, 12, [.96, .98, 1, a], { align: 'right', weight: 'label' });
    r.text(value, bx + boxW - 10, y + 32, 15, [1, .84, .36, a], { align: 'right', weight: 'label' });
  } else if (ride.comboMult > 1) {
    const bx = width - 68;
    r.rect(bx, y + 4, 56, 32, [.08, .39, .38, .92], { radius: 9 });
    r.text(`×${ride.comboMult}`, bx + 28, y + 25, 17, [1, .92, .56, 1], { align: 'center', weight: 'label' });
  }
}
