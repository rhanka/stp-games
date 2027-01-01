/** What a race is made of. Only numbers, strings and lists of them: a server can keep it, send it, and compare it with another one. */
import type { CircuitId } from './track';
import { type Dice } from './maths';

export type KartId = 'lame' | 'frelon' | 'bulldog' | 'comete';
export const PILOTS = ['nox', 'vesper', 'bison', 'moka', 'suie', 'remi', 'croc'] as const;
export type PilotId = (typeof PILOTS)[number];
export type Level = 'nuit' | 'normal' | 'fou';
export type GadgetId = 'pneu' | 'matelas' | 'mousse' | 'parapluie' | 'gant' | 'canette' | 'piano';
export type BodyId = 'pneu' | 'matelas' | 'danger';
export type BoostId = 'one' | 'two' | 'three' | 'start' | 'pad' | 'trick' | 'draft' | 'can';

/** What a thumb asks for: -100 to 100 to the right, whether it slides, uses its gadget, and whether anything is held at all. */
export interface Command { pull: number; slide: boolean; use: boolean; held: boolean }

/** kg, and small shares around 1: top speed, push, curve of the wheels and of a slide, charge of a slide, and behaviour off the road. No kart is the best one. */
export const KARTS: Readonly<Record<KartId, { mass: number; top: number; push: number; turn: number; charge: number; rough: number }>> = {
  lame: { mass: 170, top: 1.0175, push: 0.95, turn: 1.05, charge: 1.35, rough: 0.96 },
  frelon: { mass: 100, top: 1.0125, push: 1.3, turn: 1.11, charge: 1.06, rough: 0.94 },
  bulldog: { mass: 360, top: 1.0375, push: 0.85, turn: 0.92, charge: 0.95, rough: 1.32 },
  comete: { mass: 210, top: 1.05, push: 0.9, turn: 0.75, charge: 0.7, rough: 0.88 },
};

/** Top speed in m/s, the share of a bend that the wheels take by themselves, how well the others drive, from 0 to 1, their pace, whether they form a tight pack around the player, and the seconds that a fall in the water costs. Each pace is 0.2.189's multiplied by 0.9745: the four tops rose with the machines, and this gives the rivals back the share of the road they had against a player's thumb. */
export const LEVELS: Readonly<Record<Level, { top: number; hold: number; skill: number; pace: number; tight: boolean; wet: number }>> = {
  nuit: { top: 34, hold: 0.62, skill: 0.25, pace: 0.9286985, tight: false, wet: 1.2 },
  normal: { top: 39, hold: 0.32, skill: 0.55, pace: 0.8975145, tight: false, wet: 2 },
  fou: { top: 48, hold: 0.18, skill: 0.85, pace: 0.953061, tight: true, wet: 2.6 },
};

/** Curves in 1 / metres. A thumb asks for a curve, not for a force: a bend is taken in the same way at any speed. */
export const TURN = { wheels: 1 / 30, slideFrom: 1 / 75, slideTo: 1 / 17, most: 2.7 };
/** Seconds of charge at which a slide gives one, two and three stages. A tight slide charges faster. */
export const CHARGE = [0.55, 1.35, 2.35] as const;
/** Seconds, share of the top speed, and how much of the way to it is made at once. */
export const BOOSTS: Readonly<Record<BoostId, { time: number; top: number; kick: number }>> = {
  one: { time: 0.7, top: 1.24, kick: 0.45 },
  two: { time: 1.25, top: 1.3, kick: 0.6 },
  three: { time: 1.95, top: 1.36, kick: 0.75 },
  start: { time: 1.3, top: 1.32, kick: 0.5 },
  pad: { time: 0.95, top: 1.32, kick: 0.7 },
  trick: { time: 0.8, top: 1.27, kick: 0.6 },
  draft: { time: 0.9, top: 1.2, kick: 0.3 },
  can: { time: 1.5, top: 1.38, kick: 0.8 },
};
export const LAPS = 3;
/** Seconds before the start, and how long before it a thumb must come down for the boost. */
export const COUNT = 5;
export const REV = { from: 0.12, to: 0.75 };
/** Not going on: below this speed along the road, said after so long, put back after so long, then helped to go straight for so long. In m/s and seconds. */
export const LOST = { speed: 7, said: 0.8, back: 2.6, help: 1.6 };
export const MOST_NUTS = 10;
export const NUT = 0.007;

export interface Mover { s: number; d: number; vs: number; vd: number }

