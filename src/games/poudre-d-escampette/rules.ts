/** The slide: how skis bite, let go, fly and land. No drawing here. `x` goes to the right, `s` down the run, `heading` is positive to the right. */
import { clamp, DT, near } from './maths';
import { chamoisX, PIECE, type Slope, type Snow, type Thing } from './slope';

export type Level = 'facile' | 'moyen' | 'difficile';
export type HeroId = 'noisette' | 'nox' | 'louis' | 'fondue';

/** `turn`: how tight; `bite`: how well the edge holds; `drag`: of the air; `spin`: in a jump; `half`: lands backwards too; `heavy`: sends light things flying. */
export interface Way { turn: number; bite: number; drag: number; spin: number; half: boolean; heavy: boolean; score: number }
export const WAYS: Readonly<Record<HeroId, Way>> = {
  noisette: { turn: 1, bite: 1, drag: 1, spin: 1, half: false, heavy: false, score: 1 },
  nox: { turn: 0.9, bite: 0.9, drag: 0.98, spin: 1.3, half: true, heavy: false, score: 1 },
  louis: { turn: 0.82, bite: 0.95, drag: 0.88, spin: 0.75, half: false, heavy: true, score: 1 },
  fondue: { turn: 1.12, bite: 0.55, drag: 0.98, spin: 1.15, half: true, heavy: false, score: 1.5 },
};

/** `help`: how much the skis come back to the line of the run by themselves; `slack`: radians by which a trick may miss. */
export const LEVELS: Readonly<Record<Level, { help: number; slack: number; ice: number; walls: boolean; edge: boolean }>> = {
  facile: { help: 1, slack: 1.5, ice: 2.2, walls: true, edge: false },
  moyen: { help: 0.5, slack: 0.85, ice: 1.4, walls: false, edge: false },
  difficile: { help: 0.15, slack: 0.6, ice: 1, walls: false, edge: true },
};

export const GRAVITY = 11;
const RUB = 0.028 * GRAVITY;
const DRAG = { up: 0.0071, tuck: 0.0036 };
/** Per second: how fast the way of the body joins that of the skis. */
const HOLD: Readonly<Record<Snow, number>> = { groomed: 7, powder: 4, ice: 1.3, road: 5 };
const MORE_DRAG: Readonly<Record<Snow, number>> = { groomed: 0, powder: 0.0085, ice: -0.001, road: 0.02 };
const MOST_HEADING = 1.3;
/** A bend that is held at least this long gives a push, in m/s, when it is released. */
export const CARVE = { least: 0.45, most: 1.25, push: 3.4 };
const POP = { flat: 3.4, lip: 6.2 };
export const FALL = 1.7;
const SAFE = 1.6;
/** A jump shorter than this is only a bump under the skis. */
export const JUMP = 0.35;

export interface Command {
  /** From -1, left, to 1. */
  steer: number;
  tuck: boolean;
  /** True during one step only. */
  jump: boolean;
  /** In the air: turns per second that are asked for, from -1 to 1, and the grab. */
  spin: number;
  flip: number;
  grab: boolean;
}
export const REST: Readonly<Command> = { steer: 0, tuck: false, jump: false, spin: 0, flip: 0, grab: false };

export type RideEvent =
  | { type: 'jump' } | { type: 'land'; hard: number; trick: Trick | null } | { type: 'wobble' } | { type: 'fall'; on: Thing['kind'] | 'chamois' | 'trick' | 'edge' }
  | { type: 'up' } | { type: 'push'; amount: number } | { type: 'gate'; passed: boolean } | { type: 'burst'; thing: Thing } | { type: 'bounce' } | { type: 'finish' };
/** Half turns, somersaults, and whether something was held. */
export interface Trick { spins: number; flips: number; grab: boolean; points: number }

