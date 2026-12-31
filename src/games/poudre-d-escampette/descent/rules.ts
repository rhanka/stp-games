import { clamp, DT } from '../maths';
import { COMBE_COURSE } from './course';
import { contactRadius, treeHeight, type Course, type JumpKind, type RailKind, type RailPad } from './track';
import { evaluateTrick, type GrabKind, type TrickAward } from './tricks';

export { DT };
const G = 9.81;
const TOP = 110 / 3.6;
const START = 40 / 3.6;
export const PRE_LIP = 0.18;
export const POST_LIP = 0.16;
const SPIN_RATE = 7.4; // rad/s (~424 deg/s -> clean 180/360/540/720)
const FLIP_RATE = 6.4; // rad/s (~367 deg/s -> clean front/backflip on medium & large kickers)
const SPIN_TOLERANCE = 0.78; // ~45 deg around multiples of 180
const FLIP_TOLERANCE = 0.85; // ~49 deg around multiples of 360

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
  // Trick state
  spinAngle: number;
  spinVel: number;
  flipAngle: number;
  flipVel: number;
  grab: GrabKind | null;
  grabHold: number;
  bestGrab: GrabKind | null;
  bestGrabHold: number;
  switchStance: boolean;
  // Rail state
  railId: string | null;
  railKind: RailKind | null;
  railDist: number;
  railBalance: number;
  railKinked: boolean;
  railCooldown: number;
  // Mogul state (used in B3)
  mogulsAbsorbed: number;
  mogulsBucked: number;
  mogulCool: number;
  mogulLineTicks: number;
  mogulFieldTicks: number;
  // Scoring & combo
  trickScore: number;
  comboMult: number;
  comboTimer: number;
  comboKeys: readonly string[];
  usedTricks: Readonly<Record<string, number>>;
  lastTrick: TrickAward | null;
  trickAge: number;
  // Life / run state
  fall: number;
  landing: number;
  tick: number;
  falls: number;
  offLineTicks: number;
  finished: boolean;
  event: Event;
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
    air: false, airTime: 0, lastAirTime: 0, flipAllowed: false,
    lastJumpKind: null, lastJumpId: null,
    spinAngle: 0, spinVel: 0, flipAngle: 0, flipVel: 0,
    grab: null, grabHold: 0, bestGrab: null, bestGrabHold: 0, switchStance: false,
    railId: null, railKind: null, railDist: 0, railBalance: 0, railKinked: false, railCooldown: 0,
    mogulsAbsorbed: 0, mogulsBucked: 0, mogulCool: 0, mogulLineTicks: 0, mogulFieldTicks: 0,
    trickScore: 0, comboMult: 1, comboTimer: 0, comboKeys: [], usedTricks: {}, lastTrick: null, trickAge: 99,
    fall: 0, landing: 0, tick: 0, falls: 0, offLineTicks: 0, finished: false, event: 'none',
  };
}

const follow = (v: number, to: number, rate: number) => v + (to - v) * Math.min(1, rate * DT);
const airSpeed = (speed: number, vy: number) => Math.min(speed, Math.sqrt(Math.max(0, TOP ** 2 - vy ** 2)));

function clearAirTrick(r: Ride) {
  r.spinAngle = 0;
  r.spinVel = 0;
  r.flipAngle = 0;
  r.flipVel = 0;
  r.grab = null;
  r.grabHold = 0;
  r.bestGrab = null;
  r.bestGrabHold = 0;
}

function clearRail(r: Ride) {
  r.railId = null;
  r.railKind = null;
  r.railDist = 0;
  r.railBalance = 0;
  r.railKinked = false;
}

function tumble(r: Ride, course: Course) {
  r.fall = 0.85;
  r.speed = speedOf(r) * 0.38;
  r.falls++;
  r.air = false;
  r.airTime = 0;
  r.lipCoyote = 0;
  r.flipAllowed = false;
  clearAirTrick(r);
  clearRail(r);
  // A fall loses the active combo multiplier and unbanked trick!
  r.comboMult = 1;
  r.comboTimer = 0;
  r.comboKeys = [];
  r.switchStance = false;
  r.y = course.ground(r.x, r.s);
  r.event = 'fall';
}

