/**
 * The race: pure, seeded, in steps of 1/60 s. Every seat obeys the same lines, and a server could run them. How a kart drives is here;
 * what lies on the road and flies over it is in things.ts, and the thumbs of the computer in rivals.ts.
 */
import { trackOf } from './circuits';
import { clamp, createDice, DT, roll, sign } from './maths';
import { ENERGY, isReady, under, usePower } from './powers';
import { createMind, paceOf, think } from './rivals';
import {
  BOOSTS, type Command, COUNT, giveBoost, type Kart, type KartId, KARTS, LAPS, type Level, LEVELS, LOST, note, NUT, type PilotId, type Race, REV, stageOf, TURN,
} from './state';
import { GRAVITY, stepBodies, stepBoxes, stepContacts, useGadget } from './things';
import { type CircuitId, groundAt, isWater, liftAt, PAD, sideAt, soilAt, type Track, VERGE, wrap } from './track';

export interface RaceInit {
  circuit: CircuitId;
  level: Level;
  seed: number;
  laps?: number;
  /** From the front of the grid to its back. */
  karts: readonly { kart: KartId; pilot: PilotId }[];
}

/** Metres between two karts of the grid. */
const GRID = 4.4;
const MAX_LATERAL_STEP = 0.59;
export const FALL = GRAVITY;
/** m/s² that hold a kart on a road that goes away under it. */
const STICK = 18;
/** Seconds of a figure in the air. */
const FIGURE = 0.42;
/** Half of a kart and a little more: its wheels touch the barrier, and never go into it. In metres. */
const BODY = 1.25;
const KERB_ROUGH_OFFSET = BODY + 0.2;

/** How far a kart overlaps either rough strip on a surveyed road. Positive means rough ground. */
export function kerbRoughDepth(track: Track, s: number, d: number): number {
  return Math.max(KERB_ROUGH_OFFSET - sideAt(track, s, -1) - d, d - sideAt(track, s, 1) + KERB_ROUGH_OFFSET);
}

export function createRace({ circuit, level, seed, laps = LAPS, karts }: RaceInit): Race {
  const track = trackOf(circuit);
  const dice = createDice(seed * 97 + 11);
  return {
    circuit, level, laps, time: -COUNT, dice,
    karts: karts.map((who, i): Kart => ({
      ...who, s: -5 - i * GRID, d: track.edges
        ? insideKerbs(track, -5 - i * GRID, i % 2 ? 2.6 : -2.6) : i % 2 ? 2.6 : -2.6, vs: 0, vd: 0, y: 0, vy: 0, air: false, curve: 0, slide: 0, charge: 0, deep: 0, spent: true, boost: 0, power: 1,
      boosted: 'one', trick: 0, turned: 0, stun: 0, safe: 0, slip: 0, shield: 0, arm: 0, ride: 0, wall: 0, lost: 0, helped: 0, wet: 0, draft: 0, nuts: 0, energy: 0, special: 0, gadget: null, count: 0, opening: 0, held: 0,
      rank: i, lapsDone: 0, finish: null, fast: 0, hits: 0, passed: 0,
    })),
    minds: karts.map((_, i) => createMind(seed * 131 + i * 17 + 3, LEVELS[level].skill)),
    bodies: [], foams: [], boxes: track.boxes.flatMap(() => [-9, -9, -9, -9, -9]), nuts: track.nuts.map(() => -9), nextId: 1, dangers: 0, events: [],
  };
}

export const lapOf = (race: Race, { s }: Pick<Kart, 's'>): number => clamp(Math.floor(s / trackOf(race.circuit).length) + 1, 1, race.laps);
export const isOver = (race: Race): boolean => race.karts.every(({ finish }) => finish !== null);

export type RivalDriver = (race: Race, track: Track, seat: number) => Command;

