import { locale } from '../../../core/i18n';
import { measured } from '../../../core/words';
import { DT, type Ride } from './rules';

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

/** Combe scoring: line + time + tricks. First star is always awarded for any finished careful run. */
export function scoreCombe(ride: Readonly<Ride>, seconds: number): RunScore {
  const time = Math.max(0, Math.round(11_000 - 70 * seconds));
  const line = Math.max(0, Math.round(4_500 - 450 * ride.falls - 60 * (ride.offLineTicks * DT)));
  const tricks = ride.trickScore;
  const total = Math.max(100, line + time + tricks);
  const stars: 1 | 2 | 3 = total >= 11_000 && ride.falls <= 2 ? 3 : total >= 7_800 && ride.falls <= 4 ? 2 : 1;
  return { total, stars, breakdown: { line, time, tricks } };
}

export function formatTimeOutcome(_result: RunScore, seconds: number, falls: number, finishText: string, fallsText: (n: number) => string): string {
  const time = seconds.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return `${finishText} · ${measured(time, 's')} · ${fallsText(falls)}`;
}
