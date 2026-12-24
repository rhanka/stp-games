/**
 * Rules of Labyrinthe de lucioles: a firefly gathers every light in a hedge maze at dusk,
 * while moths go about their own business around it. An evening flower puts every awake
 * moth to sleep where it stands for a few seconds: frozen, harmless, off its course.
 * Pure state and movement: no DOM, no drawing. Positions are in cell units, cell centres
 * at integer coordinates; headings are the four maze directions.
 *
 * Our own scale, learnt in two breaths: one light is one point, an evening flower is
 * two, a finished wave adds five. No other table, no chain to double.
 */
import { randomInt, shuffled } from '../../core/random';

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: readonly Dir[] = ['up', 'right', 'down', 'left'];
export const DELTA: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  right: { x: 1, y: 0 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
};
export const OPPOSITE: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
const BIT: Record<Dir, number> = { up: 1, right: 2, down: 4, left: 8 };

export type LevelId = 'facile' | 'moyen' | 'difficile';
/**
 * The four habits, none of them a plain chase after the firefly:
 * keeper guards the lights, tracker follows the firefly's trail behind it,
 * roamer wanders to a far-off chosen spot, lurker hangs around the evening flowers.
 */
export type MothKind = 'keeper' | 'tracker' | 'roamer' | 'lurker';

export interface LevelConfig {
  cols: number;
  rows: number;
  mothKinds: readonly MothKind[];
  playerSpeed: number;
  mothFactor: number;
  releaseStep: number;
  /** Tracker: how many cells of the firefly's trail behind it the moth aims at. */
  trailLag: number;
  /** Evening flowers dealt per wave, spread far apart, never in the four corners on purpose. */
  flowers: number;
  /** Seconds an evening flower keeps every awake moth asleep where it stands. */
  flowerTime: number;
  /** Seconds of rest before setting off again, in a new garden or after a capture: time to look at the hedges. */
  restTime: number;
  braid: number;
  /** Without dead ends, a moth can never shut the firefly in: there is always another way out. */
  deadEnds: boolean;
  /** Gardens to clear for a win. */
  waves: number;
}

/**
 * Measured with the robot of `person.ts`, which has the limits of a person, on 200 rounds of each level: Facile is nearly always
 * won, Moyen a little more than one time in two, Difficile about one time in five. Measure again after any change here.
 */
export const LEVELS: Record<LevelId, LevelConfig> = {
  facile: {
    cols: 5, rows: 7,
    mothKinds: ['roamer', 'keeper'],
    playerSpeed: 3, mothFactor: 0.24, releaseStep: 9,
    trailLag: 6, flowers: 2, flowerTime: 5.5, restTime: 1.7, braid: 0.4, deadEnds: false, waves: 2,
  },
  moyen: {
    cols: 8, rows: 9,
    mothKinds: ['keeper', 'tracker', 'roamer'],
    playerSpeed: 5, mothFactor: 0.52, releaseStep: 4,
    trailLag: 8, flowers: 3, flowerTime: 5.5, restTime: 2.5, braid: 0.25, deadEnds: true, waves: 3,
  },
  difficile: {
    cols: 9, rows: 12,
    mothKinds: ['keeper', 'tracker', 'roamer', 'lurker'],
    playerSpeed: 5.4, mothFactor: 0.5, releaseStep: 3.5,
    trailLag: 6, flowers: 4, flowerTime: 6, restTime: 2.5, braid: 0.25, deadEnds: true, waves: 3,
  },
};

export const START_LIVES = 3;
/** Seconds a moth hovers over the one light or flower it watches before getting bored and flying off. */
export const GUARD_TIME = 2;
/** Seconds it then spends away, at the far end of the garden, before watching again. */
export const GUARD_LEAVE_TIME = 6;
export const CAUGHT_TIME = 1.1;
/** Seconds before it wakes up during which a moth, in its nest or by a flower, already stirs: nobody is caught by surprise. */
export const STIR_TIME = 1.5;
/** How far past a crossing, in cells, a turn asked too late is still taken there. */
export const LATE_TURN = 0.35;
export const CAPTURE_RADIUS = 0.45;
const PICKUP_RADIUS = 0.46;
/** One light, one point. */
export const LIGHT_POINTS = 1;
/** One evening flower, two points: its real worth is the sleep it brings. */
export const FLOWER_POINTS = 2;
/** A finished wave, five points, the same at every wave. */
export const WAVE_POINTS = 5;
const SUBSTEP = 1 / 120;

