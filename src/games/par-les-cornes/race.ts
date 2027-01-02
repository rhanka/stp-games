/**
 * The race: pure, seeded, in steps of 1/60 s. Every seat obeys the same lines, the thumbs of the computer included.
 * One law carries the whole game: legs that push while the snow curves up under the board give speed. It is the pump of a U, the rhythm of
 * the bumps and the spring of a take-off, with one gesture: hold to get low, let go to push.
 *
 * It is an arcade race and it helps. Every help is here, for all riders alike (the pace of the rivals is in minds.ts):
 * - The push: as much speed as the legs open fast and as the snow curves, 1.9 times as much as in life, weaker from 15 m/s on, a tenth of it from 47 m/s on.
 * - In the air: gravity is 8.6 and not 9.81 m/s², divided by the lightness of the rider; the run pulls a flight back over its middle; a blast goes on.
 * - Before each void a gust brings everybody to 27 m/s. Who still falls in is put back after it: `rescues` counts that, `clears` the clean flights.
 * - Over a wall of the U the way back is written, not computed: 4/5 of the climb over 8.5 m/s becomes speed along the run, and the board comes down
 *   1.15 m inside the lip. A climb that only just reaches the lip still gets a hop of `RULES.hop` m/s: a first wall never ends in a scrape.
 * - A figure is finished by itself near the snow; up to 66 degrees of error in each way still land. A landing gives back a part of its shock as speed.
 *   At the first level it is finished even under a thumb that still slides, in the last `catches` seconds.
 * - From 34 m/s on the wind is stronger than in life.
 */
import { type Award, judge } from './tricks';
import { createMinds, type Mind, paceOf, think } from './minds';
import {
  clamp, type Cross, crossAt, type Frame, frameAt, isGap, type Kick, type Lift, liftAt, newCross, newFrame, newLift, nextWay, read, type Track, type Under, underAt, type Way,
} from './ribbon';
import { type RiderId, RIDERS, weightOf } from './riders';

export const DT = 1 / 60;
const G = 9.81, AIR_G = 8.6;
export const RULES = {
  /** m/s² that hold a rider on snow that goes away: standing, and with the legs bent. */
  stick: 13, stickLow: 75,
  roll: .034, drag: .0088, dragLow: .0058, carve: .55,
  /** Metres between standing and low, how fast, and how much more than in life a push gives. */
  legs: .45, legRate: 11, pump: 1.9,
  turn: 1.75, hold: .82,
  spin: 8.2, flip: 7.2, finish: 12, miss: 1.15,
  kick: 1.2, kickMore: 2.8, lipEarly: .2,
  thrust: 6.2, falls: .95,
  /** m/s over the lip of a wall, at least. */
  hop: 3.6,
  /** A third of the horns: what a blast costs. The race begins with one lit, so the first blast is free. */
  ring: 1 / 3, start: .34,
  /** What any landed figure gives at least: a share of the horns, and seconds of speed. */
  least: .1, push: .4,
} as const;

export interface Cmd { steer: number; low: boolean; spin: number; flip: number; grab: boolean; turbo: boolean }
export const idle = (): Cmd => ({ steer: 0, low: false, spin: 0, flip: 0, grab: false, turbo: false });

export interface Rider {
  readonly id: RiderId;
  way: number; s: number; a: number;
  /** Speed along the run and across it on the snow. */
  vs: number; va: number;
  /** Place and speed in the world: kept in step on the snow, integrated in the air. */
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  air: boolean; airTime: number; over: number; top: number; hang: number; wall: number; kick: Kick | null;
  /** Of the body: roll in the cross section, heading and pitch against the run. */
  roll: number; heading: number; pitch: number; edge: number; crouch: number; charge: number; pushed: number; wasLow: boolean;
  spin: number; spinV: number; flip: number; flipV: number; grab: boolean; grabbed: number; held: number; signed: boolean;
  gauge: number; boost: number; power: number; flame: number;
  fall: number; wobble: number; landed: number; rescue: number; falls: number; rescues: number; clears: number; blasted: boolean;
  rank: number; finish: number | null; points: number; passed: number; bumps: number; rival: number; grudge: number; draft: number;
  used: Readonly<Record<string, number>>; keys: readonly string[]; chain: number;
  /** Turns around a tube: the one that goes on, in radians, then how many. */
  loop: number; loops: number;
  last: Award | null; age: number; longest: number; highest: number; fastest: number;
}
export type EventId = 'go' | 'jump' | 'trick' | 'land' | 'fall' | 'boost' | 'turbo' | 'bump' | 'revenge' | 'pass' | 'passed' | 'rescue' | 'loop' | 'finish' | 'pump' | 'start';
export interface RaceEvent { readonly id: EventId; readonly seat: number; readonly by?: number; readonly n?: number }
export interface Race {
  readonly track: Track;
  time: number;
  readonly riders: Rider[];
  readonly minds: Mind[];
  events: RaceEvent[];
  /** Seconds left for a start with a push, for each seat. */
  start: number[];
  readonly help: Help;
  /** The id of a way that is closed in this race. */
  readonly shut: string;
}
/** `skill` of the rivals from 0 to 1; `near`: metres ahead of the person from which a rival waits; `wait`: how much at most, as a share of the speed. */
/** `catches`: in the last seconds of a flight the board finds the snow even under a thumb that still slides. Zero, except at the first level. */
export interface Help { readonly skill: number; readonly near: number; readonly wait: number; readonly catches?: number }
export interface RaceOptions extends Partial<Help> { readonly shut?: string }

