/**
 * Rules of the lagoon, without any drawing. One metre is the diameter of a bubble. `x` goes to the right from the left side, `y` goes
 * down from the reef at low tide; the slingshot stands at `LAUNCH`.
 *
 * Nothing depends on the time a player takes: the tide and the reef count shots. A shot follows the path computed by `trace`, which is
 * also the dotted path of the views, so what is shown is what happens.
 */
import { randomInt } from '../../core/random';
import { LEVELS, type LevelPlan } from './levels';

export const WIDTH = 7;
export const RADIUS = 0.5;
export const ROW = Math.sqrt(3) / 2;
/** More rows than a round can fill. */
export const ROWS = 16;
export const LAUNCH = { x: WIDTH / 2, y: 11 } as const;
/** Foam line: no bubble may hang below it once a shot is over. */
export const LINE = 8.95;
/** At high tide the boat is higher, so the reef is this much nearer: two rows. */
export const RISE = 2 * ROW;

/** The six creatures, then the clam, which no bubble can pop. */
export const KINDS = 6;
export const CLAM = 6;
export const EMPTY = -1;

/** From the vertical, in radians. Positive to the right. */
export const MAX_ANGLE = (76 * Math.PI) / 180;
/** Metres per second. */
export const SPEED = 24;
/** Metres between two points of a path. */
export const STRIDE = 0.05;
const CAPACITY = 2048;
/** Two bubbles meet when their centres are this close: a little less than touching, so that a tight gap lets one through. */
const CONTACT = 0.86;
/** Between two shots tried by `usefulKinds`, in radians. */
const PROBE_STEP = (2 * Math.PI) / 180;

/** Seconds. */
export const SHIFT_TIME = 0.45;
export const CLEAR_TIME = 1.5;
export const END_TIME = 1.7;

export type Difficulty = 'facile' | 'moyen' | 'difficile';
export const DIFFICULTIES: readonly Difficulty[] = ['facile', 'moyen', 'difficile'];
export type Mode = 'voyage' | 'sansfin';

export const STAGE_LENGTH = 5;
export const STAGES = LEVELS.length / STAGE_LENGTH;

/** Spare tries of a voyage. */
export const BUOYS: Record<Difficulty, number> = { facile: 3, moyen: 2, difficile: 1 };
/** Bubbles in the basket, from the number that the careful robot needs at most. */
export const BASKET: Record<Difficulty, (par: number) => number> = {
  facile: (par) => Math.ceil(par * 2.2) + 4,
  moyen: (par) => Math.ceil(par * 1.6) + 2,
  difficile: (par) => Math.ceil(par * 1.2) + 1,
};
/** Endless mode: shots between two rows of the reef, one less every four rows, down to a least. */
const DESCENT: Record<Difficulty, readonly [first: number, least: number]> = { facile: [9, 3], moyen: [7, 3], difficile: [5, 2] };
export const descentAt = (difficulty: Difficulty, rows: number): number => Math.max(DESCENT[difficulty][1], DESCENT[difficulty][0] - Math.floor(rows / 4));
export const ENDLESS_KINDS: Record<Difficulty, number> = { facile: 4, moyen: 5, difficile: 6 };
const ENDLESS_ROWS = 5;
/** Below this many rows, the reef brings new ones at once. */
const ENDLESS_LEAST = 3;

export const POP_POINTS = 10;
export const SPARE_POINTS = 50;
/** One bubble that falls gives 20 points, two give 60, three give 120: a long chain is worth a plan. */
export const fallPoints = (count: number): number => 10 * count * (count + 1);

/** A band of air that pushes the bubbles sideways: the slope of a path changes by `push` for each metre it climbs there. */
export interface Current { top: number; bottom: number; push: number }

/** The bubbles that hang on the reef. */
export interface Board {
  /** `row * WIDTH + column`: a kind, `CLAM` or `EMPTY`. */
  cells: Int8Array;
  /** 0 when the first row has seven places, 1 when it has six. */
  parity: number;
}

export const columnsOf = (parity: number, row: number): number => ((row + parity) % 2 === 0 ? WIDTH : WIDTH - 1);
export const cellX = (parity: number, row: number, column: number): number => column + ((row + parity) % 2 === 0 ? 0.5 : 1);
/** At low tide. Add the `reef` of the state. */
export const cellY = (row: number): number => RADIUS + row * ROW;
const at = (row: number, column: number) => row * WIDTH + column;