export interface Rider {
  hero: HeroId;
  x: number; s: number; y: number;
  vx: number; vs: number; vy: number;
  heading: number;
  /** Lean of the edge, from -1 to 1. */
  edge: number;
  /** Radians between the skis and the way of the body: the skid. */
  skid: number;
  tuck: number;
  air: boolean;
  /** Seconds in the air, and those of the last flight. */
  flight: number;
  spin: number; flip: number; spinRate: number; flipRate: number;
  grab: number;
  held: number;
  /** Seconds of the bend that is held, then what is left of the push. */
  charge: number;
  push: number;
  /** Seconds since a fall, or 0. */
  fall: number;
  safe: number;
  wobble: number;
  /** Skis backwards after a half turn, for those who can. */
  back: boolean;
  snow: Snow;
  /** From 0 to 1: how much snow the skis throw. */
  spray: number;
}

export interface Ride {
  readonly slope: Slope;
  readonly level: Level;
  readonly rider: Rider;
  /** Of this step. */
  readonly events: RideEvent[];
  /** Things that are gone: a snowman that has burst. */
  readonly gone: Set<Thing>;
  time: number;
  /** Seconds at the finish. */
  finish: number | null;
  gates: number; missed: number;
  /** Of the tricks. */
  score: number; best: Trick | null;
  falls: number;
  top: number;
  /** Next piece whose door is to pass. */
  door: number;
}

export function createRide(slope: Slope, hero: HeroId, level: Level): Ride {
  const rider: Rider = {
    hero, x: slope.centre(0), s: 0, y: slope.ground(slope.centre(0), 0), vx: 0, vs: 9, vy: -9 * slope.plan.steep, heading: 0, edge: 0, skid: 0, tuck: 0, air: false, flight: 0,
    spin: 0, flip: 0, spinRate: 0, flipRate: 0, grab: 0, held: 0, charge: 0, push: 0, fall: 0, safe: 1, wobble: 0, back: false, snow: 'groomed', spray: 0,
  };
  return { slope, level, rider, events: [], gone: new Set(), time: 0, finish: null, gates: 0, missed: 0, score: 0, best: null, falls: 0, top: 0, door: 0 };
}

export const speedOf = ({ vx, vs }: Pick<Rider, 'vx' | 'vs'>): number => Math.sqrt(vx * vx + vs * vs);

/** Seconds before the ground falls away under the skis, up to `most`, or `most`: a lip. */
export function lipAhead({ slope, rider }: Ride, most = 0.4): number {
  const { x, s, vx, vs } = rider;
  let last = slope.ground(x, s);
  let rate = 0;
  for (let t = 0.05; t <= most; t += 0.05) {
    const y = slope.ground(x + vx * t, s + vs * t);
    const now = (y - last) / 0.05;
    if (t > 0.05 && now < rate - 5) return t - 0.05;
    rate = now;
    last = y;
  }
  return most;
}

function fall(ride: Ride, on: Extract<RideEvent, { type: 'fall' }>['on']): void {
  const { rider, events } = ride;
  if (rider.fall > 0 || rider.safe > 0) return;
  rider.fall = DT;
  rider.air = false;
  rider.spin = rider.flip = rider.spinRate = rider.flipRate = rider.grab = rider.charge = rider.push = rider.edge = 0;
  rider.back = false;
  ride.falls++;
  events.push({ type: 'fall', on });
}

/** Rounds to the nearest turn: what is left to do. */
const missOf = (angle: number, turn: number) => angle - Math.round(angle / turn) * turn;

