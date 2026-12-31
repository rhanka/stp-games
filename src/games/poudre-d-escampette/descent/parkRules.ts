import { formatNumber } from '../../../core/i18n';
import { clamp } from '../maths';
import { bankTrick, clearAirTrick, DT, FLIP_TOLERANCE, setTrickEvaluator, step, TOP, tumble, type Input, type Ride, type StepHook } from './rules';
import type { RunScore } from './score';
import type { Course, RailKind, RailPad } from './track';
import { evaluateTrick } from './tricks';

setTrickEvaluator(evaluateTrick);

function clearRail(r: Ride) {
  r.railId = null;
  r.railKind = null;
  r.railDist = 0;
  r.railBalance = 0;
  r.railKinked = false;
}

function railHeightAt(rail: RailPad, s: number): number {
  if (rail.kind !== 'rail-kink' || rail.kinkAt === undefined) return rail.height;
  const t = clamp((s - rail.sStart) / Math.max(1, rail.sEnd - rail.sStart), 0, 1);
  if (t <= rail.kinkAt) return rail.height;
  return Math.max(0.35, rail.height - (rail.kinkDrop ?? 0.45) * clamp((t - rail.kinkAt) / 0.18, 0, 1));
}

export function railBase(kind: RailKind, distance: number, kinked: boolean): number {
  if (distance < 1.2) return 0;
  if (kind === 'box') return Math.round(180 + distance * 16);
  if (kind === 'rail-kink') return Math.round((kinked ? 440 : 280) + distance * 28);
  return Math.round(260 + distance * 22);
}

const parkHook: StepHook = {
  pre(r, input, course, descent) {
    r.railCooldown = Math.max(0, (r.railCooldown ?? 0) - DT);
    if (r.fall > 0 || !r.railId) return false;
    const rail = course.rails?.find((candidate) => candidate.id === r.railId);
    if (!rail) {
      clearRail(r);
      return false;
    }
    const steer = clamp(input.steer, -1, 1);
    const slideSpeed = clamp(r.speed, 9, TOP * 0.82);
    r.speed = slideSpeed;
    r.s += slideSpeed * DT;
    r.x = course.centre(r.s) + rail.xOffset;
    r.y = course.ground(r.x, r.s) + railHeightAt(rail, r.s);
    r.direction = 0;
    r.heading = 0;
    r.skid = 0;
    r.railDist = (r.railDist ?? 0) + slideSpeed * DT;
    const progress = clamp((r.s - rail.sStart) / Math.max(1, rail.sEnd - rail.sStart), 0, 1);
    const sway = (rail.kind === 'box' ? 0.25 : 0.65) * Math.sin(r.s * 0.45);
    let balanceDrift = ((r.railBalance ?? 0) * (rail.kind === 'box' ? 0.45 : 0.92) + sway) * DT;
    if (rail.kind === 'rail-kink' && rail.kinkAt !== undefined && !r.railKinked && progress >= rail.kinkAt) {
      r.railKinked = true;
      balanceDrift += ((r.railBalance ?? 0) >= 0 ? 0.34 : -0.34);
    }
    r.railBalance = (r.railBalance ?? 0) + balanceDrift + steer * 2.2 * DT;

    if (Math.abs(r.railBalance) >= 1.0) {
      const side = Math.sign(r.railBalance) || 1;
      r.x += side * (rail.halfWidth + 0.65);
      clearRail(r);
      r.railCooldown = 0.45;
      r.air = true;
      r.vy = 0.4;
      r.comboMult = 1;
      r.comboKeys = [];
      r.comboTimer = 0;
    } else if (input.pop || r.s >= rail.sEnd) {
      const pts = railBase(rail.kind, r.railDist, !!r.railKinked);
      const banked = pts > 0 && bankTrick(r, {
        spinDeg: 0, flips: 0, flipDir: 0, grab: null, grabHold: 0,
        extra: { key: rail.kind, points: pts, railKind: rail.kind },
      });
      clearRail(r);
      r.railCooldown = 0.35;
      r.air = true;
      r.airTime = 0;
      r.flipAllowed = false;
      r.vy = slideSpeed * descent + (input.pop ? 2.8 : 1.4);
      r.event = banked ? 'trick' : 'jump';
    }
    return true;
  },
  catch(r, nextFloor, course) {
    if ((r.railCooldown ?? 0) > 0 || !course.rails?.length) return false;
    const lateralNow = r.x - course.centre(r.s);
    for (const rail of course.rails) {
      if (r.s < rail.sStart || r.s > rail.sEnd - 1.5) continue;
      if (Math.abs(lateralNow - rail.xOffset) > rail.halfWidth + 0.35) continue;
      const rY = nextFloor + railHeightAt(rail, r.s);
      const airCatch = r.air && r.vy <= 1.8 && r.y >= rY - 0.6 && r.y <= rY + 0.95;
      const boxEntry = rail.kind === 'box' && !r.air && Math.abs(r.s - rail.sStart) < 2.2;
      if (!airCatch && !boxEntry) continue;
      const flipTurns = Math.round(Math.abs(r.flipAngle) / (2 * Math.PI));
      const flipErr = Math.abs(Math.abs(r.flipAngle) - flipTurns * 2 * Math.PI);
      if (r.air && Math.abs(r.flipAngle) > 0.4 && flipErr > FLIP_TOLERANCE) {
        tumble(r, course);
        return true;
      }
      r.railId = rail.id;
      r.railKind = rail.kind;
      r.railDist = 0;
      r.railBalance = clamp((lateralNow - rail.xOffset) * 0.38, -0.45, 0.45);
      r.railKinked = false;
      r.air = false;
      r.airTime = 0;
      r.lipCoyote = 0;
      r.flipAllowed = false;
      clearAirTrick(r);
      r.x = course.centre(r.s) + rail.xOffset;
      r.y = rY;
      r.vy = 0;
      r.event = 'rail';
      return true;
    }
    return false;
  },
};

export function stepPark(previous: Readonly<Ride>, input: Readonly<Input>, course: Course): Ride {
  return step(previous, input, course, parkHook);
}

export function scorePark(ride: Readonly<Ride>): RunScore {
  const tricks = ride.trickScore;
  const stars: 1 | 2 | 3 = tricks >= 7_500 ? 3 : tricks >= 3_200 ? 2 : 1;
  return { total: tricks, stars, breakdown: { tricks } };
}

export function formatParkOutcome(result: RunScore, _seconds: number, falls: number, finishText: string, fallsText: (n: number) => string): string {
  return `${finishText} · ${formatNumber(result.total)} pts · ${fallsText(falls)}`;
}

export function preparePark(base: Ride, prepared: string | undefined, course: Course): Ride | undefined {
  if (prepared !== 'lesson:rail') return undefined;
  const rail = course.rails?.[0];
  const s = rail ? rail.sStart - 16 : 30;
  const x = course.centre(s) + (rail?.xOffset ?? 0);
  return { ...base, s, x, y: course.ground(x, s), speed: 15 };
}
