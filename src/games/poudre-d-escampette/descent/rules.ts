import { clamp, DT } from '../maths';
import { COMBE_COURSE } from './course';
import { contactRadius, treeHeight, type Course, type JumpKind, type RailKind } from './track';
import { evaluateTrick, type GrabKind, type TrickAward, type TrickSpec } from './tricks';

export { DT };
const G = 9.81;
export const TOP = 110 / 3.6;
const START = 40 / 3.6;
export const PRE_LIP = 0.18;
export const POST_LIP = 0.16;
const SPIN_RATE = 7.4;
const FLIP_RATE = 6.4;
const SPIN_TOLERANCE = 0.78;
export const FLIP_TOLERANCE = 0.85;

export type Craft = 'skis' | 'board';
export type Event = 'none' | 'jump' | 'land' | 'fall' | 'recover' | 'finish' | 'rail' | 'trick';
export interface Input {
  steer: number;
  crouch: boolean;
  pop: boolean;
  spin?: -1 | 0 | 1;
  flip?: -1 | 0 | 1;
  grab?: GrabKind | null;
}
export const REST: Input = { steer: 0, crouch: false, pop: false };

export interface Ride {
  craft: Craft;
  x: number;
  s: number;
  y: number;
  vy: number;
  speed: number;
  heading: number;
  direction: number;
  edge: number;
  skid: number;
  crouch: number;
  charge: number;
  popCharge: number;
  release: number;
  lipCoyote: number;
  lipBoost: number;
  coyoteCharge: number;
  air: boolean;
  airTime: number;
  lastAirTime: number;
  flipAllowed: boolean;
  lastJumpKind: JumpKind | null;
  lastJumpId: string | null;
  spinAngle: number;
  spinVel: number;
  flipAngle: number;
  flipVel: number;
  grab: GrabKind | null;
  grabHold: number;
  bestGrab: GrabKind | null;
  bestGrabHold: number;
  switchStance: boolean;
  railId?: string | null;
  railKind?: RailKind | null;
  railDist?: number;
  railBalance?: number;
  railKinked?: boolean;
  railCooldown?: number;
  mogulsAbsorbed?: number;
  mogulsBucked?: number;
  mogulCool?: number;
  mogulLineTicks?: number;
  mogulFieldTicks?: number;
  trickScore: number;
  comboMult: number;
  comboTimer: number;
  comboKeys: readonly string[];
  usedTricks: Readonly<Record<string, number>>;
  lastTrick: TrickAward | null;
  trickAge: number;
  fall: number;
  landing: number;
  tick: number;
  falls: number;
  offLineTicks: number;
  finished: boolean;
  event: Event;
}

export interface StepHook {
  pre?(r: Ride, input: Readonly<Input>, course: Course, descent: number): boolean;
  snow?(r: Readonly<Ride>, course: Course): readonly [number, number];
  catch?(r: Ride, nextFloor: number, course: Course): boolean;
  ground?(r: Ride, input: Readonly<Input>, course: Course, horizontal: number, slope: number, ahead: boolean): boolean;
}

const EQUIPMENT = {
  skis: { angle: 1.12, rate: 10, radius: 15.5, response: 5.6, airDrag: 0.0042 },
  board: { angle: 1.04, rate: 6.2, radius: 20, response: 4.6, airDrag: 0.0048 },
};
/** On snow the stored speed is tangent to the ground. In flight it is horizontal. */
export const speedOf = (r: Readonly<Ride>): number => r.air ? Math.hypot(r.speed, r.vy) : r.speed;

export const SNOW = {
  groomed: { grip: 1.15, roll: 0.024, skid: 0.84, sink: 0, spray: 0.63 },
  powder: { grip: 0.79, roll: 0.040, skid: 1.12, sink: 0.0028, spray: 1.55 },
  ice: { grip: 0.38, roll: 0.015, skid: 0.25, sink: 0, spray: 0.18 },
  crust: { grip: 0.68, roll: 0.034, skid: 0.98, sink: 0.0012, spray: 0.81 },
};

