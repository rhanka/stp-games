import { formatNumber, locale } from '../../../core/i18n';
import { measured } from '../../../core/words';
import { DT, type Ride } from './rules';
import type { RunKind } from './track';

export interface RunScore {
  readonly total: number;
  readonly stars: 1 | 2 | 3;
  readonly breakdown: {
    readonly line?: number;
    readonly time?: number;
    readonly tricks?: number;
    readonly air?: number;
  };
}

/**
 * Pure per-run scoring and 3-star thresholds:
 * - park: tricks only
 * - bosses (moguls): line + air + time
 * - combe: line + time + tricks
 * First star is always awarded for any finished careful run.
 */
export function scoreRun(kind: RunKind, ride: Readonly<Ride>, seconds: number): RunScore {
  if (kind === 'park') {
    const tricks = ride.trickScore;
    const stars: 1 | 2 | 3 = tricks >= 7_500 ? 3 : tricks >= 3_200 ? 2 : 1;
    return { total: tricks, stars, breakdown: { tricks } };
  }

  if (kind === 'bosses') {
    const bumps = ride.mogulsAbsorbed + ride.mogulsBucked;
    const absorbRatio = bumps > 0 ? ride.mogulsAbsorbed / bumps : 1;
    const lineRatio = ride.mogulFieldTicks > 0 ? ride.mogulLineTicks / ride.mogulFieldTicks : 1;
    const line = Math.max(0, Math.round(3_600 * absorbRatio + 1_400 * lineRatio - 550 * ride.falls));
    const air = ride.trickScore;
    const time = Math.max(0, Math.round(5_200 - 60 * seconds));
    const total = Math.max(100, line + air + time);
    const stars: 1 | 2 | 3 = total >= 8_400 && ride.falls <= 1 ? 3 : total >= 5_800 && ride.falls <= 2 ? 2 : 1;
    return { total, stars, breakdown: { line, air, time } };
  }

  // Combe: line + time + tricks
  const time = Math.max(0, Math.round(11_000 - 70 * seconds));
  const line = Math.max(0, Math.round(4_500 - 450 * ride.falls - 60 * (ride.offLineTicks * DT)));
  const tricks = ride.trickScore;
  const total = Math.max(100, line + time + tricks);
  const stars: 1 | 2 | 3 = total >= 11_000 && ride.falls <= 2 ? 3 : total >= 7_800 && ride.falls <= 4 ? 2 : 1;
  return { total, stars, breakdown: { line, time, tricks } };
}

export function formatOutcome(kind: RunKind, result: RunScore, seconds: number, falls: number, finishText: string, fallsText: (n: number) => string): string {
  const time = seconds.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (kind === 'park') return `${finishText} · ${formatNumber(result.total)} pts · ${fallsText(falls)}`;
  return `${finishText} · ${measured(time, 's')} · ${fallsText(falls)}`;
}