function land(ride: Ride, rate: number): void {
  const { rider, events, level } = ride;
  const way = WAYS[rider.hero];
  const { slack } = LEVELS[level];
  const hard = Math.max(0, rate - rider.vy);
  const turn = way.half ? Math.PI : 2 * Math.PI;
  const miss = Math.max(Math.abs(missOf(rider.spin, turn)), Math.abs(missOf(rider.flip, 2 * Math.PI)) * 1.2);
  const spins = Math.round(rider.spin / turn) * (way.half ? 1 : 2);
  const flips = Math.round(rider.flip / (2 * Math.PI));
  const { flight, held } = rider;
  rider.air = false;
  rider.flight = 0;
  if (miss > slack) {
    rider.spin = rider.flip = 0;
    fall(ride, 'trick');
    if (rider.fall > 0) return;
  }
  let trick: Trick | null = null;
  if (spins !== 0 || flips !== 0 || held > 0.35) {
    const points = Math.round((Math.abs(spins) * 60 + Math.abs(flips) * 180 + (held > 0.35 ? 40 + 60 * Math.min(held, 1.5) : 0)) * (miss > slack * 0.6 ? 0.5 : 1) * way.score / 10) * 10;
    trick = { spins, flips, grab: held > 0.35, points };
    ride.score += points;
    if (!ride.best || points > ride.best.points) ride.best = trick;
    rider.push = Math.min(4, rider.push + 0.8 + points / 160);
  }
  if (way.half && Math.abs(Math.round(rider.spin / Math.PI)) % 2 === 1) rider.back = !rider.back;
  if (miss > slack * 0.6) {
    rider.wobble = 0.7;
    events.push({ type: 'wobble' });
  }
  rider.spin = rider.flip = rider.spinRate = rider.flipRate = rider.held = rider.grab = 0;
  // On a face that goes down with the skier, nothing is lost: a flat place takes some speed.
  const keep = 1 - clamp((hard - 5) * 0.035, 0, 0.35);
  rider.vx *= keep;
  rider.vs *= keep;
  if (flight > JUMP) events.push({ type: 'land', hard, trick });
}

function fly(ride: Ride, command: Command): void {
  const { rider, slope, level } = ride;
  const way = WAYS[rider.hero];
  rider.flight += DT;
  rider.vy -= GRAVITY * DT;
  rider.x += rider.vx * DT;
  rider.s += rider.vs * DT;
  rider.y += rider.vy * DT;
  rider.vx += command.steer * 2.5 * DT;
  rider.edge = near(rider.edge, command.steer * 0.3, 6);
  const ground = slope.ground(rider.x, rider.s);
  const rise = rider.y - ground;
  const asked = command.spin !== 0 || command.flip !== 0;
  const turn = way.half ? Math.PI : 2 * Math.PI;
  rider.spinRate = near(rider.spinRate, command.spin * 8.6 * way.spin, 9);
  rider.flipRate = near(rider.flipRate, command.flip * 6.6 * way.spin, 8);
  rider.spin += rider.spinRate * DT;
  rider.flip += rider.flipRate * DT;
  if (!asked && level === 'facile' && rise > 1.6 && Math.abs(rider.spinRate) + Math.abs(rider.flipRate) > 1.5) {
    // Easy: what is begun is finished by itself, as long as there is room under the skis.
    rider.spinRate = Math.sign(rider.spinRate) * Math.max(Math.abs(rider.spinRate), Math.abs(rider.spinRate) > 1 ? 7 : 0);
    rider.flipRate = Math.sign(rider.flipRate) * Math.max(Math.abs(rider.flipRate), Math.abs(rider.flipRate) > 1 ? 6 : 0);
    if (Math.abs(missOf(rider.spin, turn)) < 0.25 && Math.abs(missOf(rider.flip, 6.28319)) < 0.25) rider.spinRate = rider.flipRate = 0;
  } else if (!asked || (level === 'facile' && rise < 1.6)) {
    // The body looks for its feet.
    const help = level === 'facile' ? 9 : 5;
    rider.spin = near(rider.spin, Math.round(rider.spin / turn) * turn, help);
    rider.flip = near(rider.flip, Math.round(rider.flip / 6.28319) * 6.28319, help);
  }
  const grabs = command.grab && !asked && rise > 0.5;
  rider.grab = near(rider.grab, grabs ? 1 : 0, 10);
  if (grabs) rider.held += DT;
  rider.spray = 0;
  if (rise > 0) return;
  rider.y = ground;
  const rate = (slope.ground(rider.x + rider.vx * DT, rider.s + rider.vs * DT) - ground) / DT;
  land(ride, rate);
}

