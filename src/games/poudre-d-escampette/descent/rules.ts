import { clamp, DT } from '../maths';
import { centre, grade, ground, HALF_WIDTH, LENGTH, LIPS, snow, STRIP, featuresAt, contactRadius, treeHeight } from './course';

export { DT };
const G = 9.81;
const TOP = 110 / 3.6;
const START = 40 / 3.6;
export type Craft = 'skis' | 'board';
export type Event = 'none' | 'jump' | 'land' | 'fall' | 'recover' | 'finish';
export interface Input { steer: number; crouch: boolean; pop: boolean }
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
  release: number;
  air: boolean;
  fall: number;
  landing: number;
  tick: number;
  falls: number;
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

export function start(craft: Craft): Ride {
  return {
    craft, x: 0, s: 0, y: ground(0, 0), vy: 0, speed: START, heading: 0, direction: 0,
    edge: 0, skid: 0, crouch: 0, charge: 0, release: 0, air: false, fall: 0,
    landing: 0, tick: 0, falls: 0, finished: false, event: 'none',
  };
}

const follow = (v: number, to: number, rate: number) => v + (to - v) * Math.min(1, rate * DT);
const airSpeed = (speed: number, vy: number) => Math.min(speed, Math.sqrt(Math.max(0, TOP ** 2 - vy ** 2)));

function tumble(r: Ride) {
  r.fall = 0.85;
  r.speed = speedOf(r) * 0.38;
  r.falls++;
  r.air = false;
  r.y = ground(r.x, r.s);
  r.event = 'fall';
}

/** One fixed step, in metres and seconds. No clock, random stream, or renderer. */
export function step(previous: Readonly<Ride>, input: Readonly<Input>): Ride {
  if (previous.finished) return previous;
  const r: Ride = { ...previous, tick: previous.tick + 1, event: 'none' };
  const gear = EQUIPMENT[r.craft];
  const surface = snow(r.x, r.s);
  const snowGrip = SNOW[surface];
  const descent = grade(r.x, r.s, .35);
  const crossGrade = grade(r.x, r.s, .35, true);
  const { pop, crouch } = input;
  const steer = clamp(input.steer, -1, 1);
  const floor = ground(r.x, r.s);
  r.landing = Math.max(0, r.landing - DT);
  r.crouch = follow(r.crouch, Number(crouch), 9);
  r.edge = follow(r.edge, steer * gear.angle, gear.rate);
  r.release = pop && r.charge > 0.4 ? 0.16 : Math.max(0, r.release - DT);
  if (!r.air) r.charge = clamp(r.charge + (crouch ? DT / 0.27 : -DT / 0.24), 0, 1);

  if (r.fall > 0) {
    r.fall = Math.max(0, r.fall - DT);
    r.s += r.speed * DT;
    r.x = follow(r.x, centre(r.s), 3.2);
    r.y = ground(r.x, r.s);
    r.direction = r.heading = r.skid = r.edge = 0;
    if (!r.fall) {
      r.speed = Math.max(r.speed, START);
      r.event = 'recover';
    }
  } else {
    // Steering changes equipment heading. The velocity can only follow within the snow's grip.
    const aim = steer * 0.85;
    r.heading = follow(r.heading, aim, r.air ? 1.6 : gear.response * (1 - 0.27 * r.crouch));
    const beta = r.heading - r.direction;
    if (!r.air) {
      const speed = Math.max(5, r.speed);
      const edge = Math.sin(r.edge);
      const sidecut = speed * Math.abs(edge) / gear.radius;
      const grip = G * snowGrip.grip * (0.43 + 0.57 * Math.abs(edge)) / Math.sqrt(1 + descent ** 2 + crossGrade ** 2);
      const maxTurn = Math.min(grip / speed, sidecut + 0.38);
      r.direction += clamp(beta * 10, -maxTurn, maxTurn) * DT;
      r.skid = Math.abs(r.heading - r.direction);
    }
    const along = Math.cos(r.direction);
    const across = Math.sin(r.direction);
    const slope = descent * along + crossGrade * across;
    const metric = Math.sqrt(1 + slope ** 2);
    const sink = snowGrip.sink * clamp(1 - (r.speed - 16) / 18, 0.35, 1);
    const aero = gear.airDrag * (1 - 0.54 * r.crouch);
    const drag = (aero + (r.air ? 0 : sink)) * r.speed ** 2;
    const brake = r.air ? 0 : (G * (slope + snowGrip.roll) / metric + snowGrip.skid * r.speed * Math.sin(r.skid));
    r.speed = clamp(r.speed - (drag + brake) * DT, 4, TOP);
    if (r.air) {
      r.vy -= G * DT;
      r.speed = airSpeed(r.speed, r.vy);
    }
    const horizontal = r.speed / (r.air ? 1 : metric);
    r.s += horizontal * along * DT;
    r.x += horizontal * across * DT;
    const nextFloor = ground(r.x, r.s);
    if (r.air) {
      r.y += r.vy * DT;
      if (r.y <= nextFloor) {
        const groundRate = (nextFloor - floor) / DT;
        const impact = Math.max(0, (groundRate - r.vy) / metric);
        r.air = false;
        // Project the incoming velocity onto the landing tangent before absorption.
        const tangent = groundRate / Math.max(horizontal, 0.1);
        r.speed = clamp((horizontal + r.vy * tangent) / Math.hypot(1, tangent), 4, TOP);
        r.y = nextFloor;
        r.landing = 0.28;
        if (impact > 10.4 + 2 * r.crouch || (impact > 5 && Math.abs(beta) > 0.63)) tumble(r);
        else {
          r.speed *= 1 - clamp((impact - 4 - 2 * r.crouch) * 0.035, 0, 0.27);
          r.event = 'land';
        }
      }
    } else {
      r.y = nextFloor;
      const lip = LIPS.some((s) => previous.s < s && r.s >= s && Math.abs(r.x - centre(s)) < 17);
      if (lip || r.release > 0 && !LIPS.some(s => s > r.s && s - r.s < horizontal * .16)) {
        r.air = true;
        const launchSlope = lip ? (floor - ground(previous.x, previous.s - 0.55)) / 0.55 : slope;
        r.vy = horizontal * launchSlope + (lip ? 2.6 + r.release * 16 : 2.45);
        r.speed = airSpeed(horizontal, r.vy);
        r.release = 0;
        r.charge = 0;
        r.event = 'jump';
      }
    }
    if (!r.fall && collision(previous, r)) tumble(r);
  }

  if (r.s >= LENGTH) {
    r.s = LENGTH;
    r.finished = true;
    r.event = 'finish';
  }
  return r;
}

