/**
 * Rules of Petit Saut: the whole world state, with no DOM and no drawing.
 *
 * Space: `row` grows forward, `x` is measured in columns (column centres are the integers 0 to 8).
 * Every lane is periodic and every period divides CYCLE, so the traffic of a group of lanes repeats exactly.
 * A group that can be crossed once can therefore be crossed again after any wait on the safe meadow before it.
 */
import { randomInt } from '../../core/random';

export const COLUMNS = 9;
const LAST = COLUMNS - 1;
export const START_COLUMN = 4;
/** Seconds in the air. */
export const HOP_TIME = 0.15;
/** Seconds between a bump and the end of the round. */
export const END_TIME = 1.2;
export const BUMP_TIME = 0.16;
/** Seconds after which all lanes are back in the same position. */
export const CYCLE = 24;

/** Half width of the hedgehog against a cart. */
const REACH = 0.25;
/** How far past the end of a log the hedgehog still stands, at rest and when it lands. */
const LOG_GRIP = 0.1;
const LOG_CATCH = 0.3;
/** Items enter and leave this far from column 0, out of sight. */
const LANE_MARGIN = 3;
/** Rows generated ahead of the hedgehog. */
const LOOKAHEAD = 14;

export type Pace = 'calme' | 'vif';
export type Direction = 'up' | 'down' | 'left' | 'right';
export type Block = 'bush' | 'stone' | 'stump';
export type Cargo = 'hay' | 'pumpkins' | 'crates';

export interface Item {
  /** Centre along the loop when the time is 0. */
  at: number;
  /** Length in columns. */
  size: number;
  /** What a cart carries; null for a log. */
  cargo: Cargo | null;
}

export interface Meadow {
  kind: 'meadow';
  blocks: readonly (Block | null)[];
  /** A free column linked to the previous rows. */
  trail: number;
}

export interface Lane {
  kind: 'path' | 'stream';
  /** Columns per second, positive to the right. */
  velocity: number;
  loop: number;
  items: readonly Item[];
}

export type Row = Meadow | Lane;

export interface Hop {
  fromRow: number;
  fromX: number;
  toRow: number;
  toX: number;
  elapsed: number;
}

export interface World {
  readonly random: () => number;
  readonly pace: Pace;
  readonly rows: Row[];
  time: number;
  hog: {
    row: number;
    x: number;
    facing: Direction;
    hop: Hop | null;
    /** Refused hop, for a small nudge. */
    bump: number | null;
    /** One hop asked while in the air. */
    next: Direction | null;
  };
  /** Furthest row reached safely: the score. */
  best: number;
  /** Set when the hedgehog rolls up. The traffic then stands still. */
  end: { cause: 'cart' | 'water'; elapsed: number } | null;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Closed hedge behind the start. */
const HEDGE: Meadow = { kind: 'meadow', blocks: Array<Block>(COLUMNS).fill('bush'), trail: START_COLUMN };

export function rowAt(world: World, index: number): Row {
  return index < 0 ? HEDGE : world.rows[index];
}

/** Centre of an item at a given time, in columns. */
export function itemX(lane: Lane, item: Item, time: number): number {
  const along = (item.at + lane.velocity * time) % lane.loop;
  return (along < 0 ? along + lane.loop : along) - LANE_MARGIN;
}

export function cartAt(lane: Lane, x: number, time: number, margin = 0): Item | null {
  return lane.items.find((item) => Math.abs(itemX(lane, item, time) - x) < item.size / 2 + REACH + margin) ?? null;
}

export function logAt(lane: Lane, x: number, time: number, grip = LOG_GRIP): Item | null {
  return lane.items.find((item) => Math.abs(itemX(lane, item, time) - x) <= item.size / 2 + grip) ?? null;
}

/** Where a hop lands on the row `to`, or null when the way is closed. */
export function hopTarget(to: Row, x: number, direction: Direction): number | null {
  const side = direction === 'left' ? -1 : direction === 'right' ? 1 : 0;
  if (to.kind === 'stream') {
    const target = clamp(x + side, 0, LAST);
    if (side === 0) return target;
    if (Math.abs(target - x) < 0.5) return null;
    return clamp(target + to.velocity * HOP_TIME, 0, LAST);
  }
  const column = Math.max(0, Math.round(x)) + side;
  if (column < 0 || column > LAST) return null;
  return to.kind === 'meadow' && to.blocks[column] ? null : column;
}

/** Free columns that can be walked to from the trail without leaving the meadow row. */
export function openColumns(meadow: Meadow): number[] {
  let first = meadow.trail;
  let last = meadow.trail;
  while (first > 0 && !meadow.blocks[first - 1]) first--;
  while (last < LAST && !meadow.blocks[last + 1]) last++;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

// --- Crossing planner ---------------------------------------------------------------------------------------------

/** The planner moves at most twice a second and keeps this extra distance, so its plans suit a calm player. */
export const PLAN_STEP = 0.5;
const PLAN_MARGIN = 0.2;
const PLAN_CHECK = 0.05;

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
    if (lane.kind === 'path') {
      if (cartAt(lane, x, time, PLAN_MARGIN)) return null;
    } else {
      if (i > 0) x = clamp(x + lane.velocity * PLAN_CHECK, 0, LAST);
      if (!logAt(lane, x, time, LOG_GRIP - PLAN_MARGIN)) return null;
    }
  }
  return x;
}