export interface Kart extends Mover {
  readonly kart: KartId;
  readonly pilot: PilotId;
  /** Metres over the road, and speed upwards in the world. */
  y: number;
  vy: number;
  air: boolean;
  /** Smoothed curve asked by the thumb. */
  curve: number;
  /** Side of the slide or 0, its charge in seconds, its depth from 0 to 1. */
  slide: number;
  charge: number;
  deep: number;
  /** The slide must be let go before another one. */
  spent: boolean;
  /** Seconds left, and the strength of the boost. */
  boost: number;
  power: number;
  boosted: BoostId;
  /** A figure in the air: its side or 0, and its share done. */
  trick: number;
  turned: number;
  /** Seconds left: hit, cannot be hit, on foam, under the umbrella, arm out, on the piano, wall just touched. */
  stun: number;
  safe: number;
  slip: number;
  shield: number;
  arm: number;
  ride: number;
  wall: number;
  /** Seconds without going on: turned around, or against a wall. Then the seconds left of the help after it was put back. */
  lost: number;
  helped: number;
  /** Seconds left in the water. */
  wet: number;
  /** Seconds behind somebody. */
  draft: number;
  nuts: number;
  /** Of the power of the pilot: from 0 to 1, then the seconds that it still lasts. */
  energy: number;
  special: number;
  gadget: GadgetId | null;
  count: number;
  /** Seconds before the box says what it holds. */
  opening: number;
  /** Since when the thumb is down, before the start. */
  held: number;
  /** 0 for the first one. */
  rank: number;
  /** Highest completed lap, after contact with the other karts. */
  lapsDone: number;
  finish: number | null;
  /** Counted for the measures and the end: seconds in a boost, hits taken, places won. */
  fast: number;
  hits: number;
  passed: number;
}

export interface Body extends Mover {
  readonly id: number;
  readonly kind: BodyId;
  y: number;
  vy: number;
  age: number;
  /** The kart that sent it, or -1. */
  by: number;
}
export interface Foam { s: number; d: number; age: number; by: number }

/** What a computer keeps in mind. */
export interface Mind {
  readonly dice: Dice;
  readonly skill: number;
  /** Place across the road that it likes, and when it changes its mind. */
  lane: number;
  until: number;
  pull: number;
  slide: boolean;
  /** Charge at which it lets go, and seconds before it uses its gadget. */
  goal: number;
  wait: number;
  rev: number;
}

export type EventType =
  | 'go' | 'slide' | 'stage' | 'boost' | 'jump' | 'trick' | 'land' | 'wall' | 'bump' | 'lap' | 'finish' | 'pass'
  | 'box' | 'gadget' | 'use' | 'nut' | 'hit' | 'parry' | 'spring' | 'foam' | 'danger' | 'power' | 'struck' | 'back' | 'splash';
export interface RaceEvent {
  readonly type: EventType;
  /** -1 when no kart is in it. */
  readonly kart: number;
  readonly what?: string;
  /** Stage of a slide, m/s of a wall or of a fall, number of a lap. */
  readonly amount?: number;
}

export interface Race {
  readonly circuit: CircuitId;
  readonly level: Level;
  readonly laps: number;
  /** Seconds since the start: negative before it. */
  time: number;
  readonly dice: Dice;
  readonly karts: Kart[];
  /** Sprint alone: a bit per row and up to six socks per seat. */
  readonly socks?: { rows: number; unique: number; pairedAt: number }[];
  /** One for each seat: they drive the seats that get no command. */
  readonly minds: Mind[];
  bodies: Body[];
  foams: Foam[];
  /** For each box of each row, then for each nut: the time when it is back. */
  readonly boxes: number[];
  readonly nuts: number[];
  nextId: number;
  /** Laps for which the danger has already come. */
  dangers: number;
  /** What happened in the last step. */
  events: RaceEvent[];
}

export const note = (race: Race, type: EventType, kart: number, what?: string, amount?: number): void => void race.events.push({ type, kart, what, amount });

/** The stage that a slide has reached: 0 to 3. */
export const stageOf = (charge: number): 0 | 1 | 2 | 3 => (charge < CHARGE[0] ? 0 : charge < CHARGE[1] ? 1 : charge < CHARGE[2] ? 2 : 3);

export function giveBoost(race: Race, seat: number, id: BoostId): void {
  const kart = race.karts[seat];
  const { time, top } = BOOSTS[id];
  // A new boost never takes away a stronger one that is still on.
  if (kart.boost <= 0 || top >= kart.power) kart.power = top;
  kart.boost = Math.max(kart.boost, time);
  kart.boosted = id;
  const speed = Math.sqrt(kart.vs * kart.vs + kart.vd * kart.vd) || 1;
  const goal = LEVELS[race.level].top * top;
  const more = speed < goal ? 1 + ((goal - speed) * BOOSTS[id].kick) / speed : 1;
  kart.vs *= more;
  kart.vd *= more;
  note(race, 'boost', seat, id);
}
