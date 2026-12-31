import { clamp } from '../maths';
import { centre, ground, HALF_WIDTH, LENGTH, LIPS, snow, STRIP, featuresAt, contactRadius, treeHeight } from './course';

export const DT = 1 / 60;
const G = 9.81;
const TOP = 110 / 3.6;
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
    craft, x: 0, s: 0, y: ground(0, 0), vy: 0, speed: 40 / 3.6, heading: 0, direction: 0,
    edge: 0, skid: 0, crouch: 0, charge: 0, release: 0, air: false, fall: 0,
    landing: 0, tick: 0, falls: 0, finished: false, event: 'none',
  };
}

const follow = (v: number, to: number, rate: number) => v + (to - v) * Math.min(1, rate * DT);
const gradeAt = (x: number, s: number) => (ground(x, s + 0.35) - ground(x, s - 0.35)) / 0.7;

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
  const grade = gradeAt(r.x, r.s);
  const crossGrade = (ground(r.x + 0.35, r.s) - ground(r.x - 0.35, r.s)) / 0.7;
  const steer = clamp(input.steer, -1, 1);
  const floor = ground(r.x, r.s);
  r.landing = Math.max(0, r.landing - DT);
  r.crouch = follow(r.crouch, input.crouch ? 1 : 0, 9);
  r.edge = follow(r.edge, steer * gear.angle, gear.rate);
  r.release = input.pop && r.charge > 0.4 ? 0.16 : Math.max(0, r.release - DT);
  if (!r.air) r.charge = clamp(r.charge + (input.crouch ? DT / 0.27 : -DT / 0.24), 0, 1);

  if (r.fall > 0) {
    r.fall = Math.max(0, r.fall - DT);
    r.s += r.speed * DT;
    r.x = follow(r.x, centre(r.s), 3.2);
    r.y = ground(r.x, r.s);
    r.direction = r.heading = r.skid = r.edge = 0;
    if (!r.fall) {
      r.speed = Math.max(r.speed, 40 / 3.6);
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
      const grip = G * snowGrip.grip * (0.43 + 0.57 * Math.abs(edge)) / Math.sqrt(1 + grade ** 2 + crossGrade ** 2);
      const maxTurn = Math.min(grip / speed, sidecut + 0.38);
      r.direction += clamp(beta * 10, -maxTurn, maxTurn) * DT;
      r.skid = Math.abs(r.heading - r.direction);
    }
    const along = Math.cos(r.direction);
    const across = Math.sin(r.direction);
    const slope = grade * along + crossGrade * across;
    const metric = Math.sqrt(1 + slope ** 2);
    const sink = snowGrip.sink * clamp(1 - (r.speed - 16) / 18, 0.35, 1);
    const aero = gear.airDrag * (1 - 0.54 * r.crouch);
    const drag = (aero + (r.air ? 0 : sink)) * r.speed ** 2;
    const brake = r.air ? 0 : (G * (slope + snowGrip.roll) / metric + snowGrip.skid * r.speed * Math.sin(r.skid));
    r.speed = clamp(r.speed - (drag + brake) * DT, 4, TOP);
    if (r.air) {
      r.vy -= G * DT;
      r.speed = Math.min(r.speed, Math.sqrt(Math.max(0, TOP ** 2 - r.vy ** 2)));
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
      if (lip || r.release > 0 && !LIPS.some((s) => s > r.s && s - r.s < horizontal * 0.16)) {
        r.air = true;
        const launchSlope = lip ? (floor - ground(previous.x, previous.s - 0.55)) / 0.55 : slope;
        r.vy = horizontal * launchSlope + (lip ? 2.6 + r.release * 16 : 2.45);
        r.speed = Math.min(horizontal, Math.sqrt(Math.max(0, TOP ** 2 - r.vy ** 2)));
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
  for (let k = strip - 1; k <= strip + 1; k++) {
    for (const feature of featuresAt(k)) {
      if (Math.abs(feature.s - r.s) > 9) continue;
      const t = clamp(((feature.x - from.x) * dx + (feature.s - from.s) * ds) / span, 0, 1);
      const radius = contactRadius(feature) + .19;
      if ((feature.x - from.x - dx * t) ** 2 + (feature.s - from.s - ds * t) ** 2 < radius ** 2) {
        const height = feature.kind === 'tree' ? treeHeight(feature) : feature.kind === 'rock' ? feature.size * .46 : 1.65;
        if (from.y + (r.y - from.y) * t < ground(feature.x, feature.s) + height) return true;
      }
      if (feature.kind !== 'fence' || !feature.tone || !ds || r.s < feature.s || from.s > feature.s + 8) continue;
      const across = feature.x - centre(feature.s);
      const before = from.x - centre(from.s) - across;
      const after = r.x - centre(r.s) - across;
      if (before * after > 0 || before === after) continue;
      const cross = before / (before - after);
      const s = from.s + ds * cross;
      if (s >= feature.s && s <= feature.s + 8 && from.y + (r.y - from.y) * cross < ground(centre(s) + across, s) + 1.03) return true;
    }
  }
  return false;
}