const toward = (v: number, to: number, rate: number) => v + (to - v) * Math.min(1, rate * DT);

export function createRace(track: Track, ids: readonly RiderId[], seed: number, { skill = .6, near = 70, wait = .1, shut = '', catches = 0 }: RaceOptions = {}): Race {
  const first = track.ways[0];
  const riders = ids.map((id, i): Rider => {
    // The person stands in the middle, the others around and a step ahead: one sees at once whom one rides against.
    const a = Math.ceil(i / 2) * (i % 2 ? -1 : 1) * 1.75, s = i ? 15.4 + .5 * (i % 3) : 14;
    return {
      id, way: 0, s, a, vs: 0, va: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, air: false, airTime: 0, over: 0, top: 0, hang: 0, wall: 0, kick: null,
      roll: 0, heading: 0, pitch: 0, edge: 0, crouch: 0, charge: 0, pushed: 9, wasLow: false, spin: 0, spinV: 0, flip: 0, flipV: 0, grab: false, grabbed: 0, held: 0, signed: false,
      gauge: RULES.start, boost: 0, power: 0, flame: 0, fall: 0, wobble: 0, landed: 0, rescue: 0, falls: 0, rescues: 0, clears: 0, blasted: false, rank: i, finish: null, points: 0, passed: 0, bumps: 0, rival: -1, grudge: 0, draft: 0,
      used: {}, keys: [], chain: 1, last: null, age: 99, loop: 0, loops: 0, longest: 0, highest: 0, fastest: 0,
    };
  });
  const race: Race = {
    track, time: -3, riders, events: [], start: ids.map(() => 0), help: { skill, near, wait, catches }, shut,
    minds: createMinds(ids, seed, skill),
  };
  for (const r of riders) place(first, r);
  return race;
}

const F: Frame = newFrame(), C: Cross = newCross(), L: Lift = newLift(), U: Under = { a: 0, d: 0, deck: false };

/** Writes the place in the world of a rider that is on the snow. */
function place(way: Way, r: Rider) {
  frameAt(way, r.s, F); crossAt(way, r.s, r.a, C); liftAt(way, r.s, r.a, L);
  const [ux, uy] = [C.x - C.s * L.h, C.y + C.c * L.h];
  r.x = F.x + F.bx * ux + F.nx * uy; r.y = F.y + F.by * ux + F.ny * uy; r.z = F.z + F.bz * ux + F.nz * uy;
  r.roll = Math.atan2(C.s, C.c); r.over = 0;
}

/** Puts a rider somewhere on the snow: a lesson or a test that begins in the middle of the run. */
export function stand(race: Race, seat: number, at: Partial<Pick<Rider, 'way' | 's' | 'a' | 'vs' | 'va' | 'gauge' | 'crouch' | 'wasLow'>>) {
  const r = Object.assign(race.riders[seat], at);
  place(race.track.ways[r.way], r);
}

export const speedOf = (r: Readonly<Rider>) => (r.air ? Math.hypot(r.vx, r.vy, r.vz) : Math.hypot(r.vs, r.va));