/** Calls `visit` for the six places around one, those outside the board left out. */
export function eachNeighbour(parity: number, row: number, column: number, visit: (row: number, column: number) => void): void {
  const shift = (row + parity) % 2 === 0 ? -1 : 0;
  const near = (r: number, c: number) => {
    if (r >= 0 && r < ROWS && c >= 0 && c < columnsOf(parity, r)) visit(r, c);
  };
  near(row, column - 1);
  near(row, column + 1);
  for (const r of [row - 1, row + 1]) {
    near(r, column + shift);
    near(r, column + shift + 1);
  }
}

export interface Path {
  /** Every `STRIDE` metres along the way. */
  readonly x: Float64Array;
  readonly y: Float64Array;
  count: number;
  /** Index of the first point after each rebound. */
  bounces: number[];
  /** Where the bubble will hang. */
  row: number;
  column: number;
}

export const createPath = (): Path => ({
  x: new Float64Array(CAPACITY), y: new Float64Array(CAPACITY), count: 0, bounces: [], row: 0, column: 0,
});

/** Everything that decides of the way of a bubble. */
export interface Course { board: Board; reef: number; currents: readonly Current[] }

function touches({ board: { cells, parity }, reef }: Course, x: number, y: number): boolean {
  const middle = Math.round((y - reef - RADIUS) / ROW);
  for (let row = Math.max(0, middle - 1); row <= middle + 1 && row < ROWS; row++) {
    const dy = y - reef - cellY(row);
    const first = (row + parity) % 2 === 0 ? 0.5 : 1;
    const nearest = Math.round(x - first);
    for (let column = Math.max(0, nearest - 1); column <= nearest + 1 && column < columnsOf(parity, row); column++) {
      if (cells[at(row, column)] === EMPTY) continue;
      const dx = x - first - column;
      if (dx * dx + dy * dy < CONTACT * CONTACT) return true;
    }
  }
  return false;
}

/** The free place nearest to a contact, among those that hold on the reef or on a bubble. */
function findPlace({ board: { cells, parity }, reef }: Course, x: number, y: number, path: Path): void {
  let best = Infinity;
  const middle = Math.round((y - reef - RADIUS) / ROW);
  for (let row = Math.max(0, middle - 2); row <= middle + 2 && row < ROWS; row++) {
    for (let column = 0; column < columnsOf(parity, row); column++) {
      if (cells[at(row, column)] !== EMPTY) continue;
      const distance = Math.hypot(x - cellX(parity, row, column), y - reef - cellY(row));
      if (distance >= best) continue;
      let holds = row === 0;
      eachNeighbour(parity, row, column, (r, c) => {
        if (cells[at(r, c)] !== EMPTY) holds = true;
      });
      if (!holds) continue;
      best = distance;
      path.row = row;
      path.column = column;
    }
  }
}

export const clampAngle = (angle: number): number => Math.min(MAX_ANGLE, Math.max(-MAX_ANGLE, angle));

/** Writes in `path` the way of a bubble shot at `angle`: straight lines, rebounds on the sides, bends in the currents. */
export function trace(course: Course, angle: number, path: Path): Path {
  const { reef, currents } = course;
  let { x, y } = LAUNCH as { x: number; y: number };
  // Metres sideways for each metre up: it only changes in a current, so a bubble always reaches the reef.
  let slope = Math.tan(clampAngle(angle));
  path.count = 0;
  path.bounces.length = 0;
  const add = () => {
    path.x[path.count] = x;
    path.y[path.count++] = y;
  };
  add();
  while (path.count < CAPACITY) {
    const climb = STRIDE / Math.sqrt(1 + slope * slope);
    x += slope * climb;
    y -= climb;
    for (let i = 0; i < currents.length; i++) {
      if (y >= currents[i].top && y <= currents[i].bottom) slope += currents[i].push * climb;
    }
    if (x < RADIUS || x > WIDTH - RADIUS) {
      x = 2 * (x < RADIUS ? RADIUS : WIDTH - RADIUS) - x;
      slope = -slope;
      path.bounces.push(path.count);
    }
    if (y <= reef + RADIUS) {
      y = reef + RADIUS;
      add();
      break;
    }
    add();
    if (touches(course, x, y)) break;
  }
  findPlace(course, x, y, path);
  return path;
}

