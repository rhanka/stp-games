import type { Body } from './body';
import type { stepHero } from './hero';
import type { Level } from './level';

/** What a player asks for, during one step. */
export interface Input {
  /** From -1 to 1: a finger can walk. */
  readonly x: number;
  readonly up?: boolean; readonly down?: boolean;
  /** True as long as it is pressed: the length of the press makes the height. */
  readonly jump?: boolean;
  /** A push from the game itself, a gust or a wave, over those of the level: tiles in a second to the right, and tiles in a second, each second, upwards. */
  readonly push?: number; readonly lift?: number;
}
export const NOTHING: Input = { x: 0 };

/** How the hero moves: tiles, seconds, and steps of 1/60 s. */
export interface Feel {
  readonly w: number; readonly h: number;
  readonly run: number; readonly start: number; readonly stop: number; readonly air: number;
  /** Height of the longest press, and the seconds that it takes to get there. */
  readonly jump: number; readonly rise: number;
  /** Times the gravity: when the press ends early, and on the way down. */
  readonly cut: number; readonly fall: number; readonly fastest: number;
  /** Steps after the edge when a jump is still accepted, and steps before the ground when it is remembered. */
  readonly late: number; readonly early: number;
  /** Tiles by which a corner over the head is passed. */
  readonly corner: number;
  /** Height given by a spring, and by what is landed on. */
  readonly spring: number; readonly hop: number;
  readonly climb: number;
  /** It holds the edge of a wall that it falls along. */
  readonly hangs: boolean;
  /** Steps on the ground after a fall, before the last lamp. */
  readonly down: number;
  /** Another body than the usual one, brought by the game: a game that has none does not carry its code. */
  readonly body?: typeof stepHero;
}
export const FEEL: Feel = { w: 0.7, h: 1.2, run: 8, start: 70, stop: 80, air: 40, jump: 3.3, rise: 0.38, cut: 3.6, fall: 1.35, fastest: 19, late: 6, early: 7, corner: 0.3, spring: 5.6, hop: 2.4, climb: 4.5, hangs: false, down: 40 };

/** `pull`: climbs over the edge that it held. */
export type Mode = 'free' | 'ladder' | 'rope' | 'hang' | 'pull';
export interface Hero extends Body {
  mode: Mode;
  face: 1 | -1;
  /** Set by the game: times the speed of the run, and times the height of a jump. */
  speed: number; spring: number;
  /** Steps left to jump after an edge, to use a jump asked early, and to go through a ledge. */
  late: number; wish: number; through: number;
  /** The jump was pressed in the step before; it rises by a jump that is still pressed. */
  held: boolean; jumping: boolean;
  /** Rope: its number, and the tiles along it. Edge: the steps left to climb over it. */
  rope: number; along: number;
  /** Steps before it can hold something again. */
  rest: number;
  /** Speed upwards of what carried it in the step before. */
  lifted: number;
}

export interface Thing extends Body {
  readonly kind: string; side: 1 | -1;
  /** Steps since it came. */
  age: number;
  /** It goes down a ladder; the last one where it has chosen. */
  climbs: boolean; tried: number;
}

/** What has just happened, for the sounds, the drawing and the game. `name` of a mark or of a kind, `index` of a mark. */
export type EventType = 'jump' | 'land' | 'spring' | 'bump' | 'hold' | 'mark' | 'hop' | 'thrown' | 'gone' | 'down' | 'back' | 'won';
export interface PlatformEvent { readonly type: EventType; readonly x: number; readonly y: number; readonly name?: string; readonly index?: number; readonly speed?: number }

/** Why the hero is down. */
export type Fall = 'hole' | 'danger' | 'thing' | 'water' | 'crushed';

export interface State {
  steps: number;
  hero: Hero;
  things: Thing[];
  dice: number;
  /** By mark: touched once, which is enough for a piece and a lamp; touched now, for the others. */
  taken: boolean[];
  /** The last lamp, or -1 for the start. */
  lamp: number;
  water: number;
  /** Gates closed by the game. */
  shut: boolean[];
  /** Steps before it comes back, or 0. */
  down: number;
  falls: number;
  won: boolean;
  events: PlatformEvent[];
  /** Numbers of the game that belong to the run: copied with the rest. */
  own: number[];
}

/** A copy that shares nothing. */
export const copyState = (state: State): State => ({ ...state, hero: { ...state.hero }, things: state.things.map((thing) => ({ ...thing })), taken: [...state.taken], shut: [...state.shut], events: [], own: [...state.own] });

export const bodyAt = (x: number, y: number, w: number, h: number): Body => ({ x, y, w, h, vx: 0, vy: 0, ground: false, rider: -1 });

/** Sets the hero somewhere, free and at rest. */
export function placeHero(state: State, x: number, y: number): void {
  Object.assign(state.hero, { x, y, vx: 0, vy: 0, ground: false, rider: -1, mode: 'free', late: 0, wish: 0, through: 0, jumping: false, rope: -1, along: 0, rest: 0, lifted: 0 });
}

export const thingsOf = (level: Level): Thing[] => (level.things ?? []).map(({ kind, x, y, side = 1 }) => thingAt(level, kind, x, y, side));
export function thingAt(level: Level, kind: string, x: number, y: number, side: 1 | -1): Thing {
  const { w, h } = level.kinds![kind];
  return { ...bodyAt(x, y, w, h), kind, side, age: 0, climbs: false, tried: -1 };
}

export function createState(level: Level, feel: Feel = FEEL, seed = 1): State {
  const { start, marks, gates = [], water } = level;
  const hero: Hero = { ...bodyAt(start.x, start.y, feel.w, feel.h), mode: 'free', face: 1, speed: 1, spring: 1, late: 0, wish: 0, through: 0, held: false, jumping: false, rope: -1, along: 0, rest: 0, lifted: 0 };
  return { steps: 0, hero, things: thingsOf(level), dice: (Math.abs(Math.floor(seed)) % 2147483645) + 1, taken: marks.map(() => false), lamp: -1, water: water?.from ?? -Infinity, shut: gates.map(() => false), down: 0, falls: 0, won: false, events: [], own: [] };
}