/** One step of 1/60 s. `commands` has one entry for each seat; null: the computer drives. */
export function step(race: Race, commands: readonly (Command | null)[], rival?: RivalDriver, contact?: (a: number, b: number) => void): void {
  const track = trackOf(race.circuit);
  const { karts, minds } = race;
  const lateral = track.edges && karts.map(({ d }) => d);
  race.events.length = 0;
  const before = race.time;
  race.time += DT;
  if (before < 0 && race.time >= 0) note(race, 'go', -1);
  // Whom the computer waits for, or runs after: the first person of the race.
  const person = karts.findIndex((kart, seat) => commands[seat] && kart.finish === null);
  for (let seat = 0; seat < karts.length; seat++) {
    const kart = karts[seat];
    const human = kart.finish === null && commands[seat];
    const driver = !human && rival?.(race, track, seat);
    const command = human || driver || think(race, track, seat);
    const pace = driver || commands[seat] ? 1 : paceOf(minds[seat], kart, person < 0 ? null : karts[person], race.level, track.circuit.rivals);
    if (race.time < 0) wait(kart, command);
    else drive(race, track, seat, command, pace, before < 0);
  }
  if (race.time < 0) return;
  stepContacts(race, contact);
  stepBodies(race, track);
  if (lateral) {
    for (let seat = 0; seat < karts.length; seat++) {
      const kart = karts[seat], prior = lateral[seat];
      // A recovery may relocate the kart. Other impulses still obey the step limit.
      const across = Math.abs(kart.d - prior) > MAX_LATERAL_STEP &&
        !race.events.some(({ type, kart }) => type === 'back' && kart === seat)
        ? clamp(kart.d, prior - MAX_LATERAL_STEP, prior + MAX_LATERAL_STEP) : kart.d;
      kart.d = insideKerbs(track, kart.s, across);
    }
  }
  stepBoxes(race, track);
  rank(race);
  for (let seat = 0; seat < karts.length; seat++) {
    const kart = karts[seat];
    if (kart.finish !== null) continue;
    const completed = Math.floor(kart.s / track.length);
    if (completed <= kart.lapsDone) continue;
    kart.lapsDone = completed;
    note(race, 'lap', seat, undefined, Math.min(completed + 1, race.laps));
    if (completed >= race.laps) {
      kart.finish = race.time;
      note(race, 'finish', seat, undefined, kart.rank);
    }
  }
}

function wait(kart: Kart, { held }: Command): void {
  kart.held = held ? kart.held + DT : 0;
}

function rank(race: Race): void {
  const { karts } = race;
  for (let seat = 0; seat < karts.length; seat++) {
    const kart = karts[seat];
    if (kart.finish !== null) continue;
    let place = 0;
    // Side by side to the last digit, the seat decides: two karts never share a place.
    karts.forEach((other, i) => {
      if (i !== seat && (other.finish !== null || other.s > kart.s || (other.s === kart.s && i < seat))) place++;
    });
    if (place < kart.rank && race.time > 4) {
      kart.passed += kart.rank - place;
      note(race, 'pass', seat, undefined, place);
    }
    kart.rank = place;
  }
}

const TIMERS = ['stun', 'safe', 'slip', 'shield', 'arm', 'ride', 'wall', 'special', 'helped'] as const;