export interface Spot { row: number; column: number; kind: number }

/** Bubbles of the same creature that touch each other, from one of them, the nearest first. */
export function groupAt({ cells, parity }: Board, row: number, column: number): Spot[] {
  const kind = cells[at(row, column)];
  const group: Spot[] = [];
  if (kind === EMPTY || kind === CLAM) return group;
  const seen = new Set([at(row, column)]);
  group.push({ row, column, kind });
  for (let i = 0; i < group.length; i++) {
    eachNeighbour(parity, group[i].row, group[i].column, (r, c) => {
      if (cells[at(r, c)] !== kind || seen.has(at(r, c))) return;
      seen.add(at(r, c));
      group.push({ row: r, column: c, kind });
    });
  }
  return group;
}

/** Bubbles that no longer hang on the reef, from the lowest to the highest. */
export function looseOf({ cells, parity }: Board): Spot[] {
  const held = new Set<number>();
  const queue: [number, number][] = [];
  const hold = (row: number, column: number) => {
    if (cells[at(row, column)] === EMPTY || held.has(at(row, column))) return;
    held.add(at(row, column));
    queue.push([row, column]);
  };
  for (let column = 0; column < columnsOf(parity, 0); column++) hold(0, column);
  for (let i = 0; i < queue.length; i++) eachNeighbour(parity, ...queue[i], hold);
  const loose: Spot[] = [];
  for (let i = cells.length - 1; i >= 0; i--) {
    if (cells[i] !== EMPTY && !held.has(i)) loose.push({ row: Math.floor(i / WIDTH), column: i % WIDTH, kind: cells[i] });
  }
  return loose;
}

/** Hangs a bubble, then takes away what pops and what falls. */
export function resolve(board: Board, row: number, column: number, kind: number): { popped: Spot[]; fallen: Spot[] } {
  board.cells[at(row, column)] = kind;
  const popped = groupAt(board, row, column);
  if (popped.length < 3) return { popped: [], fallen: [] };
  for (const spot of popped) board.cells[at(spot.row, spot.column)] = EMPTY;
  const fallen = looseOf(board);
  for (const spot of fallen) board.cells[at(spot.row, spot.column)] = EMPTY;
  return { popped, fallen };
}

export const isEmpty = ({ cells }: Board): boolean => cells.every((cell) => cell === EMPTY);

/** Creatures that still hang on the reef, in order. */
export function kindsOn({ cells }: Board): number[] {
  return Array.from({ length: KINDS }, (_, kind) => kind).filter((kind) => cells.includes(kind));
}

const probe = createPath();
/** Creatures that some shot can pop at once: one more of them next to two, where a bubble can go. */
export function usefulKinds(course: Course): number[] {
  const { cells, parity } = course.board;
  const useful = new Set<number>();
  const seen = new Set<number>();
  const last = Math.floor(MAX_ANGLE / PROBE_STEP);
  for (let i = -last; i <= last; i++) {
    const { row, column } = trace(course, i * PROBE_STEP, probe);
    if (seen.has(at(row, column))) continue;
    seen.add(at(row, column));
    const friends = new Map<number, Set<number>>();
    eachNeighbour(parity, row, column, (r, c) => {
      const kind = cells[at(r, c)];
      if (kind === EMPTY || kind === CLAM || useful.has(kind)) return;
      const group = friends.get(kind) ?? new Set<number>();
      for (const spot of groupAt(course.board, r, c)) group.add(at(spot.row, spot.column));
      friends.set(kind, group);
    });
    for (const [kind, group] of friends) if (group.size > 1) useful.add(kind);
  }
  return [...useful].sort((a, b) => a - b);
}

const SIGNS = 'cempto#';

/** Rows as drawn in `levels.ts`: one letter for each bubble, a dot for a free place, spaces left out. */
export function readBoard(rows: readonly string[]): Board {
  const cells = new Int8Array(ROWS * WIDTH).fill(EMPTY);
  rows.forEach((line, row) => {
    const signs = line.replaceAll(' ', '');
    if (signs.length !== columnsOf(0, row)) throw new Error(`Row ${row} has ${signs.length} places: ${line}`);
    [...signs].forEach((sign, column) => {
      if (sign === '.') return;
      const kind = SIGNS.indexOf(sign);
      if (kind < 0) throw new Error(`Unknown bubble: ${sign}`);
      cells[at(row, column)] = kind;
    });
  });
  return { cells, parity: 0 };
}

