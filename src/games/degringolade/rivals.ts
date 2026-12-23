/**
 * The thumbs of the computer. They see the car as it was a moment ago, move at a limited speed, miss by some pixels, and return the
 * same command as a person. The computer never has a faster car: it changes its thumb.
 */
import { clamp, createDice, DT, roll, sign } from './maths';
import type { Command } from './rules';
import { AIM, type Car, CARS, CHARGE, type HandId, LEVELS, PILE, type Race, RACK, THUMB, type Thumb } from './state';
import { HALF, STREET } from './street';

interface Hand {
  /** Seconds between the street and the eyes, and the share of them that it guesses. */
  delay: number;
  ahead: number;
  /** Pixels. */
  error: number;
  /** Pixels per second. */
  speed: number;
  /** Share of the hard bends taken in a slide, and how early or late it lets go, in radians. */
  slides: number;
  late: number;
  /** Share of the best line, then of the needed correction. */
  line: number;
  gain: number;
  /** Share of the jumps with a pirouette. */
  spins: number;
  /** Seconds before it uses a thing. */
  wait: number;
  /** Only three positions of the thumb. */
  coarse?: boolean;
  /** Slides again and again in a long bend. */
  pumps?: boolean;
}

export const HANDS: Readonly<Record<HandId, Hand>> = {
  careful: { delay: 0.3, ahead: 0.6, error: 5, speed: 420, slides: 0, late: 0, line: 0, gain: 0.75, spins: 0, wait: 3 },
  child: { delay: 0.4, ahead: 0.25, error: 12, speed: 380, slides: 0.35, late: 0.35, line: 0, gain: 0.5, spins: 0.3, wait: 3.5, coarse: true },
  average: { delay: 0.28, ahead: 0.6, error: 6, speed: 520, slides: 0.8, late: 0.24, line: 0.45, gain: 0.8, spins: 0.4, wait: 2.2 },
  hauler: { delay: 0.2, ahead: 0.85, error: 2.5, speed: 800, slides: 0, late: 0.05, line: 0.8, gain: 1, spins: 0, wait: 1.2 },
  expert: { delay: 0.2, ahead: 0.85, error: 2.5, speed: 800, slides: 1, late: 0.05, line: 1, gain: 1, spins: 1, wait: 1.2, pumps: true },
};
/** From the most careful to the sharpest. */
const LADDER: readonly HandId[] = ['careful', 'average', 'expert'];
/** Metres before or behind a person from which a computer changes its hand. */
const TOO_FAR = 30;

export const createThumb = (hand: HandId, seed: number): Thumb => ({
  base: hand, hand, dice: createDice(seed), px: 0, past: [], error: 0, errorTime: 0, sliding: 0, slideFor: 0, choice: null, wait: 1.5,
  lane: 0, laneAt: -1, spin: null, up: 0, off: 0,
});

/** More careful when it leads the nearest person by too much, sharper when it trails. `people` are the cars that somebody drives. */
export function keepCompany(car: Car, thumb: Thumb, people: readonly Car[]): void {
  const rung = LADDER.indexOf(thumb.base);
  if (people.length === 0 || rung < 0) return;
  let gap = Infinity;
  for (const other of people) if (Math.abs(car.s - other.s) < Math.abs(gap)) gap = car.s - other.s;
  thumb.hand = gap > TOO_FAR ? LADDER[Math.max(0, rung - 1)] : gap < -TOO_FAR ? LADDER[Math.min(2, rung + 1)] : thumb.base;
}

/** Radians left in the bend that turns to `side`, up to 80 metres ahead. */
function bendLeft(s: number, side: number): number {
  let angle = 0;
  for (let ahead = 0; ahead < 80; ahead += 0.5) {
    const bend = STREET.at(s + ahead).bend * side;
    if (bend > 0.004) angle += bend * 0.5;
    else if (angle > 0 || ahead > 12) break;
  }
  return angle;
}