function drive(race: Race, track: Track, seat: number, command: Command, pace: number, starts: boolean): void {
  const kart = race.karts[seat];
  const make = KARTS[kart.kart];
  const level = LEVELS[race.level];
  for (const timer of TIMERS) if (kart[timer] > 0) kart[timer] = Math.max(0, kart[timer] - DT);
  if (starts && kart.held >= REV.from && kart.held <= REV.to) giveBoost(race, seat, 'start');
  if (kart.wet > 0) {
    swim(race, track, seat);
    return;
  }
  const at = wrap(track, kart.s);
  const i = Math.floor(at);
  const bend = track.bend[i];
  const loose = kart.stun > 0;
  // Just put back on the road: a thumb that still pulls the same way does not turn it around again.
  const pull = loose ? 0 : clamp(command.pull / 100, -1, 1) * (kart.helped > 0 ? 0.3 : 1);
  if (command.use && !loose) {
    if (isReady(kart)) usePower(race, seat);
    else useGadget(race, track, seat);
  }
  let speed = Math.sqrt(kart.vs * kart.vs + kart.vd * kart.vd);

  // The slide: asked with a side, kept as long as it is asked, paid when it is let go.
  if (!command.slide) kart.spent = false;
  if (kart.slide !== 0) {
    if (loose || speed < 9) kart.slide = kart.charge = 0;
    else if (!command.slide && !kart.air) letGo(race, seat);
  } else if (command.slide && !kart.spent && !loose && !kart.air && Math.abs(pull) > 0.25 && speed > 12) {
    kart.slide = sign(pull);
    kart.charge = 0;
    kart.spent = true;
    note(race, 'slide', seat);
  }

  // Turning. A curve, limited by what an eye can follow.
  let wanted: number;
  if (loose) wanted = bend - (kart.vd / Math.max(speed, 5)) * 0.05;
  else if (kart.slide !== 0) {
    kart.deep = clamp((pull * kart.slide + 1) / 2, 0, 1);
    wanted = kart.slide * (TURN.slideFrom + (TURN.slideTo - TURN.slideFrom) * kart.deep) * make.turn;
    const { charge } = kart;
    if (!kart.air) kart.charge += DT * make.charge * (under(kart, 'vesper') ? 2 : 1) * (0.55 + 0.75 * kart.deep);
    if (stageOf(kart.charge) > stageOf(charge)) note(race, 'stage', seat, undefined, stageOf(kart.charge));
  } else {
    const far = Math.abs(pull);
    wanted = level.hold * bend + sign(pull) * far * (0.35 + 0.65 * far) * TURN.wheels * make.turn;
    if (kart.ride > 0) wanted += 0.7 * (bend - level.hold * bend) - (kart.vd / Math.max(speed, 5)) * 0.03;
  }
  const soil = soilAt(track, at, kart.d);
  if (!kart.air) wanted *= soil.grip;
  if (kart.slip > 0) wanted *= 0.25;
  if (kart.air) wanted = level.hold * bend + (wanted - level.hold * bend) * 0.35;
  kart.curve += (wanted - kart.curve) * Math.min(1, (kart.slide !== 0 ? 11 : 15) * DT);
  const turn = clamp(kart.curve * speed, -TURN.most, TURN.most) * DT;
  let { vs, vd } = kart;
  kart.vs = vs - vd * turn;
  kart.vd = vd + vs * turn;

  // The push.
  let goal = level.top * make.top * pace * (1 + NUT * kart.nuts) * (1 - 0.8 * clamp(track.slope[i], -0.2, 0.12));
  let push = 21 * make.push * (level.top / 39);
  // On a surveyed street, a wheel reaching the raised kerb is already on rough ground.
  const deep = track.edges
    ? kerbRoughDepth(track, at, kart.d)
    : Math.abs(kart.d) - track.half[i] - VERGE;
  const rough = deep > 0;
  if (kart.boost > 0) {
    kart.boost = Math.max(0, kart.boost - DT);
    kart.fast += DT;
    goal *= kart.power;
    push *= 2.6;
  } else if (rough && !kart.air) {
    // The advantage on rough ground fades farther out, so no shortcut skips a bend.
    const roughDelta = make.rough - 1;
    goal *= 0.52 * (1 + (roughDelta > 0 ? roughDelta * clamp((7 - deep) / 3.5, 0, 1) : roughDelta));
  }
  if (kart.ride > 0) goal = Math.max(goal, level.top * 1.34);
  // On sand the dry half's loss is shared by `rough`; the wet half's gain is not.
  goal *= soil.pace < 1 ? 1 - (1 - soil.pace) / make.rough : soil.pace;
  if (loose) goal *= 0.4;
  if (track.edges && command.brake) goal *= 1 - clamp(command.brake, 0, 1);
  if (kart.slide !== 0) goal *= 0.985;
  else goal *= 1 - 0.07 * Math.min(1, Math.abs(kart.curve - level.hold * bend) / TURN.wheels);
  speed = Math.sqrt(kart.vs * kart.vs + kart.vd * kart.vd);
  let next = speed;
  if (kart.air) next = speed;
  else if (speed < goal) next = Math.min(goal, speed + push * (1.05 - 0.75 * (speed / goal) ** 2) * DT);
  else next = Math.max(goal, speed - (loose ? 46 : rough ? 38 : 4 + (speed - goal) * 1.2) * DT);
  if (speed > 0.01) {
    kart.vs *= next / speed;
    kart.vd *= next / speed;
  } else kart.vs = next;

  // Along the road, whose frame turns under the kart.
  const near = Math.max(0.25, 1 - bend * kart.d);
  const ahead = (kart.vs / near) * DT;
  const drift = bend * ahead;
  ({ vs, vd } = kart);
  kart.vs = vs + vd * drift;
  kart.vd = vd - vs * drift;
  const road = groundAt(track, kart.s, kart.d);
  kart.s += ahead;
  kart.d += kart.vd * DT;
  climb(race, track, seat, road);
  slipstream(race, seat);
  pads(race, track, seat, ahead);

  if (kart.air && command.slide && kart.trick === 0 && kart.turned === 0 && !kart.spent && !loose) {
    kart.trick = sign(pull) || 1;
    kart.spent = true;
    note(race, 'trick', seat);
  }
  if (kart.trick !== 0) kart.turned = Math.min(1, kart.turned + DT / FIGURE);
  walls(race, track, seat);
  findWay(race, seat);
}