function slide(ride: Ride, command: Command): void {
  const { rider, slope, events } = ride;
  const way = WAYS[rider.hero];
  const { help, ice } = LEVELS[ride.level];
  const { x, s } = rider;
  const here = slope.ground(x, s);
  const speed = speedOf(rider);
  const snow = (rider.snow = slope.snow(x, s));

  // The edge, then the skis.
  const steer = rider.wobble > 0 ? command.steer * 0.4 : command.steer;
  rider.edge = near(rider.edge, steer, Math.abs(steer) > Math.abs(rider.edge) ? 9 : 12);
  rider.heading += rider.edge * way.turn * (2.7 / (1 + speed / 20)) * DT;
  const home = Math.atan(slope.drift(s + speed * 0.5)) + clamp((slope.centre(s) - x) * 0.05, -0.3, 0.3);
  const loose = 1 - Math.min(1, Math.abs(steer) * 3);
  rider.heading += (home - rider.heading) * loose * help * 1.8 * DT;
  // Across the slope, skis want to go down by themselves.
  rider.heading -= rider.heading * loose * 0.5 * DT;
  rider.heading = clamp(rider.heading, -MOST_HEADING, MOST_HEADING);

  // The body follows the skis as well as the snow holds.
  const way0 = speed > 0.01 ? Math.atan2(rider.vx, rider.vs) : rider.heading;
  const gap = clamp(rider.heading - way0, -1.6, 1.6);
  const hold = HOLD[snow] * way.bite * (snow === 'ice' ? ice : 1);
  const turned = way0 + gap * (1 - Math.exp(-hold * DT));
  rider.skid = gap;
  const scrape = Math.abs(Math.sin(gap));
  let fast = speed * (1 - (snow === 'ice' ? 0.35 : 1) * scrape * 1.1 * DT);

  // A bend held on its edge stores a push; to let go gives it back.
  const firm = Math.abs(rider.edge) > 0.5 && speed > 7 && snow !== 'powder';
  if (firm) rider.charge = Math.min(CARVE.most, rider.charge + DT);
  else if (Math.abs(rider.edge) < 0.35) {
    if (rider.charge > CARVE.least) {
      const amount = rider.charge / CARVE.most;
      rider.push = Math.min(4, rider.push + CARVE.push * amount);
      events.push({ type: 'push', amount });
    }
    rider.charge = 0;
  }
  const given = Math.min(rider.push, 7 * DT);
  rider.push -= given;
  fast += given;

  rider.tuck = near(rider.tuck, command.tuck && Math.abs(steer) < 0.6 ? 1 : 0, 6);
  const drag = (DRAG.up + (DRAG.tuck - DRAG.up) * rider.tuck + MORE_DRAG[snow]) * way.drag;
  fast -= (RUB + drag * fast * fast) * DT;

  // Gravity along the skis; the edge holds most of the rest.
  const step = 0.6;
  const slopeX = (slope.ground(x + step, s) - slope.ground(x - step, s)) / (2 * step);
  const slopeS = (slope.ground(x, s + step) - slope.ground(x, s - step)) / (2 * step);
  const pull = GRAVITY / (1 + slopeX * slopeX + slopeS * slopeS);
  const [sin, cos] = [Math.sin(rider.heading), Math.cos(rider.heading)];
  const along = clamp(-(slopeX * sin + slopeS * cos) * pull, -7, 7);
  const aside = clamp(-(slopeX * cos - slopeS * sin) * pull, -5, 5) * (snow === 'ice' ? 0.6 : 0.3);
  fast = Math.max(fast, 1.5);
  rider.vx = Math.sin(turned) * fast + (along * sin + aside * cos) * DT;
  rider.vs = Math.cos(turned) * fast + (along * cos - aside * sin) * DT;

  const ups = (snow === 'powder' ? 0.35 : 0.12) * clamp(speed / 18, 0, 1);
  rider.spray = near(rider.spray, clamp(ups + scrape * speed * 0.09 + Math.abs(rider.edge) * speed * 0.022, 0, 1) * (snow === 'ice' ? 0.25 : 1), 12);

  // The ground carries, unless it falls away faster than the skier.
  rider.x += rider.vx * DT;
  rider.s += rider.vs * DT;
  const ground = slope.ground(rider.x, rider.s);
  const jump = command.jump && rider.wobble === 0;
  const free = rider.y + rider.vy * DT - 0.5 * GRAVITY * DT * DT;
  if (jump) {
    const lip = lipAhead(ride, 0.35) < 0.35 || free > ground + 0.02;
    rider.vy = Math.max(rider.vy, (ground - here) / DT, 0) + (lip ? POP.lip : POP.flat);
    rider.y = Math.max(ground, here) + 0.03;
  } else if (free > ground + 0.03) {
    rider.y = free;
    rider.vy -= GRAVITY * DT;
  } else {
    rider.vy = near(rider.vy, (ground - rider.y) / DT, 30);
    rider.y = ground;
    return;
  }
  rider.air = true;
  rider.flight = 0;
  rider.charge = 0;
  events.push({ type: 'jump' });
}