interface PlanNode {
  lane: number;
  x: number;
  start: number;
  column: number;
  move: PlanMove;
  parent: PlanNode | null;
}

/** Breadth-first search in time over one group of lanes, between two meadow rows. */
export function findCrossing(before: Meadow, lanes: readonly Lane[], after: Meadow): Crossing | null {
  const starts = openColumns(before);
  const goals = new Set(openColumns(after));
  const cycleSteps = Math.round(CYCLE / PLAN_STEP);
  let layer: PlanNode[] = [];
  for (let step = 0; step < cycleSteps * 2; step++) {
    const time = step * PLAN_STEP;
    const next = new Map<number, PlanNode>();
    const enter = (node: PlanNode, landing: number) => {
      const x = stand(lanes[node.lane], node.x, landing, time + PLAN_STEP);
      if (x === null) return;
      const key = node.lane * 1000 + Math.round(x * 10);
      if (!next.has(key)) next.set(key, { ...node, x });
    };
    if (step < cycleSteps) {
      for (const column of starts) {
        const x = hopTarget(lanes[0], column, 'up');
        if (x !== null) enter({ lane: 0, x, start: time, column, move: 'up', parent: null }, time + HOP_TIME);
      }
    }
    for (const node of layer) {
      const base = { lane: node.lane, start: node.start, column: node.column, parent: node };
      const forward = hopTarget(lanes[node.lane + 1] ?? after, node.x, 'up');
      if (forward !== null) {
        if (node.lane + 1 < lanes.length) {
          enter({ ...base, lane: node.lane + 1, x: forward, move: 'up' }, time + HOP_TIME);
        } else if (goals.has(forward)) {
          const moves: PlanMove[] = ['up'];
          for (let at: PlanNode | null = node; at; at = at.parent) moves.unshift(at.move);
          return { column: node.column, start: node.start, moves };
        }
      }
      enter({ ...base, x: node.x, move: 'stay' }, time);
      for (const move of ['left', 'right'] as const) {
        const x = hopTarget(lanes[node.lane], node.x, move);
        if (x !== null) enter({ ...base, x, move }, time + HOP_TIME);
      }
    }
    layer = [...next.values()];
  }
  return null;
}

// --- Generation ---------------------------------------------------------------------------------------------------

const pick = <T>(random: () => number, items: readonly T[]): T => items[randomInt(random, items.length)];

/** Seconds per loop: every value divides CYCLE. */
const PERIODS = {
  calme: { path: [[24, 12], [12, 12, 24, 8]], stream: [[24, 12], [12, 12, 24]] },
  vif: { path: [[12, 8], [12, 8, 8, 6]], stream: [[12], [12, 8]] },
} as const;

/** Full difficulty is reached after this many rows, then stays level. */
const RAMP = 60;

function makeMeadow(random: () => number, trail: number, blockCount: number): Meadow {
  const blocks = Array<Block | null>(COLUMNS).fill(null);
  for (let i = 0; i < blockCount; i++) {
    const column = randomInt(random, COLUMNS);
    if (column !== trail) blocks[column] = pick(random, ['bush', 'stone', 'stump'] as const);
  }
  return { kind: 'meadow', blocks, trail };
}

function makeLane(random: () => number, kind: Lane['kind'], pace: Pace, late: boolean, direction: 1 | -1): Lane {
  const loop = pick(random, [14, 16, 18]);
  const period = pick<number>(random, PERIODS[pace][kind][late ? 1 : 0]);
  const path = kind === 'path';
  const count = path ? (late && loop > 14 ? 3 : 2) : loop > 16 ? 4 : 3;
  const gap = path ? 2.8 : 1.2;
  const [small, large] = path ? [1.6, 2.4] : [2.4, Math.min(3.8, loop / count - gap)];
  const sizes = Array.from({ length: count }, () => small + random() * (large - small));
  const shares = sizes.map(() => 0.2 + random());
  const slack = loop - count * gap - sizes.reduce((sum, size) => sum + size, 0);
  const total = shares.reduce((sum, share) => sum + share, 0);
  let edge = random() * loop;
  const items = sizes.map((size, i): Item => {
    const at = (edge + size / 2) % loop;
    edge += size + gap + (slack * shares[i]) / total;
    return { at, size, cargo: path ? pick(random, ['hay', 'pumpkins', 'crates'] as const) : null };
  });
  return { kind, velocity: (direction * loop) / period, loop, items };
}