export const readKinds = (signs: string): number[] => [...signs].map((sign) => SIGNS.indexOf(sign));

/** Where a bubble was when something happened to it, in metres. */
export interface Place { x: number; y: number; kind: number }

export type GameEvent =
  /** A reef is in place, after this number of shots in the round. */
  | { type: 'level'; shots: number }
  | { type: 'shot'; kind: number }
  | { type: 'bounced'; x: number; y: number }
  | { type: 'landed'; row: number; column: number; x: number; y: number; kind: number; from: { x: number; y: number } }
  | { type: 'popped'; places: Place[]; points: number }
  | { type: 'fell'; places: Place[]; points: number }
  | { type: 'swapped' }
  /** The creature in the slingshot had just left the reef: another one takes its place. */
  | { type: 'changed' }
  | { type: 'tide'; high: boolean }
  | { type: 'descended'; rows: number }
  | { type: 'cleared'; points: number }
  | { type: 'retry'; why: Failure }
  | { type: 'over'; won: boolean };
export type Failure = 'basket' | 'line';

export type Phase =
  /** The player can shoot. */
  | 'aim'
  | 'flight'
  /** The tide turns, or the reef comes down by one row. */
  | 'shift'
  | 'cleared'
  | 'failed'
  | 'over';

export interface Tide { low: number; high: number; /** Shots since the last low tide began. */ at: number }

export interface GameState extends Course {
  mode: Mode;
  difficulty: Difficulty;
  phase: Phase;
  /** Seconds since the start of the phase. */
  clock: number;
  /** Index in `LEVELS`; in the endless mode, number of rows that came down. */
  level: number;
  first: number;
  last: number;
  tide: Tide | null;
  /** Shots before the reef comes down, in the endless mode. */
  descent: number;
  /** Creature in the slingshot, then the next one; `EMPTY` at the end of the basket. */
  loaded: number;
  next: number;
  /** Bubbles left, those two included. Null in the endless mode. */
  left: number | null;
  buoys: number;
  shots: number;
  score: number;
  /** Score at the start of the level: a new try starts from it. */
  before: number;
  angle: number;
  /** Way of the bubble in the air, and metres already flown. */
  path: Path;
  flown: number;
  flying: number;
  won: boolean;
  why: Failure;
  /** Creatures set free since the start of the round. */
  freed: number;
  queue: number[];
  random: () => number;
  tell: (event: GameEvent) => void;
}

export interface GameInit {
  mode?: Mode;
  difficulty?: Difficulty;
  /** From 0. */
  stage?: number;
  random: () => number;
  tell?: (event: GameEvent) => void;
  /** Plays this board instead of a stage, again and again: for the tutorial. */
  plan?: LevelPlan;
}

const plans = new WeakMap<GameState, LevelPlan>();
export const planOf = (state: GameState): LevelPlan => plans.get(state) ?? LEVELS[state.level];

export function createGame({ mode = 'voyage', difficulty = 'facile', stage = 0, random, tell = () => {}, plan }: GameInit): GameState {
  const first = plan ? 0 : stage * STAGE_LENGTH;
  const state: GameState = {
    mode, difficulty, first, last: plan ? 0 : first + STAGE_LENGTH - 1, level: mode === 'voyage' ? first : 0,
    phase: 'aim', clock: 0,
    board: { cells: new Int8Array(ROWS * WIDTH).fill(EMPTY), parity: 0 }, reef: 0, currents: [], tide: null, descent: 0,
    loaded: EMPTY, next: EMPTY, left: null, buoys: mode === 'voyage' ? BUOYS[difficulty] : 0,
    shots: 0, score: 0, before: 0, angle: 0, path: createPath(), flown: 0, flying: EMPTY, won: false, why: 'line', freed: 0,
    queue: [], random, tell,
  };
  if (plan) plans.set(state, plan);
  if (mode === 'voyage') {
    loadLevel(state);
  } else {
    for (let i = 0; i < ENDLESS_ROWS; i++) addRow(state);
    state.descent = descentAt(difficulty, 0);
    state.loaded = draw(state);
    state.next = draw(state);
  }
  return state;
}

