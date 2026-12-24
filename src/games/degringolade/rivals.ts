/**
 * The thumbs of the computer: they return the same command as a person. They look for a line, slide in the bends that are worth it, let go too early or
 * too late, and miss. The computer never has another kart: its thumb changes with its skill, and its pace by a few hundredths.
 */
import { clamp, createDice, DT, roll, sign } from './maths';
import { CHARGE, type Command, type Kart, LEVELS, type Mind, type Race, TURN } from './state';
import { isReady, nextOf } from './powers';
import { LANES } from './things';
import { read, type Track, wrap } from './track';

export function createMind(seed: number, skill: number): Mind {
  const dice = createDice(seed);
  for (let i = 0; i < 5; i++) roll(dice);
  return { dice, skill: clamp(skill + (roll(dice) - 0.5) * 0.3, 0, 1), lane: (roll(dice) - 0.5) * 1.4, until: 0, pull: 0, slide: false, goal: 1, wait: 1, rev: roll(dice), door: 0, answer: 0, next: 0 };
}

/** 4 % at most, by the gap with the first person: nobody is waited for in plain sight. Out of sight, those ahead wait a little more: nobody races alone. */
export const paceOf = ({ skill }: Mind, kart: Kart, person: Kart | null, pace: number): number =>
  pace + 0.035 * skill + (person ? clamp((person.s - kart.s) * 0.0005, -0.04, 0.04) - clamp((kart.s - person.s - 45) * 0.002, 0, 0.16) : 0);

/** The rival of a person: who starts just before, and the same one in every race. */
export const rivalOf = (person: number): number => (person < 0 ? -1 : person > 0 ? person - 1 : 1);

/** The last 300 metres of a person. */
const isLast = (person: Kart, end: number): boolean => end - person.s < 300;

/** It stays near: at most 9 % faster behind the person, and up to 15 % slower before, where it soon waits. In the last 300 metres it has only what it is worth, 3 % more or less in all: the end is won, not given. */
export function rivalPace({ skill, answer }: Mind, kart: Kart, person: Kart, pace: number, end: number): number {
  const near = clamp((person.s - kart.s) * (kart.s > person.s ? 0.005 : 0.003), -0.15, 0.09);
  return pace + 0.035 * skill + (isLast(person, end) ? clamp(near, -0.03, 0.03) : near + (answer > 0 ? 0.02 : 0));
}

/** It closes the door for a second to who comes behind, then leaves it open for 8 to 10 seconds, or 3.5 once it has been passed: the other side is free. Who has passed it is followed, and it dives out of the draft. In the last 300 metres it drives its own race. */
function duel(race: Race, mind: Mind, kart: Kart, person: Kart, goal: number, end: number): number {
  if (isLast(person, end)) {
    mind.door = mind.answer = 0;
    return goal;
  }
  const gap = kart.s - person.s;
  mind.door = Math.max(0, mind.door - DT);
  mind.answer = Math.max(0, mind.answer - DT);
  if (gap > 3 && gap < 20 && person.vs > kart.vs - 2 && race.time > mind.next) {
    mind.door = 1.1;
    mind.next = race.time + 8 + 2 * roll(mind.dice);
  }
  // Just passed.
  if (gap < 0 && gap > -4 && mind.answer === 0 && person.finish === null) {
    mind.answer = 5;
    mind.next = Math.min(mind.next, race.time + 3.5);
    mind.wait = Math.min(mind.wait, 0.4);
  }
  if (mind.door > 0) return person.d;
  return mind.answer > 0 && gap < -9 && gap > -40 ? person.d : goal;
}

const command: Command = { pull: 0, slide: false, use: false, held: false };