/** One step of 1/60 s. `commands` has one entry for each seat; null: the computer rides. */
export function step(race: Race, commands: readonly (Cmd | null)[]): void {
  race.events.length = 0;
  const before = race.time;
  race.time += DT;
  race.riders.forEach((r, seat) => { const low = commands[seat]?.low ?? true; if (race.time < 0) { r.crouch = toward(r.crouch, Number(low), RULES.legRate); r.wasLow = low; } });
  if (race.time < 0) return;
  if (before < 0) {
    race.events.push({ id: 'go', seat: -1 });
    for (const r of race.riders) r.vs = 11;
    race.riders.forEach((_, seat) => { race.start[seat] = .28; });
  }
  const person = commands.findIndex(Boolean);
  const home: number[] = [];
  race.riders.forEach((r, seat) => {
    const own = commands[seat], cmd = own && r.finish === null ? own : think(race, seat);
    const was = r.s;
    const pace = own && r.finish === null ? 1 : paceOf(race, seat, person);
    glide(race, seat, cmd, pace);
    if (was < race.track.length && r.s >= race.track.length && r.finish === null) {
      // The moment of the line itself, inside the step: two riders never finish together.
      r.finish = race.time - DT * (r.s - race.track.length) / (r.s - was);
      home.push(seat);
    }
  });
  for (const seat of home) {
    const r = race.riders[seat];
    r.rank = race.riders.filter((o, i) => o.finish !== null && (o.finish < r.finish! || (o.finish === r.finish && i < seat))).length;
    race.events.push({ id: 'finish', seat, n: r.rank });
  }
  contacts(race);
  rank(race);
}

function glide(race: Race, seat: number, cmd: Cmd, pace: number) {
  const r = race.riders[seat], { track } = race;
  r.age += DT; r.grudge = Math.max(0, r.grudge - DT); r.landed = Math.max(0, r.landed - DT); r.wobble = Math.max(0, r.wobble - DT);
  r.boost = Math.max(0, r.boost - DT); r.flame = Math.max(0, r.flame - DT);
  if (r.rescue > 0) { rescue(race, r); return; }
  const low = cmd.low && r.fall <= 0, legs = r.crouch;
  r.crouch = toward(r.crouch, Number(low), RULES.legRate);
  const push = Math.max(0, legs - r.crouch) * RULES.legs / DT;
  r.charge = clamp(r.charge + (low ? DT / .3 : -DT / .22), 0, 1);
  r.pushed = r.wasLow && !low ? 0 : r.pushed + DT;
  r.wasLow = low;
  r.edge = toward(r.edge, r.air ? 0 : clamp(cmd.steer, -1, 1), 9);
  // A blast asks for a new gesture each time: who keeps the key down gets one.
  const asks = cmd.turbo && !r.blasted;
  r.blasted = cmd.turbo;
  if (asks && r.gauge >= RULES.ring && r.boost < .3 && r.fall <= 0) {
    const full = r.gauge >= .99;
    r.gauge = full ? 0 : r.gauge - RULES.ring;
    give(race, seat, full ? 4.2 : 1.7, full ? 1.25 : 1);
    if (full) r.flame = 4.2;
    race.events.push({ id: 'turbo', seat, n: full ? 2 : 1 });
  }
  if (race.start[seat] > 0) {
    race.start[seat] -= DT;
    if (r.pushed < DT * 1.5) { race.start[seat] = 0; r.vs += 4.5; r.gauge = Math.min(1, r.gauge + .1); race.events.push({ id: 'start', seat }); }
  }
  if (r.air) fly(race, seat, cmd);
  else ride(race, seat, cmd, pace, push);
  let way = track.ways[r.way];
  if (r.s >= way.to && way.to < track.end) {
    const next = nextWay(track, way, r.s, r.a, race.shut);
    r.way = next.way; way = track.ways[r.way];
    if (!r.air) { r.a = next.a; place(way, r); }
  }
  if (r.s > track.end - 3) { r.s = track.end - 3; r.vs *= .9; }
  r.fastest = Math.max(r.fastest, speedOf(r));
}

export function give(race: Race, seat: number, seconds: number, power: number) {
  const r = race.riders[seat];
  r.boost = Math.max(r.boost, seconds); r.power = Math.max(r.boost > 0 ? r.power : 0, power);
  const speed = Math.hypot(r.vs, r.va) || 1, more = (speed + 1.6 * power) / speed;
  if (!r.air) { r.vs *= more; r.va *= more; }
  race.events.push({ id: 'boost', seat, n: power });
}