/** One group of lanes and the meadow after it, checked by the planner. */
function makeSection(random: () => number, pace: Pace, index: number, before: Meadow): Row[] {
  const progress = Math.min(1, index / RAMP);
  const longest = 1 + Math.round(progress * (pace === 'vif' ? 3 : 2));
  for (let attempt = 0; attempt < 6; attempt++) {
    const lanes: Lane[] = [];
    const count = 1 + randomInt(random, longest);
    let kind: Lane['kind'] = random() < 0.5 ? 'path' : 'stream';
    let direction: 1 | -1 = random() < 0.5 ? 1 : -1;
    for (let i = 0; i < count; i++) {
      lanes.push(makeLane(random, kind, pace, progress >= 0.4, direction));
      if (random() < 0.35) kind = kind === 'path' ? 'stream' : 'path';
      if (random() < 0.75) direction = direction === 1 ? -1 : 1;
    }
    const after = makeMeadow(random, randomInt(random, COLUMNS), randomInt(random, 3 + Math.round(progress * 2)));
    if (findCrossing(before, lanes, after)) return [...lanes, after];
  }
  // One slow cart and a clear meadow: always open straight ahead.
  const cart: Item = { at: 0, size: 1.6, cargo: 'hay' };
  return [{ kind: 'path', velocity: 14 / 12, loop: 14, items: [cart] }, makeMeadow(random, before.trail, 0)];
}

/** Extends the course. It depends only on the seed and the pace, never on how the player moves. */
export function ensureRows(world: World, count: number): void {
  const { rows, random, pace } = world;
  while (rows.length < count) {
    let last = rows[rows.length - 1] as Meadow;
    const section = makeSection(random, pace, rows.length, last);
    rows.push(...section);
    last = section[section.length - 1] as Meadow;
    for (let extra = randomInt(random, 3); extra > 0; extra--) {
      last = makeMeadow(random, pick(random, openColumns(last)), randomInt(random, 5));
      rows.push(last);
    }
  }
}

export function createWorld(random: () => number, pace: Pace): World {
  const rows: Row[] = [makeMeadow(random, START_COLUMN, 2), makeMeadow(random, START_COLUMN, 2)];
  const world: World = {
    random, pace, rows,
    time: 0,
    hog: { row: 0, x: START_COLUMN, facing: 'up', hop: null, bump: null, next: null },
    best: 0,
    end: null,
  };
  ensureRows(world, LOOKAHEAD);
  return world;
}

// --- Play ---------------------------------------------------------------------------------------------------------

export type HopResult = 'started' | 'queued' | 'blocked' | 'ignored';

/** Asks for one hop. While in the air, the latest request is kept for the landing. */
export function requestHop(world: World, direction: Direction): HopResult {
  const { hog } = world;
  if (world.end) return 'ignored';
  if (hog.hop) {
    hog.next = direction;
    return 'queued';
  }
  hog.facing = direction;
  const toRow = hog.row + (direction === 'up' ? 1 : direction === 'down' ? -1 : 0);
  const toX = hopTarget(rowAt(world, toRow), hog.x, direction);
  if (toX === null) {
    hog.bump = 0;
    return 'blocked';
  }
  hog.bump = null;
  hog.hop = { fromRow: hog.row, fromX: hog.x, toRow, toX, elapsed: 0 };
  return 'started';
}

/** Rolls the hedgehog up when a cart touches it or when no log carries it. */
function settle(world: World, landing: boolean): void {
  const { hog } = world;
  const row = rowAt(world, hog.row);
  if (row.kind === 'path' && cartAt(row, hog.x, world.time)) {
    world.end = { cause: 'cart', elapsed: 0 };
  } else if (row.kind === 'stream') {
    const log = logAt(row, hog.x, world.time, landing ? LOG_CATCH : LOG_GRIP);
    if (!log) {
      world.end = { cause: 'water', elapsed: 0 };
    } else if (landing) {
      // A landing just past the end of the log is pulled onto it.
      const centre = itemX(row, log, world.time);
      hog.x = clamp(clamp(hog.x, centre - log.size / 2, centre + log.size / 2), 0, LAST);
    }
  }
}

export function stepWorld(world: World, dt: number): void {
  const { hog } = world;
  if (world.end) {
    world.end.elapsed = Math.min(END_TIME, world.end.elapsed + dt);
    return;
  }
  world.time += dt;
  if (hog.bump !== null) {
    hog.bump += dt;
    if (hog.bump >= BUMP_TIME) hog.bump = null;
  }
  if (!hog.hop) {
    const row = rowAt(world, hog.row);
    // At the edge of the view the hedgehog trots in place on the log until the log has gone by.
    if (row.kind === 'stream') hog.x = clamp(hog.x + row.velocity * dt, 0, LAST);
    settle(world, false);
    return;
  }
  hog.hop.elapsed += dt;
  if (hog.hop.elapsed < HOP_TIME - 1e-6) return;
  hog.row = hog.hop.toRow;
  hog.x = hog.hop.toX;
  hog.hop = null;
  settle(world, true);
  if (!world.end) world.best = Math.max(world.best, hog.row);
  ensureRows(world, hog.row + LOOKAHEAD);
  const next = hog.next;
  hog.next = null;
  if (next && !world.end) requestHop(world, next);
}

export const isOver = (world: World): boolean => world.end !== null && world.end.elapsed >= END_TIME;
