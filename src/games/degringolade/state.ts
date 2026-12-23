/** What a race is made of. Only numbers, strings and lists of them: a server can keep it, send it, and compare it with another one. */
import { type Dice, length } from './maths';
import type { GadgetId, Stall } from './street';

export type CarId = 'cageot' | 'cocotte' | 'fauteuil' | 'baignoire';
export type DriverId = 'flaque' | 'norbert' | 'brindille' | 'boulon';
export type Level = 'tranquille' | 'normal' | 'fou';
/** `descent`: the bare street, without anything on it. `removal`: everybody carries a pile. */
export type Mode = 'descent' | 'race' | 'removal';
export type HandId = 'careful' | 'child' | 'average' | 'hauler' | 'expert';
export type ThingId = GadgetId | 'melon' | 'piano' | 'meuble' | 'caisse';
export type BoostId = 'small' | 'gold' | 'late' | 'draft' | 'spin';

/** kg, top speed in m/s, push in m/s², side hold on the wheels and in a slide in m/s², speed of the charge of a slide. */
export const CARS: Readonly<Record<CarId, { mass: number; top: number; push: number; grip: number; slide: number; charge: number }>> = {
  cageot: { mass: 120, top: 21.9, push: 21, grip: 17.5, slide: 42, charge: 1.05 },
  cocotte: { mass: 180, top: 22.5, push: 17, grip: 16.6, slide: 39, charge: 1.2 },
  fauteuil: { mass: 200, top: 22.4, push: 16, grip: 17.4, slide: 42, charge: 1.0 },
  baignoire: { mass: 330, top: 23.4, push: 12, grip: 16.4, slide: 38, charge: 1.0 },
};

/** Speed of everybody, and the share of a bend that the wheels take by themselves. */
export const LEVELS: Readonly<Record<Level, { pace: number; hold: number }>> = {
  tranquille: { pace: 0.84, hold: 0.65 },
  normal: { pace: 1, hold: 0.45 },
  fou: { pace: 1.14, hold: 0.3 },
};

/** The thumb shows a direction across the street, not an angle of the wheel: 30 degrees at full steering, and how fast the nose goes there. */
export const AIM = { most: 0.52, speed: 3.6 };
/**
 * Pull of the thumb, as a share of `px`: full steering, then a gap, then the notch of the slide, kept for `hold` seconds. A slide ends
 * when the pull comes back under `leave`.
 */
export const THUMB = { px: 64, full: 42 / 64, notch: 56 / 64, leave: 20 / 64, hold: 0.05 };
/** Radians that the nose bites into the bend when a slide begins. */
export const BITE_IN = 0.2;
/** Seconds of a slide: a small boost, then the golden moment, then a tired one. */
export const CHARGE = { small: 0.35, gold: 0.78, late: 1.04 };
/** Seconds of a boost, and the m/s that it gives at once. */
export const BOOSTS: Readonly<Record<BoostId, { time: number; kick: number }>> = {
  small: { time: 0.35, kick: 0.8 },
  gold: { time: 1.9, kick: 5.5 },
  late: { time: 0.4, kick: 1 },
  draft: { time: 0.5, kick: 0.8 },
  spin: { time: 0.9, kick: 2.4 },
};
/** Golden slides in a row that still add speed. */
export const MOST_FLAME = 3;
/** Things on the rack of a car. */
export const RACK = 2;
/** Things on the street, crates included: the oldest melon leaves first. */
export const MOST_BODIES = 28;
/** Removal: things at the start, the most on a roof, how long the boat waits once the first car is in, then how the pile leans. */
export const PILE = { start: 6, most: 9, boat: 12, lean: 0.0088, calm: 0.7, pace: 0.9 };

/** A round thing in the plane of the road. */
export interface Mover { s: number; d: number; vs: number; vd: number }

