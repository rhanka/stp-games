/**
 * What both views need besides the rules: where the hero stands on its way, how long it has waited, and the small effects.
 * It moves in `update` only, so drawing twice gives the same picture.
 */
import { chapterAt, isAbout } from './chapters';
import { createEffects, type Effects, SHOCK } from './effects';
import { heightOf, type Moment } from './motion';
import type { HeroId } from './heroes';
import type { TrailId } from './path';
import { BUMP_TIME, COLUMNS, depthOf, type Direction, END_TIME, GIANT, headingOf, logAt, type Row, rowAt, SLIDE_TIME, SPRING_TIME, type World } from './rules';

/** Height of the ground in metres: whole cubes. */
export const HEIGHTS: Readonly<Record<Row['kind'], number>> = { meadow: 0.25, path: 0.125, stream: 0 };
const FLOAT_TOP = 0.25;
/** The top of a crate that floats: a step down from its quay. */
export const RAFT_TOP = 0.08;
/** Metres that a diving back goes down. */
export const DIVE_DEPTH = 0.62;
/** Height of the hero at the first moment of a splash. It goes down to there with a back that dives. */
const SPLASH_TOP = 0.14;
/** From this much of the veil, everything that comes has a lamp in front, which also shows the way it goes. In metres: from its edge, and radius. */
export const LAMP = { veil: 0.3, ahead: 0.3, radius: 0.42 } as const;
/**
 * The same lamp on a pale ground: a beam as far as that, in steps, wider and wider. A disc with a rim would be a coin to take. In metres:
 * the middle of a step from the edge of what comes, half of its length and half of its width. `RIM` is around it.
 */
export const BEAM = [0, 1, 2, 3].map((step) => ({ at: 0.1 + 0.165 * step, long: 0.0825, wide: 0.13 + 0.075 * step }));
export const RIM = 0.06;
/** Height on which the hero stands. */
export const standingOn = (row: Row): number => (row.kind !== 'stream' ? HEIGHTS[row.kind] : row.trap?.kind === 'crates' ? RAFT_TOP : FLOAT_TOP);

/** On the screen: x to the right, y down. */
export const HEADING: Readonly<Record<Direction, readonly [number, number]>> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Metres above the ground under a kite. */
export const SKY = 4;
/** Seconds to go up, then to come down. */
const RISE = 0.9;
const FALL = 1.3;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** From 0 on the ground to 1 at the height of a flight. */
export const aloftIn = ({ flight }: World): number =>
  flight ? smooth(Math.min(1, flight.elapsed / RISE)) * smooth(Math.min(1, (flight.time - flight.elapsed) / FALL)) : 0;

/** Seconds to become a giant, or small again. */
const GROWTH = 0.5;
const SHAKE = 0.34;

/** Specks of each hop with a trail, both colours together. */
const TRAIL_COUNT = 4;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Place {
  x: number;
  /** Fractional between two rows. */
  row: number;
  /** Height of the ground on the way, then of the hero above it. */
  ground: number;
  lift: number;
  /** Height of the surface that receives the shadow. */
  under: number;
}

export interface Stage {
  readonly effects: Effects;
  readonly place: Place;
  readonly moment: Moment;
  /** Seconds of play, for what moves by itself. */
  readonly clock: number;
  /** From 0 to 1 while the hero goes forward without a stop. */
  readonly rush: number;
  /** From 0 to 1 while the far rows are hidden. */
  readonly veil: number;
  /** 0 for the hero as it is, 1 for a giant. */
  readonly grown: number;
  /** From 1 to 0 after a giant has landed: one soft push, never a tremor. */
  readonly shake: number;
  update(dt: number): void;
  /** Writes `place` and `moment` for a picture. With `still`, every motion is shown at its end. */
  look(still: boolean): void;
}

