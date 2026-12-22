/**
 * Rules of Labyrinthe de lucioles: a firefly gathers every light in a hedge maze at dusk,
 * while sleepy moths drift after it. A moon flower turns the chase around for a few seconds.
 * Pure state and movement: no DOM, no drawing. Positions are in cell units, cell centres
 * at integer coordinates; headings are the four maze directions.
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
export type MothKind = 'direct' | 'ambush' | 'wander' | 'shy';

export interface LevelConfig {
  cols: number;
  rows: number;
  mothKinds: readonly MothKind[];
  playerSpeed: number;
  mothFactor: number;
  releaseStep: number;
  ambushAhead: number;
  hesitate: number;
  braid: number;
}

export const LEVELS: Record<LevelId, LevelConfig> = {
  facile: {
    cols: 9, rows: 13,
    mothKinds: ['direct', 'ambush', 'wander'],
    playerSpeed: 5.4, mothFactor: 0.45, releaseStep: 3.0,
    ambushAhead: 2, hesitate: 0.16, braid: 0.3,
  },
  moyen: {
    cols: 11, rows: 15,
    mothKinds: ['direct', 'ambush', 'wander', 'shy'],
    playerSpeed: 5.9, mothFactor: 0.76, releaseStep: 1.7,
    ambushAhead: 3, hesitate: 0.07, braid: 0.18,
  },
  difficile: {
    cols: 13, rows: 17,
    mothKinds: ['direct', 'ambush', 'wander', 'shy'],
    playerSpeed: 6.4, mothFactor: 0.88, releaseStep: 1.3,
    ambushAhead: 4, hesitate: 0, braid: 0.14,
  },
};

/** Waves to clear for a win. */
export const WIN_WAVES = 3;
export const START_LIVES = 3;
/** Seconds the moon flower keeps the moths sleepy. */
export const BONUS_TIME = 6.5;
export const CAUGHT_TIME = 1.1;
export const REST_TIME = 1.7;
const CAPTURE_RADIUS = 0.45;
const PICKUP_RADIUS = 0.46;
const WAVE_SCORE = 250;
const SUBSTEP = 1 / 120;

export interface Maze {
  readonly cols: number;
  readonly rows: number;
  /** Open passages per cell, index row * cols + col, bits up/right/down/left. */
  readonly open: readonly number[];
}

export type Phase = 'ready' | 'playing' | 'caught' | 'rest' | 'over';
export type MothState = 'nest' | 'active' | 'eaten';
export type PopKind = 'light' | 'bonus' | 'eat' | 'caught';
export type Announce = 'bonusStart' | 'bonusEnd' | 'mothEaten' | 'waveClear' | null;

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
  collected: number;
  lightsLeft: number;
  lights: boolean[];
  bonuses: boolean[];
  bonusTimeLeft: number;
  eatStreak: number;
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
  announcePoints: number;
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
export function generateMaze(random: () => number, cols: number, rows: number, braid: number): Maze {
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
    if (random() < braid) carve(open, wall.a, wall.b, wall.dir);
  }
  return { cols, rows, open };
}

/** Farthest-point sampling: spread-out cells, the first one far from `from`. */
function farthestCells(maze: Maze, from: number, count: number, excluded: ReadonlySet<number>): number[] {
  const chosen: number[] = [];
  const nearest = new Int32Array(maze.cols * maze.rows).fill(Number.MAX_SAFE_INTEGER);
  const grow = (seed: number): void => {
    const dist = bfsDistances(maze, seed);
    for (let i = 0; i < nearest.length; i++) if (dist[i] >= 0 && dist[i] < nearest[i]) nearest[i] = dist[i];
  };
  grow(from);
  while (chosen.length < count) {
    let best = -1;
    for (let i = 0; i < nearest.length; i++) {
      if (i === from || excluded.has(i) || chosen.includes(i)) continue;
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
  world.player = {
    x: startCol, y: startRow, prevX: startCol, prevY: startRow,
    heading: firstOpen(maze, startCol, startRow, PREFERRED),
    facing: firstOpen(maze, startCol, startRow, PREFERRED),
    desired: kept ?? firstOpen(maze, startCol, startRow, PREFERRED),
  };
  // A turn kept across a rest must not force the firefly into a wall at the start cell.
  if (!isOpen(maze, startCol, startRow, world.player.desired)) world.player.desired = world.player.heading;
  const homes = farthestCells(maze, world.start, config.mothKinds.length, new Set([world.start]));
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
      releaseAt: i * config.releaseStep,
      wanderTarget: null, wanderUntil: 0,
      corner: i % corners.length,
    };
  });
  world.bonusTimeLeft = 0;
  world.eatStreak = 0;
  world.playTime = 0;
}

