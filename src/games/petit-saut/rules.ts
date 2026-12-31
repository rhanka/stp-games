/**
 * Rules of Petit Saut: the whole world state, with no DOM and no drawing.
 *
 * Space: `row` grows forward, `x` is measured in columns (column centres are the integers 0 to 8).
 * Every lane is periodic and every period divides CYCLE, so the traffic of a group of lanes repeats exactly.
 * A group that can be crossed once can therefore be crossed again after any wait on the safe meadow before it.
 *
 * Each world adds one small rule, given by its `Course`: springs, ice, belts or dives. They are properties of the rows, known by
 * the planner, so the proof that there is always a way through holds for every world.
 *
 * Two rare pick-ups change the play for a moment: a kite carries the hero over the rows, a seed makes a giant of it. Neither can end
 * a round, and both put the hero back where the planner knows a way on. What comes never depends on what the player does: a giant clears rows and thin ice
 * breaks, but only on rows that are there already.
 *
 * Each world also has obstacles of its own, in traps.ts: they act at a beat, warn before, and are known by the planner too.
 *
 * What comes, in which order and how dense it is, is decided in chapters.ts. The traffic of a group of lanes goes a little faster
 * further on: all its periods are divided by the same `haste`, so its cycle is shorter and the proof still holds.
 */
import { randomInt } from '../../core/random';
import { isActing, omenOf, sinceStart } from '../../core/rhythm';
import { type Chapter, climbAt, createOutline, hasteAt, type Idea, isAbout, levelAt, nextChapter, type Outline } from './chapters';
import { flowOf, isFlat, isMimed, isSliding, isThick, isWalled, LEAVE, makeTrap, type Mime, mimed, OFF, SHOVE, type Trap, type TrapKind, WEARY } from './traps';

export const COLUMNS = 9;
const LAST = COLUMNS - 1;
export const START_COLUMN = 4;
/** Seconds in the air. */
export const HOP_TIME = 0.15;
/** Seconds of a slide over two columns of ice. */
export const SLIDE_TIME = 0.2;
/** Seconds of the flight from a spring over a whole row. */
export const SPRING_TIME = 0.4;
/** Seconds between a bump and the end of the round. */
export const END_TIME = 1.2;
export const BUMP_TIME = 0.16;
/** Seconds after which all lanes are back in the same position, before any haste. */
export const CYCLE = 24;
/** The last animation can be cut short after this many seconds. */
export const HURRY_TIME = 0.45;
/**
 * A back that dives warns for `warn` seconds. During the last `sink` of them it goes down, and it still carries the hero. Then
 * it stays under water for `under` seconds, and shows itself again in `rise` seconds.
 */
export const DIVE = { warn: 1.1, sink: 0.45, under: 1.4, rise: 0.3 } as const;

/** Half width of the hedgehog against a cart. */
const REACH = 0.25;
/** Seconds before a broken block of ice comes back: never in a round. */
const FOREVER = 1e6;
/** How far past the end of a log the hedgehog still stands, at rest and when it lands. */
const LOG_GRIP = 0.1;
const LOG_CATCH = 0.3;
/** Items enter and leave this far from column 0, out of sight. */
const LANE_MARGIN = 3;
/** Rows generated ahead of the hedgehog. */
export const LOOKAHEAD = 18;
/** Finish row of Niveau 1. */
export const GOAL_ROW = 24;
/**
 * A kite lifts the hero over the rows. It lands on the first meadow at least `rows` further, and the last `warn` seconds show the
 * cell: then nobody steers any more, so that the landing is always the one that was announced.
 */
export const FLIGHT = { rows: 15, speed: 2.5, least: 6, most: 8, warn: 1.5, steer: 7, lanterns: 8, reach: 0.9 } as const;
/** The first kite waits from this row on for a calm chapter, then there are this many rows between two of them. */
const KITES = { first: 20, least: 60, spread: 51 } as const;
/**
 * A seed makes the hero as big as a house for a while. Each hop then goes over `rows` rows, or `side` columns, and clears the row
 * where it lands and what stands within `reach` columns on the rows beside it: carts and crates are toys, they fly, bounce and
 * settle. Nothing can stop a giant nor hurt it. At the end it leaps to a free cell of a meadow, and is small again.
 */
export const GIANT = { time: 10, round: 60, warn: 2, hop: 0.55, leap: 0.7, rows: 2, side: 2, reach: 2.2, near: 1.5 } as const;
const SEEDS = { first: 45, least: 90, spread: 61, apart: 25, around: 12 } as const;

/** Free columns between the hedgehog and a cart that make a near miss: behind one that has passed, before one that arrives. */
const NEAR = { behind: 0.32, before: 0.6 } as const;

export type Pace = 'calme' | 'vif';
export type Direction = 'up' | 'down' | 'left' | 'right';
/** Each world draws three kinds of obstacles and three kinds of carts. */
export type Kind = 1 | 2 | 3;

/** How likely the special rows of a world are, from 0 to 1. A missing one never appears. */
export interface Course {
  /** A springy cell before a single lane throws the hero over it. */
  springs?: number;
  /** On ice, a step aside slides over two columns. */
  ice?: number;
  /** On a belt, the hero is carried along with the crates. */
  belts?: number;
  /** Some of what floats dives at a steady rhythm. */
  dives?: number;
  /** All the carts of some paths go back the way they came, at a steady rhythm. */
  turns?: number;
  /** The traffic always goes at this speed, instead of a little faster further on: things act on the beat of the music. */
  steady?: number;
  /** The obstacles that only this world has, in the order in which they are met. */
  traps?: readonly TrapKind[];
}

export interface Item {
  /** Centre along the loop when the time is 0. */
  at: number;
  /** Length in columns. */
  size: number;
  /** Which of the three carts it is; 0 for a log. */
  cargo: Kind | 0;
  /** Seconds between two dives and the first one, for a log that dives. */
  dive: { period: number; at: number; /** Seconds under water, when not the usual ones. */ under?: number } | null;
}

export interface Meadow {
  kind: 'meadow';
  /** 0 for a free column. */
  blocks: readonly (Kind | 0)[];
  /** A free column linked to the previous rows. */
  trail: number;
  ice: boolean;
  /** Column of a spring, or -1. It throws the hero over the next row. */
  spring: number;
  /** Column of a lantern to gather, or -1. */
  lantern: number;
  /** Something rare on a free column. */
  gift?: Gift;
}

export interface Gift {
  kind: 'kite' | 'seed';
  column: number;
}

/** How the carts of a path move when they do not simply roll on. The whole path keeps the same beat. */
export interface Beat {
  readonly kind: 'turns';
  /** Seconds between two departures the same way. It divides the cycle of the group. */
  readonly period: number;
  /** Seconds of the first departure. */
  readonly at: number;
}

export interface Lane {
  kind: 'path' | 'stream';
  /** Columns per second, positive to the right. */
  velocity: number;
  loop: number;
  items: readonly Item[];
  ice: boolean;
  /** A path that carries the hero at the speed of its items, as a stream does. */
  belt: boolean;
  /** How much faster than at the start its group goes: 1 or a little more. */
  haste: number;
  beat?: Beat;
  trap?: Trap;
}

export type Row = Meadow | Lane;

export interface Hop {
  fromRow: number;
  fromX: number;
  toRow: number;
  toX: number;
  elapsed: number;
  /** Seconds in the air. */
  time: number;
  /** A cart was about to arrive. */
  close: boolean;
}

/** On the way under a kite. The hero then has no hop, and `hog` follows it from row to row. */
export interface Flight {
  readonly fromRow: number;
  readonly toRow: number;
  /** Seconds, now and in all. */
  elapsed: number;
  readonly time: number;
  /** Fractional. */
  row: number;
  x: number;
  /** Column that it glides to. */
  aim: number;
  /** The cell is chosen: `aim` does not move any more. */
  landing: boolean;
  /** A line that waves from side to side. */
  readonly lanterns: { readonly row: number; readonly x: number; taken: boolean }[];
}

export interface Giant {
  /** Seconds left, and in all. */
  left: number;
  readonly time: number;
  /** On its last leap. */
  leaving: boolean;
}

/** Something that a giant has sent flying. The views read its way from its age alone. */
export interface Thrown {
  readonly what: 'cart' | 'block';
  readonly row: number;
  readonly x: number;
  /** Where it settles, in columns from `x`. */
  readonly reach: number;
  /** Time of the world when it left the ground. */
  readonly at: number;
  readonly cargo: Kind;
  readonly size: number;
  readonly belt: boolean;
  readonly backwards: boolean;
}
/** The oldest ones are forgotten: they have settled long ago. */
const MOST_THROWN = 40;

/** `geant`: one minute as a giant, and the score is what flies. */
export type Mode = 'balade' | 'geant';

/** How often each thing has happened. The views compare the numbers to start their effects: no event to allocate. */
export interface Tally {
  hops: number;
  landings: number;
  lanterns: number;
  /** Quarters of a turn of the turnstiles; then what a hop has pushed, a turnstile or a crate. */
  turns: number;
  pushes: number;
  /** Breaths of a sleeper that has seen the hero move. */
  blown: number;
  /** Blocks of ice that began to crack. */
  cracks: number;
  /** Those that went, near enough to be seen, and crates that fell into the water. */
  broken: number;
  nears: number;
  springs: number;
  flights: number;
  /** Lanterns gathered in flight: they count in `lanterns` too. */
  sky: number;
  giants: number;
  /** Things that the hops of a giant sent flying: its score. */
  tossed: number;
  /** All that flew, also what came against a giant that stood still. */
  flown: number;
}