function ride(race: Race, seat: number, _cmd: Cmd, pace: number, push: number) {
  const r = race.riders[seat], way = race.track.ways[r.way], rider = RIDERS[r.id];
  frameAt(way, r.s, F); crossAt(way, r.s, r.a, C); liftAt(way, r.s, r.a, L);
  const at = r.s - way.from, guide = read(way.guide, at), iced = read(way.ice, at);
  // Two ways on the snow: along the run and across it, in the world.
  const [nx, ny, nz] = [-C.s * F.bx + C.c * F.nx, -C.s * F.by + C.c * F.ny, -C.s * F.bz + C.c * F.nz];
  const e = 1 / Math.hypot(1, L.ds), q = 1 / Math.hypot(1, L.da);
  const [tx, ty, tz] = [(F.tx + nx * L.ds) * e, (F.ty + ny * L.ds) * e, (F.tz + nz * L.ds) * e];
  const [cx, cy, cz] = [(C.c * F.bx + C.s * F.nx + nx * L.da) * q, (C.c * F.by + C.s * F.ny + ny * L.da) * q, (C.c * F.bz + C.s * F.nz + nz * L.da) * q];
  const speed = Math.hypot(r.vs, r.va) || .01, weight = G * ny;
  const curveS = L.k * e ** 3 - F.dive * C.c, pressA = C.k * r.va * r.va, load = weight + pressA + curveS * r.vs * r.vs;

  if (r.fall > 0) {
    r.fall = Math.max(0, r.fall - DT);
    r.va = toward(r.va, clamp(-r.a, -3, 3), 4);
    r.vs += (-G * ty - .12 * Math.max(0, load) - .012 * r.vs * r.vs) * DT;
    r.vs = Math.max(7, r.vs);
    if (!r.fall) { r.vs = Math.max(r.vs, 13); r.wobble = .4; r.spin = r.flip = 0; }
  } else {
    // Steering turns the speed and takes none of it, but for what an edge scrapes off.
    const grip = 1 - .42 * iced, loose = r.wobble > 0 ? .35 : 1;
    const most = Math.min(RULES.turn * rider.turn, 34 * grip / speed) * loose;
    let turn = (r.edge * (.45 + .55 * Math.abs(r.edge)) * most) * DT;
    const way0 = Math.atan2(r.va, Math.max(.5, r.vs));
    turn -= clamp(way0 * guide * 2.1 * (1 - Math.abs(r.edge)) * C.c * DT, -.05, .05);
    const bent = Math.abs(way0 + turn) > 1.15 && Math.sign(turn) === Math.sign(way0) ? 0 : turn;
    const [c, s] = [Math.cos(bent), Math.sin(bent)];
    [r.vs, r.va] = [r.vs * c - r.va * s, r.vs * s + r.va * c];
    const wind = (RULES.drag + (RULES.dragLow - RULES.drag) * r.crouch) * (1 - .42 * iced) / (pace * pace * rider.top * rider.top);
    const rough = RULES.roll * (1 - .5 * iced) * clamp(load, 0, 34);
    let brake = rough + wind * speed * speed + RULES.carve * Math.abs(bent / DT) * grip;
    if (speed > 34) brake += (speed - 34) * .85;
    if (race.time > 0 && r.finish !== null) brake += 5;
    if (r.boost > 0) brake -= RULES.thrust * r.power * clamp(1.5 - speed / 46, .1, 1);
    else if (speed < 15 && r.finish === null) brake -= 5 * (1 - speed / 15);
    const keep = Math.max(.2, 1 - brake * DT / speed);
    r.vs = r.vs * keep - G * ty * DT; r.va = r.va * keep - G * cy * DT;
    // The push of the legs, paid by the curve under the board.
    if (push > 0) {
      const [gs, ga] = [Math.max(0, curveS) * r.vs, C.k * r.va], more = RULES.pump * push * DT * clamp(1.42 - speed / 36, .1, 1);
      r.vs += clamp(gs, 0, 9) * more; r.va += clamp(ga, -4, 4) * more;
      if (clamp(gs, 0, 9) + Math.abs(ga) > 1.1 && r.pushed < DT * 1.5) race.events.push({ id: 'pump', seat });
    }
  }

  // The run turns under the board: a part of it is followed without asking.
  const metric = Math.max(.35, 1 - F.bend * C.x), ds = r.vs * e * DT / metric, drift = (1 - RULES.hold) * F.bend * ds * C.c;
  [r.vs, r.va] = [r.vs + r.va * drift, r.va - r.vs * drift];
  for (const g of way.gusts) {
    if (r.s < g.s || r.s > g.s + g.long || r.a < g.a0 || r.a > g.a1 || r.fall > 0) continue;
    r.vs = Math.max(r.vs, Math.min(g.speed, r.vs + 30 * DT));
    if (r.boost <= 0) give(race, seat, .7, .6);
  }
  const kick = L.kick;
  r.s += ds; r.a += r.va * q * DT;
  // A closed way at the fork: a net leads to the other one.
  const { door } = race.track.spec;
  if (race.shut && race.shut === door?.id && r.way === 0 && way.to - r.s < 80) {
    const net = door.at - (way.to - r.s) * .12;
    if (r.a < net) { r.a += (net - r.a) * Math.min(1, 9 * DT); r.va = Math.max(r.va, .5); }
  }
  // A tube closes over the head: beyond its roof one is on the other wall.
  if (C.steep > 3) { const half = C.lip;
    r.loop += r.va * DT / half * Math.PI;
    if (Math.abs(r.a) > half) r.a -= Math.sign(r.a) * 2 * half;
    if (Math.abs(r.loop) > 2 * Math.PI) { r.loop = 0; r.loops++; r.gauge = Math.min(1, r.gauge + .22); r.points += 900; r.age = 0; r.last = null; race.events.push({ id: 'loop', seat }); give(race, seat, 1.3, 1); }
  } else r.loop = 0;

  const world = () => { r.vx = tx * r.vs + cx * r.va; r.vy = ty * r.vs + cy * r.va; r.vz = tz * r.vs + cz * r.va; };
  const release = r.pushed < RULES.lipEarly ? 1 - .5 * (r.pushed / RULES.lipEarly) : 0;
  if (kick && r.s > kick.s && r.fall <= 0) {
    world();
    const spring = (RULES.kick + (release ? RULES.kickMore * Math.max(.35, r.charge) * release : 0)) * rider.air;
    leave(race, seat, nx * spring, ny * spring, nz * spring, kick, 0, release);
    return;
  }
  if (C.steep < 3 && Math.abs(r.a) >= C.lip) {
    const side = Math.sign(r.a);
    if (C.steep > .95 && r.va * side > (C.steep > 1.4 ? 0 : 1.2)) {
      world();
      // Over a wall, the board always comes back over the snow: the deck is for who watches.
      const out = r.vx * F.bx + r.vy * F.by + r.vz * F.bz, climb = r.vx * F.nx + r.vy * F.ny + r.vz * F.nz, less = Math.max(0, RULES.hop - climb);
      r.vx += F.nx * less; r.vy += F.ny * less; r.vz += F.nz * less;
      const up = climb + less, much = Math.max(0, up - 8.5) * .8;
      // It comes back a good metre inside the lip, high on the wall, where a landing costs nothing.
      const time = 2 * (up - much + 2) / (AIR_G * F.ny), back = -side * 1.15 / Math.max(.5, time) - out;
      r.vx += F.tx * much * .4 - F.nx * much; r.vy += F.ty * much * .4 - F.ny * much; r.vz += F.tz * much * .4 - F.nz * much;
      leave(race, seat, F.bx * back, F.by * back, F.bz * back, null, side, release);
      return;
    }
    r.a = side * C.lip; if (r.va * side > 0) { r.va *= -.35; if (C.steep < .95) { r.vs *= .985; } }
  }
  const stick = r.crouch > .5 ? RULES.stickLow : RULES.stick;
  const bumpy = L.h > 0 && !kick;
  if (r.fall <= 0 && C.steep < 3 && (load < -stick || (bumpy && release > .5 && L.k < 0 && L.ds > -.12)) && r.vs > 9) {
    world();
    const spring = release ? 1.2 + 1.5 * r.charge : .3;
    leave(race, seat, nx * spring, ny * spring, nz * spring, null, 0, release);
    return;
  }
  if (isGap(way, r.s)) { world(); leave(race, seat, 0, .5, 0, null, 0, 0); return; }
  place(way, r);
  world();
  r.heading = toward(r.heading, Math.atan2(r.va, Math.max(1, r.vs)) + r.edge * .22, 12);
  r.pitch = toward(r.pitch, Math.atan(L.ds), 20);
}

