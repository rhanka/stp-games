/**
 * What moves on the screen after an event of the rules: leaps, falls, splashes, sparks and wobbles. Both views read the same list and
 * place it in their own space. Nothing here changes the round, and nothing waits for it.
 */
import { createRandom } from '../../core/random';
import { CLEAR_TIME, type GameEvent, type GameState, type Place, RISE, ROW, SHIFT_TIME } from './rules';

/** Metres per second squared, for all that falls. */
export const GRAVITY = 17;
/** Seconds. */
export const BURST_TIME = 0.32;
export const SPLASH_TIME = 0.6;
export const GLIDE_TIME = 0.1;
export const LABEL_TIME = 1.1;
export const JOY_TIME = 1.1;
export const RECOIL_TIME = 0.34;
export const BUMP_TIME = 0.3;
const ARRIVAL_TIME = 0.42;
const WOBBLE_TIME = 0.6;
const BETWEEN_POPS = 0.035;
const BETWEEN_FALLS = 0.03;
/** A series lasts this long at most between its first start and its last one. */
const SERIES = 0.4;
/** Longest life of a leap or a fall, splash included. */
const FLIGHT_LIFE = 3;
const LONG_AGO = -100;

/** A creature on its way to the water. Freed, it leaps; fallen, it goes down in its bubble. */
export interface Flyer {
  place: Place;
  freed: boolean;
  /** Start, in the time of `Effects.now`. */
  at: number;
  /** Sideways and up, in metres per second. */
  vx: number;
  vy: number;
  spin: number;
}
export interface Label { x: number; y: number; points: number; strong: boolean; at: number }
export interface Bump { x: number; y: number; at: number }

export interface Effects {
  now: number;
  flyers: Flyer[];
  labels: Label[];
  /** Rebounds on the sides. */
  bumps: Bump[];
  shotAt: number;
  joyAt: number;
  sadAt: number;
  changedAt: number;
  swappedAt: number;
  levelAt: number;
  clearedAt: number;
  /** Last bubble that took its place, and where it touched. */
  glide: { row: number; column: number; fromX: number; fromY: number; x: number; y: number; at: number };
  /** The reef slides from here to its place. */
  shift: { from: number; at: number };
}

export interface EffectsControl {
  readonly effects: Effects;
  tell(event: GameEvent): void;
  update(dt: number): void;
}