/** `person`: whom this one is the rival of. */
export function think(race: Race, track: Track, seat: number, person: Kart | null = null): Command {
  const kart = race.karts[seat];
  const mind = race.minds[seat];
  const { dice, skill } = mind;
  command.use = command.slide = command.held = false;
  if (race.time < 0) {
    // Down on time, more often than not for a good one.
    command.held = -race.time < (mind.rev < 0.3 + 0.6 * skill ? 0.3 + 0.5 * mind.rev : 1.4);
    command.pull = 0;
    return command;
  }
  const speed = Math.max(12, kart.vs);
  const at = wrap(track, kart.s);
  if (race.time > mind.until) {
    mind.until = race.time + 0.8 + 1.8 * roll(dice);
    mind.lane = (roll(dice) - 0.5) * 1.3;
  }
  // The bend under the wheels, the one that comes, and the one after a second.
  const ahead = (metres: number) => read(track.bend, at + metres);
  const near = (ahead(speed * 0.1) + ahead(speed * 0.25) + ahead(speed * 0.4)) / 3;
  const next = (ahead(speed * 0.5) + ahead(speed * 0.8) + ahead(speed * 1.1)) / 3;
  const half = read(track.half, at) - 1.2;
  // The inside of the next bend, and else the lane that it likes.
  let goal = Math.abs(next) > 1 / 120 ? sign(next) * half * (0.35 + 0.5 * skill) + mind.lane * 1.5 : mind.lane * half;
  if (kart.gadget === null && kart.opening === 0) {
    for (const s of track.boxes) {
      const far = wrap(track, s - at);
      if (far > 70) continue;
      let best = goal;
      for (const lane of LANES) if (Math.abs(lane * half - goal) < Math.abs(best - goal) || best === goal) best = lane * half;
      goal = best;
    }
  }
  for (const pad of track.pads) if (wrap(track, pad.s - at) < 60 * (0.4 + skill) && Math.abs(pad.d - kart.d) < 6) goal = pad.d;
  if (person) goal = duel(race, mind, kart, person, goal, race.laps * track.length);
  // What is in the way: the ones who see it well go round it.
  for (const body of race.bodies) {
    const far = body.s - kart.s;
    if (body.by === seat || far < 1 || far > speed * (0.5 + 0.6 * skill)) continue;
    if (Math.abs(body.d - goal) < 2.8) goal = body.d + (body.d > 0 ? -3.2 : 3.2);
  }
  for (const foam of race.foams) if (wrap(track, foam.s - at) < speed && Math.abs(foam.d - goal) < 4) goal = foam.d + (foam.d > 0 ? -4.6 : 4.6);
  for (const other of race.karts) {
    const far = other.s - kart.s;
    if (other !== kart && far > 1 && far < 9 && Math.abs(other.d - goal) < 2 && other.vs < kart.vs + 1) goal = other.d + (other.d > goal ? -2.4 : 2.4);
  }
  // Where the road is in two: the good ones jump when they are fast enough, and nobody changes his mind at the last moment.
  let [low, high] = [-half, half];
  const { fork } = track;
  if (fork) {
    const far = wrap(track, fork.s + fork.water[0] + fork.water[1] - at);
    if (far < 120) {
      const jumps = far < 58 ? kart.d > fork.from : kart.vs > LEVELS[race.level].top * 0.8 && skill > 0.32 + 0.14 * ((seat + Math.floor(kart.s / track.length)) % 3);
      if (jumps) low = fork.from + 2.4;
      else high = fork.from - 1.4;
    }
  }
  goal = clamp(goal, low, high);

  // The curve that brings it there, then the thumb that asks for it.
  const way = kart.vd / speed;
  const wantedWay = clamp((goal - kart.d) / (speed * 0.75), -0.3, 0.3);
  const curve = near + ((wantedWay - way) * 3.4) / speed;
  const { hold } = LEVELS[race.level];
  if (mind.slide) {
    const depth = (Math.abs(curve) * sign(curve * kart.slide) - TURN.slideFrom) / (TURN.slideTo - TURN.slideFrom);
    mind.pull = kart.slide * clamp(depth * 2 - 1, -1, 1);
    const straight = kart.slide * near < 1 / 160;
    if (kart.slide === 0 || (straight && (kart.charge > CHARGE[0] || kart.slide * near < 0)) || kart.charge > mind.goal + 0.4 || kart.d * kart.slide > half) mind.slide = false;
  } else {
    const asked = (curve - hold * near) / TURN.wheels;
    // The inverse of the curve of the wheels.
    const far = Math.abs(asked);
    const pull = clamp(sign(asked) * ((Math.sqrt(0.1225 + 2.6 * far) - 0.35) / 1.3), -1, 1);
    mind.pull += clamp(pull - mind.pull, -(5 + 8 * skill) * DT, (5 + 8 * skill) * DT);
    const worth = Math.abs(near) > 1 / 75 && Math.abs(next) > 1 / 110 && near * next > 0;
    if (worth && !kart.air && !kart.spent && mind.wait > 0 && roll(dice) < (0.02 + 0.2 * skill)) {
      mind.slide = true;
      mind.pull = sign(near);
      mind.goal = CHARGE[skill + roll(dice) * 0.6 > 0.9 ? 2 : roll(dice) < 0.3 + skill ? 1 : 0] + 0.1 + roll(dice) * 0.3;
    }
  }
  if (kart.air && kart.vy > 3 && !kart.spent && roll(dice) < 0.03 + 0.1 * skill) command.slide = true;
  command.pull = Math.round(100 * clamp(mind.pull + (roll(dice) - 0.5) * 0.16 * (1 - skill), -1, 1));
  command.slide ||= mind.slide;
  if (kart.gadget) {
    mind.wait -= DT;
    if (mind.wait <= 0 && ready(race, seat)) {
      command.use = true;
      mind.wait = 0.8 + 2.2 * roll(dice);
    }
  }
  if (isReady(kart)) {
    mind.wait -= DT;
    if (mind.wait <= 0 && (kart.pilot === 'vesper' || nextOf(race, seat, 40) >= 0)) {
      command.use = true;
      mind.wait = 1 + 2 * roll(dice);
    }
  }
  return command;
}

/** Whether now is a moment for the gadget. */
function ready(race: Race, seat: number): boolean {
  const kart = race.karts[seat];
  const { gadget } = kart;
  let [ahead, behind] = [1e9, 1e9];
  for (const other of race.karts) {
    const gap = other.s - kart.s;
    if (gap > 0 && Math.abs(other.d - kart.d) < 2) ahead = Math.min(ahead, gap);
    if (gap < 0) behind = Math.min(behind, -gap);
  }
  if (gadget === 'pneu') return ahead < 45;
  if (gadget === 'gant') return ahead < 11;
  if (gadget === 'matelas' || gadget === 'mousse') return behind < 30;
  if (gadget === 'canette') return kart.boost === 0 && kart.slide === 0;
  return true;
}