export function createStage(world: World, hero: () => HeroId, trail: () => TrailId | null = () => null): Stage {
  const effects = createEffects();
  const place: Place = { x: 0, row: 0, ground: 0, lift: 0, under: 0 };
  const moment: Moment = { air: -1, landed: 9, waited: 0, end: -1, water: false, won: false, push: 1 };
  const seen = { ...world.tally };
  let ended = false;
  let landed = 9;
  let waited = 0;
  /** The last bump has turned a turnstile. Behind a crate, one leans on it. */
  let recoils = false;
  let clock = 0;
  let rush = 0;
  let veil = 0;
  let grown = world.giant ? 1 : 0;
  let shake = 0;

  const look = (still: boolean) => {
    const { hog, end } = world;
    const row = rowAt(world, hog.row);
    place.x = hog.x;
    place.row = hog.row;
    place.ground = place.under = standingOn(row);
    place.lift = 0;
    moment.air = -1;
    moment.landed = still ? 9 : landed;
    moment.waited = still ? 0 : waited;
    moment.end = -1;
    moment.water = false;
    moment.won = false;
    moment.push = row.kind !== 'meadow' ? headingOf(row, world.time) : 1;
    if (world.giant) {
      // It walks on the bed of a river.
      place.ground = place.under = HEIGHTS[row.kind];
      if (hog.hop) {
        const { fromRow, fromX, toRow, toX, elapsed, time } = hog.hop;
        const t = still ? 1 : Math.min(1, elapsed / time);
        place.x = mix(fromX, toX, t);
        place.row = mix(fromRow, toRow, t);
        place.ground = mix(HEIGHTS[rowAt(world, fromRow).kind], HEIGHTS[rowAt(world, toRow).kind], t);
        place.under = HEIGHTS[rowAt(world, Math.round(place.row)).kind];
        place.lift = 1.25 * Math.sin(Math.PI * t);
        if (!still) moment.air = t;
      }
      return;
    }
    if (end) {
      const t = still ? 1 : 1 - (1 - end.elapsed / END_TIME) ** 2;
      moment.end = t;
      moment.water = end.cause === 'water';
      moment.won = end.cause === 'goal';
      if (moment.won) {
        const p = still ? 1 : end.elapsed / END_TIME;
        place.lift = p >= 1 ? 0 : Math.abs(Math.sin(Math.PI * 2 * p)) * 0.45 * (1 - 0.35 * p);
        return;
      }
      if (moment.water) {
        place.ground = place.under = SPLASH_TOP - 0.2 * t;
        return;
      }
      // Moves to the near side of the path while the cart waits.
      const near = Math.max(place.ground, standingOn(rowAt(world, hog.row - 1)));
      place.x = Math.min(COLUMNS - 1, Math.max(0, hog.x + moment.push * 0.35 * t));
      place.row = hog.row - 0.74 * t;
      place.ground = place.under = mix(place.ground, near, Math.min(1, t * 1.6));
      return;
    }
    if (world.flight) {
      const { flight } = world;
      place.x = flight.x;
      place.row = flight.row;
      place.ground = HEIGHTS.meadow;
      place.under = HEIGHTS[rowAt(world, Math.round(flight.row)).kind];
      place.lift = SKY * aloftIn(world) + (still ? 0 : 0.07 * Math.sin(clock * 3) * aloftIn(world));
      moment.air = 0.5;
      return;
    }
    if (row.kind === 'stream' && !hog.hop) {
      const log = logAt(row, hog.x, world.time);
      // Only a back goes down.
      if (log?.dive) place.ground = place.under = Math.max(SPLASH_TOP, FLOAT_TOP - DIVE_DEPTH * depthOf(log, world.time));
    }
    if (hog.hop) {
      const { fromRow, fromX, toRow, toX, elapsed, time } = hog.hop;
      const t = still ? 1 : Math.min(1, elapsed / time);
      const from = rowAt(world, fromRow);
      const to = rowAt(world, toRow);
      place.x = mix(fromX, toX, t);
      place.row = mix(fromRow, toRow, t);
      place.ground = mix(standingOn(from), standingOn(to), t);
      place.under = standingOn(rowAt(world, Math.round(place.row)));
      const arc = Math.sin(Math.PI * t);
      place.lift = time === SPRING_TIME ? arc * 1.5 : time === SLIDE_TIME ? arc * 0.12 : heightOf(hero(), t);
      if (!still) moment.air = t;
    } else if (hog.bump !== null && !still) {
      // Against a turnstile, one is sent back a little, and never leans on it.
      const nudge = (recoils ? -0.16 : 0.14) * Math.sin((Math.PI * hog.bump) / BUMP_TIME);
      place.x += HEADING[hog.facing][0] * nudge;
      place.row -= HEADING[hog.facing][1] * nudge;
    }
  };

  return {
    effects,
    place,
    moment,
    get clock() {
      return clock;
    },
    get rush() {
      return rush;
    },
    get veil() {
      return veil;
    },
    get grown() {
      return grown;
    },
    get shake() {
      return shake;
    },
    look,
    update(dt) {
      const { hog, tally, end } = world;
      clock += dt;
      if (tally.pushes !== seen.pushes) recoils = tally.turns !== seen.turns;
      else if (hog.bump === null) recoils = false;
      landed += dt;
      waited = hog.hop || world.flight || end || hog.bump !== null ? 0 : waited + dt;
      const forward = hog.hop !== null && hog.facing === 'up';
      rush += ((forward ? 1 : 0) - rush) * (1 - Math.exp(-(forward ? 7 : 2.5) * dt));
      const { chapters } = world.outline;
      // It comes and goes slowly, so that the eye gets used to it.
      const goal = isAbout(chapters[chapterAt(world.outline, hog.row)], 'veil') ? 1 : 0;
      if (!end) veil += Math.min(dt * 0.6, Math.max(-dt * 0.6, goal - veil));
      const big = world.giant !== null && !world.giant.leaving;
      grown = big ? Math.min(1, grown + dt / GROWTH) : Math.max(0, grown - dt / GROWTH);
      shake = Math.max(0, shake - dt / SHAKE);
      const row = rowAt(world, hog.row);
      const ground = standingOn(row);
      if (tally.giants !== seen.giants) effects.burst('dust', hog.x, ground + 0.5, -hog.row, 14, 2);
      if (tally.landings !== seen.landings) {
        landed = 0;
        if (big) {
          shake = 1;
          effects.ring(hog.x, HEIGHTS[row.kind] + 0.03, -hog.row, GIANT.near);
          effects.burst(row.kind === 'stream' ? 'drop' : 'dust', hog.x, HEIGHTS[row.kind] + 0.1, -hog.row, SHOCK, 2.4);
        } else if (!end) {
          if (row.kind === 'stream') {
            effects.ring(hog.x, 0.02, -hog.row, 0.5);
            effects.burst('drop', hog.x, 0.05, -hog.row, 4, 0.8);
          } else {
            effects.burst('dust', hog.x, ground, -hog.row, row.ice ? 7 : 5, 0.9);
          }
        }
      }
      if (tally.hops !== seen.hops && trail() && !big) {
        effects.burst('trail', hog.x, ground + 0.12, -hog.row + 0.2, TRAIL_COUNT / 2, 0.5);
        effects.burst('wake', hog.x, ground + 0.12, -hog.row + 0.2, TRAIL_COUNT / 2, 0.6);
      }
      if (tally.blown !== seen.blown) effects.burst('dust', hog.x, ground + 0.3, -hog.row, 9, 1.6);
      if (tally.springs !== seen.springs) effects.burst('dust', hog.x, ground + 0.3, -hog.row, 8, 1.5);
      if (tally.flights !== seen.flights) effects.burst('dust', hog.x, ground + 0.2, -hog.row, 8, 1.4);
      if (tally.sky !== seen.sky) effects.burst('star', hog.x, HEIGHTS.meadow + SKY + 0.5, -(world.flight?.row ?? hog.row), 8, 1.3);
      else if (tally.lanterns !== seen.lanterns) effects.burst('star', hog.x, ground + 0.5, -hog.row, 8, 1.3);
      if (tally.nears !== seen.nears) effects.burst('star', hog.x, ground + 0.4, -hog.row, 6, 1.1);
      if (end && !ended) {
        ended = true;
        if (end.cause === 'goal') {
          effects.ring(hog.x, ground + 0.02, -hog.row, 0.8);
          effects.burst('star', hog.x, ground + 0.5, -hog.row, 14, 1.8);
        } else if (end.cause === 'water') {
          effects.ring(hog.x, 0.03, -hog.row, 0.8);
          effects.burst('drop', hog.x, 0.1, -hog.row, 14, 1.5);
        } else {
          effects.burst('dust', hog.x, ground, -hog.row, 8, 1.2);
        }
      }
      Object.assign(seen, tally);
      effects.step(dt);
    },
  };
}