function leave(race: Race, seat: number, dx: number, dy: number, dz: number, kick: Kick | null, wall: number, push: number) {
  const r = race.riders[seat];
  r.vx += dx; r.vy += dy; r.vz += dz;
  r.air = true; r.airTime = r.top = r.over = 0; r.kick = kick; r.wall = wall;
  r.spin = r.spinV = r.flip = r.flipV = r.grabbed = r.held = 0; r.grab = r.signed = false;
  r.pushed = 9; r.charge = 0;
  r.hang = forecast(race.track, r, race.shut);
  race.minds[seat].plan = 0;
  if (r.hang > .8) race.events.push({ id: 'jump', seat, n: push });
}

/** Seconds in the air, if nothing changes: for the landing help, the camera and the thumbs of the computer. */
function forecast(track: Track, r: Rider, shut: string): number {
  const o = { way: r.way, s: r.s, x: r.x, y: r.y, z: r.z, vx: r.vx, vy: r.vy, vz: r.vz, wall: r.wall };
  for (let t = 0; t < 7; t += .05) {
    o.vy -= AIR_G * .05; o.x += o.vx * .05; o.y += o.vy * .05; o.z += o.vz * .05;
    const way = track.ways[o.way];
    for (let k = 0; k < 2; k++) { frameAt(way, o.s, F); o.s += (o.x - F.x) * F.tx + (o.y - F.y) * F.ty + (o.z - F.z) * F.tz; }
    if (o.s >= way.to && way.to < track.end) o.way = nextWay(track, way, o.s, 0, shut).way;
    const [X, Y] = [(o.x - F.x) * F.bx + (o.y - F.y) * F.by + (o.z - F.z) * F.bz, (o.x - F.x) * F.nx + (o.y - F.y) * F.ny + (o.z - F.z) * F.nz];
    if (isGap(track.ways[o.way], o.s)) continue;
    underAt(track.ways[o.way], o.s, X, Y, U);
    if (U.d <= 0 && t > .1) return t;
  }
  return 7;
}

