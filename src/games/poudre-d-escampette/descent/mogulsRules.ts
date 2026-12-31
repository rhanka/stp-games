import { clamp } from '../maths';
import { airSpeed, DT, setTrickEvaluator, step, TOP, type Input, type Ride, type StepHook } from './rules';
import type { RunScore } from './score';
import type { Course } from './track';
import { evaluateTrick } from './tricks';

setTrickEvaluator(evaluateTrick);

const mogulHook: StepHook = {
  pre(r) {
    r.mogulCool = Math.max(0, (r.mogulCool ?? 0) - DT);
    r.mogulsAbsorbed ??= 0;
    r.mogulsBucked ??= 0;
    r.mogulLineTicks ??= 0;
    r.mogulFieldTicks ??= 0;
    return false;
  },
  snow(r, course) {
    const bonus = course.moguls ? (r.craft === 'skis' ? 1.24 : 1.08) : 1;
    const drag = !r.air && course.moguls && r.s >= course.moguls.sStart && r.s <= course.moguls.sEnd
      ? 0.0085 * r.speed ** 2
      : 0;
    return [bonus, drag];
  },
  ground(r, input, course, horizontal, slope, ahead) {
    if (!course.moguls || r.s < course.moguls.sStart || r.s > course.moguls.sEnd) return false;
    const sample = course.moguls.sample(r.x, r.s);
    if (sample.crest > 0.05 || sample.trough > 0.05) {
      r.mogulFieldTicks = (r.mogulFieldTicks ?? 0) + 1;
      if (Math.abs(sample.lineOffset) < 0.95) r.mogulLineTicks = (r.mogulLineTicks ?? 0) + 1;
    }
    if (sample.crest > 0.34 && (r.mogulCool ?? 0) === 0 && r.speed > 7) {
      r.mogulCool = 0.24;
      if (r.crouch >= 0.30 || input.crouch) {
        r.mogulsAbsorbed = (r.mogulsAbsorbed ?? 0) + 1;
      } else {
        r.mogulsBucked = (r.mogulsBucked ?? 0) + 1;
        const sideKick = (Math.sin(r.s * 1.7 + r.x * 0.9) >= 0 ? 1 : -1) * clamp(0.26 + (r.speed - 10) * 0.02, 0.24, 0.48);
        r.direction = clamp(r.direction + sideKick, -0.95, 0.95);
        r.heading = clamp(r.heading + sideKick * 0.85, -0.95, 0.95);
        r.speed = Math.max(6, r.speed * 0.86);
        r.air = true;
        r.airTime = 0;
        r.flipAllowed = false;
        r.vy = horizontal * slope + clamp(1.35 + (r.speed - 10) * 0.14, 1.35, 2.75);
        r.speed = airSpeed(r.speed, r.vy);
        r.event = 'jump';
      }
    } else if (input.pop && sample.trough > 0.35 && !ahead) {
      r.speed = Math.min(TOP, r.speed + 0.45);
      r.release = 0;
    }
    return true;
  },
};

export function stepMoguls(previous: Readonly<Ride>, input: Readonly<Input>, course: Course): Ride {
  return step(previous, input, course, mogulHook);
}

export function scoreBosses(ride: Readonly<Ride>, seconds: number): RunScore {
  const absorbed = ride.mogulsAbsorbed ?? 0;
  const bucked = ride.mogulsBucked ?? 0;
  const bumps = absorbed + bucked;
  const absorbRatio = bumps > 0 ? absorbed / bumps : 1;
  const fieldTicks = ride.mogulFieldTicks ?? 0;
  const lineRatio = fieldTicks > 0 ? (ride.mogulLineTicks ?? 0) / fieldTicks : 1;
  const line = Math.max(0, Math.round(3_600 * absorbRatio + 1_400 * lineRatio - 550 * ride.falls));
  const air = ride.trickScore;
  const time = Math.max(0, Math.round(5_200 - 60 * seconds));
  const total = Math.max(100, line + air + time);
  const stars: 1 | 2 | 3 = total >= 8_400 && ride.falls <= 1 ? 3 : total >= 5_800 && ride.falls <= 2 ? 2 : 1;
  return { total, stars, breakdown: { line, air, time } };
}

export function prepareBosses(base: Ride, prepared: string | undefined, course: Course): Ride | undefined {
  if (prepared !== 'lesson:absorb') return undefined;
  const s = (course.moguls?.sStart ?? 30) + 12;
  const x = course.centre(s);
  return { ...base, s, x, y: course.ground(x, s), speed: 15 };
}