function loadLevel(state: GameState): void {
  const plan = planOf(state);
  state.board = readBoard(plan.rows);
  state.currents = plan.currents ?? [];
  state.tide = plan.tide ? { ...plan.tide, at: 0 } : null;
  state.reef = 0;
  state.left = BASKET[state.difficulty](plan.par);
  state.score = state.before;
  state.queue = readKinds(plan.first ?? '');
  state.loaded = draw(state);
  state.next = draw(state);
  state.phase = 'aim';
  state.clock = 0;
  state.angle = 0;
  state.tell({ type: 'level', shots: state.shots });
}

/**
 * A creature that still hangs on the reef. At the easy level, the otter chooses well: as long as some creature can pop at once, one of the two
 * bubbles of the boat is such a creature.
 */
function draw(state: GameState): number {
  const present = kindsOn(state.board);
  if (present.length === 0) return EMPTY;
  const planned = state.queue.shift();
  if (planned !== undefined && present.includes(planned)) return planned;
  const useful = state.difficulty === 'facile' ? usefulKinds(state) : [];
  const choice = useful.length > 0 ? useful : present;
  return choice[randomInt(state.random, choice.length)];
}

/** New row of the endless mode, on top. Neighbours are often alike, so that there is always something to do. */
function addRow(state: GameState): void {
  const { board, random } = state;
  board.cells.copyWithin(WIDTH, 0, (ROWS - 1) * WIDTH);
  board.cells.fill(EMPTY, 0, WIDTH);
  board.parity = 1 - board.parity;
  const kinds = ENDLESS_KINDS[state.difficulty];
  let kind = randomInt(random, kinds);
  for (let column = 0; column < columnsOf(board.parity, 0); column++) {
    if (random() > 0.5) kind = randomInt(random, kinds);
    board.cells[column] = kind;
  }
}

/** Two rows of calm, then a current that turns round every four rows. */
export function endlessCurrents(rows: number): Current[] {
  const age = rows - 3;
  if (age < 0 || age % 4 === 3) return [];
  return [{ top: 8.4, bottom: 9.9, push: Math.floor(age / 4) % 2 === 0 ? 0.3 : -0.3 }];
}

export const isHigh = ({ low, at: shots }: Tide): boolean => shots >= low;
/** Shots before the tide turns. */
export const untilTurn = (tide: Tide): number => (isHigh(tide) ? tide.low + tide.high : tide.low) - tide.at;

/** Lowest place that a bubble may take when the reef is at `reef`. */
export const lastRow = (reef: number): number => Math.floor((LINE - RADIUS - reef - RADIUS) / ROW + 1e-9);

const crosses = ({ board: { cells }, reef }: GameState): boolean => cells.some((cell, i) => cell !== EMPTY && Math.floor(i / WIDTH) > lastRow(reef));

export const canShoot = (state: GameState): boolean => state.phase === 'aim' && state.loaded !== EMPTY;

/** Shoots at the angle of the state. False when nothing is ready. */
export function shoot(state: GameState): boolean {
  if (!canShoot(state)) return false;
  trace(state, state.angle, state.path);
  state.flying = state.loaded;
  state.flown = 0;
  state.shots++;
  if (state.left !== null) state.left--;
  state.loaded = state.next;
  // The basket is filled again once this bubble has landed: only then is it known who still hangs there.
  state.next = EMPTY;
  state.phase = 'flight';
  state.clock = 0;
  state.tell({ type: 'shot', kind: state.flying });
  return true;
}

/** Exchanges the bubble of the slingshot and the next one. */
export function swap(state: GameState): boolean {
  if (state.next === EMPTY || state.phase !== 'aim') return false;
  [state.loaded, state.next] = [state.next, state.loaded];
  state.tell({ type: 'swapped' });
  return true;
}

const enter = (state: GameState, phase: Phase) => {
  state.phase = phase;
  state.clock = 0;
};