export function start(craft: Craft, course: Course = COMBE_COURSE): Ride {
  const x = course.centre(0);
  return {
    craft, x, s: 0, y: course.ground(x, 0), vy: 0, speed: START, heading: 0, direction: 0,
    edge: 0, skid: 0, crouch: 0, charge: 0, popCharge: 0, release: 0,
    lipCoyote: 0, lipBoost: 0, coyoteCharge: 0,
    air: false, airTime: 0, lastAirTime: 0, flipAllowed: false, lastJumpKind: null, lastJumpId: null,
    spinAngle: 0, spinVel: 0, flipAngle: 0, flipVel: 0,
    grab: null, grabHold: 0, bestGrab: null, bestGrabHold: 0, switchStance: false,
    trickScore: 0, comboMult: 1, comboTimer: 0, comboKeys: [], usedTricks: {}, lastTrick: null, trickAge: 99,
    fall: 0, landing: 0, tick: 0, falls: 0, offLineTicks: 0, finished: false, event: 'none',
  };
}

const follow = (v: number, to: number, rate: number) => v + (to - v) * Math.min(1, rate * DT);
export const airSpeed = (speed: number, vy: number) => Math.min(speed, Math.sqrt(Math.max(0, TOP ** 2 - vy ** 2)));

export function clearAirTrick(r: Ride) {
  r.spinAngle = r.spinVel = r.flipAngle = r.flipVel = r.grabHold = r.bestGrabHold = 0;
  r.grab = r.bestGrab = null;
}

export function tumble(r: Ride, course: Course) {
  r.fall = 0.85;
  r.speed = speedOf(r) * 0.38;
  r.falls++;
  r.air = r.flipAllowed = r.switchStance = false;
  r.airTime = r.lipCoyote = r.comboTimer = 0;
  clearAirTrick(r);
  r.comboMult = 1;
  r.comboKeys = [];
  r.y = course.ground(r.x, r.s);
  r.event = 'fall';
}

export function bankTrick(r: Ride, spec: TrickSpec) {
  const evaluated = evaluateTrick(spec, r.usedTricks, r.comboKeys, r.comboMult);
  if (!evaluated) return false;
  r.trickScore += evaluated.award.points;
  r.comboMult = evaluated.nextMult;
  r.comboKeys = evaluated.nextKeys;
  r.usedTricks = evaluated.nextCounts;
  r.comboTimer = 6.0;
  r.lastTrick = evaluated.award;
  r.trickAge = 0;
  return true;
}

/** Flat-snow pop vertical velocity from crouch charge (full charge >= 0.75 s airtime on flat snow). */
export const popVelocity = (charge: number) => 1.65 + 2.05 * clamp(charge, 0, 1);

