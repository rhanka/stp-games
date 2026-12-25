/** What a moment of the game is made of: read by both views, written by the rules alone. */
import { createState, type Feel, FEEL, type State } from '../../platform';
import type { Tide } from './beam';
import { type Arms, createArms, type Pace } from './arms';
import { type Place, readPlace } from './place';
import { ROWS, SCREENS } from './screens';

export const KEEPER: Feel = { ...FEEL, w: 0.56, h: 1.4, run: 5.2, start: 48, stop: 60, air: 34, jump: 1.62, rise: 0.3, cut: 2.2, fall: 1.25, fastest: 14, late: 6, early: 8, hop: 1.9, climb: 3.7 };

/** The keeper as it is seen. */
export interface Keeper { x: number; /** Of its feet, down from the top of the table. */ y: number; vx: number; /** 1 to the right, -1 to the left. */ face: 1 | -1; stance: 'ground' | 'air' | 'ladder' | 'rope'; flame: boolean; /** Seconds since it went out. */ dark: number; /** Seconds without a blow, after one. */ safe: number; stun: number; /** Thrown by a blow, until its feet are down: the sea then takes nothing more. */ hurled: boolean; /** Metres walked or climbed: for the steps. */ way: number }
export interface World {
  readonly place: Place;
  readonly index: number;
  readonly night: number;
  readonly pace: Pace;
  readonly state: State;
  readonly keeper: Keeper;
  readonly arms: Arms;
  readonly lit: boolean[];
  /** Flasks that are still there. */
  readonly oil: boolean[];
  /** Seconds of the flame beside an arm that holds. */
  readonly warm: number[];
  /** Counted already, by thing. */
  readonly jumped: WeakSet<object>;
  /** Height of the crest in the openings, a row; and the seconds of the wave: below 0 before its sign, then the sign, then the wave. */
  crest: number;
  swell: number;
  /** The gust: -1, 0 or 1, and its seconds, the sign first. */
  wind: number;
  blowing: number;
  /** The sea that rises, in place of the waves; or none. */
  tide: Tide | null;
  clock: number;
  /** A blow costs nothing before the first flame. */
  taught: boolean;
  lives: number;
  score: number;
  /** All the lamps burn: seconds since then, or -1. */
  done: number;
  readonly news: News[];
}
export type News = 'jump' | 'land' | 'grab' | 'sign' | 'act' | 'lit' | 'flame' | 'out' | 'life' | 'oil' | 'loose' | 'over' | 'hop' | 'swell' | 'splash' | 'gust' | 'done' | 'step';
export const FLOAT_RADIUS = 0.42;
/** Where the sea is when it is quiet. */
export const SEA = ROWS + 0.35;

export function createWorld(index: number, pace: Pace, night = 0, lives = 3, score = 0, seed = 1): World {
  const place = readPlace(SCREENS[index]);
  const { start, lamps, oil, screen, level } = place;
  const taught = index > 0 || night > 0;
  return {
    place, index, night, pace, state: createState(level, KEEPER, seed),
    keeper: { x: start.column + 0.5, y: start.row + 1, vx: 0, face: 1, stance: 'ground', flame: taught, dark: 0, safe: 0, stun: 0, hurled: false, way: 0 },
    arms: createArms(screen, pace, 1 + night * 0.15, taught),
    lit: lamps.map(() => false), oil: oil.map(() => true), warm: screen.arms.map(() => 0), jumped: new WeakSet(),
    crest: SEA, swell: -4, wind: 0, blowing: -8, tide: null, clock: 0, taught, lives, score, done: -1, news: [],
  };
}