function land(state: GameState): void {
  const { board, path, reef, tell, flying } = state;
  const placeOf = ({ row, column, kind }: Spot): Place => ({ x: cellX(board.parity, row, column), y: cellY(row) + reef, kind });
  const { row, column } = path;
  const from = { x: path.x[path.count - 1], y: path.y[path.count - 1] };
  const { popped, fallen } = resolve(board, row, column, flying);
  state.flying = EMPTY;
  tell({ type: 'landed', row, column, ...placeOf({ row, column, kind: flying }), from });
  if (popped.length > 0) {
    const points = popped.length * POP_POINTS;
    state.score += points;
    state.freed += popped.length + fallen.length;
    tell({ type: 'popped', places: popped.map(placeOf), points });
  }
  if (fallen.length > 0) {
    const points = fallPoints(fallen.length);
    state.score += points;
    tell({ type: 'fell', places: fallen.map(placeOf), points });
  }

  let shifted = false;
  if (state.mode === 'sansfin') {
    const before = state.level;
    if (--state.descent === 0) {
      descend(state);
      state.descent = descentAt(state.difficulty, state.level);
    }
    while (board.cells.findLastIndex((cell) => cell !== EMPTY) < (ENDLESS_LEAST - 1) * WIDTH) descend(state);
    const rows = state.level - before;
    shifted = rows > 0;
    if (shifted) tell({ type: 'descended', rows });
  } else if (isEmpty(board)) {
    const points = (state.left ?? 0) * SPARE_POINTS;
    state.score += points;
    enter(state, 'cleared');
    tell({ type: 'cleared', points });
    return;
  }
  const { tide } = state;
  if (tide) {
    const high = isHigh(tide);
    tide.at = (tide.at + 1) % (tide.low + tide.high);
    if (isHigh(tide) !== high) {
      shifted = true;
      state.reef = high ? 0 : RISE;
      tell({ type: 'tide', high: !high });
    }
  }
  refresh(state);
  const crossed = crosses(state);
  if (crossed || state.left === 0) {
    state.why = crossed ? 'line' : 'basket';
    enter(state, 'failed');
    if (state.mode === 'voyage' && state.buoys > 0) tell({ type: 'retry', why: state.why });
    else tell({ type: 'over', won: false });
    return;
  }
  enter(state, shifted ? 'shift' : 'aim');
}

function descend(state: GameState): void {
  addRow(state);
  state.level++;
  state.currents = endlessCurrents(state.level);
}

/** Fills the basket. A creature that has left the reef is not given any more, not even when it already waits in the slingshot. */
function refresh(state: GameState): void {
  if (state.loaded !== EMPTY && !kindsOn(state.board).includes(state.loaded)) {
    state.loaded = draw(state);
    state.tell({ type: 'changed' });
  }
  state.next = state.left !== null && state.left < 2 ? EMPTY : draw(state);
}

/** Moves the round by `dt` seconds. */
export function step(state: GameState, dt: number): void {
  state.clock += dt;
  switch (state.phase) {
    case 'flight': {
      const { path } = state;
      const before = Math.floor(state.flown / STRIDE);
      state.flown += SPEED * dt;
      const now = Math.floor(state.flown / STRIDE);
      for (const i of path.bounces) if (i > before && i <= now) state.tell({ type: 'bounced', x: path.x[i], y: path.y[i] });
      if (now >= path.count - 1) land(state);
      return;
    }
    case 'shift':
      if (state.clock >= SHIFT_TIME) enter(state, 'aim');
      return;
    case 'cleared':
      if (state.clock < CLEAR_TIME) return;
      if (state.level < state.last || plans.has(state)) {
        state.before = state.score;
        if (!plans.has(state)) state.level++;
        loadLevel(state);
        return;
      }
      state.won = true;
      enter(state, 'over');
      state.tell({ type: 'over', won: true });
      return;
    case 'failed':
      if (state.clock < END_TIME) return;
      if (state.mode === 'voyage' && (state.buoys > 0 || plans.has(state))) {
        if (!plans.has(state)) state.buoys--;
        loadLevel(state);
        return;
      }
      enter(state, 'over');
      return;
    default:
  }
}

/** Where the flying bubble is, in metres. */
export function flightAt({ path, flown }: GameState): { x: number; y: number } {
  const exact = Math.min(path.count - 1, flown / STRIDE);
  const i = Math.floor(exact);
  const j = Math.min(path.count - 1, i + 1);
  return { x: path.x[i] + (path.x[j] - path.x[i]) * (exact - i), y: path.y[i] + (path.y[j] - path.y[i]) * (exact - i) };
}