export interface Maze {
  readonly cols: number;
  readonly rows: number;
  /** Open passages per cell, index row * cols + col, bits up/right/down/left. */
  readonly open: readonly number[];
}

export type Phase = 'ready' | 'playing' | 'caught' | 'rest' | 'over';
export type MothState = 'nest' | 'active';
export type PopKind = 'light' | 'bonus' | 'caught';
export type Announce = 'bonusStart' | 'bonusEnd' | 'waveClear' | null;

export interface Pop {
  x: number;
  y: number;
  t: number;
  kind: PopKind;
}

export interface Moth {
  kind: MothKind;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  heading: Dir;
  state: MothState;
  spawn: number;
  releaseAt: number;
  wanderTarget: number | null;
  wanderUntil: number;
  corner: number;
  /** Keeper and lurker: the light or flower being watched, since when, and the far cell it flies off to. */
  guardCell: number | null;
  guardSince: number;
  leaveTarget: number | null;
  leaveUntil: number;
}

export interface World {
  readonly random: () => number;
  readonly level: LevelId;
  readonly config: LevelConfig;
  maze: Maze;
  start: number;
  phase: Phase;
  phaseTime: number;
  time: number;
  playTime: number;
  wave: number;
  lives: number;
  score: number;
  /** Lights gathered in the current wave. */
  collected: number;
  /** Lights gathered since the start of the game, across waves, for the final words. */
  totalCollected: number;
  /** Cells the firefly has stood on this life, oldest first: the tracker's trail. */
  trail: number[];
  lightsLeft: number;
  lights: boolean[];
  bonuses: boolean[];
  bonusTimeLeft: number;
  player: {
    x: number; y: number; prevX: number; prevY: number;
    heading: Dir; facing: Dir; desired: Dir;
  };
  moths: Moth[];
  pops: Pop[];
  caughtBy: MothKind | null;
  result: 'won' | 'lost' | null;
  pending: 'respawn' | 'nextWave' | null;
  restDuration: number;
  announce: Announce;
}

export const cellIndex = (cols: number, col: number, row: number): number => row * cols + col;
export const colOf = (maze: Maze, index: number): number => index % maze.cols;
export const rowOf = (maze: Maze, index: number): number => Math.floor(index / maze.cols);

export function isOpen(maze: Maze, col: number, row: number, dir: Dir): boolean {
  if (col < 0 || row < 0 || col >= maze.cols || row >= maze.rows) return false;
  return (maze.open[row * maze.cols + col] & BIT[dir]) !== 0;
}

export function openDirs(maze: Maze, col: number, row: number): Dir[] {
  return DIRS.filter((dir) => isOpen(maze, col, row, dir));
}