/** A fresh maze for a wave: lights everywhere except the start cell, four moon flowers spread out. */
function setupWave(world: World): void {
  const { config } = world;
  world.maze = generateMaze(world.random, config.cols, config.rows, config.braid);
  world.start = cellIndex(config.cols, Math.floor(config.cols / 2), config.rows - 1);
  const cells = config.cols * config.rows;
  world.lights = new Array<boolean>(cells).fill(true);
  world.lights[world.start] = false;
  world.lightsLeft = cells - 1;
  world.collected = 0;
  const homes = new Set(farthestCells(world.maze, world.start, config.mothKinds.length, new Set([world.start])));
  const flowers = farthestCells(world.maze, world.start, 4, new Set([world.start, ...homes]));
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
    lightsLeft: 0,
    lights: [],
    bonuses: [],
    bonusTimeLeft: 0,
    eatStreak: 0,
    player: undefined as unknown as World['player'],
    moths: [],
    pops: [],
    caughtBy: null,
    result: null,
    pending: null,
    restDuration: REST_TIME,
    announce: null,
    announcePoints: 0,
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

/** What a moth is doing right now, for the drawings: sleepy and harmless never tell by colour alone. */
export type MothMode = 'nest' | 'eaten' | 'flee' | 'chase';
export function mothMode(world: World, moth: Moth): MothMode {
  if (moth.state === 'nest') return 'nest';
  if (moth.state === 'eaten') return 'eaten';
  return world.bonusTimeLeft > 0 ? 'flee' : 'chase';
}

export const playerSpeed = (world: World): number =>
  world.config.playerSpeed * (1 + 0.03 * (world.wave - 1));

const KIND_SPEED: Record<MothKind, number> = { direct: 1, ambush: 0.96, wander: 0.82, shy: 0.93 };

export function mothSpeed(world: World, moth: Moth): number {
  const base = world.config.playerSpeed * world.config.mothFactor * (1 + 0.06 * (world.wave - 1));
  if (moth.state === 'eaten') return base * 1.6;
  const mode = mothMode(world, moth);
  return base * KIND_SPEED[moth.kind] * (mode === 'flee' ? 0.72 : 1);
}

/**
 * Asks for a turn. The wish is kept until a way opens that way, across rests
 * and captures too, so no turn is ever lost.
 */
export function queueDirection(world: World, dir: Dir): void {
  world.player.desired = dir;
  world.player.facing = dir;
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

/** The cell a waiting moth aims at: a few steps ahead of the firefly, never through a hedge. */
function aheadCell(world: World, ahead: number): number {
  const { maze, player } = world;
  let col = Math.round(player.x);
  let row = Math.round(player.y);
  for (let i = 0; i < ahead; i++) {
    if (!isOpen(maze, col, row, player.heading)) break;
    col += DELTA[player.heading].x;
    row += DELTA[player.heading].y;
  }
  return cellIndex(maze.cols, col, row);
}

/** Neighbouring direction that best approaches (or flees) a target, straight first on ties. */
function bestDir(world: World, moth: Moth, dist: Int32Array, flee: boolean): Dir {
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
    const score = flee ? d : -d;
    if (score > bestScore) {
      bestScore = score;
      best = dir;
    }
  }
  return best;
}

function chooseMothDir(world: World, moth: Moth): Dir {
  const { maze, config } = world;
  const col = Math.round(moth.x);
  const row = Math.round(moth.y);
  const options = openDirs(maze, col, row);
  if (options.length === 1) return options[0];
  const cell = cellIndex(maze.cols, col, row);
  if (moth.state === 'eaten') return bestDir(world, moth, bfsDistances(maze, moth.spawn), false);
  if (world.bonusTimeLeft > 0) return bestDir(world, moth, bfsDistances(maze, playerCell(world)), true);
  switch (moth.kind) {
    case 'direct':
      if (config.hesitate > 0 && world.random() < config.hesitate) {
        return options[randomInt(world.random, options.length)];
      }
      return bestDir(world, moth, bfsDistances(maze, playerCell(world)), false);
    case 'ambush':
      return bestDir(world, moth, bfsDistances(maze, aheadCell(world, config.ambushAhead)), false);
    case 'wander': {
      if (moth.wanderTarget === null || moth.wanderTarget === cell || world.time >= moth.wanderUntil) {
        moth.wanderTarget = randomInt(world.random, maze.cols * maze.rows);
        moth.wanderUntil = world.time + 6;
      }
      return bestDir(world, moth, bfsDistances(maze, moth.wanderTarget), false);
    }
    case 'shy': {
      const dist = bfsDistances(maze, playerCell(world));
      if (dist[cell] >= 0 && dist[cell] <= 4) return bestDir(world, moth, dist, false);
      const corners = [
        cellIndex(maze.cols, 0, 0),
        cellIndex(maze.cols, maze.cols - 1, 0),
        cellIndex(maze.cols, maze.cols - 1, maze.rows - 1),
        cellIndex(maze.cols, 0, maze.rows - 1),
      ];
      if (cell === corners[moth.corner]) moth.corner = (moth.corner + 1) % corners.length;
      return bestDir(world, moth, bfsDistances(maze, corners[moth.corner]), false);
    }
  }
}

/** Distance from `pos` along `heading` to the next cell centre. */
function toNextCentre(pos: number, heading: Dir): number {
  if (heading === 'right' || heading === 'down') return Math.floor(pos + 1e-9) + 1 - pos;
  return pos - (Math.ceil(pos - 1e-9) - 1);
}

/** Moves the firefly, turning at centres when the remembered turn opens. */
function movePlayer(world: World, dt: number): void {
  const p = world.player;
  if (p.desired === OPPOSITE[p.heading]) p.heading = p.desired;
  let left = playerSpeed(world) * dt;
  for (let guard = 0; guard < 5 && left > 0; guard++) {
    if (atCentre(p.x, p.y)) {
      p.x = Math.round(p.x);
      p.y = Math.round(p.y);
      const col = p.x;
      const row = p.y;
      if (isOpen(world.maze, col, row, p.desired)) p.heading = p.desired;
      else if (!isOpen(world.maze, col, row, p.heading)) return;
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
      const cell = cellIndex(world.maze.cols, moth.x, moth.y);
      if (moth.state === 'eaten' && cell === moth.spawn) {
        moth.state = 'nest';
        moth.releaseAt = world.playTime + 2.5;
        return;
      }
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

function reverseMoths(world: World): void {
  for (const moth of world.moths) {
    if (moth.state !== 'active') continue;
    const back = OPPOSITE[moth.heading];
    if (!atCentre(moth.x, moth.y) || isOpen(world.maze, Math.round(moth.x), Math.round(moth.y), back)) {
      moth.heading = back;
    }
  }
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
    world.score += 10;
    world.pops.push({ x: col, y: row, t: 0, kind: 'light' });
  }
  if (world.bonuses[cell]) {
    world.bonuses[cell] = false;
    world.bonusTimeLeft = BONUS_TIME;
    world.eatStreak = 0;
    world.score += 50;
    world.pops.push({ x: col, y: row, t: 0, kind: 'bonus' });
    world.announce = 'bonusStart';
    reverseMoths(world);
  }
}

function finishWave(world: World): void {
  world.score += WAVE_SCORE * world.wave;
  world.bonusTimeLeft = 0;
  world.announce = 'waveClear';
  if (world.wave >= WIN_WAVES) {
    world.phase = 'over';
    world.phaseTime = 0;
    world.result = 'won';
  } else {
    world.phase = 'rest';
    world.phaseTime = 0;
    world.pending = 'nextWave';
    world.restDuration = REST_TIME;
  }
}

function capture(world: World, moth: Moth): void {
  world.lives--;
  world.caughtBy = moth.kind;
  world.bonusTimeLeft = 0;
  world.phase = 'caught';
  world.phaseTime = 0;
  world.pops.push({ x: world.player.x, y: world.player.y, t: 0, kind: 'caught' });
}

function eatMoth(world: World, moth: Moth): void {
  moth.state = 'eaten';
  const points = 200 * 2 ** Math.min(world.eatStreak, 3);
  world.eatStreak++;
  world.score += points;
  world.announce = 'mothEaten';
  world.announcePoints = points;
  world.pops.push({ x: moth.x, y: moth.y, t: 0, kind: 'eat' });
}

function checkCollisions(world: World): void {
  const p = world.player;
  for (const moth of world.moths) {
    if (moth.state !== 'active') continue;
    const d = segmentDistance(p.prevX, p.prevY, p.x, p.y, moth.prevX, moth.prevY, moth.x, moth.y);
    if (d >= CAPTURE_RADIUS) continue;
    if (world.bonusTimeLeft > 0) eatMoth(world, moth);
    else {
      capture(world, moth);
      return;
    }
  }
}

/** Advances the world by `dt` seconds, in small substeps so no crossing slips between steps. */
export function stepWorld(world: World, dt: number): void {
  world.announce = null;
  world.announcePoints = 0;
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
        world.restDuration = REST_TIME;
      }
    }
    return;
  }
  if (world.phase === 'rest') {
    world.phaseTime += dt;
    agePops(world, dt);
    if (world.phaseTime >= world.restDuration) {
      if (world.pending === 'nextWave') {
        world.wave++;
        setupWave(world);
      }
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
    movePlayer(world, h);
    for (const moth of world.moths) {
      if (moth.state !== 'nest') moveMoth(world, moth, h);
    }
    if (world.bonusTimeLeft > 0) {
      world.bonusTimeLeft -= h;
      if (world.bonusTimeLeft <= 0) {
        world.bonusTimeLeft = 0;
        world.eatStreak = 0;
        world.announce = 'bonusEnd';
        reverseMoths(world);
      }
    }
    collectAt(world);
    checkCollisions(world);
    if (world.phase === 'playing' && world.lightsLeft <= 0) finishWave(world);
  }
  agePops(world, dt);
}

export const isOver = (world: World): boolean => world.phase === 'over';