const SNAP = Math.PI;
function turnTo(angle: number, speed: number, ask: number, rate: number, unit: number, left: number, held: boolean): number {
  if (held && Math.abs(ask) > .15) return toward(speed, ask * rate, 13);
  // Let go, or close to the snow: on to the nearest full turn, as fast as the landing asks.
  const ahead = Math.round((angle + Math.sign(speed) * Math.min(.9, Math.abs(speed) * .14)) / unit) * unit - angle;
  const needed = Math.abs(ahead) / Math.max(.1, left - .1);
  return toward(speed, clamp(ahead * 7, -1, 1) * clamp(Math.max(needed, Math.min(rate, Math.abs(ahead) * 6)), 0, RULES.finish), 16);
}

function fly(race: Race, seat: number, cmd: Cmd) {
  const r = race.riders[seat], { track } = race, rider = RIDERS[r.id];
  r.airTime += DT; r.hang = Math.max(0, r.hang - DT);
  const way = track.ways[r.way];
  for (let k = 0; k < 2; k++) { frameAt(way, r.s, F); r.s += ((r.x - F.x) * F.tx + (r.y - F.y) * F.ty + (r.z - F.z) * F.tz) / Math.max(.4, 1 - F.bend * 2); }
  frameAt(way, r.s, F);
  let X = (r.x - F.x) * F.bx + (r.y - F.y) * F.by + (r.z - F.z) * F.bz;
  const across = r.vx * F.bx + r.vy * F.by + r.vz * F.bz, ahead = r.vx * F.tx + r.vy * F.ty + r.vz * F.tz;
  const half = read(way.flat, r.s - way.from);
  // In the air too the run is followed a little: nobody misses the landing by a hair.
  let pull = F.bend * ahead * ahead;
  if (!r.wall) pull = clamp(-(X - clamp(X, -half * .8, half * .8)) * 2.2 - across * (Math.abs(X) > half * .6 ? 1.3 : .35), -11, 11) + F.bend * ahead * ahead * .9;
  if (r.boost > 0) { const k = 3.5 * r.power * DT; r.vx += F.tx * k; r.vy += F.ty * k; r.vz += F.tz * k; }
  r.vx += F.bx * pull * DT; r.vy += (F.by * pull - AIR_G / rider.air) * DT; r.vz += F.bz * pull * DT;
  const wind = 1 - .0011 * Math.hypot(r.vx, r.vy, r.vz) * DT;
  r.vx *= wind; r.vz *= wind;
  r.x += r.vx * DT; r.y += r.vy * DT; r.z += r.vz * DT;

  // Figures. A slanted thumb turns both ways at once.
  const asked = Math.abs(cmd.spin) + Math.abs(cmd.flip) > .15 && r.hang > (race.help.catches ?? 0);
  r.spinV = turnTo(r.spin, r.spinV, cmd.spin, RULES.spin * rider.trick, SNAP, r.hang, asked);
  r.flipV = turnTo(r.flip, r.flipV, cmd.flip, RULES.flip * rider.trick, 2 * Math.PI, r.hang, asked);
  r.spin += r.spinV * DT; r.flip += r.flipV * DT;
  r.grab = cmd.grab && r.hang > .18;
  // Full horns, a flight long enough and a board held for nearly half a second: the signature. A short grab never spends them.
  r.held = r.grab ? r.held + DT : 0;
  if (r.grab) r.grabbed += DT;
  if (r.gauge >= .99 && r.held > .42 && r.hang > .5) r.signed = true;

  X = (r.x - F.x) * F.bx + (r.y - F.y) * F.by + (r.z - F.z) * F.bz;
  const Y = (r.x - F.x) * F.nx + (r.y - F.y) * F.ny + (r.z - F.z) * F.nz;
  underAt(way, r.s, X, Y, U);
  const gap = isGap(way, r.s);
  const lift = gap ? 0 : liftAt(way, r.s, U.a, L).h;
  r.a = U.a; r.over = gap ? 30 : Math.max(0, U.d - lift);
  // Over a wall the height counts from its lip.
  if (r.wall) { crossAt(way, r.s, r.wall * 99, C); crossAt(way, r.s, r.wall * C.lip, C); r.over = Math.max(0, Y - C.y); } r.top = Math.max(r.top, r.wall ? r.over : gap ? 0 : r.over);
  crossAt(way, r.s, U.a, C);
  const lean = Math.atan2(C.s, C.c);
  r.roll = toward(r.roll, r.wall ? lean * (r.hang > .5 ? .8 : 1) : lean * .4, r.hang < .35 ? 12 : 3.2);
  const [ca, sa] = [Math.cos(r.roll), Math.sin(r.roll)];
  const [ux, uy, uz] = [ca * F.bx + sa * F.nx, ca * F.by + sa * F.ny, ca * F.bz + sa * F.nz];
  r.heading = toward(r.heading, Math.atan2(r.vx * ux + r.vy * uy + r.vz * uz, Math.max(2, ahead)), 7);
  const rise = r.vx * (-sa * F.bx + ca * F.nx) + r.vy * (-sa * F.by + ca * F.ny) + r.vz * (-sa * F.bz + ca * F.nz);
  r.pitch = toward(r.pitch, clamp(Math.atan2(rise, Math.max(6, ahead)) * .75, -.6, .6), 6);
  if (gap && Y < -24) { r.rescue = 1.5; r.rescues++; race.events.push({ id: 'rescue', seat }); return; }
  if (gap || U.d > lift || r.airTime < .08) return;
  land(race, seat, way);
}