/** A ball of snow that rolls to the middle of the run, then opens. */
function tumble(ride: Ride): void {
  const { rider, slope, events } = ride;
  rider.fall += DT;
  const goal = clamp((slope.centre(rider.s + 8) - rider.x) * 0.6, -5, 5);
  rider.vx = near(rider.vx, goal, 2.5);
  rider.vs = near(rider.vs, 6.5, 2.2);
  rider.x += rider.vx * DT;
  rider.s += rider.vs * DT;
  rider.y = slope.ground(rider.x, rider.s);
  rider.vy = 0;
  rider.spray = rider.fall < 0.4 ? 1 : 0.4;
  if (rider.fall < FALL) return;
  rider.fall = 0;
  rider.safe = SAFE;
  rider.heading = Math.atan(slope.drift(rider.s));
  events.push({ type: 'up' });
}

/** After the line: a long skid that ends facing the crowd. */
function stop({ rider, slope }: Ride): void {
  const speed = speedOf(rider);
  rider.heading = near(rider.heading, speed > 3 ? 1.2 : 0.2, 3);
  rider.vx = near(rider.vx, (slope.centre(rider.s) - rider.x) * 0.5, 2);
  rider.vs = near(rider.vs, 0, 1.5);
  rider.x += rider.vx * DT;
  rider.s += rider.vs * DT;
  rider.y = slope.ground(rider.x, rider.s);
  rider.vy = rider.tuck = 0;
  rider.edge = -clamp(speed / 20, 0, 0.7);
  rider.spray = clamp(speed / 14, 0, 1);
}

/** What stands on the way, and the sides of the run. */
function meet(ride: Ride): void {
  const { rider, slope, level, gone, events } = ride;
  const way = WAYS[rider.hero];
  const { walls, edge } = LEVELS[level];
  const k = Math.floor(rider.s / PIECE);
  for (let at = k; at <= k + 1; at++) {
    const { things, herd } = slope.piece(at);
    for (let i = 0; i < herd.length; i++) {
      const dx = rider.x - chamoisX(herd[i], ride.time);
      if (Math.abs(rider.s - herd[i].s) > 0.9 || Math.abs(dx) > 1.1 || rider.y > slope.ground(rider.x, rider.s) + 1.6 || rider.safe > 0) continue;
      // It is the chamois who is surprised: only the hard level makes the skier fall.
      rider.safe = 0;
      if (level === 'difficile') fall(ride, 'chamois');
      else {
        rider.safe = 0.6;
        rider.wobble = 0.5;
        rider.vx += (Math.sign(dx) || 1) * 3;
        events.push({ type: 'bounce' });
      }
    }
    for (let i = 0; i < things.length; i++) {
      const thing = things[i];
      if (thing.r === 0 || gone.has(thing)) continue;
      const dx = rider.x - thing.x;
      const ds = rider.s - thing.s;
      const reach = thing.r * thing.size + 0.35;
      if (dx * dx + ds * ds > reach * reach || rider.y > slope.ground(thing.x, thing.s) + (thing.kind === 'pine' ? 3.4 : 1.2) * thing.size) continue;
      if (thing.kind === 'snowman') {
        gone.add(thing);
        events.push({ type: 'burst', thing });
        if (way.heavy || level === 'facile') continue;
        rider.vx *= 0.75;
        rider.vs *= 0.75;
        rider.wobble = 0.5;
        continue;
      }
      if (rider.safe > 0 || level === 'facile') {
        // Thrown back to the run, without a fall.
        const side = Math.sign(slope.centre(rider.s) - rider.x) || 1;
        rider.x = thing.x + side * Math.sqrt(Math.max(0, reach * reach - ds * ds));
        if (rider.vx * side < 3) {
          rider.vx = side * 4;
          rider.vs *= 0.8;
          rider.heading = side * 0.3;
          events.push({ type: 'bounce' });
        }
        continue;
      }
      fall(ride, thing.kind);
      rider.vs *= 0.5;
    }
  }
  const off = rider.x - slope.centre(rider.s);
  const past = Math.abs(off) - slope.half(rider.s);
  const side = Math.sign(off);
  const { idea } = slope.piece(k);
  const narrow = idea === 'p' || idea === 'u';
  if (past > (narrow ? -0.4 : 4) && !rider.air && (walls || idea === 'u')) {
    // A bank that pushes back, softly.
    rider.vx -= side * (narrow ? 16 : 9) * Math.min(1, past + 1) * DT;
    rider.heading -= side * 1.6 * DT;
    if (narrow && past > 0) rider.x -= side * past;
  } else if (past > (idea === 'p' ? 2.4 : edge ? 17 : 34)) {
    if (rider.safe === 0) fall(ride, 'edge');
    rider.x = slope.centre(rider.s) + side * slope.half(rider.s) * (idea === 'p' ? 0 : 0.5);
    rider.y = slope.ground(rider.x, rider.s);
    rider.air = false;
  }
}