/** One fixed step, in metres and seconds. No clock, random stream, or renderer. */
export function step(previous: Readonly<Ride>, input: Readonly<Input>, course: Course = COMBE_COURSE, hook?: StepHook): Ride {
  if (previous.finished) return previous;
  const r: Ride = { ...previous, tick: previous.tick + 1, event: 'none' };
  const gear = EQUIPMENT[r.craft];
  const snowGrip = SNOW[course.snow(r.x, r.s)];
  const descent = course.grade(r.x, r.s, .35);
  const crossGrade = course.grade(r.x, r.s, .35, true);
  const { pop, crouch } = input;
  const steer = clamp(input.steer, -1, 1);
  const floor = course.ground(r.x, r.s);

  r.landing = Math.max(0, r.landing - DT);
  r.trickAge += DT;
  r.crouch = follow(r.crouch, Number(crouch), 9);
  r.edge = follow(r.edge, steer * gear.angle, gear.rate);

  if (hook?.pre?.(r, input, course, descent)) {
    r.release = Math.max(0, r.release - DT);
  } else {
    if (!r.air && r.comboTimer > 0) {
      r.comboTimer = Math.max(0, r.comboTimer - DT);
      if (!r.comboTimer) { r.comboMult = 1; r.comboKeys = []; }
    }
    if (pop && !r.air && r.charge > 0.22) {
      r.release = PRE_LIP;
      r.popCharge = r.charge;
    } else {
      r.release = Math.max(0, r.release - DT);
    }
    if (!r.air) r.charge = clamp(r.charge + (crouch ? DT / 0.26 : -DT / 0.24), 0, 1);

    if (r.fall > 0) {
      r.fall = Math.max(0, r.fall - DT);
      r.s += r.speed * DT;
      r.x = follow(r.x, course.centre(r.s), 3.2);
      r.y = course.ground(r.x, r.s);
      r.direction = r.heading = r.skid = r.edge = 0;
      if (!r.fall) {
        r.speed = Math.max(r.speed, START);
        r.event = 'recover';
      }
    } else {
      const aim = r.air ? r.direction + steer * 0.22 : steer * 0.85;
      r.heading = follow(r.heading, aim, r.air ? 1.6 : gear.response * (1 - 0.27 * r.crouch));
      const beta = r.heading - r.direction;
      const [bonus, extraDrag] = hook?.snow?.(r, course) ?? [1, 0];
      if (!r.air) {
        const speed = Math.max(5, r.speed);
        const edge = Math.sin(r.edge);
        const sidecut = speed * Math.abs(edge) / (gear.radius / bonus);
        const grip = G * snowGrip.grip * bonus * (0.43 + 0.57 * Math.abs(edge)) / Math.sqrt(1 + descent ** 2 + crossGrade ** 2);
        const maxTurn = Math.min(grip / speed, sidecut + 0.38 * bonus);
        r.direction += clamp(beta * 10, -maxTurn, maxTurn) * DT;
        r.skid = Math.abs(r.heading - r.direction);
        if (Math.abs(r.x - course.centre(r.s)) > course.halfWidth * 0.72) r.offLineTicks++;
      }
      const along = Math.cos(r.direction);
      const across = Math.sin(r.direction);
      const slope = descent * along + crossGrade * across;
      const metric = Math.sqrt(1 + slope ** 2);
      const sink = snowGrip.sink * clamp(1 - (r.speed - 16) / 18, 0.35, 1);
      const aero = gear.airDrag * (1 - 0.54 * r.crouch);
      const drag = (aero + (r.air ? 0 : sink)) * r.speed ** 2;
      const brake = r.air ? 0 : (G * (slope + snowGrip.roll) / metric + snowGrip.skid * r.speed * Math.sin(r.skid) + extraDrag);
      r.speed = clamp(r.speed - (drag + brake) * DT, 4, TOP);

      if (r.air && r.lipCoyote > 0) {
        r.lipCoyote = Math.max(0, r.lipCoyote - DT);
        if (pop) {
          const timing = 0.78 + 0.22 * (r.lipCoyote / POST_LIP);
          r.vy += (popVelocity(Math.max(r.charge, r.coyoteCharge)) * 0.52 + r.lipBoost * 0.42) * timing;
          r.speed = airSpeed(r.speed, r.vy);
          r.lipCoyote = r.charge = r.release = 0;
        }
      }

      if (r.air) {
        r.airTime += DT;
        const spinCmd = input.spin ?? 0;
        const flipCmd = r.flipAllowed ? (input.flip ?? 0) : 0;
        const grabCmd = input.grab ?? null;
        if (spinCmd) {
          r.spinVel = follow(r.spinVel, spinCmd * SPIN_RATE, 14);
        } else {
          const diff = Math.round(r.spinAngle / Math.PI) * Math.PI - r.spinAngle;
          r.spinVel = follow(r.spinVel, Math.abs(diff) < 0.75 ? clamp(diff * 5, -3.5, 3.5) : 0, 10);
        }
        r.spinAngle += r.spinVel * DT;

        const maxFlip = 2 * Math.PI;
        if (flipCmd && !(Math.abs(r.flipAngle) >= maxFlip && Math.sign(r.flipAngle) === flipCmd)) {
          r.flipVel = follow(r.flipVel, flipCmd * FLIP_RATE, 14);
        } else if (Math.abs(r.flipAngle) > 0.15) {
          const diff = clamp(Math.round(r.flipAngle / maxFlip), -1, 1) * maxFlip - r.flipAngle;
          r.flipVel = follow(r.flipVel, Math.abs(diff) < 0.85 ? clamp(diff * 5, -3.8, 3.8) : 0, 10);
        } else {
          r.flipVel = follow(r.flipVel, 0, 12);
        }
        const nextFlip = r.flipAngle + r.flipVel * DT;
        if (Math.abs(nextFlip) >= maxFlip) { r.flipAngle = Math.sign(nextFlip) * maxFlip; r.flipVel = 0; }
        else r.flipAngle = nextFlip;

        if (grabCmd) {
          r.grabHold = r.grab === grabCmd ? r.grabHold + DT : DT;
          r.grab = grabCmd;
          if (r.grabHold > r.bestGrabHold) { r.bestGrab = grabCmd; r.bestGrabHold = r.grabHold; }
        } else {
          r.grab = null;
          r.grabHold = 0;
        }

        r.vy -= G * DT;
        r.speed = airSpeed(r.speed, r.vy);
      }

      const horizontal = r.speed / (r.air ? 1 : metric);
      r.s += horizontal * along * DT;
      r.x += horizontal * across * DT;
      const nextFloor = course.ground(r.x, r.s);

      if (!hook?.catch?.(r, nextFloor, course)) {
        if (r.air) {
          r.y += r.vy * DT;
          if (r.y <= nextFloor) {
            const groundRate = (nextFloor - floor) / DT;
            const impact = Math.max(0, (groundRate - r.vy) / metric);
            r.air = r.flipAllowed = false;
            r.lastAirTime = r.airTime;
            r.airTime = r.lipCoyote = 0;
            const tangent = groundRate / Math.max(horizontal, 0.1);
            r.speed = clamp((horizontal + r.vy * tangent) / Math.hypot(1, tangent), 4, TOP);
            r.y = nextFloor;
            r.landing = 0.28;

            const spinHalf = Math.round(Math.abs(r.spinAngle) / Math.PI);
            const badSpin = Math.abs(r.spinAngle) > 0.35 && Math.abs(Math.abs(r.spinAngle) - spinHalf * Math.PI) > SPIN_TOLERANCE;
            const flipTurns = Math.round(Math.abs(r.flipAngle) / (2 * Math.PI));
            const badFlip = Math.abs(r.flipAngle) > 0.35 && Math.abs(Math.abs(r.flipAngle) - flipTurns * 2 * Math.PI) > FLIP_TOLERANCE;

            if (badSpin || badFlip || impact > 10.6 + 2.2 * r.crouch || (impact > 5.2 && Math.abs(beta) > 0.63)) {
              tumble(r, course);
            } else {
              r.speed *= 1 - clamp((impact - 4 - 2 * r.crouch) * 0.035, 0, 0.27);
              if (spinHalf % 2 === 1) r.switchStance = !r.switchStance;
              const banked = bankTrick(r, {
                spinDeg: spinHalf * 180,
                flips: flipTurns,
                flipDir: r.flipAngle < 0 ? -1 : r.flipAngle > 0 ? 1 : 0,
                grab: r.bestGrab,
                grabHold: r.bestGrabHold,
              });
              clearAirTrick(r);
              r.event = banked ? 'trick' : 'land';
            }
          }
        } else {
          r.y = nextFloor;
          const lateralNow = r.x - course.centre(r.s);
          const pad = course.jumps.find((p) =>
            previous.s < p.s && r.s >= p.s && Math.abs(lateralNow - p.xOffset) <= p.halfWidth
          );
          const ahead = course.jumps.some((p) =>
            p.s > r.s && p.s - r.s < horizontal * PRE_LIP && Math.abs(lateralNow - p.xOffset) <= p.halfWidth
          );
          if (pad) {
            r.air = true;
            r.airTime = 0;
            r.flipAllowed = pad.flipAllowed;
            r.lastJumpKind = pad.kind;
            r.lastJumpId = pad.id;
            clearAirTrick(r);
            const launchSlope = (floor - course.ground(previous.x, previous.s - 0.55)) / 0.55;
            if (r.release > 0) {
              const timing = 0.80 + 0.20 * clamp(r.release / PRE_LIP, 0, 1);
              r.vy = horizontal * launchSlope + (popVelocity(r.popCharge) * 0.72 + pad.boost * 0.48) * timing;
              r.lipCoyote = r.charge = r.release = 0;
            } else {
              r.vy = horizontal * launchSlope + Math.min(1.9, pad.boost * 0.68);
              r.lipCoyote = POST_LIP;
              r.lipBoost = pad.boost;
              r.coyoteCharge = Math.max(r.charge, 0.45);
            }
            r.speed = airSpeed(horizontal, r.vy);
            r.event = 'jump';
          } else if (hook?.ground?.(r, input, course, horizontal, slope, ahead)) {
            // Handled by part-specific terrain rules (e.g. moguls).
          } else if (r.release > 0 && !ahead) {
            r.air = true;
            r.airTime = r.release = r.charge = r.lipCoyote = 0;
            r.flipAllowed = false;
            r.lastJumpKind = r.lastJumpId = null;
            clearAirTrick(r);
            r.vy = horizontal * slope + popVelocity(r.popCharge);
            r.speed = airSpeed(horizontal, r.vy);
            r.event = 'jump';
          }
        }
        if (!r.fall && collision(previous, r, course)) tumble(r, course);
      }
    }
  }

  if (r.s >= course.length) {
    r.s = course.length;
    r.finished = true;
    r.event = 'finish';
  }
  return r;
}