/** Who no longer goes on is put back in the middle of the road, slowly on its way: the time it took is the whole price. */
function findWay(race: Race, seat: number): void {
  const kart = race.karts[seat];
  if (kart.vs >= LOST.speed || kart.air || kart.stun > 0 || race.time < 2) {
    kart.lost = Math.max(0, kart.lost - 3 * DT);
    return;
  }
  kart.lost += DT;
  if (kart.lost < LOST.back) return;
  kart.d = kart.vd = kart.curve = kart.slide = kart.charge = kart.boost = kart.lost = 0;
  kart.vs = LOST.speed * 1.5;
  kart.helped = LOST.help;
  kart.safe = Math.max(kart.safe, LOST.help);
  note(race, 'back', seat);
}

/** Up and down: a kart stays on the road unless the road falls away faster than it can follow. */
function climb(race: Race, track: Track, seat: number, before: number): void {
  const kart = race.karts[seat];
  const road = groundAt(track, kart.s, kart.d);
  const height = before + kart.y;
  if (kart.air) {
    kart.vy -= GRAVITY * DT;
    kart.y = height + kart.vy * DT - road;
    if (kart.y > 0) return;
    if (isWater(track, kart.s, kart.d)) return sink(race, seat);
    const fall = (road - before) / DT - kart.vy;
    kart.y = 0;
    kart.air = false;
    if (fall > 5) note(race, 'land', seat, undefined, fall);
    if (kart.trick !== 0 && kart.turned > 0.75) giveBoost(race, seat, 'trick');
    kart.trick = kart.turned = 0;
    kart.vy = 0;
    return;
  }
  const rise = (road - height) / DT;
  if (rise < kart.vy - (GRAVITY + STICK) * DT - 1.2 && kart.vs > 10) {
    kart.air = true;
    // A small hop at least: a jump is felt.
    kart.vy = Math.max(kart.vy, 3);
    kart.y = height + kart.vy * DT - road;
    if (kart.vy > 5) note(race, 'jump', seat, undefined, kart.vy);
    return;
  }
  // Who comes on a ramp from its side is not thrown to the sky.
  kart.vy = liftAt(track, kart.s, kart.d) > 0 ? Math.min(rise, 0.3 * kart.vs) : rise;
  kart.y = 0;
  if (isWater(track, kart.s, kart.d)) sink(race, seat);
}

/** Beside the road, in the water: nothing is lost but time. */
function sink(race: Race, seat: number): void {
  const kart = race.karts[seat];
  kart.air = false;
  kart.slide = kart.charge = kart.boost = kart.trick = kart.turned = kart.stun = kart.ride = kart.y = kart.vy = kart.vd = kart.curve = 0;
  kart.wet = LEVELS[race.level].wet;
  kart.safe = kart.wet + LOST.help;
  note(race, 'splash', seat);
}
function swim(race: Race, track: Track, seat: number): void {
  const kart = race.karts[seat];
  kart.wet -= DT;
  kart.vs *= 0.9;
  // It floats in the hole, never under the planks that follow.
  const { water } = track.fork!;
  const left = track.fork!.s + water[0] + water[1] - 4 - wrap(track, kart.s);
  kart.s += clamp(left, 0, kart.vs * DT);
  kart.y = Math.max(-(track.fork!.deep ?? 2.4), kart.y - (track.fork!.deep ? 13 : 8) * DT);
  kart.d += (track.fork!.from + 4.4 - kart.d) * 4 * DT;
  if (kart.wet > 0) return;
  kart.wet = kart.y = 0;
  kart.d = track.fork!.back;
  kart.vs = LEVELS[race.level].top * 0.5;
  kart.helped = LOST.help;
  note(race, 'back', seat);
}

