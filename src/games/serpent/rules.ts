/** Pure rules for Serpent: no DOM, no rendering. The instance in index.ts drives these. */

export const COLS = 15;
export const ROWS = 20;
export const TOTAL_CELLS = COLS * ROWS;

/** Maximum number of turns waiting to be applied, so quick inputs are not lost. */
export const MAX_PENDING_TURNS = 2;

export type Direction = 'up' | 'down' | 'left' | 'right';
export type WallsMode = 'stop' | 'wrap';
export type SpeedId = 'slow' | 'medium' | 'fast';

export interface Cell {
  readonly x: number;
  readonly y: number;
}

export const DELTAS: Readonly<Record<Direction, Cell>> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Constant speeds, in grid steps per second. The speed never grows during a round. */
export const SPEEDS: Readonly<Record<SpeedId, { readonly stepsPerSecond: number }>> = {
  slow: { stepsPerSecond: 5 },
  medium: { stepsPerSecond: 8 },
  fast: { stepsPerSecond: 12 },
};

export function speedIntervalSeconds(speed: SpeedId): number {
  return 1 / SPEEDS[speed].stepsPerSecond;
}

export function opposite(direction: Direction): Direction {
  switch (direction) {
    case 'up':
      return 'down';
    case 'down':
      return 'up';
    case 'left':
      return 'right';
    case 'right':
      return 'left';
  }
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

function inBounds(cell: Cell): boolean {
  return cell.x >= 0 && cell.x < COLS && cell.y >= 0 && cell.y < ROWS;
}

/** A free cell for the next fruit, never on the snake. Null when the grid is full. */
export function spawnFruit(snake: readonly Cell[], random: () => number): Cell | null {
  const occupied = new Set(snake.map((cell) => cell.y * COLS + cell.x));
  const free: Cell[] = [];
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (!occupied.has(y * COLS + x)) free.push({ x, y });
    }
  }
  if (free.length === 0) return null;
  const index = Math.min(free.length - 1, Math.max(0, Math.floor(random() * free.length)));
  return free[index] ?? null;
}

export interface GameState {
  /** Head first. */
  readonly snake: readonly Cell[];
  /**
   * Segment positions before the last step, aligned with `snake` (same length),
   * so the renderer can interpolate between the two. Head is snapped after a wrap.
   */
  readonly previous: readonly Cell[];
  readonly direction: Direction;
  /** Turns waiting to be applied, at most MAX_PENDING_TURNS. */
  readonly pending: readonly Direction[];
  readonly fruit: Cell | null;
  /** Fruits eaten. */
  readonly score: number;
  readonly alive: boolean;
  /** True when the snake fills the whole grid. */
  readonly won: boolean;
  readonly walls: WallsMode;
}

export function createGame(random: () => number, walls: WallsMode = 'stop'): GameState {
  const cx = Math.floor(COLS / 2);
  const cy = Math.floor(ROWS / 2);
  const snake: Cell[] = [
    { x: cx, y: cy },
    { x: cx - 1, y: cy },
    { x: cx - 2, y: cy },
  ];
  // Keep the first fruit clear of the start panel drawn over the last rows,
  // so it stays visible before the round starts.
  let fruit = spawnFruit(snake, random);
  for (let attempt = 0; fruit !== null && fruit.y >= ROWS - 4 && attempt < 8; attempt++) {
    fruit = spawnFruit(snake, random);
  }
  return {
    snake,
    previous: snake,
    direction: 'right',
    pending: [],
    fruit,
    score: 0,
    alive: true,
    won: false,
    walls,
  };
}

export type QueueRejection = 'reversal' | 'duplicate' | 'full' | 'ended';

export interface QueueResult {
  readonly state: GameState;
  readonly accepted: boolean;
  readonly rejection?: QueueRejection;
}

/**
 * Buffers a turn. The new direction is checked against the last queued turn
 * (or the current direction), so turning up then quickly left is allowed
 * while moving right, but a direct reversal — or a repeat — is refused.
 */
export function queueDirection(state: GameState, direction: Direction): QueueResult {
  if (!state.alive || state.won) return { state, accepted: false, rejection: 'ended' };
  if (state.pending.length >= MAX_PENDING_TURNS) return { state, accepted: false, rejection: 'full' };
  const reference = state.pending[state.pending.length - 1] ?? state.direction;
  if (direction === reference) return { state, accepted: false, rejection: 'duplicate' };
  if (direction === opposite(reference)) return { state, accepted: false, rejection: 'reversal' };
  return { state: { ...state, pending: [...state.pending, direction] }, accepted: true };
}

export interface StepEvent {
  readonly ate: boolean;
  readonly died: boolean;
  /** Why the round ended: a closed wall, or the snake's own body. Null while alive. */
  readonly deathCause: 'wall' | 'self' | null;
  readonly won: boolean;
  readonly wrapped: boolean;
}

const NO_EVENT: StepEvent = { ate: false, died: false, deathCause: null, won: false, wrapped: false };

function died(
  state: GameState,
  direction: Direction,
  pending: readonly Direction[],
  cause: 'wall' | 'self',
): { state: GameState; event: StepEvent } {
  return {
    state: { ...state, direction, pending, alive: false, previous: state.snake },
    event: { ate: false, died: true, deathCause: cause, won: false, wrapped: false },
  };
}

/**
 * Advances the snake by one cell. Applies the first still-valid buffered turn.
 * Moving into the cell the tail is leaving is allowed; eating keeps the tail.
 * With wrapping walls the head reappears on the opposite side.
 */
export function step(state: GameState, random: () => number): { state: GameState; event: StepEvent } {
  if (!state.alive || state.won || state.snake.length === 0) return { state, event: NO_EVENT };

  let direction = state.direction;
  let rest: Direction[] = [...state.pending];
  while (rest.length > 0) {
    const next = rest[0] as Direction;
    rest = rest.slice(1);
    if (next !== direction && next !== opposite(direction)) {
      direction = next;
      break;
    }
  }

  const head = state.snake[0] as Cell;
  const delta = DELTAS[direction];
  let nx = head.x + delta.x;
  let ny = head.y + delta.y;
  let wrapped = false;
  if (!inBounds({ x: nx, y: ny })) {
    if (state.walls !== 'wrap') return died(state, direction, rest, 'wall');
    nx = (nx + COLS) % COLS;
    ny = (ny + ROWS) % ROWS;
    wrapped = true;
  }
  const newHead: Cell = { x: nx, y: ny };
  const eating = state.fruit !== null && sameCell(newHead, state.fruit);

  // The tail cell is vacated this step unless the snake grows.
  const body = eating ? state.snake : state.snake.slice(0, -1);
  if (body.some((cell) => sameCell(cell, newHead))) return died(state, direction, rest, 'self');

  const snake: Cell[] = eating ? [newHead, ...state.snake] : [newHead, ...state.snake.slice(0, -1)];
  const tail = state.snake[state.snake.length - 1] as Cell;
  let previous: Cell[] = eating ? [...state.snake, tail] : [...state.snake];
  if (wrapped) previous = [newHead, ...previous.slice(1)];

  const won = eating && snake.length >= TOTAL_CELLS;
  const fruit = eating ? (won ? null : spawnFruit(snake, random)) : state.fruit;
  return {
    state: {
      snake,
      previous,
      direction,
      pending: rest,
      fruit,
      score: state.score + (eating ? 1 : 0),
      alive: true,
      won,
      walls: state.walls,
    },
    event: { ate: eating, died: false, deathCause: null, won, wrapped },
  };
}