/** From 0 to 1, and it stays there. */
export const progress = (age: number, duration: number): number => Math.min(1, Math.max(0, age / duration));
export const easeOut = (t: number): number => 1 - (1 - t) ** 3;
/** Beyond the goal, then back to it. */
export const easeBack = (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** There and back: 0 at both ends. */
export const arch = (age: number, duration: number): number => Math.sin(Math.PI * progress(age, duration));

export function createEffects(): EffectsControl {
  /** Its own generator: `ctx.random` belongs to the rules. */
  const random = createRandom(7);
  const effects: Effects = {
    now: 0, flyers: [], labels: [], bumps: [],
    shotAt: LONG_AGO, joyAt: LONG_AGO, sadAt: LONG_AGO, changedAt: LONG_AGO, swappedAt: LONG_AGO, levelAt: 0, clearedAt: LONG_AGO,
    glide: { row: -1, column: -1, fromX: 0, fromY: 0, x: 0, y: 0, at: LONG_AGO },
    shift: { from: 0, at: LONG_AGO },
  };

  const launch = (places: readonly Place[], freed: boolean) => {
    const gap = Math.min(freed ? BETWEEN_POPS : BETWEEN_FALLS, SERIES / places.length);
    places.forEach((place, i) => {
      effects.flyers.push({
        place, freed, at: effects.now + (freed ? 0 : 0.08) + i * gap,
        vx: (random() - 0.5) * (freed ? 3.4 : 0.8), vy: freed ? 3.6 + random() * 1.6 : 0, spin: (random() - 0.5) * 7,
      });
    });
  };
  const label = (places: readonly Place[], points: number, strong: boolean) => {
    const x = places.reduce((sum, place) => sum + place.x, 0) / places.length;
    const y = places.reduce((sum, place) => sum + place.y, 0) / places.length;
    effects.labels.push({ x, y, points, strong, at: effects.now + (strong ? 0.15 : 0) });
  };

  return {
    effects,
    tell(event) {
      const { now } = effects;
      switch (event.type) {
        case 'level':
          effects.levelAt = now;
          effects.shift.at = LONG_AGO;
          effects.glide.at = LONG_AGO;
          return;
        case 'shot':
          effects.shotAt = now;
          return;
        case 'bounced':
          effects.bumps.push({ x: event.x, y: event.y, at: now });
          return;
        case 'landed':
          effects.glide = { row: event.row, column: event.column, fromX: event.from.x, fromY: event.from.y, x: event.x, y: event.y, at: now };
          return;
        case 'popped':
          launch(event.places, true);
          label(event.places, event.points, false);
          effects.joyAt = now;
          return;
        case 'fell':
          launch(event.places, false);
          label(event.places, event.points, true);
          return;
        case 'swapped':
          effects.swappedAt = now;
          return;
        case 'changed':
          effects.changedAt = now;
          return;
        case 'tide':
          effects.shift = { from: event.high ? 0 : RISE, at: now };
          return;
        case 'descended':
          effects.shift = { from: -ROW * event.rows, at: now };
          // The bubble that has just landed came down with the others.
          effects.glide.row += event.rows;
          effects.glide.y += ROW * event.rows;
          effects.glide.fromY += ROW * event.rows;
          return;
        case 'cleared':
          effects.clearedAt = now;
          effects.joyAt = now;
          return;
        case 'retry':
          effects.sadAt = now;
          return;
        case 'over':
          if (event.won) effects.joyAt = now;
          else effects.sadAt = now;
      }
    },
    update(dt) {
      const now = (effects.now += dt);
      const young = (list: { at: number }[], life: number) => {
        while (list.length > 0 && now - list[0].at > life) list.shift();
      };
      young(effects.flyers, FLIGHT_LIFE);
      young(effects.labels, LABEL_TIME);
      young(effects.bumps, BUMP_TIME);
    },
  };
}

/** Metres between where the reef is drawn and where the rules have it. */
export function slideOf({ now, shift }: Effects, state: GameState): number {
  const t = progress(now - shift.at, SHIFT_TIME);
  if (t >= 1) return 0;
  const goal = state.mode === 'sansfin' ? 0 : state.reef;
  return (shift.from - goal) * (1 - t * t * (3 - 2 * t));
}

/** Size of a bubble while a reef arrives, row after row. */
export const arrivalOf = ({ now, levelAt }: Effects, row: number): number => easeBack(progress(now - levelAt - row * 0.05, ARRIVAL_TIME));

/** Writes in `out` how far a bubble is from its place: it glides there, then pushes its neighbours for a moment. */
export function swayOf({ now, glide }: Effects, row: number, column: number, x: number, y: number, out: { x: number; y: number }): void {
  out.x = out.y = 0;
  const age = now - glide.at;
  if (age > WOBBLE_TIME) return;
  if (row === glide.row && column === glide.column) {
    const left = 1 - easeOut(progress(age, GLIDE_TIME));
    out.x = (glide.fromX - glide.x) * left;
    out.y = (glide.fromY - glide.y) * left;
    return;
  }
  const dx = x - glide.x;
  const dy = y - glide.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 3 || distance === 0) return;
  const push = (0.14 * Math.exp(-5 * age) * Math.sin(20 * age) * (1 - distance / 3)) / distance;
  out.x = dx * push;
  out.y = dy * push;
}

/** Seconds that a flyer needs to reach the water, `height` metres below its start. */
export const waterTime = ({ vy }: Flyer, height: number): number => (vy + Math.sqrt(vy * vy + 2 * GRAVITY * Math.max(0, height))) / GRAVITY;
/** Metres above its start, `age` seconds later. */
export const climbOf = ({ vy }: Flyer, age: number): number => vy * age - (GRAVITY / 2) * age * age;

/** Text over the scene when a reef ends, from 0 to 1, or -1 for none. */
export const bannerAge = ({ now, clearedAt, sadAt }: Effects): number => {
  const age = now - Math.max(clearedAt, sadAt);
  return age < CLEAR_TIME ? age : -1;
};