function letGo(race: Race, seat: number): void {
  const kart = race.karts[seat];
  const stage = stageOf(kart.charge);
  // The speed turns towards the road: the kick goes where one wants to go.
  kart.vd *= 0.72;
  kart.slide = kart.charge = 0;
  kart.energy = Math.min(1, kart.energy + ENERGY[stage]);
  if (stage > 0) giveBoost(race, seat, (['one', 'two', 'three'] as const)[stage - 1]);
}

function slipstream(race: Race, seat: number): void {
  const kart = race.karts[seat];
  let behind = false;
  for (const other of race.karts) {
    const gap = other.s - kart.s;
    if (gap > 3 && gap < 17 && Math.abs(other.d - kart.d) < 1.9 && !other.air) behind = true;
  }
  if (behind && kart.boost === 0) kart.draft += DT;
  else {
    if (kart.draft > 0.9 && kart.boost === 0) giveBoost(race, seat, 'draft');
    kart.draft = 0;
  }
  if (kart.draft > 1.5) {
    giveBoost(race, seat, 'draft');
    kart.draft = 0;
  }
}

function pads(race: Race, track: Track, seat: number, ahead: number): void {
  const kart = race.karts[seat];
  if (kart.air) return;
  for (const { s, d } of track.pads) {
    const past = wrap(track, kart.s - s);
    if (past < PAD.long + ahead && Math.abs(kart.d - d) < PAD.half + 0.7 && (kart.boost < BOOSTS.pad.time - 0.3 || kart.boosted !== 'pad')) giveBoost(race, seat, 'pad');
  }
}

function insideKerbs(track: Track, s: number, d: number) {
  const low = BODY - sideAt(track, s, -1), high = sideAt(track, s, 1) - BODY;
  return low <= high ? clamp(d, low, high) : (low + high) / 2;
}
/** The barrier gives back a part of the speed across and takes some of the rest, all the more as one runs into it. */
function walls(race: Race, track: Track, seat: number): void {
  const kart = race.karts[seat];
  const surveyedKerb = track.edges;
  let side = sign(kart.d);
  if (surveyedKerb) {
    const inside = insideKerbs(track, kart.s, kart.d);
    if (inside === kart.d) return;
    side = sign(kart.d - inside);
    kart.d = inside;
  } else {
    const edge = sideAt(track, kart.s, side) - BODY;
    if (Math.abs(kart.d) <= edge) return;
    kart.d = side * edge;
  }
  const into = kart.vd * side;
  if (into <= 0) return;
  const speed = Math.sqrt(kart.vs * kart.vs + kart.vd * kart.vd) || 1;
  kart.vd = -side * Math.min(5, 1 + into * 0.35);
  kart.vs *= 1 - (surveyedKerb ? Math.min(0.28, 0.38 * (into / speed)) : Math.min(0.4, 0.75 * (into / speed)));
  // Along a surveyed kerb, keep the steering that is already turning the kart
  // back onto the street. Resetting it during the slide causes a second impact.
  if (!surveyedKerb || kart.curve * side > 0) kart.curve = 0;
  if (into < 3) return;
  if (kart.wall === 0) note(race, 'wall', seat, undefined, into);
  kart.wall = 0.35;
  if (into > 9) kart.slide = kart.charge = 0;
}

export { BOOSTS, CHARGE, LAPS, LEVELS, stageOf } from './state';
export type { Command, Kart, KartId, Level, PilotId, Race, RaceEvent } from './state';
/** For a race that starts among many: one seed for each one. */
export const nextSeed = (dice: { state: number }): number => Math.floor(roll(dice) * 1e6);