function collision(from: Readonly<Ride>, r: Readonly<Ride>, course: Course): boolean {
  if (Math.abs(r.x - course.centre(r.s)) > course.halfWidth) return true;
  const strip = Math.floor(r.s / course.strip);
  const dx = r.x - from.x;
  const ds = r.s - from.s;
  const span = dx * dx + ds * ds || 1;
  const dy = r.y - from.y;
  for (let k = strip - 1; k <= strip + 1; k++) {
    for (const feature of course.featuresAt(k)) {
      const { x, s, kind, size, tone } = feature;
      if (kind === 'cliff' || (kind === 'gate' && tone === 2) || Math.abs(s - r.s) > 9) continue;
      const x0 = x - from.x, s0 = s - from.s;
      const t = clamp((x0 * dx + s0 * ds) / span, 0, 1);
      const radius = contactRadius(feature) + .19;
      if ((x0 - dx * t) ** 2 + (s0 - ds * t) ** 2 < radius ** 2) {
        const height = kind === 'tree' ? treeHeight(feature) : kind === 'rock' ? size * .46 : kind === 'light' ? 7.5 : 1.65;
        if (from.y + dy * t < course.ground(x, s) + height) return true;
      }
      if (kind !== 'fence' || !tone || !ds || r.s < s || from.s > s + 8) continue;
      const across = x - course.centre(s);
      const before = from.x - course.centre(from.s) - across;
      const after = r.x - course.centre(r.s) - across;
      if (before * after > 0 || before === after) continue;
      const cross = before / (before - after);
      const at = from.s + ds * cross;
      if (at >= s && at <= s + 8 && from.y + dy * cross < course.ground(course.centre(at) + across, at) + 1.03) return true;
    }
  }
  return false;
}