function land(race: Race, seat: number, way: Way) {
  const r = race.riders[seat];
  liftAt(way, r.s, r.a, L); crossAt(way, r.s, r.a, C);
  const [nx, ny, nz] = [-C.s * F.bx + C.c * F.nx, -C.s * F.by + C.c * F.ny, -C.s * F.bz + C.c * F.nz];
  const e = 1 / Math.hypot(1, L.ds), q = 1 / Math.hypot(1, L.da);
  const [tx, ty, tz] = [(F.tx + nx * L.ds) * e, (F.ty + ny * L.ds) * e, (F.tz + nz * L.ds) * e];
  const [cx, cy, cz] = [(C.c * F.bx + C.s * F.nx + nx * L.da) * q, (C.c * F.by + C.s * F.ny + ny * L.da) * q, (C.c * F.bz + C.s * F.nz + nz * L.da) * q];
  const before = Math.hypot(r.vx, r.vy, r.vz), impact = Math.max(0, -(r.vx * nx + r.vy * ny + r.vz * nz));
  r.vs = r.vx * tx + r.vy * ty + r.vz * tz; r.va = r.vx * cx + r.vy * cy + r.vz * cz;
  // A big jump gives back what a landing would take: the longer the flight, the more it is forgiven.
  const kept = Math.hypot(r.vs, r.va) || 1, want = Math.min(before, kept + impact * (r.kick ? .55 : .25));
  r.vs *= want / kept; r.va *= want / kept;
  r.air = false; r.wobble = 0;
  const halves = Math.round(Math.abs(r.spin) / Math.PI), turns = Math.round(Math.abs(r.flip) / (2 * Math.PI));
  const missed = Math.max(Math.abs(Math.abs(r.spin) - halves * Math.PI), Math.abs(Math.abs(r.flip) - turns * 2 * Math.PI));
  r.longest = Math.max(r.longest, r.airTime); r.highest = Math.max(r.highest, r.top);
  if (r.kick?.big) r.clears++;
  const long = r.airTime, high = r.top, wall = r.wall, flipped = r.flip;
  r.spin = r.flip = r.spinV = r.flipV = 0; r.grab = false; r.wall = 0; r.kick = null;
  place(way, r);
  if (missed > RULES.miss) { tumble(race, seat); return; }
  r.landed = .3;
  race.events.push({ id: 'land', seat, n: impact });
  // Over a wall the half turn that brings the board back counts once one has turned.
  const spin = halves * 180 + (wall && halves ? 180 : 0);
  const spec = judge({ spin, flips: turns, front: flipped < 0, grab: r.grabbed, signature: r.signed }, r.used, r.keys, r.chain);
  if (!spec) {
    if (long > .9) r.gauge = Math.min(1, r.gauge + .03 * high);
    return;
  }
  const { award } = spec;
  r.points += award.points; r.used = spec.used; r.keys = spec.keys; r.chain = spec.chain; r.last = award; r.age = 0;
  r.gauge = r.signed ? 0 : Math.min(1, r.gauge + clamp(award.points / 5200, RULES.least, .55));
  const stage = award.points < 450 ? 0 : award.points < 1300 ? 1 : award.points < 2600 ? 2 : 3;
  race.events.push({ id: 'trick', seat, n: award.points });
  give(race, seat, [RULES.push, .65, 1.05, 1.6][stage] + (r.signed ? 1.4 : 0), [.5, .7, .9, 1.1][stage]);
  if (r.signed) { r.flame = 3.4; r.signed = false; }
}