function bankTrick(
  r: Ride,
  spec: Parameters<typeof evaluateTrick>[0],
) {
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

function railHeightAt(rail: RailPad, s: number): number {
  if (rail.kind !== 'rail-kink' || rail.kinkAt === undefined) return rail.height;
  const t = clamp((s - rail.sStart) / Math.max(1, rail.sEnd - rail.sStart), 0, 1);
  if (t <= rail.kinkAt) return rail.height;
  const drop = rail.kinkDrop ?? 0.45;
  return Math.max(0.35, rail.height - drop * clamp((t - rail.kinkAt) / 0.18, 0, 1));
}

/** Flat-snow pop vertical velocity from crouch charge (full charge >= 0.75 s airtime on flat snow). */
export const popVelocity = (charge: number) => 1.65 + 2.05 * clamp(charge, 0, 1);

/** One fixed step, in metres and seconds. No clock, random stream, or renderer. */
export function step(previous: Readonly<Ride>, input: Readonly<Input>, course: Course = COMBE_COURSE): Ride {
  if (previous.finished) return previous;
  const r: Ride = { ...previous, tick: previous.tick + 1, event: 'none' };
  const gear = EQUIPMENT[r.craft];
  const surface = course.snow(r.x, r.s);
  const snowGrip = SNOW[surface];
  const descent = course.grade(r.x, r.s, .35);
  const crossGrade = course.grade(r.x, r.s, .35, true);
  const { pop, crouch } = input;
  const steer = clamp(input.steer, -1, 1);
  const floor = course.ground(r.x, r.s);

  r.landing = Math.max(0, r.landing - DT);
  r.railCooldown = Math.max(0, r.railCooldown - DT);
  r.mogulCool = Math.max(0, r.mogulCool - DT);
  r.trickAge += DT;
  if (!r.air && !r.railId && r.comboTimer > 0) {
    r.comboTimer = Math.max(0, r.comboTimer - DT);
    if (r.comboTimer === 0) {
      r.comboMult = 1;
      r.comboKeys = [];
    }
  }
  r.crouch = follow(r.crouch, Number(crouch), 9);
  r.edge = follow(r.edge, steer * gear.angle, gear.rate);

  if (pop && !r.air && !r.railId && r.charge > 0.22) {
    r.release = PRE_LIP;
    r.popCharge = r.charge;
  } else {
    r.release = Math.max(0, r.release - DT);
  }
  if (!r.air && !r.railId) r.charge = clamp(r.charge + (crouch ? DT / 0.26 : -DT / 0.24), 0, 1);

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
  } else if (r.railId !== null) {
    const rail = course.rails.find((candidate) => candidate.id === r.railId);
    if (!rail) {
      clearRail(r);
    } else {
      const slideSpeed = clamp(r.speed, 9, TOP * 0.82);
      r.speed = slideSpeed;
      r.s += slideSpeed * DT;
      r.x = course.centre(r.s) + rail.xOffset;
      r.y = course.ground(r.x, r.s) + railHeightAt(rail, r.s);
      r.direction = 0;
      r.heading = 0;
      r.skid = 0;
      r.railDist += slideSpeed * DT;
      // Balance physics: slight instability + deterministic kink impulse countered by thumb steering.
      const progress = clamp((r.s - rail.sStart) / Math.max(1, rail.sEnd - rail.sStart), 0, 1);
      const sway = (rail.kind === 'box' ? 0.25 : 0.65) * Math.sin(r.s * 0.45);
      let balanceDrift = (r.railBalance * (rail.kind === 'box' ? 0.45 : 0.92) + sway) * DT;
      if (rail.kind === 'rail-kink' && rail.kinkAt !== undefined && !r.railKinked && progress >= rail.kinkAt) {
        r.railKinked = true;
        balanceDrift += (r.railBalance >= 0 ? 0.34 : -0.34);
      }
      r.railBalance += balanceDrift + steer * 2.2 * DT;

      if (Math.abs(r.railBalance) >= 1.0) {
        // Lost balance on rail: drop off sideways without banking rail points, reset combo.
        const side = Math.sign(r.railBalance) || 1;
        r.x += side * (rail.halfWidth + 0.65);
        clearRail(r);
        r.railCooldown = 0.45;
        r.air = true;
        r.vy = 0.4;
        r.comboMult = 1;
        r.comboKeys = [];
        r.comboTimer = 0;
      } else if (pop || r.s >= rail.sEnd) {
        const banked = bankTrick(r, {
          spinDeg: 0, flips: 0, flipDir: 0, grab: null, grabHold: 0,
          railKind: rail.kind, railDist: r.railDist, railKinked: r.railKinked,
        });
        clearRail(r);
        r.railCooldown = 0.35;
        r.air = true;
        r.airTime = 0;
        r.flipAllowed = false;
        r.vy = slideSpeed * descent + (pop ? 2.8 : 1.4);
        r.event = banked ? 'trick' : 'jump';
      }
    }
  } else {
    const aim = r.air ? r.direction + steer * 0.22 : steer * 0.85;
    r.heading = follow(r.heading, aim, r.air ? 1.6 : gear.response * (1 - 0.27 * r.crouch));
    const beta = r.heading - r.direction;
    if (!r.air) {
      const speed = Math.max(5, r.speed);
      const edge = Math.sin(r.edge);
      const mogulBonus = course.moguls ? (r.craft === 'skis' ? 1.24 : 1.08) : 1;
      const sidecut = speed * Math.abs(edge) / (gear.radius / mogulBonus);
      const grip = G * snowGrip.grip * mogulBonus * (0.43 + 0.57 * Math.abs(edge)) / Math.sqrt(1 + descent ** 2 + crossGrade ** 2);
      const maxTurn = Math.min(grip / speed, sidecut + 0.38 * mogulBonus);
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
    const mogulDrag = !r.air && course.moguls && r.s >= course.moguls.sStart && r.s <= course.moguls.sEnd
      ? 0.0085 * r.speed ** 2
      : 0;
    const brake = r.air ? 0 : (G * (slope + snowGrip.roll) / metric + snowGrip.skid * r.speed * Math.sin(r.skid) + mogulDrag);
    r.speed = clamp(r.speed - (drag + brake) * DT, 4, TOP);

    // Post-lip coyote tolerance: releasing the thumb just after riding over a lip still adds the pop impulse.
    if (r.air && r.lipCoyote > 0) {
      r.lipCoyote = Math.max(0, r.lipCoyote - DT);
      if (pop) {
        const timing = 0.78 + 0.22 * (r.lipCoyote / POST_LIP);
        const charge = Math.max(r.charge, r.coyoteCharge);
        r.vy += (popVelocity(charge) * 0.52 + r.lipBoost * 0.42) * timing;
        r.speed = airSpeed(r.speed, r.vy);
        r.lipCoyote = 0;
        r.charge = 0;
        r.release = 0;
      }
    }

    if (r.air) {
      r.airTime += DT;
      // In-air trick gestures: spin (sideways), flip (up/down on medium/large kickers only), grab (hold still).
      const spinCmd = input.spin ?? 0;
      const flipCmd = r.flipAllowed ? (input.flip ?? 0) : 0;
      const grabCmd = input.grab ?? null;
      if (spinCmd !== 0) {
        r.spinVel = follow(r.spinVel, spinCmd * SPIN_RATE, 14);
      } else {
        // Gently ease spin toward nearest 180-deg landing multiple once thumb lets go!
        const nearest = Math.round(r.spinAngle / Math.PI) * Math.PI;
        const diff = nearest - r.spinAngle;
        r.spinVel = follow(r.spinVel, Math.abs(diff) < 0.75 ? clamp(diff * 5, -3.5, 3.5) : 0, 10);
      }
      r.spinAngle += r.spinVel * DT;

      const maxFlip = 2 * Math.PI;
      const flipCapped = flipCmd !== 0 && Math.abs(r.flipAngle) >= maxFlip && Math.sign(r.flipAngle) === flipCmd;
      if (flipCmd !== 0 && !flipCapped) {
        r.flipVel = follow(r.flipVel, flipCmd * FLIP_RATE, 14);
      } else if (Math.abs(r.flipAngle) > 0.15) {
        const nearest = clamp(Math.round(r.flipAngle / maxFlip), -1, 1) * maxFlip;
        const diff = nearest - r.flipAngle;
        r.flipVel = follow(r.flipVel, Math.abs(diff) < 0.85 ? clamp(diff * 5, -3.8, 3.8) : 0, 10);
      } else {
        r.flipVel = follow(r.flipVel, 0, 12);
      }
      const nextFlip = r.flipAngle + r.flipVel * DT;
      if (Math.abs(nextFlip) >= maxFlip) {
        r.flipAngle = Math.sign(nextFlip) * maxFlip;
        r.flipVel = 0;
      } else {
        r.flipAngle = nextFlip;
      }

      if (grabCmd) {
        if (r.grab === grabCmd) r.grabHold += DT;
        else { r.grab = grabCmd; r.grabHold = DT; }
        if (r.grabHold > r.bestGrabHold) {
          r.bestGrab = grabCmd;
          r.bestGrabHold = r.grabHold;
        }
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

    // Check rail / box capture (from air or box entry).
    let caughtRail = false;
    if (r.railCooldown === 0 && course.rails.length > 0) {
      const lateralNow = r.x - course.centre(r.s);
      for (const rail of course.rails) {
        if (r.s < rail.sStart || r.s > rail.sEnd - 1.5) continue;
        if (Math.abs(lateralNow - rail.xOffset) > rail.halfWidth + 0.35) continue;
        const rY = nextFloor + railHeightAt(rail, r.s);
        const airCatch = r.air && r.vy <= 1.8 && r.y >= rY - 0.6 && r.y <= rY + 0.95;
        const boxEntry = rail.kind === 'box' && !r.air && Math.abs(r.s - rail.sStart) < 2.2;
        if (!airCatch && !boxEntry) continue;
        // Landing mid-flip onto a rail is a tumble!
        const flipTurns = Math.round(Math.abs(r.flipAngle) / (2 * Math.PI));
        const flipErr = Math.abs(Math.abs(r.flipAngle) - flipTurns * 2 * Math.PI);
        if (r.air && Math.abs(r.flipAngle) > 0.4 && flipErr > FLIP_TOLERANCE) {
          tumble(r, course);
          caughtRail = true;
          break;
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
        caughtRail = true;
        break;
      }
    }

    if (!caughtRail) {
      if (r.air) {
        r.y += r.vy * DT;
        if (r.y <= nextFloor) {
          const groundRate = (nextFloor - floor) / DT;
          const impact = Math.max(0, (groundRate - r.vy) / metric);
          r.air = false;
          r.lastAirTime = r.airTime;
          r.airTime = 0;
          r.lipCoyote = 0;
          r.flipAllowed = false;
          const tangent = groundRate / Math.max(horizontal, 0.1);
          r.speed = clamp((horizontal + r.vy * tangent) / Math.hypot(1, tangent), 4, TOP);
          r.y = nextFloor;
          r.landing = 0.28;

          const spinHalfTurns = Math.round(Math.abs(r.spinAngle) / Math.PI);
          const spinErr = Math.abs(Math.abs(r.spinAngle) - spinHalfTurns * Math.PI);
          const badSpin = Math.abs(r.spinAngle) > 0.35 && spinErr > SPIN_TOLERANCE;

          const flipTurns = Math.round(Math.abs(r.flipAngle) / (2 * Math.PI));
          const flipErr = Math.abs(Math.abs(r.flipAngle) - flipTurns * 2 * Math.PI);
          const badFlip = Math.abs(r.flipAngle) > 0.35 && flipErr > FLIP_TOLERANCE;

          if (badSpin || badFlip || impact > 10.6 + 2.2 * r.crouch || (impact > 5.2 && Math.abs(beta) > 0.63)) {
            tumble(r, course);
          } else {
            r.speed *= 1 - clamp((impact - 4 - 2 * r.crouch) * 0.035, 0, 0.27);
            if (spinHalfTurns % 2 === 1) r.switchStance = !r.switchStance;
            const banked = bankTrick(r, {
              spinDeg: spinHalfTurns * 180,
              flips: flipTurns,
              flipDir: r.flipAngle < 0 ? -1 : r.flipAngle > 0 ? 1 : 0,
              grab: r.bestGrab,
              grabHold: r.bestGrabHold,
              railKind: null,
              railDist: 0,
              railKinked: false,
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
            const popVy = (popVelocity(r.popCharge) * 0.72 + pad.boost * 0.48) * timing;
            r.vy = horizontal * launchSlope + popVy;
            r.lipCoyote = 0;
            r.charge = 0;
            r.release = 0;
          } else {
            r.vy = horizontal * launchSlope + Math.min(1.9, pad.boost * 0.68);
            r.lipCoyote = POST_LIP;
            r.lipBoost = pad.boost;
            r.coyoteCharge = Math.max(r.charge, 0.45);
          }
          r.speed = airSpeed(horizontal, r.vy);
          r.event = 'jump';
        } else if (course.moguls && r.s >= course.moguls.sStart && r.s <= course.moguls.sEnd) {
          // Mogul field: press to absorb each crest, release in the trough to extend into short turns.
          const sample = course.moguls.sample(r.x, r.s);
          if (sample.crest > 0.05 || sample.trough > 0.05) {
            r.mogulFieldTicks++;
            if (Math.abs(sample.lineOffset) < 0.95) r.mogulLineTicks++;
          }
          if (sample.crest > 0.34 && r.mogulCool === 0 && r.speed > 7) {
            r.mogulCool = 0.24;
            if (r.crouch >= 0.30 || crouch) {
              // Absorbed cleanly: stays planted, keeps line, builds mogul rhythm.
              r.mogulsAbsorbed++;
            } else {
              // Not absorbed: bucked off the mogul crest and thrown laterally off line!
              r.mogulsBucked++;
              const sideKick = (Math.sin(r.s * 1.7 + r.x * 0.9) >= 0 ? 1 : -1) * clamp(0.26 + (r.speed - 10) * 0.02, 0.24, 0.48);
              r.direction = clamp(r.direction + sideKick, -0.95, 0.95);
              r.heading = clamp(r.heading + sideKick * 0.85, -0.95, 0.95);
              r.speed = Math.max(6, r.speed * 0.86);
              r.air = true;
              r.airTime = 0;
              r.flipAllowed = false;
              r.vy = horizontal * slope + clamp(1.35 + (r.speed - 10) * 0.14, 1.35, 2.75);
              r.speed = airSpeed(horizontal, r.vy);
              r.event = 'jump';
            }
          } else if (pop && sample.trough > 0.35 && !ahead) {
            // Releasing in the trough extends the legs cleanly into the next turn without accidental flat-snow pop.
            r.speed = Math.min(TOP, r.speed + 0.45);
            r.release = 0;
          }
        } else if (r.release > 0 && !ahead) {
          r.air = true;
          r.airTime = 0;
          r.flipAllowed = false;
          r.lastJumpKind = null;
          r.lastJumpId = null;
          clearAirTrick(r);
          r.vy = horizontal * slope + popVelocity(r.popCharge);
          r.speed = airSpeed(horizontal, r.vy);
          r.release = 0;
          r.charge = 0;
          r.lipCoyote = 0;
          r.event = 'jump';
        }
      }
      if (!r.fall && !r.railId && collision(previous, r, course)) tumble(r, course);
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
      if (kind === 'cliff' || Math.abs(s - r.s) > 9) continue;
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