function pass(ride: Ride, before: number): void {
  const { rider, slope, events } = ride;
  if (rider.s < ride.door * PIECE) return;
  const { gate } = slope.piece(ride.door);
  if (!gate) {
    if (rider.s >= (ride.door + 1) * PIECE) ride.door++;
    return;
  }
  if (rider.s < gate.s) return;
  ride.door++;
  const share = clamp((rider.s - gate.s) / Math.max(1e-6, rider.s - before), 0, 1);
  const passed = Math.abs(rider.x - rider.vx * DT * share - gate.x) < gate.half + 0.25;
  if (passed) {
    ride.gates++;
    // A small push, to be felt.
    rider.push = Math.min(4, rider.push + 0.7);
  }
  else ride.missed++;
  events.push({ type: 'gate', passed });
}

/** From -1 to 1. */
export const gust = (time: number): number => Math.sin(time * 0.9) * Math.max(0, Math.sin(time * 0.43 + 1)) ** 0.5;

/** One step of 1/60 s. */
export function step(ride: Ride, command: Command): void {
  const { rider, slope, events } = ride;
  events.length = 0;
  const before = rider.s;
  rider.safe = Math.max(0, rider.safe - DT);
  rider.wobble = Math.max(0, rider.wobble - DT);
  const { wind } = slope.plan;
  // Gusts, with calm in between: what flies feels them more.
  if (wind) rider.vx += wind * gust(ride.time) * (rider.air ? 1.4 : 0.6) * DT;
  if (ride.finish !== null && !rider.air && rider.fall === 0) stop(ride);
  else if (rider.fall > 0) tumble(ride);
  else {
    if (rider.air) fly(ride, command);
    else slide(ride, command);
    meet(ride);
  }
  ride.top = Math.max(ride.top, speedOf(rider));
  if (ride.finish !== null) return;
  ride.time += DT;
  pass(ride, before);
  if (rider.s < slope.length) return;
  ride.finish = ride.time;
  events.push({ type: 'finish' });
}

/** A skier who only looks at the line ahead: the proof that a run can be finished, and the one who skis on the picture of the box. */
export function robot({ slope, rider }: Ride, out: Command, doors = false): void {
  const speed = speedOf(rider);
  const ahead = rider.s + 7 + speed * 0.55;
  let goal = slope.centre(ahead);
  let far = ahead - rider.s;
  if (doors) for (let k = Math.floor(rider.s / PIECE); k <= Math.floor(rider.s / PIECE) + 1; k++) {
    const { gate } = slope.piece(k);
    if (!gate || gate.s < rider.s + 1 || gate.s > rider.s + 55) continue;
    goal = gate.x;
    far = Math.max(5, gate.s - rider.s);
    break;
  }
  const wanted = Math.atan2(goal - rider.x, far);
  out.steer = clamp((wanted - rider.heading) * 2.6, -1, 1);
  out.tuck = Math.abs(out.steer) < 0.25;
  out.jump = false;
  out.spin = out.flip = 0;
  out.grab = rider.air;
}