/** Breadth-first distances from a cell, -1 where unreachable (never inside our mazes). */
export function bfsDistances(maze: Maze, from: number): Int32Array {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  dist[from] = 0;
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const col = colOf(maze, at);
    const row = rowOf(maze, at);
    for (const dir of DIRS) {
      if (!isOpen(maze, col, row, dir)) continue;
      const next = at + DELTA[dir].y * maze.cols + DELTA[dir].x;
      if (dist[next] === -1) {
        dist[next] = dist[at] + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

/** Every cell reachable from another one: the maze is fully connected. */
export function allReachable(maze: Maze): boolean {
  return bfsDistances(maze, 0).every((d) => d >= 0);
}

const carve = (open: number[], a: number, b: number, dir: Dir): void => {
  open[a] |= BIT[dir];
  open[b] |= BIT[OPPOSITE[dir]];
};

/**
 * A perfect maze by backtracking, then braided: some walls fall so that loops
 * let a watched child slip away from a moth. Removing walls keeps every cell reachable.
 */
export function generateMaze(random: () => number, cols: number, rows: number, braid: number, deadEnds = true): Maze {
  const open = new Array<number>(cols * rows).fill(0);
  const seen = new Array<boolean>(cols * rows).fill(false);
  const stack = [0];
  seen[0] = true;
  while (stack.length > 0) {
    const at = stack[stack.length - 1];
    const col = at % cols;
    const row = Math.floor(at / cols);
    const options = DIRS.filter((dir) => {
      const c = col + DELTA[dir].x;
      const r = row + DELTA[dir].y;
      return c >= 0 && r >= 0 && c < cols && r < rows && !seen[r * cols + c];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[randomInt(random, options.length)];
    const next = at + DELTA[dir].y * cols + DELTA[dir].x;
    carve(open, at, next, dir);
    seen[next] = true;
    stack.push(next);
  }
  const walls: { a: number; b: number; dir: Dir }[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const at = row * cols + col;
      for (const dir of ['right', 'down'] as const) {
        const c = col + DELTA[dir].x;
        const r = row + DELTA[dir].y;
        if (c < cols && r < rows && (open[at] & BIT[dir]) === 0) walls.push({ a: at, b: r * cols + c, dir });
      }
    }
  }
  for (const wall of shuffled(random, walls)) {
    const shut = !deadEnds && [wall.a, wall.b].some((cell) => DIRS.filter((dir) => open[cell] & BIT[dir]).length === 1);
    if (random() < braid || shut) carve(open, wall.a, wall.b, wall.dir);
  }
  return { cols, rows, open };
}

/** Farthest-point sampling: cells spread out, far from every cell of `from` and from each other. */
function farthestCells(maze: Maze, from: readonly number[], count: number): number[] {
  const chosen: number[] = [];
  const nearest = new Int32Array(maze.cols * maze.rows).fill(0x7fffffff);
  const grow = (seed: number): void => {
    const dist = bfsDistances(maze, seed);
    for (let i = 0; i < nearest.length; i++) if (dist[i] >= 0 && dist[i] < nearest[i]) nearest[i] = dist[i];
  };
  for (const cell of from) grow(cell);
  while (chosen.length < count) {
    let best = -1;
    for (let i = 0; i < nearest.length; i++) {
      if (nearest[i] === 0) continue;
      if (best === -1 || nearest[i] > nearest[best]) best = i;
    }
    if (best === -1) break;
    chosen.push(best);
    grow(best);
  }
  return chosen;
}

const firstOpen = (maze: Maze, col: number, row: number, preference: readonly Dir[]): Dir =>
  preference.find((dir) => isOpen(maze, col, row, dir)) ?? 'up';

const PREFERRED: readonly Dir[] = ['right', 'up', 'left', 'down'];

/** Places the firefly at the start cell and the moths, still sleepy, at their homes. */
function placeActors(world: World): void {
  const { maze, config } = world;
  const startCol = colOf(maze, world.start);
  const startRow = rowOf(maze, world.start);
  const kept = (world.player as World['player'] | undefined)?.desired;
  const heading = firstOpen(maze, startCol, startRow, PREFERRED);
  world.player = {
    x: startCol, y: startRow, prevX: startCol, prevY: startRow,
    heading,
    // The face looks where the firefly walks, never backwards along its path.
    facing: heading,
    // A turn asked during a capture or a rest is kept whole, even when the start
    // cell is shut that way: the firefly first walks its open heading and turns
    // when the remembered way opens at a later cell.
    desired: kept ?? heading,
  };
  world.trail = [world.start];
  const homes = farthestCells(maze, [world.start], config.mothKinds.length);
  const corners = [
    cellIndex(maze.cols, 0, 0),
    cellIndex(maze.cols, maze.cols - 1, 0),
    cellIndex(maze.cols, maze.cols - 1, maze.rows - 1),
    cellIndex(maze.cols, 0, maze.rows - 1),
  ];
  world.moths = config.mothKinds.map((kind, i): Moth => {
    const home = homes[i] ?? world.start;
    const col = colOf(maze, home);
    const row = rowOf(maze, home);
    return {
      kind, x: col, y: row, prevX: col, prevY: row,
      heading: firstOpen(maze, col, row, PREFERRED),
      state: 'nest', spawn: home,
      // Every moth sleeps a little first, even the first one out.
      releaseAt: (i + 1) * config.releaseStep,
      wanderTarget: null, wanderUntil: 0,
      corner: i % corners.length,
      guardCell: null, guardSince: 0, leaveTarget: null, leaveUntil: 0,
    };
  });
  world.bonusTimeLeft = 0;
  world.playTime = 0;
}

/** A fresh maze for a wave: lights everywhere except the start cell, the level's evening flowers spread out. */
function setupWave(world: World): void {
  const { config } = world;
  world.maze = generateMaze(world.random, config.cols, config.rows, config.braid, config.deadEnds);
  world.start = cellIndex(config.cols, Math.floor(config.cols / 2), config.rows - 1);
  const cells = config.cols * config.rows;
  world.lights = new Array<boolean>(cells).fill(true);
  world.lights[world.start] = false;
  world.lightsLeft = cells - 1;
  world.collected = 0;
  // The nests count as taken places, so that no flower opens beside one: sleep must be fetched, not found on a doorstep.
  const homes = farthestCells(world.maze, [world.start], config.mothKinds.length);
  const flowers = farthestCells(world.maze, [world.start, ...homes], config.flowers);
  world.bonuses = new Array<boolean>(cells).fill(false);
  for (const flower of flowers) world.bonuses[flower] = true;
  world.pops = [];
  world.caughtBy = null;
  placeActors(world);
}

export function createWorld(random: () => number, level: LevelId): World {
  const world: World = {
    random,
    level,
    config: LEVELS[level],
    maze: undefined as unknown as Maze,
    start: 0,
    phase: 'ready',
    phaseTime: 0,
    time: 0,
    playTime: 0,
    wave: 1,
    lives: START_LIVES,
    score: 0,
    collected: 0,
    totalCollected: 0,
    trail: [],
    lightsLeft: 0,
    lights: [],
    bonuses: [],
    bonusTimeLeft: 0,
    player: undefined as unknown as World['player'],
    moths: [],
    pops: [],
    caughtBy: null,
    result: null,
    pending: null,
    restDuration: LEVELS[level].restTime,
    announce: null,
  };
  setupWave(world);
  return world;
}

/** Same maze, breath taken again: the firefly and the moths go back to their places. */
function respawn(world: World): void {
  world.pops = [];
  placeActors(world);
}

/**
 * Hedge tiles for the drawings: a tile grid twice the maze size. Cell tiles and
 * carved passages are paths, everything else is hedge.
 */
export function hedgeTiles(maze: Maze): { width: number; height: number; hedge: boolean[] } {
  const width = 2 * maze.cols + 1;
  const height = 2 * maze.rows + 1;
  const hedge = new Array<boolean>(width * height).fill(true);
  for (let row = 0; row < maze.rows; row++) {
    for (let col = 0; col < maze.cols; col++) {
      hedge[(2 * row + 1) * width + (2 * col + 1)] = false;
      if (isOpen(maze, col, row, 'right')) hedge[(2 * row + 1) * width + (2 * col + 2)] = false;
      if (isOpen(maze, col, row, 'down')) hedge[(2 * row + 2) * width + (2 * col + 1)] = false;
    }
  }
  return { width, height, hedge };
}

/** What a moth is doing right now, for the drawings: nested, asleep by a flower, or about its habit. */
export type MothMode = 'nest' | 'sleep' | 'awake';
export function mothMode(world: World, moth: Moth): MothMode {
  if (moth.state === 'nest') return 'nest';
  return world.bonusTimeLeft > 0 ? 'sleep' : 'awake';
}

/** Whether a sleeping moth is about to wake up: it already trembles, eyes still shut. */
export function stirring(world: World, moth: Moth): boolean {
  const mode = mothMode(world, moth);
  if (mode === 'awake') return false;
  return (mode === 'nest' ? moth.releaseAt - world.playTime : world.bonusTimeLeft) <= STIR_TIME;
}

export const playerSpeed = (world: World): number =>
  world.config.playerSpeed * (1 + 0.03 * (world.wave - 1));

const KIND_SPEED: Record<MothKind, number> = { keeper: 0.95, tracker: 0.9, roamer: 0.8, lurker: 0.88 };

/** Speed once awake and moving; a moth asleep by a flower stands still, see stepWorld. */
export function mothSpeed(world: World, moth: Moth): number {
  const base = world.config.playerSpeed * world.config.mothFactor * (1 + 0.06 * (world.wave - 1));
  return base * KIND_SPEED[moth.kind];
}

/**
 * Asks for a turn. The wish is kept until a way opens that way, across rests
 * and captures too, so no turn is ever lost. The face is not turned here: it
 * follows the way the firefly actually walks, see walk.
 */
export function queueDirection(world: World, dir: Dir): void {
  ask(world.maze, world.player, dir);
  if (world.phase === 'ready') {
    world.phase = 'playing';
    world.phaseTime = 0;
  }
}

const atCentre = (x: number, y: number): boolean =>
  Math.abs(x - Math.round(x)) < 1e-9 && Math.abs(y - Math.round(y)) < 1e-9;

const clampCell = (maze: Maze, col: number, row: number): { col: number; row: number } => ({
  col: Math.min(maze.cols - 1, Math.max(0, col)),
  row: Math.min(maze.rows - 1, Math.max(0, row)),
});

const playerCell = (world: World): number => {
  const { col, row } = clampCell(world.maze, Math.round(world.player.x), Math.round(world.player.y));
  return cellIndex(world.maze.cols, col, row);
};

/** Where a bored moth is flying off to, or null while it is not. */
function flyingOff(world: World, moth: Moth, cell: number): number | null {
  if (moth.leaveTarget === null) return null;
  if (cell !== moth.leaveTarget && world.time < moth.leaveUntil) return moth.leaveTarget;
  moth.leaveTarget = null;
  moth.guardCell = null;
  return null;
}

/**
 * Watching must never become a wall: after GUARD_TIME hovering within a cell of one light or flower, the moth flies off
 * to the far end of the garden and stays away a while, so nobody has to be caught to get there, not even in a dead end.
 */
function watch(world: World, moth: Moth, target: number, distance: number): number {
  if (distance > 1) {
    moth.guardCell = null;
    return target;
  }
  if (moth.guardCell !== target) {
    moth.guardCell = target;
    moth.guardSince = world.time;
  }
  if (world.time - moth.guardSince < GUARD_TIME) return target;
  const away = bfsDistances(world.maze, target);
  moth.leaveTarget = away.indexOf(Math.max(...away));
  moth.leaveUntil = world.time + GUARD_LEAVE_TIME;
  moth.guardCell = null;
  return moth.leaveTarget;
}

/**
 * The one cell a moth is making for, by its habit. Exported so tests can tell
 * the habits apart in one crafted garden instead of watching them wander.
 */
export function mothTarget(world: World, moth: Moth): number {
  const { maze, config } = world;
  const cell = cellIndex(maze.cols, Math.round(moth.x), Math.round(moth.y));
  switch (moth.kind) {
    case 'keeper': {
      const away = flyingOff(world, moth, cell);
      if (away !== null) return away;
      const dist = bfsDistances(maze, cell);
      let target = -1;
      for (let at = 0; at < world.lights.length; at++) {
        if (world.lights[at] && dist[at] >= 0 && (target === -1 || dist[at] < dist[target])) target = at;
      }
      return target === -1 ? playerCell(world) : watch(world, moth, target, dist[target]);
    }
    case 'tracker': {
      const at = Math.max(0, world.trail.length - 1 - config.trailLag);
      return world.trail[at] ?? playerCell(world);
    }
    case 'roamer':
      if (moth.wanderTarget === null || moth.wanderTarget === cell || world.time >= moth.wanderUntil) {
        moth.wanderTarget = randomInt(world.random, maze.cols * maze.rows);
        moth.wanderUntil = world.time + 6;
      }
      return moth.wanderTarget;
    case 'lurker': {
      const away = flyingOff(world, moth, cell);
      if (away !== null) return away;
      const dist = bfsDistances(maze, cell);
      let target = -1;
      for (let at = 0; at < world.bonuses.length; at++) {
        if (world.bonuses[at] && dist[at] >= 0 && (target === -1 || dist[at] < dist[target])) target = at;
      }
      if (target !== -1) return watch(world, moth, target, dist[target]);
      // Every flower is picked: a round of the garden, from corner to corner.
      const corners = [
        cellIndex(maze.cols, 0, 0),
        cellIndex(maze.cols, maze.cols - 1, 0),
        cellIndex(maze.cols, maze.cols - 1, maze.rows - 1),
        cellIndex(maze.cols, 0, maze.rows - 1),
      ];
      if (cell === corners[moth.corner]) moth.corner = (moth.corner + 1) % corners.length;
      return corners[moth.corner];
    }
  }
}

/** Neighbouring direction that best approaches a target, straight first on ties. */
function bestDir(world: World, moth: Moth, dist: Int32Array): Dir {
  const { maze } = world;
  const col = Math.round(moth.x);
  const row = Math.round(moth.y);
  const ordered = [moth.heading, ...DIRS].filter(
    (dir, i, all) => isOpen(maze, col, row, dir) && all.indexOf(dir) === i,
  );
  let best = ordered[0];
  let bestScore = Number.NEGATIVE_INFINITY;
  for (const dir of ordered) {
    const next = cellIndex(maze.cols, col + DELTA[dir].x, row + DELTA[dir].y);
    const d = dist[next] < 0 ? 0 : dist[next];
    const score = -d;
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return best;
}

function chooseMothDir(world: World, moth: Moth): Dir {
  const { maze } = world;
  const col = Math.round(moth.x);
  const row = Math.round(moth.y);
  const options = openDirs(maze, col, row);
  if (options.length === 1) return options[0];
  return bestDir(world, moth, bfsDistances(maze, mothTarget(world, moth)));
}

/** What walks: a position, the way it goes and the remembered wish. */
export interface Walker { x: number; y: number; heading: Dir; facing: Dir; desired: Dir }

/**
 * Remembers a wish. A child often asks for a turn just after the crossing: when that crossing opens that way and the next cell
 * does not, the firefly steps back to it instead of missing it. When both do, the wish is for the next one, asked early.
 */
export function ask(maze: Maze, p: Walker, dir: Dir): void {
  p.desired = dir;
  if (dir === p.heading || dir === OPPOSITE[p.heading] || atCentre(p.x, p.y)) return;
  const { x, y } = DELTA[p.heading];
  const behind = x + y > 0 ? { x: Math.floor(p.x), y: Math.floor(p.y) } : { x: Math.ceil(p.x), y: Math.ceil(p.y) };
  const past = Math.abs(p.x - behind.x) + Math.abs(p.y - behind.y);
  if (past <= LATE_TURN && isOpen(maze, behind.x, behind.y, dir) && !isOpen(maze, behind.x + x, behind.y + y, dir)) {
    p.heading = OPPOSITE[p.heading];
  }
}

/** Distance from `pos` along `heading` to the next cell centre. */
function toNextCentre(pos: number, heading: Dir): number {
  if (heading === 'right' || heading === 'down') return Math.floor(pos + 1e-9) + 1 - pos;
  return pos - (Math.ceil(pos - 1e-9) - 1);
}

/** Walks the firefly `left` cells, turning at centres when the remembered turn opens. The face follows the heading. */
export function walk(maze: Maze, p: Walker, left: number): void {
  if (p.desired === OPPOSITE[p.heading]) {
    // Half-turn on the spot between centres, where the way back is the way it came.
    // At a centre, a shut way back must not be taken: keep walking the open heading
    // and keep the wish for a later cell where that way opens.
    const col = Math.round(p.x);
    const row = Math.round(p.y);
    if (!atCentre(p.x, p.y) || isOpen(maze, col, row, p.desired)) {
      p.heading = p.desired;
      p.facing = p.heading;
    }
  }
  for (let guard = 0; guard < 5 && left > 0; guard++) {
    if (atCentre(p.x, p.y)) {
      p.x = Math.round(p.x);
      p.y = Math.round(p.y);
      const col = p.x;
      const row = p.y;
      if (isOpen(maze, col, row, p.desired)) p.heading = p.desired;
      else if (!isOpen(maze, col, row, p.heading)) return;
      p.facing = p.heading;
    }
    const axis = p.heading === 'left' || p.heading === 'right' ? 'x' : 'y';
    const d = toNextCentre(p[axis], p.heading);
    const step = Math.min(left, d);
    p.x += DELTA[p.heading].x * step;
    p.y += DELTA[p.heading].y * step;
    if (axis === 'x' && step === d) p.x = Math.round(p.x);
    if (axis === 'y' && step === d) p.y = Math.round(p.y);
    left -= step;
  }
}

/** Moves a moth; at each centre it chooses its next way according to its habit. */
function moveMoth(world: World, moth: Moth, dt: number): void {
  let left = mothSpeed(world, moth) * dt;
  for (let guard = 0; guard < 5 && left > 0; guard++) {
    if (atCentre(moth.x, moth.y)) {
      moth.x = Math.round(moth.x);
      moth.y = Math.round(moth.y);
      moth.heading = chooseMothDir(world, moth);
    }
    const axis = moth.heading === 'left' || moth.heading === 'right' ? 'x' : 'y';
    const d = toNextCentre(moth[axis], moth.heading);
    const step = Math.min(left, d);
    moth.x += DELTA[moth.heading].x * step;
    moth.y += DELTA[moth.heading].y * step;
    if (axis === 'x' && step === d) moth.x = Math.round(moth.x);
    if (axis === 'y' && step === d) moth.y = Math.round(moth.y);
    left -= step;
  }
}

/** Closest distance between two segments, so swift crossings between steps are caught. */
export function segmentDistance(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): number {
  const pointToSegment = (px: number, py: number, qx: number, qy: number, rx: number, ry: number): number => {
    const vx = qx - px;
    const vy = qy - py;
    const wx = rx - px;
    const wy = ry - py;
    const len2 = vx * vx + vy * vy;
    const t = len2 === 0 ? 0 : Math.min(1, Math.max(0, (wx * vx + wy * vy) / len2));
    return Math.hypot(wx - t * vx, wy - t * vy);
  };
  return Math.min(
    pointToSegment(ax, ay, bx, by, cx, cy),
    pointToSegment(ax, ay, bx, by, dx, dy),
    pointToSegment(cx, cy, dx, dy, ax, ay),
    pointToSegment(cx, cy, dx, dy, bx, by),
  );
}

function agePops(world: World, dt: number): void {
  for (const pop of world.pops) pop.t += dt;
  world.pops = world.pops.filter((pop) => pop.t < 0.5);
}

function collectAt(world: World): void {
  const p = world.player;
  const col = Math.round(p.x);
  const row = Math.round(p.y);
  if (Math.hypot(p.x - col, p.y - row) > PICKUP_RADIUS) return;
  const cell = cellIndex(world.maze.cols, col, row);
  if (world.lights[cell]) {
    world.lights[cell] = false;
    world.lightsLeft--;
    world.collected++;
    world.totalCollected++;
    world.score += LIGHT_POINTS;
    world.pops.push({ x: col, y: row, t: 0, kind: 'light' });
  }
  if (world.bonuses[cell]) {
    world.bonuses[cell] = false;
    // Sleep where they stand: no fleeing, no half-turn, no catching them.
    // They simply stop, then wake and walk on in their own direction.
    world.bonusTimeLeft = world.config.flowerTime;
    world.score += FLOWER_POINTS;
    world.pops.push({ x: col, y: row, t: 0, kind: 'bonus' });
    world.announce = 'bonusStart';
  }
}

function finishWave(world: World): void {
  world.score += WAVE_POINTS;
  world.bonusTimeLeft = 0;
  if (world.wave >= world.config.waves) {
    world.phase = 'over';
    world.phaseTime = 0;
    world.result = 'won';
  } else {
    // A life given back at every wave, never past the starting three.
    world.lives = Math.min(START_LIVES, world.lives + 1);
    world.wave++;
    // The new maze is dealt at once, so the rest already shows it, still and
    // quiet, instead of the old garden: the firefly only sets off when the
    // rest ends and the phase below turns to playing.
    setupWave(world);
    world.phase = 'rest';
    world.phaseTime = 0;
    world.pending = 'nextWave';
    world.restDuration = world.config.restTime;
  }
  world.announce = 'waveClear';
}

function capture(world: World, moth: Moth): void {
  world.lives--;
  world.caughtBy = moth.kind;
  world.bonusTimeLeft = 0;
  world.phase = 'caught';
  world.phaseTime = 0;
  world.pops.push({ x: world.player.x, y: world.player.y, t: 0, kind: 'caught' });
}

function checkCollisions(world: World): void {
  // A moth asleep by an evening flower is harmless: the firefly slips past it.
  if (world.bonusTimeLeft > 0) return;
  const p = world.player;
  for (const moth of world.moths) {
    if (moth.state !== 'active') continue;
    const d = segmentDistance(p.prevX, p.prevY, p.x, p.y, moth.prevX, moth.prevY, moth.x, moth.y);
    if (d >= CAPTURE_RADIUS) continue;
    capture(world, moth);
    return;
  }
}

/** Advances the world by `dt` seconds, in small substeps so no crossing slips between steps. */
export function stepWorld(world: World, dt: number): void {
  world.announce = null;
  world.time += dt;
  world.player.prevX = world.player.x;
  world.player.prevY = world.player.y;
  for (const moth of world.moths) {
    moth.prevX = moth.x;
    moth.prevY = moth.y;
  }
  if (world.phase === 'ready' || world.phase === 'over') {
    world.phaseTime += dt;
    agePops(world, dt);
    return;
  }
  if (world.phase === 'caught') {
    world.phaseTime += dt;
    agePops(world, dt);
    if (world.phaseTime >= CAUGHT_TIME) {
      if (world.lives <= 0) {
        world.phase = 'over';
        world.phaseTime = 0;
        world.result = 'lost';
      } else {
        respawn(world);
        world.phase = 'rest';
        world.phaseTime = 0;
        world.pending = 'respawn';
        world.restDuration = world.config.restTime;
      }
    }
    return;
  }
  if (world.phase === 'rest') {
    // The next maze (nextWave) or the same maze (respawn) is already dealt and
    // still: only the end of the rest sets the firefly off.
    world.phaseTime += dt;
    agePops(world, dt);
    if (world.phaseTime >= world.restDuration) {
      world.pending = null;
      world.phase = 'playing';
      world.phaseTime = 0;
    }
    return;
  }
  let remaining = dt;
  while (remaining > 1e-12 && world.phase === 'playing') {
    const h = Math.min(remaining, SUBSTEP);
    remaining -= h;
    world.playTime += h;
    world.player.prevX = world.player.x;
    world.player.prevY = world.player.y;
    for (const moth of world.moths) {
      moth.prevX = moth.x;
      moth.prevY = moth.y;
      if (moth.state === 'nest' && world.playTime >= moth.releaseAt) {
        moth.state = 'active';
        if (atCentre(moth.x, moth.y)) moth.heading = chooseMothDir(world, moth);
      }
    }
    walk(world.maze, world.player, playerSpeed(world) * h);
    // The trail the tracker reads: one entry per new centre cell, this life.
    const here = playerCell(world);
    if (world.trail[world.trail.length - 1] !== here) {
      world.trail.push(here);
      if (world.trail.length > 80) world.trail.splice(0, world.trail.length - 80);
    }
    // Asleep by a flower, a moth does not move at all, whatever its habit.
    if (world.bonusTimeLeft <= 0) {
      for (const moth of world.moths) {
        if (moth.state !== 'nest') moveMoth(world, moth, h);
      }
    }
    if (world.bonusTimeLeft > 0) {
      world.bonusTimeLeft -= h;
      if (world.bonusTimeLeft <= 0) {
        world.bonusTimeLeft = 0;
        // Waking up turns nobody round: each moth walks its own way again.
        world.announce = 'bonusEnd';
      }
    }
    collectAt(world);
    checkCollisions(world);
    if (world.phase === 'playing' && world.lightsLeft <= 0) finishWave(world);
  }
  agePops(world, dt);
}

export const isOver = (world: World): boolean => world.phase === 'over';