export function think(race: Race, seat: number, thumb: Thumb): NonNullable<Command> {
  const hand = HANDS[thumb.hand];
  const car = race.cars[seat];
  const { slide: hold } = CARS[car.car];
  const { dice } = thumb;
  thumb.past.push({ s: car.s, d: car.d, vs: car.vs, vd: car.vd, nose: car.nose, slide: car.slide, air: car.air });
  if (thumb.past.length > Math.round(hand.delay / DT)) thumb.past.shift();
  const seen = thumb.past[0];
  const speed = Math.max(5, seen.vs);
  const guess = hand.delay * hand.ahead;
  const s = seen.s + seen.vs * guess;
  const d = seen.d + seen.vd * guess;
  thumb.errorTime -= DT;
  thumb.wait -= DT;
  if (thumb.errorTime <= 0) {
    thumb.error = (roll(dice) + roll(dice) + roll(dice) - 1.5) * 1.63 * hand.error;
    thumb.errorTime = 0.3;
  }
  const look = (ahead: number) => STREET.at(s + ahead).bend;
  const goal = chooseLine(race, seat, thumb, s, d, seen.vs);

  // The pull that goes there.
  const near = (look(speed * 0.1) + look(speed * 0.22) + look(speed * 0.34)) / 3;
  const need = near * seen.vs * 1.02 + hand.gain * (-2.4 * (seen.vd / speed) + 0.3 * (goal - d));
  const aim = clamp(((1 - LEVELS[race.level].hold) * near * seen.vs) / AIM.speed + hand.gain * 0.075 * (goal - d), -AIM.most, AIM.most);
  let px = 0;
  let down = true;
  if (seen.air && car.stun === 0) { // in the air, a push past the notch is a pirouette
    if (thumb.spin === null) {
      const left = (car.vy + Math.sqrt(Math.max(0, car.vy * car.vy + 40 * car.y))) / 20;
      thumb.spin = left > (hand.pumps ? 0.62 : 0.56) && roll(dice) < hand.spins ? (roll(dice) < 0.5 ? -1 : 1) : 0;
    }
    if (thumb.spin !== 0 && car.spin === 0 && car.turns === 0) px = thumb.spin * 62;
    else down = false;
  } else if (thumb.sliding !== 0) {
    if (!seen.air) thumb.spin = null;
    const side = thumb.sliding;
    const depth = clamp(((side * need) / Math.min(2.4, hold / speed) - 0.3) / 0.7, 0, 1);
    const rest = bendLeft(s, side);
    px = side * (22 + depth * 42);
    thumb.slideFor += DT;
    if (thumb.slideFor < 0.12) px = side * 62;
    else if (seen.slide !== 0) {
      const out = side * seen.nose >= rest - 0.1 + thumb.off;
      const gold = hand.pumps === true && car.charge > CHARGE.gold + 0.07 + thumb.off;
      const soon = hand.pumps === true && car.charge > CHARGE.gold - 0.3 && car.charge < CHARGE.gold + 0.05;
      const hay = hand.pumps === true && Math.abs(d + seen.vd * 0.25) > 5.6 && sign(d) === side;
      if (((out || rest < 0.04) && !soon) || gold || hay) {
        thumb.sliding = 0;
        thumb.up = 0.07;
        thumb.choice = gold && rest > 0.5 ? null : 0;
      }
    } else if (thumb.slideFor > 0.5) thumb.sliding = 0;
  } else {
    thumb.spin = null;
    const bend = look(speed * ((hand.pumps ? 0.32 : 0.18) + thumb.off * 0.3));
    const hard = Math.abs(bend) * speed * speed > CARS[car.car].grip * 0.86;
    if (hard && bendLeft(s, sign(bend)) > (hand.pumps ? 0.6 : 0.45) && car.stun === 0 && speed > 11 && !seen.air) {
      if (thumb.choice === null) {
        thumb.choice = roll(dice) < hand.slides ? 1 : 0;
        thumb.off = (roll(dice) * 2 - 1) * hand.late + 0; // without a negative zero, which a print loses
      }
      if (thumb.choice === 1 && thumb.up <= 0) {
        thumb.sliding = sign(bend);
        thumb.slideFor = 0;
      }
    } else if (Math.abs(look(speed * 0.3)) < 1 / 50) thumb.choice = null;
    const full = THUMB.full * THUMB.px;
    px = sign(aim) * Math.pow(Math.abs(aim) / AIM.most, 2 / 3) * full;
    if (hand.coarse) px = sign(px) * (Math.abs(px) < 8 ? 0 : Math.abs(px) < 28 ? 20 : full);
    px += thumb.error * (0.35 + (0.65 * Math.abs(px)) / full);
    if (Math.abs(px) < 4 && Math.abs(goal - d) < 0.8) {
      down = false;
      px = 0;
    }
  }
  if (thumb.up > 0) {
    thumb.up -= DT;
    down = false;
    px = 0;
  }
  const use = wantsToUse(race, seat, thumb);
  const step = hand.speed * DT;
  thumb.px += clamp(px - thumb.px, -step, step);
  if (!down && thumb.up <= 0 && Math.abs(thumb.px) > 6) down = true;
  if (!down) thumb.px = 0;
  return { pull: clamp((thumb.px / THUMB.px) * 100, -100, 100), use };
}

