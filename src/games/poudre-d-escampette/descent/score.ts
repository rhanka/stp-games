import { locale } from '../../../core/i18n';
import { measured } from '../../../core/words';
import { DT } from '../maths';
import type { Ride } from './rules';
import type { Course } from './track';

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

/** Places a rider at a known lesson spot; ignores obsolete saved formats. */
export function prepareAlpine(
  base: Ride, prepared: string | undefined, course: Course,
  extra?: (base: Ride, prepared: string | undefined, course: Course) => Ride | undefined,
): Ride {
  if (!prepared?.startsWith('lesson:')) return base;
  const custom = extra?.(base, prepared, course);
  if (custom) return custom;
  const place = (s: number, xOff = 0, patch?: Partial<Ride>): Ride => {
    const x = course.centre(s) + xOff;
    return { ...base, s, x, y: course.ground(x, s), speed: 17, ...patch };
  };
  if (prepared === 'lesson:steer') return place(25, 0, { speed: 15 });
  if (prepared === 'lesson:jump') {
    const pad = course.jumps[0];
    return pad ? place(Math.max(10, pad.s - 22), pad.xOffset) : place(30);
  }
  if (prepared === 'lesson:trick') {
    const pad = course.jumps.find((p) => p.flipAllowed) ?? course.jumps[0];
    const s = pad ? pad.s + 6 : 60, x = course.centre(s) + (pad?.xOffset ?? 0);
    return { ...base, s, x, y: course.ground(x, s) + 3.4, vy: 2.2, speed: 18, air: true, flipAllowed: true };
  }
  return base;
}