export interface World {
  readonly random: () => number;
  readonly pace: Pace;
  readonly course: Course;
  readonly mode: Mode;
  /** Finish row of a level, or null for an endless outing. */
  readonly goal: number | null;
  readonly rows: Row[];
  /** What the rows are about, from the first one to the last one made. */
  readonly outline: Outline;
  time: number;
  hog: {
    row: number;
    x: number;
    facing: Direction;
    hop: Hop | null;
    /** Refused hop, for a small nudge. */
    bump: number | null;
    /** Seconds spent in the sun of a burning row: it goes down three times as fast in the shade, and is over on any other row. */
    sun: number;
    /** One hop asked while in the air. */
    next: Direction | null;
    /** The same hop asked twice while in the air: the first one can turn a turnstile, and the second one goes in. */
    again?: boolean;
    /** The column behind the crate that `next` waits for. */
    behind?: number;
  };
  flight: Flight | null;
  giant: Giant | null;
  readonly thrown: Thrown[];
  /** The blocks of ice that crack: their row, and when they go. */
  readonly breaking: { row: number; at: number }[];
  /** From which row on the next kite and the next seed can come. */
  readonly rare: { kite: number; seed: number; sown: number };
  /** How many of the obstacles of this world have been met: each comes alone the first time. */
  met: number;
  /** Furthest row reached safely: the score. */
  best: number;
  readonly tally: Tally;
  /** Rows whose lantern was gathered. */
  readonly gathered: Set<number>;
  /** Set when the hedgehog rolls up, the minute of a giant is over, or the finish row is entered. The traffic then stands still. */
  end: { cause: 'cart' | 'water' | 'time' | 'goal'; elapsed: number } | null;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Closed hedge behind the start. */
const HEDGE: Meadow = {
  kind: 'meadow', blocks: Array<Kind>(COLUMNS).fill(1), trail: START_COLUMN, ice: false, spring: -1, lantern: -1,
};

/** Rows on which the hero moves along with the items. */
export const carries = (row: Row): row is Lane => row.kind === 'stream' || (row.kind === 'path' && row.belt);

export function rowAt(world: World, index: number): Row {
  return index < 0 ? HEDGE : world.rows[index];
}

/** Paths whose ground is marked: the rule of the world is seen before the carts are. */
export const isMarked = (row: Row): boolean => row.kind !== 'stream' && (row.ice || (row.kind === 'path' && (row.belt || row.beat !== undefined)));

/** Seconds of a halt, of the gentle start and stop around it, and of the light that announces a departure. */
const HALT = 0.5;
const RAMP = 0.4;
export const CUE_TIME = 0.8;

/** The way done after `t` seconds of a ride of `time` seconds, from 0 to 1: it starts and stops gently. */
function ride(t: number, time: number): number {
  const speed = 1 / (time - RAMP);
  if (t <= 0) return 0;
  if (t >= time) return 1;
  if (t < RAMP) return (speed * t * t) / (2 * RAMP);
  if (t > time - RAMP) return 1 - (speed * (time - t) ** 2) / (2 * RAMP);
  return speed * (t - RAMP / 2);
}

/** Seconds since the last departure the same way. */
const sinceBeat = ({ period, at }: Beat, time: number): number => (((time - at) % period) + period) % period;

/** Columns that the carts of a lane have gone since the time 0. */
function wayOf({ velocity, beat }: Lane, time: number): number {
  if (!beat) return velocity * time;
  const half = beat.period / 2;
  const since = sinceBeat(beat, time);
  return velocity * half * (since < half ? ride(since, half - HALT) : 1 - ride(since - half, half - HALT));
}

/** Which way the carts go now, or are about to go: 1 to the right. */
export function headingOf({ velocity, beat }: Lane, time: number): 1 | -1 {
  const back = beat !== undefined && sinceBeat(beat, time) >= beat.period / 2 - HALT / 2 && sinceBeat(beat, time) < beat.period - HALT / 2;
  return velocity > 0 !== back ? 1 : -1;
}

/** The light in front of carts that will set off again: from 0 to 1 before they do, then 0. The sign tells the way. */
export function cueOf({ velocity, beat }: Lane, time: number): number {
  if (!beat) return 0;
  const half = beat.period / 2;
  const since = sinceBeat(beat, time);
  const left = half - (since % half);
  if (left > CUE_TIME) return 0;
  // In the second half of its beat, the next departure goes forward.
  return (1 - left / CUE_TIME) * (velocity > 0 === since >= half ? 1 : -1);
}

/** Centre of an item at a given time, in columns. */
export function itemX(lane: Lane, item: Item, time: number): number {
  const along = (item.at + wayOf(lane, time)) % lane.loop;
  return (along < 0 ? along + lane.loop : along) - LANE_MARGIN;
}

/** Seconds since the item came up for the last time, or -1 for an item that never dives. */
export function sinceDive(item: Item, time: number): number {
  if (!item.dive) return -1;
  const since = (time - item.dive.at) % item.dive.period;
  return since < 0 ? since + item.dive.period : since;
}

/** Seconds until an item goes under water: negative while it is there, far away for one that never dives. */
export const untilDive = (item: Item, time: number): number => (item.dive ? item.dive.period - (item.dive.under ?? DIVE.under) - sinceDive(item, time) : 99);

const isUnder = (item: Item, time: number) => item.dive !== null && untilDive(item, time) <= 0;

/** What the views show of a dive: 0 afloat, 1 under water. It is 1 exactly while the back carries nobody. */
export function depthOf(item: Item, time: number): number {
  if (!item.dive) return 0;
  if (isUnder(item, time)) return 1;
  // A block of ice does not sink: it holds until it breaks.
  if (item.dive.period === FOREVER) return 0;
  const since = sinceDive(item, time);
  const left = untilDive(item, time);
  return Math.max(0, 1 - left / DIVE.sink, 1 - since / DIVE.rise);
}

const dives = (item: Item) => item.dive !== null;

/** The lane has the small rule of its world: ice, a belt, carts with a beat, or a back that dives. */
export const isSpecial = (lane: Lane): boolean => isMarked(lane) || lane.items.some(dives);

export function cartAt(lane: Lane, x: number, time: number, margin = 0): Item | null {
  if (lane.trap?.kind === 'shades') return null; // they fly over
  const { items } = lane;
  for (let i = 0; i < items.length; i++) {
    if (Math.abs(itemX(lane, items[i], time) - x) < items[i].size / 2 + REACH + margin) return items[i];
  }
  return null;
}

export function logAt(lane: Lane, x: number, time: number, grip = LOG_GRIP): Item | null {
  const { items } = lane;
  for (let i = 0; i < items.length; i++) {
    if (Math.abs(itemX(lane, items[i], time) - x) <= items[i].size / 2 + grip && !isUnder(items[i], time)) return items[i];
  }
  return null;
}

/** On a burning row, in the shadow of a carpet that flies over it. */
export function inShade(lane: Lane, x: number, time: number, margin = 0): boolean {
  return lane.items.some((item) => Math.abs(itemX(lane, item, time) - x) <= item.size / 2 - margin);
}

/** Seconds in the sun after `dt` more on this row. */
const warmed = (row: Row, x: number, time: number, sun: number, dt: number, margin = 0): number =>
  row.kind === 'meadow' || row.trap?.kind !== 'shades' ? 0 : inShade(row, x, time, margin) ? Math.max(0, sun - 3 * dt) : sun + dt;

/** What the hero moves by while it stands on a lane from one time to another: the current, a belt, or a gust that pushes by one whole column. */
export function carry(lane: Lane, from: number, to: number): number {
  const { trap, beat, velocity } = lane;
  let way = 0;
  if (carries(lane)) way = beat ? wayOf(lane, to) - wayOf(lane, from) : velocity * (to - from);
  if (trap?.kind === 'gutters') return lane.kind === 'stream' ? flowOf(trap) * (to - from) : 0;
  return trap?.kind === 'gusts' || trap?.kind === 'cogs' ? way + (pushOf(trap, to) - pushOf(trap, from)) * trap.way : way;
}

/** Columns pushed since the first gust, or the first tick. */
function pushOf(trap: Trap, time: number): number {
  const [{ at }] = trap.cells;
  const t = Math.min(1, sinceStart(trap, at, time) / trap.hot);
  return Math.round((time - sinceStart(trap, at, time) - at) / trap.period) + t * t * (3 - 2 * t);
}

/** How far from its middle something that strikes a column is felt. */
const STRIKE = 0.6;
/** Something of this lane strikes there now: a jet, a wave, a ball that rolls down, a fish. */
export function isStruck({ trap }: Lane, x: number, time: number, margin = 0): boolean {
  if (!trap?.strikes) return false;
  for (let i = 0; i < trap.cells.length; i++) {
    const { column, at } = trap.cells[i];
    if ((column < 0 || Math.abs(column - x) < STRIKE + margin) && isActing(trap, at, time)) return true;
  }
  return false;
}

/** The hero stands on ice that is about to break. */
export function isCracking({ hog, rows, time }: World): boolean {
  const row = rows[hog.row];
  return !hog.hop && row.kind === 'stream' && row.trap?.kind === 'cracks' && Boolean(logAt(row, hog.x, time)?.dive);
}

/** The one that sleeps on that row. */
const sleeperOf = (row: Row | undefined): Trap | null => (row?.kind === 'path' && row.trap?.kind === 'naps' && !isFlat(row.trap) ? row.trap : null);

/** The eyes of the sleeper are open on that row, or `margin` seconds before or after. */
export const isWatched = (row: Row | undefined, time: number, margin = 0): boolean => {
  const trap = sleeperOf(row);
  return trap !== null && [-margin, 0, margin].some((late) => isActing(trap, trap.cells[0].at, time + late));
};

/** The row that the words are about: the next one, that of the sleeper as long as one is on it, or the turnstiles behind a hero who looks down at them. */
export function toldRow({ hog, rows }: World): Row {
  if (sleeperOf(rows[hog.row])) return rows[hog.row];
  const below = rows[hog.row - 1];
  return hog.facing === 'down' && below && below.kind !== 'meadow' && below.trap?.kind === 'stiles' && below.trap.cells.length > 0 ? below : rows[hog.row + 1];
}

/** What the obstacle of that row does right in front of the hero: it acts or is about to, a gate is open, a shadow goes by, the ice is thick or gone, or nothing to say. */
export function trapAhead(world: World): 'busy' | 'open' | 'push' | 'turned' | 'crate' | 'raft' | 'deep' | 'aside' | 'shade' | 'lit' | 'thick' | 'gone' | 'stir' | 'gaze' | 'watch' | 'mime' | 'way' | 'free' | null {
  const { hog, time } = world;
  const row = toldRow(world);
  if (row.kind === 'meadow' || !row.trap) return null;
  const { trap } = row;
  const x = Math.round(hog.x);
  if (trap.kind === 'shades') return inShade(row, x, time) ? 'shade' : null;
  if (trap.kind === 'stiles') {
    const stile = trap.cells.find(({ column }) => column === x);
    return !stile ? null : stile.across ? 'push' : 'turned';
  }
  if (trap.kind === 'crates') {
    const crate = trap.cells.find(({ column }) => column === x);
    if (crate) return crate.across ? 'crate' : 'raft';
    // From the quay, nothing can be pushed any more: open water, and a crate floats somewhere else, or not yet.
    return !trap.top ? null : trap.cells.length > 0 ? 'aside' : 'deep';
  }
  // The beetle yawns and goes away; it bars the way; or it has been led away from there.
  if (trap.mime) return isFlat(trap) ? (time - trap.mime.turned < LEAVE ? 'free' : null) : isMimed(trap, x) ? 'mime' : isWall(trap, x) ? null : 'way';
  if (trap.kind === 'naps') return isWatched(row, time) ? (row === world.rows[hog.row] ? 'gaze' : 'watch') : sleeperOf(row) && omenOf(trap, trap.cells[0].at, time) > 0 ? 'stir' : null;
  if (trap.kind === 'cracks') {
    const block = logAt(row, x, time);
    return !block ? 'gone' : isThick(trap, block) ? 'thick' : null;
  }
  const busy = trap.cells.some(({ column, at }) => (column < 0 || column === x) && (isActing(trap, at, time) || omenOf(trap, at, time) > 0));
  if (busy) return 'busy';
  if (trap.kind === 'gates' && trap.cells.some(({ column }) => column === x)) return 'open';
  const { items } = row;
  if (trap.kind === 'parades') return cartAt(row, x, time, REACH) ? 'busy' : null;
  if (trap.kind === 'signs') return items.some((item) => Math.abs(itemX(row, item, time) - x) <= item.size / 2 && untilDive(item, time) > trap.warn) ? 'lit' : 'busy';
  return items.some((item) => item.dive && Math.abs(itemX(row, item, time) - x) < item.size / 2 && untilDive(item, time) < DIVE.warn) ? 'busy' : null;
}

/** On a burning row with passages, all the rest is a wall. */
export const isWall = ({ cells }: Trap, column: number) => cells.length > 0 && !cells.some((cell) => cell.column === column);

/** The turnstile or the crate of that column bars the way. */
const isAcross = (trap: Trap | undefined, column: number): boolean => (trap?.kind === 'stiles' || trap?.kind === 'crates') && trap.cells.some((cell) => cell.column === column && cell.across);

/** The lane after a quarter of a turn of the turnstile of that column, if there is one. */
function turned(lane: Lane, column: number, time: number): Lane {
  const { trap } = lane;
  return !trap ? lane : { ...lane, trap: { ...trap, cells: trap.cells.map((cell) => (cell.column === column ? { ...cell, across: !cell.across, turned: time } : cell)) } };
}

/** The water in front of a quay, once the crate of that column is in it. */
const floated = (water: Lane, column: number, time: number): Lane => ({
  ...water, items: [...water.items, { at: column + OFF, size: 1, cargo: 0, dive: null }], trap: { ...water.trap!, cells: [...water.trap!.cells, { column, at: 0, turned: time }] },
});

/** A crate leaves the quay in front of the hero: the hop after it waits. */
const isLeaving = (row: Row, column: number, time: number): boolean =>
  row.kind === 'path' && row.trap?.kind === 'crates' && row.trap.cells.some((cell) => cell.column === column && isSliding(cell, time));

/** The lane with its beetle there. */
const led = (lane: Lane, mime: Mime): Lane => ({ ...lane, trap: { ...lane.trap!, mime } });
/** The beetle on the wall in front of that yard. */
const mimeOf = (row: Row | undefined): Mime | undefined => (row && row.kind !== 'meadow' && row.trap && !isFlat(row.trap) ? row.trap.mime : undefined);

/** A row of gates is a wall, but for the gates that are open. Nobody is ever caught in one: it waits for whoever stands in it. */
const isShut = ({ trap }: Lane, column: number, time: number) =>
  trap?.kind === 'gates' ? !trap.cells.some((cell) => cell.column === column && !isActing(trap, cell.at, time)) : isAcross(trap, column) || (isWalled(trap) && (isWall(trap, column) || isMimed(trap, column))) || (trap?.kind === 'naps' && !isFlat(trap) && trap.cells.some((cell) => cell.column === column));

const isClosed = (row: Row, column: number, time: number) =>
  column < 0 || column > LAST || (row.kind === 'meadow' ? row.blocks[column] !== 0 : isShut(row, column, time) || isLeaving(row, column, time));

/** Where a hop that starts at `time` lands on the row `to`, or null when the way is closed. */
export function hopTarget(to: Row, x: number, direction: Direction, time = 0): number | null {
  const side = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
  // One stands in the middle of a block of ice, as on the ground.
  if (carries(to) && to.trap?.kind !== 'cracks') {
    const target = clamp(x + side, 0, LAST);
    if (side === 0) return target;
    if (Math.abs(target - x) < 0.5) return null;
    return clamp(target + carry(to, time, time + HOP_TIME), 0, LAST);
  }
  const column = Math.max(0, Math.round(x)) + side;
  if (isClosed(to, column, time)) return null;
  return side !== 0 && to.ice && !isClosed(to, column + side, time) ? column + side : column;
}

/** Seconds of a hop that lands on the row `to`. */
const hopTime = (to: Row, direction: Direction) =>
  (direction === 'left' || direction === 'right') && to.kind !== 'stream' && to.ice ? SLIDE_TIME : HOP_TIME;

/** Free columns that can be walked to from `from` without leaving the meadow row, nor stepping on a spring. */
function walk(meadow: Meadow, from: number): number[] {
  const seen = [from];
  for (let i = 0; i < seen.length; i++) {
    for (const side of ['left', 'right'] as const) {
      const column = hopTarget(meadow, seen[i], side);
      if (column !== null && column !== meadow.spring && !seen.includes(column)) seen.push(column);
    }
  }
  return seen.sort((a, b) => a - b);
}

/** Columns from which the player can leave a meadow row, once on its trail. */
export const openColumns = (meadow: Meadow): number[] => walk(meadow, meadow.trail);

/** Columns by which the player can enter a meadow row and still reach its trail. On ice, this is not the same as leaving. */
export const entryColumns = (meadow: Meadow): number[] =>
  Array.from({ length: COLUMNS }, (_, column) => column)
    .filter((column) => !meadow.blocks[column] && column !== meadow.spring && walk(meadow, column).includes(meadow.trail));

// --- Crossing planner ---------------------------------------------------------------------------------------------

/** The planner moves at most twice a second and keeps this extra distance, so its plans suit a calm player. */
export const PLAN_STEP = 0.5;
const PLAN_MARGIN = 0.2;
const PLAN_CHECK = 0.05;
/** A plan leaves a diving back this many seconds before it goes down, and lands on it as long after it came up. */
const PLAN_DIVE = 0.25;
/** Nor does it stand where something strikes this long before or after, or walk through a gate that shuts so soon. */
const PLAN_STRIKE = 0.2;

/** Seconds in the sun that a plan leaves unused. */
const PLAN_SUN = 0.3;

export type PlanMove = Direction | 'stay';
export interface Crossing {
  /** Column of the meadow row before the lanes. */
  column: number;
  /** Time of the first move, within one CYCLE. */
  start: number;
  /** One move every PLAN_STEP; the last one lands on the meadow row after the lanes. */
  moves: PlanMove[];
}

/** Position after standing on a lane from `from` to `to`, or null when that is not safe. */
function stand(lane: Lane, x: number, from: number, to: number): number | null {
  const checks = Math.round((to - from) / PLAN_CHECK);
  for (let i = 0; i <= checks; i++) {
    const time = from + i * PLAN_CHECK;
    if (i > 0) x = clamp(x + carry(lane, time - PLAN_CHECK, time), 0, LAST);
    for (let late = -1; late <= 1; late++) if (isStruck(lane, x, time + late * PLAN_STRIKE, PLAN_MARGIN)) return null;
    if (lane.kind === 'path') {
      if (cartAt(lane, x, time, PLAN_MARGIN)) return null;
    } else {
      const log = logAt(lane, x, time, LOG_GRIP - PLAN_MARGIN);
      // A course can be finished when all the thin ice is gone.
      if (log && lane.trap?.kind === 'cracks' && !isThick(lane.trap, log)) return null;
      if (!log || isUnder(log, time - PLAN_DIVE) || isUnder(log, time + PLAN_DIVE)) return null;
    }
  }
  return x;
}

/** The hop of a plan: the way stays open a little longer. */
const planned = (to: Row, x: number, direction: Direction, time: number): number | null =>
  hopTarget(to, x, direction, time + PLAN_STRIKE) === null ? null : hopTarget(to, x, direction, time);

interface PlanNode {
  lane: number;
  x: number;
  start: number;
  column: number;
  move: PlanMove;
  parent: PlanNode | null;
  /** Seconds in the sun: see `World.hog`. */
  sun: number;
  /** Column of the turnstile that the last move has turned: the next one goes in. Of the crate that has been pushed, or of the beetle, up to the end. Or -1. */
  pushed?: number;
}

/** Seconds after which the traffic of a group is back in the same position. */
export const cycleOf = (lane: Lane): number => CYCLE / lane.haste;

/**
 * Breadth-first search in time over one group of lanes, between two meadow rows. It leaves out on purpose that the beetle gives up after `WEARY` refused hops: there has
 * to be a way for whoever leads it aside.
 */
export function findCrossing(before: Meadow, lanes: readonly Lane[], after: Meadow): Crossing | null {
  const starts = openColumns(before);
  const goals = new Set(entryColumns(after));
  const cycleSteps = Math.ceil(cycleOf(lanes[0]) / PLAN_STEP);
  let layer: PlanNode[] = [];
  /** A crate stays where it has been pushed, a beetle where it has been led. */
  const lasts = lanes.some(({ trap }) => trap?.kind === 'crates' || trap?.mime);
  const pushes = new Map<number, readonly Lane[]>([[-1, lanes]]);
  /** The lanes once the turnstile or the crate of that column has been pushed, or with the beetle there. */
  const pushedAt = (column: number): readonly Lane[] => {
    let made = pushes.get(column);
    if (!made) pushes.set(column, (made = lanes.map((lane) => (lane.trap?.mime ? led(lane, { ...lane.trap.mime, column }) : lane.trap?.kind === 'crates' && lane.trap.top ? floated(lane, column, -9) : isAcross(lane.trap, column) ? turned(lane, column, -9) : lane))));
    return made;
  };
  for (let step = 0; step < cycleSteps * 2; step++) {
    const time = step * PLAN_STEP;
    const next = new Map<number, PlanNode>();
    const enter = (node: PlanNode, landing: number) => {
      const lane = pushedAt(node.pushed ?? -1)[node.lane];
      const x = stand(lane, node.x, landing, time + PLAN_STEP);
      if (x === null) return;
      let { sun } = node;
      if (lane.trap?.kind === 'shades') {
        for (let at = landing; at < time + PLAN_STEP; at += PLAN_CHECK) if ((sun = warmed(lane, x, at, sun, PLAN_CHECK, PLAN_MARGIN)) > lane.trap.hot - PLAN_SUN) return;
      } else sun = 0;
      const key = node.lane * 1000 + Math.round(x * 10) + Math.ceil(sun * 4) * 1e5 + (1 + (node.pushed ?? -1)) * 1e7;
      if (!next.has(key)) next.set(key, { ...node, x, sun });
    };
    if (step < cycleSteps) {
      for (const column of starts) {
        const x = planned(lanes[0], column, 'up', time);
        if (x !== null) enter({ lane: 0, x, start: time, column, move: 'up', parent: null, sun: 0 }, time + HOP_TIME);
        // From the ground, the push takes one step too.
        else if (isAcross(lanes[0].trap, column)) next.set(-1e6 - column, { lane: -1, x: column, start: time, column, move: 'up', parent: null, sun: 0, pushed: column });
      }
    }
    for (const node of layer) {
      const { pushed = -1 } = node;
      const base = { lane: node.lane, start: node.start, column: node.column, parent: node, sun: node.sun, pushed: lasts ? pushed : -1 };
      const now = pushedAt(pushed);
      const ahead = now[node.lane + 1];
      // Nobody moves under the eyes of the sleeper.
      if (isWatched(now[node.lane], time, PLAN_STRIKE)) {
        enter({ ...base, x: node.x, move: 'stay' }, time);
        continue;
      }
      const forward = planned(ahead ?? after, node.x, 'up', time);
      if (forward !== null) {
        if (node.lane + 1 < lanes.length) {
          enter({ ...base, lane: node.lane + 1, x: forward, move: 'up' }, time + HOP_TIME);
        } else if (goals.has(forward)) {
          const moves: PlanMove[] = ['up'];
          for (let at: PlanNode | null = node; at; at = at.parent) moves.unshift(at.move);
          return { column: node.column, start: node.start, moves };
        }
      }
      // What one has turned, one goes into.
      if (pushed >= 0 && (!lasts || node.lane < 0)) continue;
      if (pushed < 0 && ahead && forward === null && isAcross(ahead.trap, Math.round(node.x))) enter({ ...base, x: node.x, move: 'up', pushed: Math.round(node.x) }, time);
      enter({ ...base, x: node.x, move: 'stay' }, time);
      for (const move of ['left', 'right'] as const) {
        const x = planned(now[node.lane], node.x, move, time);
        const mime = mimeOf(ahead);
        if (x !== null) enter({ ...base, x, move, pushed: mime ? mimed(mime, x - node.x, time).column : base.pushed }, time + hopTime(now[node.lane], move));
      }
    }
    layer = [...next.values()];
  }
  return null;
}

// --- Generation ---------------------------------------------------------------------------------------------------

const pick = <T>(random: () => number, items: readonly T[]): T => items[randomInt(random, items.length)];

/** Seconds per loop: every value divides CYCLE. The mix never changes: only `haste` makes the traffic faster. */
const PERIODS = {
  calme: { path: [24, 12, 12, 12], stream: [24, 12, 12] },
  vif: { path: [12, 12, 8, 8, 6], stream: [12, 8] },
} as const;

/** Lengths in columns: a small set, so that each length has its own model. */
export const CART_SIZES = [1.5, 2, 2.5] as const;
export const LOG_SIZES = [2.5, 3, 3.5] as const;
/** Seconds between two dives. */
const DIVE_PERIODS = [6, 8] as const;

/** Seconds between two departures the same way. */
const TURN_PERIODS = { calme: [12, 8], vif: [8, 6] } as const;

const kindOf = (random: () => number) => (1 + randomInt(random, 3)) as Kind;

interface MeadowInit {
  trail: number;
  blockCount: number;
  ice?: boolean;
  /** A column to leave free besides the trail. */
  keep?: number;
  /** Columns left open around the trail in a narrow passage. */
  gap?: number;
}

function makeMeadow(random: () => number, { trail, blockCount, ice = false, keep = -1, gap = COLUMNS }: MeadowInit): Meadow {
  const blocks = Array<Kind | 0>(COLUMNS).fill(0);
  for (let i = 0; i < blockCount; i++) {
    const column = randomInt(random, COLUMNS);
    if (column !== trail && column !== keep) blocks[column] = kindOf(random);
  }
  if (gap < COLUMNS) {
    const first = clamp(trail - randomInt(random, gap), 0, COLUMNS - gap);
    for (let column = 0; column < COLUMNS; column++) {
      const within = column >= first && column < first + gap;
      // Whoever flies in from a spring finds an open way to the passage.
      const between = keep >= 0 && column >= Math.min(keep, trail) && column <= Math.max(keep, trail);
      if (within || between) blocks[column] = 0;
      else blocks[column] ||= kindOf(random);
    }
  }
  return { kind: 'meadow', blocks, trail, ice, spring: -1, lantern: -1 };
}

/** One free column for each part of a meadow row that is closed to the others, the part of the trail first. */
export function parts(meadow: Meadow): number[] {
  const { blocks, spring, trail } = meadow;
  const found = [trail];
  for (let column = 0; column < COLUMNS; column++) {
    if (blocks[column] || column === spring) continue;
    // On ice, a cell that one reaches from a part does not always lead back to it: what counts is where one can go from it.
    if (!walk(meadow, column).some((way) => found.includes(way))) found.push(column);
  }
  return found;
}

/** Opens a way from every part of a meadow row to the next one: nobody walks into a pocket and has to turn back. */
function link(before: Meadow, after: Meadow): void {
  const blocks = after.blocks as (Kind | 0)[];
  for (const part of parts(before)) {
    const ways = walk(before, part);
    if (!ways.some((column) => !blocks[column])) blocks[ways[ways.length >> 1]] = 0;
  }
}

/** Adds what is found on a finished meadow row. Only the last meadow before the lanes can have a spring. */
function dress(random: () => number, meadow: Meadow, springs: number, lanterns: number, chained = -1): void {
  if (springs > 0 && random() < springs) {
    const free = openColumns(meadow).filter((column) => column !== meadow.trail);
    // One spring after the other in the same column: a chain of leaps.
    if (free.length > 0) meadow.spring = free.includes(chained) && random() < 0.6 ? chained : pick(random, free);
  }
  if (random() < lanterns) meadow.lantern = pick(random, openColumns(meadow));
}

/** Something to send flying for the giant that comes out of a seed: a bare meadow just after it gets one thing at its side. Without a draw: what comes later stays the same. */
function furnish({ rare }: World, { blocks, trail, spring, lantern }: Meadow, index: number, keep = -1): void {
  if (index > rare.sown + SEEDS.around || blocks.some((block) => block > 0)) return;
  const column = trail < COLUMNS / 2 ? LAST : 0;
  if (![spring, lantern, keep].includes(column)) (blocks as (Kind | 0)[])[column] = 1;
}

interface LaneInit {
  kind: Lane['kind'];
  pace: Pace;
  haste: number;
  direction: 1 | -1;
  /** From 0 to 1. */
  level: number;
  /** From 0 to 1: how much of the slope after the first rows is behind. */
  climb: number;
  /** One slow lane with much room: a new idea is first met like this. */
  gentle: boolean;
  /** As many carts as the lane can hold. */
  crowded: boolean;
}

function makeLane(random: () => number, course: Course, { kind, pace, haste, direction, level, climb, gentle, crowded }: LaneInit): Lane {
  const path = kind === 'path';
  const loop = pick(random, crowded ? [16, 18] : [14, 16, 18]);
  const belt = path && random() < (course.belts ?? 0);
  const ice = path && random() < (course.ice ?? 0);
  const turns = path && course.turns ? random() < course.turns : false;
  // A belt goes at the speed of a stream, because the hero has to leave it in time. So do carts that catch up a halt.
  const periods: readonly number[] = PERIODS[pace][belt || turns ? 'stream' : kind];
  const period = gentle ? periods[0] : pick(random, periods);
  const more = !belt && (climb > 0 || loop > 14) && (crowded || random() < level);
  const most = loop > 16 && (crowded || random() < climb) ? 4 : 3;
  // Further on, some streams carry one log less.
  const count = path ? (more && !gentle ? most : 2) : (loop > 16 ? 4 : 3) - (random() < climb * 0.6 ? 1 : 0);
  const gap = path ? 2.8 : 1.2;
  const sizes = Array.from({ length: count }, () =>
    path ? pick(random, CART_SIZES.filter((size) => size <= loop / count - gap)) : pick(random, LOG_SIZES.filter((size) => size <= loop / count - gap)));
  const shares = sizes.map(() => 0.2 + random());
  const slack = loop - count * gap - sizes.reduce((sum, size) => sum + size, 0);
  const total = shares.reduce((sum, share) => sum + share, 0);
  let edge = random() * loop;
  const items = sizes.map((size, i): Item => {
    const at = (edge + size / 2) % loop;
    edge += size + gap + (slack * shares[i]) / total;
    const dives = !path && random() < (course.dives ?? 0);
    const every = (gentle ? DIVE_PERIODS[1] : pick(random, DIVE_PERIODS)) / haste;
    return { at, size, cargo: path ? kindOf(random) : 0, dive: dives ? { period: every, at: random() * every } : null };
  });
  const lane: Lane = { kind, velocity: ((direction * loop) / period) * haste, loop, items, ice, belt, haste };
  if (turns) {
    const every = pick(random, TURN_PERIODS[pace]) / haste;
    lane.beat = { kind: 'turns', period: every, at: random() * every };
  }
  return lane;
}

/** How many lanes in a row, at most, besides the first one. */
const LONGEST: Readonly<Record<Idea, number>> = { calm: 0, river: 4, road: 4, springs: 0, twist: 3, veil: 3, narrow: 2, crowd: 3 };
/** Chance of a path rather than a stream. */
const PATHS: Readonly<Record<Idea, number>> = { calm: 0.5, river: 0.06, road: 0.94, springs: 0.6, twist: 0.5, veil: 0.6, narrow: 0.5, crowd: 0.9 };

/** The rule of the world: at every occasion in its own chapter, now and then in the others. */
const courseIn = (course: Course, chapter: Chapter): Course =>
  !isAbout(chapter, 'twist') ? course : { ...course, ice: course.ice && 1, belts: course.belts && 0.95, dives: course.dives && 0.9, turns: course.turns && 0.9 };
const springsIn = (course: Course, chapter: Chapter) => (isAbout(chapter, 'springs') ? 0.95 : (course.springs ?? 0));
const lanternsIn = (chapter: Chapter) => (chapter.idea === 'calm' ? 0.6 : 0.34);
/** Columns left open in a narrow passage: more of them where the hero comes out of the traffic. */
const gapIn = (random: () => number, chapter: Chapter, gentle: boolean, level: number, landing: boolean) =>
  !isAbout(chapter, 'narrow') ? COLUMNS : gentle || landing ? 6 - Math.round(level) : random() < level ? 2 : 3;
const blocksIn = (random: () => number, chapter: Chapter, level: number) =>
  randomInt(random, chapter.idea === 'calm' ? 3 : 3 + Math.round(level * 3) + (isAbout(chapter, 'crowd') ? 1 : 0));

/** A giant starts among many things. */
const levelIn = ({ mode, pace }: World, index: number) => (mode === 'geant' ? clamp(levelAt(index, pace), 0.6, 0.75) : levelAt(index, pace));
const isGentle = ({ mode }: World, chapter: Chapter, index: number) => mode === 'balade' && chapter.first && index - chapter.from < 2;

/** From these rows on, the next obstacle of the world is met: alone and slowly. The first two before row 25. */
const DEBUTS = [8, 15, 22, 29] as const;
/** Springs wait until then: one of them throws the hero over a single lane, and so over what it has to learn. */
const isLearning = ({ mode, course, met }: World, index: number) => mode === 'balade' && met < (course.traps?.length ?? 0) && index + 7 >= DEBUTS[met];
/** Chance that a group is about an obstacle of the world, once it has been met. */
const trapsIn = (chapter: Chapter) => (isAbout(chapter, 'twist') ? 0.4 : 0.6);

/** One group of lanes and the meadow after it, checked by the planner. */
function makeSection(random: () => number, world: World, chapter: Chapter, springs: number): Row[] {
  const { pace, course, rows } = world;
  const index = rows.length;
  const before = rows[index - 1] as Meadow;
  const level = levelIn(world, index);
  const climb = world.mode === 'geant' ? 0 : climbAt(index, pace);
  const haste = course.steady ?? hasteAt(index, pace);
  // A spring flies over one lane and lands on the meadow behind it.
  const spring = before.spring;
  const { traps = [] } = course;
  const debut = spring < 0 && world.mode === 'balade' && world.met < traps.length && index >= DEBUTS[world.met] ? traps[world.met] : null;
  const gentle = debut !== null || isGentle(world, chapter, index);
  const crowded = isAbout(chapter, 'crowd');
  const local = courseIn(course, chapter);
  const paths = PATHS[chapter.idea];
  const wide = chapter.idea === 'river' || chapter.idea === 'road';
  // The lively pace goes one lane further, and one more after the climb.
  const lively = pace === 'vif' ? 1 : 0;
  const most = LONGEST[chapter.idea] && LONGEST[chapter.idea] + climb * (1 + lively);
  const longest = gentle ? 0 : wide ? 1 + Math.round(level * (most - 1 + lively)) : Math.round(level * most);
  const shortest = level < 0.2 || gentle || !wide ? 1 : 2;
  const starts = parts(before);
  const ways = starts.map((trail) => walk(before, trail));
  /** Its passages rarely fit the row before at once: it is tried again rather than another one. */
  let held: TrapKind | null = null;
  let firstTrap = debut;
  const room = world.goal !== null ? world.goal - index : Infinity;
  for (let attempt = 0; attempt < (debut === 'shades' || debut === 'gutters' || debut === 'signs' ? 90 : debut ? 30 : 8); attempt++) {
    const trap: TrapKind | null = firstTrap ?? held ?? (spring < 0 && !gentle && world.met > 0 && random() < trapsIn(chapter) ? pick(random, traps.slice(0, world.met)) : null);
    const lanes: Lane[] = trap ? makeTrap(random, trap, { pace, haste, level, gentle, past: trap === 'mimes' ? rows.filter((row) => row.kind !== 'meadow' && row.trap?.mime).length : 0 }) : [];
    if (lanes.length > room) {
      if (trap === firstTrap) firstTrap = null;
      continue;
    }
    // Whoever is blown back by the sleeper lands on the ground.
    const alone = trap === 'shades' || trap === 'gutters' || trap === 'naps' || trap === 'mimes';
    if (alone || trap === 'cracks' || trap === 'crates') held = trap;
    // An obstacle comes with one lane less, and three burning rows alone.
    // From each thin block, one can go back, or to a thick one, or up to the ground behind: that one is then free, and nothing else comes in between.
    const closed = trap === 'cracks' ? before.blocks.flatMap((block, column) => (block && !lanes[0].trap!.cells.some((thick) => Math.abs(thick.column - column) < 2) ? [column] : [])) : [];
    const rawCount = trap ? (gentle || alone || closed.length > 0 ? 0 : randomInt(random, 1 + Math.min(2, longest))) : spring < 0 ? Math.max(shortest, 1 + randomInt(random, longest + 1)) : 1;
    const count = Math.min(rawCount, room - lanes.length);
    let direction: 1 | -1 = random() < 0.5 ? 1 : -1;
    let kind: Lane['kind'] = random() < paths ? 'path' : 'stream';
    for (let i = 0; i < count; i++) {
      const lane = makeLane(random, local, { kind, pace, haste, direction, level, climb, gentle, crowded });
      // Before the obstacle or after it.
      // One waits on the ice for what comes behind it.
      if (trap && trap !== 'cracks' && random() < 0.5) lanes.unshift(lane);
      else lanes.push(lane);
      if (random() < 0.4) kind = random() < paths ? 'path' : 'stream';
      if (random() < 0.75) direction = direction === 1 ? -1 : 1;
    }
    let trail = randomInt(random, COLUMNS);
    if (trail === spring) trail = (trail + 1) % COLUMNS;
    const isGoal = world.goal !== null && index + lanes.length === world.goal;
    const after = makeMeadow(random, isGoal
      ? { trail, keep: spring, blockCount: 0 }
      : { trail, keep: spring, blockCount: gentle ? randomInt(random, 2) : blocksIn(random, chapter, level), gap: gapIn(random, chapter, gentle, level, true) });
    // From a thick block one can always go back: nothing stands before it, nor behind it.
    if (trap === 'cracks' && lanes[0].trap!.cells.some(({ column }) => before.blocks[column])) continue;
    // Nothing stands behind a gate or a passage: there is no way aside in it.
    const { trap: last } = lanes[lanes.length - 1];
    const clear = last && (last.kind === 'gates' || last.kind === 'cracks' || isWalled(last));
    if (clear) for (const column of [...last.cells.map((cell) => cell.column), ...closed]) (after.blocks as (Kind | 0)[])[column] = 0;
    // Dressed before the check: a spring closes the way along its row. No spring where a leap would overshoot the finish.
    if (!isGoal) {
      dress(random, after, world.goal === null || index + lanes.length <= world.goal - 2 ? springs : 0, lanternsIn(chapter), spring);
      if (!clear) furnish(world, after, index + lanes.length, spring);
    }
    // Whoever flies in has to reach the trail of the row, or the next spring.
    if (spring >= 0 && spring !== after.spring && !entryColumns(after).includes(spring)) continue;
    // A passage that nobody can reach, or that leads nowhere: known at once, without a search that takes time on a phone.
    const passes = (columns: readonly number[], lane: Lane) => !isWalled(lane.trap) || columns.some((column) => !isWall(lane.trap!, column));
    if (!passes(entryColumns(after), lanes[lanes.length - 1]) || !ways.every((columns) => passes(columns, lanes[0]))) continue;
    // From every part of the row before: whoever lands anywhere can go on. With all the turnstiles across, which is enough for every other position: where one is
    // open, one waits for as long as a push takes.
    const shut = lanes.map((lane) => (lane.trap?.kind === 'stiles' ? { ...lane, trap: { ...lane.trap, cells: lane.trap.cells.map((cell) => ({ ...cell, across: true })) } } : lane));
    if (starts.every((trail) => findCrossing({ ...before, trail }, shut, after))) {
      if (firstTrap && trap === firstTrap) world.met++;
      return [...lanes, after];
    }
  }
  // One slow cart and a clear meadow: always open straight ahead, from everywhere.
  const cart: Item = { at: 0, size: 1.5, cargo: 1, dive: null };
  return [
    { kind: 'path', velocity: (14 / 12) * haste, loop: 14, items: [cart], ice: false, belt: false, haste },
    makeMeadow(random, { trail: before.trail, blockCount: 0 }),
  ];
}

/** Meadow rows added after a group: a rest in a calm chapter, a passage in a narrow one, less and less elsewhere. */
const extraIn = (random: () => number, chapter: Chapter, level: number) =>
  chapter.idea === 'calm' || isAbout(chapter, 'narrow') ? randomInt(random, 3) : random() < 0.75 - level * 0.5 ? randomInt(random, 3) : 0;

/** Puts a kite or a seed on the way, in a calm chapter only: whoever does not want it walks around it. None in the last 15 rows of a level. */
function placeGifts(world: World, chapter: Chapter, from: number): void {
  const { rows, rare, random, goal } = world;
  if (chapter.idea !== 'calm' || world.mode === 'geant') return;
  const limit = goal === null ? rows.length : Math.min(rows.length, goal - FLIGHT.rows);
  for (let index = Math.max(from, Math.min(rare.kite, rare.seed)); index < limit; index++) {
    const row = rows[index];
    if (row.kind !== 'meadow') continue;
    // Not where a spring throws the hero: one takes a kite because one wants to.
    const thrower = rowAt(world, index - 2);
    const thrown = thrower.kind === 'meadow' ? thrower.spring : -1;
    const free = openColumns(row).filter((column) => column !== row.lantern && column !== thrown);
    if (free.length < 2) continue;
    // The seed first when both could come: it is the rarer one.
    const kind = index >= rare.seed ? 'seed' : 'kite';
    row.gift = { kind, column: pick(random, free) };
    if (kind === 'seed') rare.sown = index;
    const [mine, other, { least, spread }] = kind === 'seed' ? (['seed', 'kite', SEEDS] as const) : (['kite', 'seed', KITES] as const);
    rare[mine] = index + least + randomInt(random, spread);
    rare[other] = Math.max(rare[other], index + SEEDS.apart);
    return;
  }
}

/** Extends the course. It depends only on the seed, the world and the pace, never on how the player moves. */
export function ensureRows(world: World, count: number): void {
  const { rows, random, course, outline, goal } = world;
  while (rows.length < count) {
    if (goal !== null && rows.length >= goal) {
      const last = rows[rows.length - 1] as Meadow;
      rows.push(makeMeadow(random, { trail: last.trail, blockCount: 0 }));
      continue;
    }
    const chapter = nextChapter(outline, random, rows.length);
    const level = levelIn(world, rows.length);
    const extra = extraIn(random, chapter, level);
    const springs = world.mode === 'geant' || isLearning(world, rows.length) ? 0 : springsIn(course, chapter);
    const gentle = isGentle(world, chapter, rows.length);
    const from = rows.length;
    rows.push(...makeSection(random, world, chapter, extra === 0 ? springs : 0));
    for (let left = extra - 1; left >= 0; left--) {
      if (goal !== null && rows.length >= goal) break;
      const last = rows[rows.length - 1] as Meadow;
      const next = makeMeadow(random, {
        trail: pick(random, openColumns(last)), blockCount: blocksIn(random, chapter, level), ice: random() < (courseIn(course, chapter).ice ?? 0),
        gap: gapIn(random, chapter, gentle, level, false),
      });
      link(last, next);
      dress(random, next, left === 0 && (goal === null || rows.length <= goal - 2) ? springs : 0, lanternsIn(chapter));
      furnish(world, next, rows.length);
      link(last, next);
      rows.push(next);
    }
    placeGifts(world, chapter, from);
  }
}

export function createWorld(random: () => number, pace: Pace, course: Course = {}, mode: Mode = 'balade', goal: number | null = null): World {
  const start = { trail: START_COLUMN, blockCount: 2 };
  const world: World = {
    random, pace, course, mode, goal,
    rows: [makeMeadow(random, start), makeMeadow(random, start)],
    outline: createOutline(Boolean(course.ice || course.belts || course.dives || course.turns), pace, mode === 'geant'),
    time: 0,
    hog: { row: 0, x: START_COLUMN, facing: 'up', hop: null, bump: null, sun: 0, next: null },
    flight: null,
    giant: mode === 'geant' ? { left: GIANT.round, time: GIANT.round, leaving: false } : null,
    thrown: [],
    breaking: [],
    rare: { kite: KITES.first, seed: SEEDS.first, sown: -SEEDS.around },
    met: 0,
    best: 0,
    tally: { hops: 0, landings: 0, lanterns: 0, turns: 0, pushes: 0, blown: 0, cracks: 0, broken: 0, nears: 0, springs: 0, flights: 0, sky: 0, giants: 0, tossed: 0, flown: 0 },
    gathered: new Set(),
    end: null,
  };
  link(world.rows[0] as Meadow, world.rows[1] as Meadow);
  ensureRows(world, LOOKAHEAD);
  // A giant needs room to stand: what was there is no toy that has flown.
  if (mode === 'geant') for (const row of world.rows.slice(0, 2) as Meadow[]) row.blocks = row.blocks.map((block, column) => (Math.abs(column - START_COLUMN) <= GIANT.reach ? 0 : block));
  return world;
}

// --- Play ---------------------------------------------------------------------------------------------------------

export type HopResult = 'started' | 'queued' | 'pushed' | 'blown' | 'blocked' | 'ignored';

/** A cart is just beside `x`: gone by when `side` is 1, about to arrive when it is -1. */
function isNear(row: Row, x: number, time: number, side: 1 | -1): boolean {
  if (row.kind !== 'path' || row.belt) return false;
  const cart = cartAt(row, x, time, side > 0 ? NEAR.behind : NEAR.before);
  return cart !== null && (itemX(row, cart, time) - x) * headingOf(row, time) * side > 0;
}

/** The bits of the course that the player changes are on its rows, as the ice that breaks: what is drawn further on stays the same. */
function turn(world: World, index: number, x: number): void {
  world.rows[index] = turned(world.rows[index] as Lane, Math.round(x), world.time);
  world.tally.turns++;
}

/** A crate leaves the quay for the water in front of it, where it stays. */
function shove(world: World, index: number, column: number): void {
  const { rows, time } = world;
  rows[index] = turned(rows[index] as Lane, column, time);
  rows[index + 1] = floated(rows[index + 1] as Lane, column, time);
  world.breaking.push({ row: index + 1, at: time + SHOVE.slide + SHOVE.fall });
}

/** Seconds that its eyes are open before they see: who presses as they open meant to go before. */
const BLINK = 0.1;

/** A great breath out of the sleeper sends the hero back by one row, and that is all. Where something stands there, it only pushes. */
function blow(world: World): void {
  const { hog } = world;
  const toX = hopTarget(rowAt(world, hog.row - 1), hog.x, 'down', world.time);
  hog.bump = toX === null ? 0 : null;
  if (toX !== null) hog.hop = { fromRow: hog.row, fromX: hog.x, toRow: hog.row - 1, toX, elapsed: 0, time: HOP_TIME, close: false };
  world.tally.blown++;
}

/** Asks for one hop. While in the air, the latest request is kept for the landing. Under a kite, it steers by one column. */
export function requestHop(world: World, direction: Direction): HopResult {
  const { hog, flight } = world;
  if (world.end) return 'ignored';
  if (flight) {
    if (flight.landing || direction === 'up' || direction === 'down') return 'ignored';
    flight.aim = clamp(flight.aim + (direction === 'left' ? -1 : 1), 0, LAST);
    return 'started';
  }
  // Another hop than the one that waits behind a crate.
  if (!hog.hop) hog.next = null;
  // Its time is over at the landing, not at the step after it: a key held down would find the moment between the two, again and again.
  if (world.giant && (world.giant.leaving || world.giant.left === 0)) return 'ignored';
  if (hog.hop) {
    hog.again = hog.next === direction;
    hog.next = direction;
    return 'queued';
  }
  hog.facing = direction;
  if (world.giant) return stride(world, direction);
  const here = rowAt(world, hog.row);
  if (isWatched(here, world.time) && isWatched(here, world.time - BLINK)) {
    blow(world);
    return 'blown';
  }
  const toRow = hog.row + (direction === 'up' ? 1 : direction === 'down' ? -1 : 0);
  const toX = hopTarget(rowAt(world, toRow), hog.x, direction, world.time);
  if (toX === null) {
    hog.bump = 0;
    const to = rowAt(world, toRow);
    if (toRow !== hog.row && isLeaving(to, Math.round(hog.x), world.time)) {
      hog.bump = null;
      hog.next = direction;
      hog.behind = Math.round(hog.x);
      return 'queued';
    }
    const mime = direction === 'up' && mimeOf(to);
    if (mime) {
      const [tired, wall] = [mime.tired + 1, to as Lane];
      world.rows[toRow] = led(tired < WEARY ? wall : { ...wall, trap: { ...wall.trap!, cells: [] } }, { ...mime, tired, turned: tired < WEARY ? mime.turned : world.time });
      if (tired < WEARY) return 'blocked';
      world.tally.pushes++;
      return 'pushed';
    }
    if (toRow !== hog.row && to.kind !== 'meadow' && isAcross(to.trap, Math.round(hog.x))) {
      if (to.trap!.kind === 'crates') shove(world, toRow, Math.round(hog.x));
      else turn(world, toRow, hog.x);
      world.tally.pushes++;
      return 'pushed';
    }
    return 'blocked';
  }
  hog.bump = null;
  const to = rowAt(world, toRow);
  const close = toRow !== hog.row && isNear(rowAt(world, hog.row), hog.x, world.time, -1);
  hog.hop = { fromRow: hog.row, fromX: hog.x, toRow, toX, elapsed: 0, time: hopTime(to, direction), close };
  world.tally.hops++;
  // The beetle takes its step together with the hero.
  const mime = toRow === hog.row ? mimeOf(world.rows[toRow + 1]) : undefined;
  if (mime) world.rows[toRow + 1] = led(world.rows[toRow + 1] as Lane, mimed(mime, toX - hog.x, world.time));
  return 'started';
}

/** The hop of a giant: nothing is in its way but the two sides, the start and the finish. */
function stride(world: World, direction: Direction): HopResult {
  const { hog } = world;
  const side = direction === 'left' ? -GIANT.side : direction === 'right' ? GIANT.side : 0;
  const toX = clamp(Math.round(hog.x) + side, 1, LAST - 1);
  const raw = Math.max(0, hog.row + (direction === 'up' ? GIANT.rows : direction === 'down' ? -GIANT.rows : 0));
  const toRow = world.goal !== null ? Math.min(world.goal, raw) : raw;
  if (toRow === hog.row && Math.abs(toX - hog.x) < 0.5) {
    hog.bump = 0;
    return 'blocked';
  }
  hog.bump = null;
  hog.hop = { fromRow: hog.row, fromX: hog.x, toRow, toX, elapsed: 0, time: GIANT.hop, close: false };
  world.tally.hops++;
  return 'started';
}

function toss(world: World, what: Thrown['what'], row: number, x: number, cargo: Kind, lane: Lane | null, size = 1): void {
  const { hog, thrown, tally } = world;
  tally.flown++;
  // Away from the giant, each a little further or nearer than the one before.
  const away = x === hog.x ? (tally.flown % 2 ? 1 : -1) : Math.sign(x - hog.x);
  thrown.push({
    what, row, x, cargo, size, at: world.time, reach: away * (1.1 + (tally.flown % 4) * 0.45), belt: lane?.belt ?? false, backwards: lane !== null && lane.velocity < 0,
  });
  if (thrown.length > MOST_THROWN) thrown.shift();
}

/** `all` takes everything in view on the row. */
function isHit(lane: Lane, item: Item, time: number, x: number, reach: number, all: boolean): boolean {
  const at = itemX(lane, item, time);
  return all ? at > -1.5 && at < LAST + 1.5 : Math.abs(at - x) < reach + item.size / 2;
}

/** Sends away what stands near a giant: `whole` for all of the row under its feet. What floats stays: one must get back. Returns how many things flew. */
function clear(world: World, reach: number, whole: boolean): number {
  const { hog, time, tally } = world;
  const { flown } = tally;
  for (let index = Math.max(0, hog.row - 1); index <= hog.row + 1; index++) {
    const row = rowAt(world, index);
    const all = whole && index === hog.row;
    if (row.kind === 'meadow') {
      const blocks = row.blocks as (Kind | 0)[];
      for (let column = 0; column < COLUMNS; column++) {
        const block = blocks[column];
        if (!block || (!all && Math.abs(column - hog.x) > reach)) continue;
        blocks[column] = 0;
        toss(world, 'block', index, column, block, null);
      }
    } else if (row.trap?.kind === 'crates') {
      // Its foot sends all the crates into the water: they carry whoever comes back.
      if (whole) for (const { column, across } of row.trap.cells) if (across) shove(world, index, column);
    } else if (sleeperOf(row)) {
      // It wakes for good, and runs away with its three rows.
      let from = index;
      while (sleeperOf(world.rows[from - 1])) from--;
      for (let i = from; whole && sleeperOf(world.rows[i]); i++) {
        const lane = world.rows[i] as Lane;
        lane.trap = { ...lane.trap!, cells: lane.trap!.cells.map((cell) => ({ ...cell, turned: time })) };
      }
    } else if (isWalled(row.trap)) {
      // Where it lands, a wall under its feet or beside them flies, whole. The carpets go on, over everybody.
      const { trap } = row;
      if (!whole || trap.cells.length === 0) continue;
      for (let column = 0; column < COLUMNS; column++) if (isWall(trap, column)) toss(world, 'block', index, column, 3, null);
      row.trap = { ...trap, cells: [], mime: trap.mime && { ...trap.mime, turned: time } };
    } else if (row.kind === 'path') {
      let hits = 0;
      for (let i = 0; i < row.items.length; i++) {
        const item = row.items[i];
        if (!isHit(row, item, time, hog.x, reach, all)) continue;
        hits++;
        toss(world, 'cart', index, itemX(row, item, time), item.cargo || 1, row, item.size);
      }
      if (hits > 0) row.items = row.items.filter((item) => !isHit(row, item, time, hog.x, reach, all));
    }
  }
  return tally.flown - flown;
}

/**
 * Columns of a meadow row from which one can go on. The proof of the course does not hold any more where a giant has cleared the
 * ground: on ice, a missing crate makes a slide longer.
 */
function waysOn(world: World, index: number): number[] {
  const { rows } = world;
  const row = rows[index] as Meadow;
  if (world.goal !== null && index >= world.goal) return landings(row);
  const end = rows.findIndex((other, i) => i > index && other.kind === 'meadow');
  const after = rows[end] as Meadow;
  const next = end === index + 1 ? waysOn(world, end) : [];
  const known = new Map<string, boolean>();
  return landings(row).filter((column) => {
    const before = { ...row, trail: column };
    const open = openColumns(before);
    const part = open.join();
    let on = known.get(part);
    if (on === undefined) {
      on = end === index + 1 ? open.some((one) => next.includes(one)) : findCrossing(before, rows.slice(index + 1, end) as Lane[], after) !== null;
      known.set(part, on);
    }
    return on;
  });
}

/** The end of a giant: one more leap, to the nearest cell of this meadow or of a next one from which a way goes on. */
function leave(world: World, giant: Giant): void {
  const { hog } = world;
  if (world.mode === 'geant') {
    world.end = { cause: 'time', elapsed: END_TIME };
    return;
  }
  let toRow = hog.row;
  let cells: number[] = [];
  for (; ; toRow++) {
    ensureRows(world, toRow + LOOKAHEAD);
    if (rowAt(world, toRow).kind === 'meadow') cells = waysOn(world, toRow);
    if (cells.length > 0) break;
  }
  giant.leaving = true;
  hog.facing = 'up';
  hog.next = null;
  hog.hop = { fromRow: hog.row, fromX: hog.x, toRow, toX: nearest(cells, hog.x), elapsed: 0, time: GIANT.leap, close: false };
}

/** Lanterns within reach of a giant, on the rows it has just landed on. */
function gatherAll({ hog, rows, gathered, tally }: World): void {
  for (let index = Math.max(0, hog.row - 1); index <= hog.row; index++) {
    const row = rows[index];
    if (row.kind !== 'meadow' || row.lantern < 0 || Math.abs(row.lantern - hog.x) > GIANT.near || gathered.has(index)) continue;
    gathered.add(index);
    tally.lanterns++;
  }
}

/** Rolls the hedgehog up when a cart touches it or when no log carries it. */
function settle(world: World, landing: boolean): void {
  const { hog } = world;
  const row = rowAt(world, hog.row);
  if (row.kind !== 'meadow' && row.trap?.kind === 'shades' && hog.sun >= row.trap.hot) {
    world.end = { cause: 'cart', elapsed: 0 };
  } else if (row.kind !== 'meadow' && isStruck(row, hog.x, world.time)) {
    world.end = { cause: row.kind === 'path' ? 'cart' : 'water', elapsed: 0 };
  } else if (row.kind === 'path' && cartAt(row, hog.x, world.time)) {
    world.end = { cause: 'cart', elapsed: 0 };
  } else if (row.kind === 'path') {
    if (landing && isNear(row, hog.x, world.time, 1)) world.tally.nears++;
  } else if (row.kind === 'stream') {
    const log = logAt(row, hog.x, world.time, landing ? LOG_CATCH : LOG_GRIP);
    if (!log) {
      world.end = { cause: 'water', elapsed: 0 };
      return;
    }
    const { trap } = row;
    if (trap?.kind === 'cracks' && !log.dive && !isThick(trap, log)) {
      // It carries for `hot` seconds more, whether the hero stays or not.
      row.items = row.items.map((item) => (item === log ? { ...item, dive: { period: FOREVER, at: world.time, under: FOREVER - trap.hot } } : item));
      world.tally.cracks++;
      world.breaking.push({ row: hog.row, at: world.time + trap.hot });
    }
    if (landing) {
      // A landing just past the end of the log is pulled onto it.
      const centre = itemX(row, log, world.time);
      hog.x = clamp(clamp(hog.x, centre - log.size / 2, centre + log.size / 2), 0, LAST);
    }
  }
}

const nearest = (columns: readonly number[], x: number) => columns.reduce((best, column) => (Math.abs(column - x) < Math.abs(best - x) ? column : best));

/** Free columns of a meadow row where the hero can come down. From each of them, a way goes on: see `makeSection`. */
const landings = (row: Row): number[] =>
  row.kind === 'meadow' ? Array.from({ length: COLUMNS }, (_, column) => column).filter((column) => !row.blocks[column] && column !== row.spring && column !== row.gift?.column) : [];

/** Ends a level on entering its finish row. */
function finish(world: World): boolean {
  if (world.goal === null || world.hog.row < world.goal) return false;
  world.hog.row = world.goal;
  world.hog.next = null;
  world.best = Math.max(world.best, world.goal);
  world.end = { cause: 'goal', elapsed: 0 };
  return true;
}

function takeOff(world: World): void {
  const { hog, tally } = world;
  const fromRow = hog.row;
  let toRow = world.goal !== null ? Math.min(world.goal, fromRow + FLIGHT.rows) : fromRow + FLIGHT.rows;
  for (;;) {
    ensureRows(world, toRow + LOOKAHEAD);
    if (landings(rowAt(world, toRow)).length > 0) break;
    toRow++;
  }
  const time = clamp((toRow - fromRow) / FLIGHT.speed, FLIGHT.least, FLIGHT.most);
  // The last one is left behind before the cell is shown.
  const first = fromRow + 2.4;
  const last = fromRow + ((toRow - fromRow) * (time - FLIGHT.warn - 0.3)) / time;
  // It depends on the row alone: no draw here, since the course must not depend on how one plays.
  const phase = ((fromRow * 73) % 97) / 15;
  world.flight = {
    fromRow, toRow, elapsed: 0, time, row: fromRow, x: hog.x, aim: hog.x, landing: false,
    lanterns: last > first ? Array.from({ length: FLIGHT.lanterns }, (_, i) => ({
      row: first + ((last - first) * i) / (FLIGHT.lanterns - 1), x: LAST / 2 + 2.3 * Math.sin(phase + i * 0.68), taken: false,
    })) : [],
  };
  hog.facing = 'up';
  hog.next = null;
  tally.flights++;
}

function soar(world: World, flight: Flight, dt: number): void {
  const { hog, tally } = world;
  flight.elapsed = Math.min(flight.time, flight.elapsed + dt);
  if (!flight.landing && flight.time - flight.elapsed <= FLIGHT.warn) {
    flight.landing = true;
    flight.aim = nearest(landings(rowAt(world, flight.toRow)), flight.x);
  }
  flight.x += clamp(flight.aim - flight.x, -FLIGHT.steer * dt, FLIGHT.steer * dt);
  flight.row = flight.fromRow + ((flight.toRow - flight.fromRow) * flight.elapsed) / flight.time;
  for (let i = 0; i < flight.lanterns.length; i++) {
    const lantern = flight.lanterns[i];
    if (lantern.taken || Math.abs(lantern.row - flight.row) > 0.45 || Math.abs(lantern.x - flight.x) > FLIGHT.reach) continue;
    lantern.taken = true;
    tally.lanterns++;
    tally.sky++;
  }
  hog.row = Math.floor(flight.row);
  hog.x = flight.x;
  if (flight.elapsed < flight.time - 1e-6) return;
  world.flight = null;
  hog.row = flight.toRow;
  hog.x = flight.aim;
  tally.landings++;
  world.best = Math.max(world.best, hog.row);
  ensureRows(world, hog.row + LOOKAHEAD);
  if (finish(world)) return;
  gather(world, hog.x);
}

/** Takes the lantern of a meadow row, when it lies between `from` and the hero. */
function gather(world: World, from: number): void {
  const { hog, gathered, tally } = world;
  const { lantern } = rowAt(world, hog.row) as Meadow;
  if (lantern < 0 || lantern < Math.min(from, hog.x) || lantern > Math.max(from, hog.x) || gathered.has(hog.row)) return;
  gathered.add(hog.row);
  tally.lanterns++;
}

/** Gathers the lantern of a meadow row, on the way of a slide too, then lets a spring, a kite or a seed take the hero. */
function arrive(world: World, hop: Hop): void {
  const { hog, tally } = world;
  const row = rowAt(world, hog.row);
  if (row.kind !== 'meadow') return;
  const from = hop.fromRow === hop.toRow ? hop.fromX : hop.toX;
  gather(world, from);
  if (row.gift && row.gift.column >= Math.min(from, hog.x) && row.gift.column <= Math.max(from, hog.x)) {
    const { kind } = row.gift;
    delete row.gift;
    hog.next = null;
    if (kind === 'kite') {
      takeOff(world);
    } else {
      world.giant = { left: GIANT.time, time: GIANT.time, leaving: false };
      tally.giants++;
      hog.x = clamp(hog.x, 1, LAST - 1);
      tally.tossed += clear(world, GIANT.reach, false);
    }
    return;
  }
  if (row.spring !== hog.x) return;
  hog.facing = 'up';
  // A hop asked during a flight waits for the end of the last one. One asked before the first spring was meant for the row of
  // the spring: two rows further, it would be a leap in the dark.
  if (hop.time !== SPRING_TIME) hog.next = null;
  const toRow = world.goal !== null ? Math.min(world.goal, hog.row + 2) : hog.row + 2;
  hog.hop = { fromRow: hog.row, fromX: hog.x, toRow, toX: hog.x, elapsed: 0, time: SPRING_TIME, close: false };
  tally.springs++;
}

export function stepWorld(world: World, dt: number): void {
  const { hog } = world;
  if (world.end) {
    world.end.elapsed = Math.min(END_TIME, world.end.elapsed + dt);
    return;
  }
  world.time += dt;
  const { breaking } = world;
  for (let i = breaking.length - 1; i >= 0; i--) {
    if (breaking[i].at > world.time) continue;
    // Three rows behind the hero are always on the screen.
    if (Math.abs(breaking[i].row - hog.row) <= 3) world.tally.broken++;
    breaking.splice(i, 1);
  }
  if (world.flight) {
    soar(world, world.flight, dt);
    return;
  }
  if (hog.bump !== null) {
    hog.bump += dt;
    if (hog.bump >= BUMP_TIME) hog.bump = null;
  }
  const { giant } = world;
  // The minute of a round begins with the first hop.
  if (giant && !giant.leaving && world.tally.hops > 0) giant.left = Math.max(0, giant.left - dt);
  if (!hog.hop) {
    if (giant) {
      // What comes against its feet flies too, but only a hop scores: nothing is won by waiting.
      if (world.tally.hops > 0) clear(world, GIANT.near, false);
      if (giant.left === 0) leave(world, giant);
      return;
    }
    const row = rowAt(world, hog.row);
    // At the edge of the view the hedgehog trots in place on the log until the log has gone by.
    if (row.kind !== 'meadow') hog.x = clamp(hog.x + carry(row, world.time - dt, world.time), 0, LAST);
    hog.sun = warmed(row, hog.x, world.time, hog.sun, dt);
    settle(world, false);
    // The crate has left the quay: the hop that was asked behind it goes on. Where a belt has carried the hero to another column, it is forgotten.
    if (Math.round(hog.x) !== hog.behind) hog.next = null;
    const { next } = hog;
    if (next && !world.end && !isLeaving(rowAt(world, hog.row + 1), Math.round(hog.x), world.time)) {
      hog.next = null;
      requestHop(world, next);
    }
    return;
  }
  const { hop } = hog;
  hop.elapsed += dt;
  if (hop.elapsed < hop.time - 1e-6) return;
  hog.row = hop.toRow;
  hog.x = hop.toX;
  hog.hop = null;
  hog.sun = warmed(rowAt(world, hog.row), hog.x, world.time, hog.sun, 0);
  world.tally.landings++;
  if (giant) {
    world.best = Math.max(world.best, hog.row);
    ensureRows(world, hog.row + LOOKAHEAD);
    if (finish(world)) {
      world.giant = null;
      return;
    }
    if (giant.leaving) {
      world.giant = null;
      gather(world, hog.x);
    } else {
      world.tally.tossed += clear(world, GIANT.reach, true);
      gatherAll(world);
    }
    const next = hog.next;
    hog.next = null;
    if (next && giant.left > 0) requestHop(world, next);
    return;
  }
  // It turns behind whoever leaves it, by one side or the other.
  const left = rowAt(world, hop.fromRow);
  if (hop.toRow !== hop.fromRow && left.kind !== 'meadow' && left.trap?.kind === 'stiles' && left.trap.cells.length > 0) turn(world, hop.fromRow, hop.fromX);
  settle(world, true);
  if (!world.end) {
    if (hop.close) world.tally.nears++;
    world.best = Math.max(world.best, hog.row);
    if (!finish(world)) arrive(world, hop);
  }
  ensureRows(world, hog.row + LOOKAHEAD);
  const { next, again } = hog;
  hog.next = null;
  hog.again = false;
  // A hop asked in the air, before the eyes of the sleeper opened, is forgotten: nobody is punished for it.
  if (next && !world.end && !isWatched(rowAt(world, hog.row), world.time) && requestHop(world, next) === 'pushed' && again) requestHop(world, next);
}

/** Cuts the last animation short, once it has been understood. */
export function hurry(world: World): void {
  if (world.end && world.end.elapsed >= HURRY_TIME) world.end.elapsed = END_TIME;
}

export const isOver = (world: World): boolean => world.end !== null && world.end.elapsed >= END_TIME;