/** Where to be across the street: outside, inside, outside; then the stalls and the dangers. */
function chooseLine(race: Race, seat: number, thumb: Thumb, s: number, d: number, speedAlong: number): number {
  const hand = HANDS[thumb.hand];
  const car = race.cars[seat];
  const speed = Math.max(5, speedAlong);
  const [soon, here] = [STREET.at(s + speed * 1.1).bend, STREET.at(s + speed * 0.3).bend];
  let goal = 0;
  if (Math.abs(here) > 1 / 60) goal = sign(here) * 4.2 * hand.line;
  else if (Math.abs(soon) > 1 / 60) goal = -sign(soon) * 3.2 * hand.line;
  const aside = (thing: { d: number }, by: number) => thing.d + (thing.d > 0 ? -by : by);

  const stall = race.stalls.find((other) => other.s - s > 0 && other.s - s < 32);
  if (stall && car.load.length < RACK && Math.abs(here) < 1 / 25) {
    if (thumb.laneAt !== stall.s) {
      thumb.laneAt = stall.s;
      const lanes = [...stall.lanes].sort((a, b) => Math.abs(a - d) - Math.abs(b - d));
      thumb.lane = lanes[roll(thumb.dice) < 0.7 ? 0 : 1];
    }
    goal = thumb.lane;
  }
  for (const body of race.bodies) {
    const gap = body.s - s;
    if ((body.by === seat && body.age < 1) || body.age < hand.delay || Math.abs(body.d - goal) > 2.3) continue;
    if (gap < 0 || gap > Math.max(6, (speedAlong - body.vs) * 1.3)) continue;
    if (body.kind !== 'caisse' || thumb.hand !== 'average') goal = aside(body, 2.9);
  }
  if (race.mode === 'removal' && car.load.length < PILE.most - 1) {
    let best = 22;
    for (const body of race.bodies) {
      const gap = body.s - s;
      if (body.kind !== 'meuble' || body.age <= hand.delay || gap <= 3 || gap >= best || Math.abs(body.d - d) >= 0.4 * gap) continue;
      best = gap;
      goal = body.d;
    }
  }
  for (const foam of race.foams) {
    const gap = foam.s - s;
    if (gap > 0 && gap < speed * 1.1 && Math.abs(foam.d - goal) < foam.half + 1 && foam.age > hand.delay) goal = aside(foam, foam.half + 1.5);
  }
  for (const other of race.cars) {
    const gap = other.s - s;
    if (other !== car && gap > 1.5 && gap < 7 && Math.abs(other.d - goal) < 1.8 && speedAlong - other.vs > 0.8) goal = aside(other, 2.4);
  }
  return clamp(goal, -HALF + 0.9, HALF - 0.9);
}

/** Something on the rack, and somebody to give it to. */
function wantsToUse(race: Race, seat: number, thumb: Thumb): boolean {
  const car = race.cars[seat];
  if (car.load.length === 0 || thumb.wait > 0 || car.air || car.stun > 0 || thumb.sliding !== 0 || race.mode === 'removal') return false;
  const some = (test: (gap: number, aside: number) => boolean) => race.cars.some((other, i) =>
    i !== seat && other.finish === null && test(other.s - car.s, Math.abs(other.d - car.d)));
  let good = false;
  switch (car.load[car.load.length - 1]) {
    case 'meule': good = some((gap, aside) => gap > 4 && gap < 28 && aside < 2.4); break;
    case 'gant': good = some((gap, aside) => gap > 1.5 && gap < 9.5 && aside < 1.7); break;
    case 'matelas': case 'mousse': good = some((gap) => gap < -4 && gap > -26); break;
    case 'parapluie': good = race.bodies.some((body) => body.kind !== 'caisse' && Math.abs(body.s - car.s) < 14); break;
  }
  if (good) thumb.wait = HANDS[thumb.hand].wait * (0.6 + roll(thumb.dice) * 0.8);
  return good;
}