function collision(from: Readonly<Ride>, r: Readonly<Ride>): boolean {
  if (Math.abs(r.x - centre(r.s)) > HALF_WIDTH) return true;
  const strip = Math.floor(r.s / STRIP);
  const dx = r.x - from.x;
  const ds = r.s - from.s;
  const span = dx * dx + ds * ds || 1;
  const dy = r.y - from.y;
  for (let k = strip - 1; k <= strip + 1; k++) {
    for (const feature of featuresAt(k)) {
      const { x, s, kind, size, tone } = feature;
      if (Math.abs(s - r.s) > 9) continue;
      const x0 = x - from.x, s0 = s - from.s;
      const t = clamp((x0 * dx + s0 * ds) / span, 0, 1);
      const radius = contactRadius(feature) + .19;
      if ((x0 - dx * t) ** 2 + (s0 - ds * t) ** 2 < radius ** 2) {
        const height = kind === 'tree' ? treeHeight(feature) : kind === 'rock' ? size * .46 : 1.65;
        if (from.y + dy * t < ground(x, s) + height) return true;
      }
      if (kind !== 'fence' || !tone || !ds || r.s < s || from.s > s + 8) continue;
      const across = x - centre(s);
      const before = from.x - centre(from.s) - across;
      const after = r.x - centre(r.s) - across;
      if (before * after > 0 || before === after) continue;
      const cross = before / (before - after);
      const at = from.s + ds * cross;
      if (at >= s && at <= s + 8 && from.y + dy * cross < ground(centre(at) + across, at) + 1.03) return true;
    }
  }
  return false;
}