export interface Car extends Mover {
  readonly car: CarId;
  readonly driver: DriverId;
  y: number;
  vy: number;
  /** Radians between the nose and the street, positive to the right, and how fast the nose turns. */
  nose: number;
  turning: number;
  air: boolean;
  /** A pirouette: its side or 0, its share done, and the turns already made in this jump. */
  spin: number;
  spun: number;
  turns: number;
  /** Side of the slide or 0, the time that the thumb has been past the notch, and the charge in seconds. */
  slide: number;
  hold: number;
  charge: number;
  /** Seconds left. */
  boost: number;
  stun: number;
  safe: number;
  slip: number;
  bump: number;
  wall: number;
  umbrella: number;
  mitt: number;
  mittDone: boolean;
  /** Golden slides in a row. */
  flame: number;
  /** Seconds behind somebody. */
  draft: number;
  load: ThingId[];
  /** The pile of the removal: its angle and how fast it turns. */
  lean: number;
  leaning: number;
  finish: number | null;
  lost: number;
  hits: number;
}

/** A thing that goes down by itself. */
export interface Body extends Mover {
  readonly id: number;
  readonly kind: ThingId;
  y: number;
  vy: number;
  age: number;
  /** The car that sent it, or -1. */
  by: number;
  /** Its place in a chain of hits. */
  chain: number;
  /** Of a mattress: the last car that it threw up, and when. */
  last: number;
  lastAt: number;
}

export interface Foam { s: number; d: number; long: number; half: number; age: number; by: number }

/** What a computer saw a moment ago. */
export type Glimpse = Pick<Car, 's' | 'd' | 'vs' | 'vd' | 'nose' | 'slide' | 'air'>;

/** The thumb of a computer: it sees late, moves at a limited speed, and misses by some pixels. */
export interface Thumb {
  /** The hand of this seat, and the one that it has now: the computer changes its thumb, never its car. */
  readonly base: HandId;
  hand: HandId;
  dice: Dice;
  px: number;
  past: Glimpse[];
  error: number;
  errorTime: number;
  sliding: number;
  slideFor: number;
  /** Whether it slides in this bend, 1 or 0. Null: not decided yet. */
  choice: number | null;
  /** Seconds before it uses a thing. */
  wait: number;
  lane: number;
  laneAt: number;
  spin: number | null;
  /** Seconds during which it stays up. */
  up: number;
  /** How early or late it lets go of this slide. */
  off: number;
}

export type EventType =
  | 'slide' | 'release' | 'ramp' | 'spin' | 'sat' | 'landed' | 'land' | 'wall' | 'draft' | 'bump' | 'finish'
  | 'pick' | 'use' | 'drop' | 'saved' | 'hit' | 'foam' | 'parry' | 'own' | 'smash' | 'clash' | 'spring' | 'melon' | 'piano';

export interface RaceEvent {
  readonly type: EventType;
  /** -1 when no car is in it. */
  readonly car: number;
  /** The thing, the cause, or the kind of boost. */
  readonly what?: string;
  /** m/s of a hit, a wall or a fall, seconds of a charge, number of turns. */
  readonly amount?: number;
  readonly chain?: number;
}

export interface Race {
  readonly level: Level;
  readonly mode: Mode;
  time: number;
  readonly cars: Car[];
  /** One for each seat: they drive the seats that get no command. */
  readonly thumbs: Thumb[];
  bodies: Body[];
  foams: Foam[];
  readonly stalls: { readonly s: number; readonly lanes: readonly number[]; readonly shows: Stall['shows']; taken: number[] }[];
  nextId: number;
  /** Place of the first car that wakes the piano. -1: it is awake, or there is none. */
  pianoAt: number;
  /** What happened in the last step. */
  events: RaceEvent[];
}

export const note = (race: Race, type: EventType, car: number, more?: Pick<RaceEvent, 'what' | 'amount' | 'chain'>): void =>
  void race.events.push({ type, car, ...more });

export function boost(car: Car, id: BoostId): void {
  const { time, kick } = BOOSTS[id];
  car.boost = Math.max(car.boost, time);
  const speed = length(car.vs, car.vd) || 1;
  car.vs += (car.vs / speed) * kick;
  car.vd += (car.vd / speed) * kick;
}