export function tumble(race: Race, seat: number) {
  const r = race.riders[seat];
  r.fall = RULES.falls; r.falls++; r.vs *= .42; r.va *= .3; r.boost = r.flame = 0; r.chain = 1; r.keys = [];
  // A signature that falls has spent its horns; anything else loses a part of a ring.
  r.gauge = r.signed ? 0 : Math.max(0, r.gauge - .25); r.spin = r.flip = r.spinV = r.flipV = 0; r.grab = r.signed = false;
  race.events.push({ id: 'fall', seat });
}

/** Out of the void: put back after the gap, the time lost is the whole price. */
function rescue(race: Race, r: Rider) {
  r.rescue -= DT;
  const way = race.track.ways[r.way], gap = way.gaps.find((g) => r.s > g.from - 5 && r.s < g.to + 30);
  r.air = false; r.va = r.a = 0; r.s = (gap?.to ?? r.s) + 6; r.vs = 15; r.spin = r.flip = 0;
  place(way, r);
}

function contacts(race: Race) {
  const { riders } = race;
  for (let i = 0; i < riders.length; i++) for (let j = i + 1; j < riders.length; j++) {
    const [p, o] = [riders[i], riders[j]];
    if (p.way !== o.way || p.air !== o.air || p.rescue > 0 || o.rescue > 0 || Math.abs(p.s - o.s) > 1.7) continue;
    const gap = o.a - p.a, near = 1.15;
    if (Math.abs(gap) > near || Math.abs(p.y - o.y) > 1.6) continue;
    const side = Math.sign(gap) || 1, [mp, mo] = [weightOf(p.id), weightOf(o.id)], closing = (p.va - o.va) * side;
    const into = near - Math.abs(gap);
    p.a -= side * into * mo / (mp + mo); o.a += side * into * mp / (mp + mo);
    if (p.air) continue;
    const kick = 1.3 + Math.max(0, closing) * .6;
    p.va -= side * kick * mo / (mp + mo) * 2; o.va += side * kick * mp / (mp + mo) * 2;
    // Who leans into the other gives the shoulder.
    const [lp, lo] = [p.edge * side, -o.edge * side];
    if (Math.max(lp, lo) < .35 || p.wobble > 0 || o.wobble > 0 || p.fall > 0 || o.fall > 0) continue;
    const [by, hit] = lp * mp > lo * mo ? [i, j] : [j, i], [one, two] = [riders[by], riders[hit]];
    two.wobble = .6; two.vs *= .93; one.bumps++; one.gauge = Math.min(1, one.gauge + .07);
    race.events.push({ id: 'bump', seat: hit, by });
    if (one.grudge > 0 && one.rival === hit) {
      one.grudge = 0; one.gauge = Math.min(1, one.gauge + .25);
      race.events.push({ id: 'revenge', seat: by, by: hit });
    } else { two.rival = by; two.grudge = 14; }
  }
}

function rank(race: Race) {
  const { riders } = race;
  riders.forEach((r, seat) => {
    if (r.finish !== null) return;
    let at = 0;
    riders.forEach((o, i) => { if (i !== seat && (o.finish !== null || o.s > r.s + (o.rank < r.rank ? -.7 : .7) || (o.s === r.s && i < seat))) at++; });
    if (race.time > 3 && at !== r.rank) {
      race.events.push({ id: at < r.rank ? 'pass' : 'passed', seat, n: at });
      if (at < r.rank) {
        r.passed++;
        if (r.grudge > 0 && riders[r.rival].s < r.s) { r.grudge = 0; r.gauge = Math.min(1, r.gauge + .25); race.events.push({ id: 'revenge', seat, by: r.rival }); }
      }
    }
    r.rank = at;
  });
  // Just behind somebody, the air is calm: some of it goes into the gauge.
  for (const r of riders) {
    const calm = !r.air && riders.some((o) => o !== r && !o.air && o.way === r.way && o.s - r.s > 2 && o.s - r.s < 14 && Math.abs(o.a - r.a) < 1.3);
    r.draft = calm ? Math.min(1, r.draft + DT) : Math.max(0, r.draft - 2 * DT);
    if (r.draft > .5) { r.gauge = Math.min(1, r.gauge + .05 * DT); r.vs += 1.1 * DT; }
  }
}
