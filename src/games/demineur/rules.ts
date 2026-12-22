/**
 * Pure Démineur rules: a gentle field where sleeping hedgehogs hide under
 * covered cells. No DOM, no rendering, no state kept between calls except
 * inside the board value handed in by the caller.
 *
 * Guarantees, by construction:
 * - Mines are placed only after the first uncover attempt, outside that
 *   cell and its neighbors, so the first cell always opens a whole area.
 * - A placement is accepted only when `solvesByLogic` proves it can be
 *   finished by deduction alone (basic constraints plus subset reasoning),
 *   simulating only certain reveals and flags. `generateMines` returns
 *   null when its attempt budget runs out; the caller retries in slices
 *   with fresh attempts until a board passes, so every dealt board is
 *   logic-solvable and no guessing is ever required by the layout.
 *   (Player-placed marks can still be wrong: that is the player's play,
 *   not the board's.)
 */

export type LevelId = 'facile' | 'moyen' | 'difficile';

export interface LevelConfig {
  id: LevelId;
  cols: number;
  rows: number;
  mines: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { id: 'facile', cols: 8, rows: 10, mines: 10 },
  // Grid shapes follow the board-area ratio of the view (see
  // layoutFor), so the cells are as large as the view allows; mine
  // counts keep roughly the old densities on the new cell counts.
  moyen: { id: 'moyen', cols: 9, rows: 12, mines: 18 },
  difficile: { id: 'difficile', cols: 10, rows: 13, mines: 27 },
};

export function parseLevel(value: string | undefined): LevelConfig {
  if (value === 'moyen' || value === 'difficile') return LEVELS[value];
  return LEVELS.facile;
}

export function indexOf(cols: number, row: number, col: number): number {
  return row * cols + col;
}

export function rowOf(cols: number, index: number): number {
  return Math.floor(index / cols);
}

export function colOf(cols: number, index: number): number {
  return index % cols;
}

export function neighborsOf(cols: number, rows: number, index: number): number[] {
  const row = rowOf(cols, index);
  const col = colOf(cols, index);
  const result: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) result.push(indexOf(cols, r, c));
    }
  }
  return result;
}

/** Hidden (covered, unflagged) and flagged neighbor counts of a cell. */
export function neighborStats(
  board: BoardState,
  index: number,
): { hidden: number; flagged: number } {
  let hidden = 0;
  let flagged = 0;
  for (const neighbor of neighborsOf(board.config.cols, board.config.rows, index)) {
    if (board.flagged[neighbor] && !board.revealed[neighbor]) flagged++;
    else if (!board.revealed[neighbor]) hidden++;
  }
  return { hidden, flagged };
}

/** Neighboring mine count for every cell (mine cells count their neighbors too, unused). */
export function computeCounts(cols: number, rows: number, mines: ReadonlySet<number> | readonly boolean[]): number[] {
  const isMine = (index: number): boolean =>
    Array.isArray(mines) ? mines[index] === true : (mines as ReadonlySet<number>).has(index);
  const counts: number[] = [];
  for (let index = 0; index < cols * rows; index++) {
    let count = 0;
    for (const neighbor of neighborsOf(cols, rows, index)) if (isMine(neighbor)) count++;
    counts.push(count);
  }
  return counts;
}

export interface BoardState {
  config: LevelConfig;
  /** False until the first uncover, when mines are placed by the caller. */
  placed: boolean;
  mine: boolean[];
  count: number[];
  revealed: boolean[];
  flagged: boolean[];
}

export function createBoard(config: LevelConfig): BoardState {
  const cells = config.cols * config.rows;
  return {
    config,
    placed: false,
    mine: Array.from({ length: cells }, () => false),
    count: Array.from({ length: cells }, () => 0),
    revealed: Array.from({ length: cells }, () => false),
    flagged: Array.from({ length: cells }, () => false),
  };
}

export function placeMines(board: BoardState, mineIndices: readonly number[]): void {
  board.mine = board.mine.map(() => false);
  for (const index of mineIndices) board.mine[index] = true;
  board.count = computeCounts(board.config.cols, board.config.rows, board.mine);
  board.placed = true;
}

export function flaggedCount(board: BoardState): number {
  let total = 0;
  for (const flag of board.flagged) if (flag) total++;
  return total;
}

/** Mines minus marks placed. Can go negative when extra marks are placed, as in classic counters. */
export function remainingMarks(board: BoardState): number {
  return board.config.mines - flaggedCount(board);
}

export function uncoveredSafeCount(board: BoardState): number {
  let total = 0;
  for (let index = 0; index < board.revealed.length; index++) {
    if (board.revealed[index] && !board.mine[index]) total++;
  }
  return total;
}

export function totalSafeCells(board: BoardState): number {
  return board.config.cols * board.config.rows - board.config.mines;
}

export function isWon(board: BoardState): boolean {
  return board.placed && uncoveredSafeCount(board) === totalSafeCells(board);
}

export interface FlagResult {
  changed: boolean;
  flagged: boolean;
}

/** Toggles a mark on a covered cell. Revealed cells never change. */
export function toggleFlag(board: BoardState, index: number): FlagResult {
  if (index < 0 || index >= board.revealed.length || board.revealed[index]) {
    return { changed: false, flagged: board.flagged[index] ?? false };
  }
  board.flagged[index] = !board.flagged[index];
  return { changed: true, flagged: board.flagged[index] };
}

/** Flood reveal from a covered safe cell: opens the whole empty area plus its border numbers. */
function floodReveal(board: BoardState, start: number, into: number[]): void {
  const { cols, rows } = board.config;
  const stack = [start];
  while (stack.length > 0) {
    const index = stack.pop() as number;
    if (board.revealed[index] || board.flagged[index] || board.mine[index]) continue;
    board.revealed[index] = true;
    into.push(index);
    if (board.count[index] === 0) {
      for (const neighbor of neighborsOf(cols, rows, index)) {
        if (!board.revealed[neighbor] && !board.flagged[neighbor] && !board.mine[neighbor]) {
          stack.push(neighbor);
        }
      }
    }
  }
}

export interface UncoverResult {
  changed: boolean;
  /** True when the target was a revealed number whose marks are all placed (a chord). */
  chord: boolean;
  revealed: number[];
  /** Index of the woken hedgehog cell, or null. Its cell is left covered; the caller draws it awake. */
  woke: number | null;
  won: boolean;
}

/**
 * Uncovers a cell, or chords a revealed number.
 * - Covered safe cell: flood reveal.
 * - Covered mine: wakes it, reveals nothing.
 * - Revealed number with exactly as many flagged neighbors as its count:
 *   uncovers every other covered neighbor (flooding zeros). A wrong mark
 *   therefore wakes the hedgehog it hid.
 * - Flagged cells and unsatisfied numbers never change.
 */
export function uncover(board: BoardState, index: number): UncoverResult {
  const { cols, rows } = board.config;
  const revealed: number[] = [];
  const noop: UncoverResult = { changed: false, chord: false, revealed, woke: null, won: false };
  if (index < 0 || index >= board.revealed.length || !board.placed) return noop;

  if (board.revealed[index]) {
    const count = board.count[index];
    if (count === 0) return noop;
    const neighbors = neighborsOf(cols, rows, index);
    const flagged = neighbors.filter((neighbor) => board.flagged[neighbor]).length;
    if (flagged !== count) return noop;
    let woke: number | null = null;
    for (const neighbor of neighbors) {
      if (board.revealed[neighbor] || board.flagged[neighbor]) continue;
      if (board.mine[neighbor]) {
        woke = neighbor;
      } else {
        floodReveal(board, neighbor, revealed);
      }
    }
    return { changed: revealed.length > 0 || woke !== null, chord: true, revealed, woke, won: woke === null && isWon(board) };
  }

  if (board.flagged[index]) return noop;
  if (board.mine[index]) {
    return { changed: true, chord: false, revealed, woke: index, won: false };
  }
  floodReveal(board, index, revealed);
  return { changed: revealed.length > 0, chord: false, revealed, woke: null, won: isWon(board) };
}

interface Constraint {
  hidden: number[];
  remaining: number;
}

/**
 * Simulates perfect deduction from the first reveal: basic single-number
 * rules plus subset reasoning between pairs of numbers. Only cells the
 * simulation can prove safe are revealed (with flooding) and only proven
 * mines are flagged, so a true result means the board needs no guess
 * under these rules. A false result means deduction stalls, not that the
 * board is impossible with deeper reasoning.
 */
export function solvesByLogic(config: LevelConfig, mineIndices: readonly number[], safeIndex: number): boolean {
  const { cols, rows } = config;
  const cells = cols * rows;
  const mine = Array.from({ length: cells }, () => false);
  for (const index of mineIndices) mine[index] = true;
  const count = computeCounts(cols, rows, mine);
  // 0 unknown, 1 revealed, 2 flagged as a proven mine.
  const knowledge: number[] = Array.from({ length: cells }, () => 0);

  const revealWithFlood = (start: number): void => {
    const stack = [start];
    while (stack.length > 0) {
      const index = stack.pop() as number;
      if (knowledge[index] !== 0 || mine[index]) continue;
      knowledge[index] = 1;
      if (count[index] === 0) {
        for (const neighbor of neighborsOf(cols, rows, index)) {
          if (knowledge[neighbor] === 0 && !mine[neighbor]) stack.push(neighbor);
        }
      }
    }
  };

  if (safeIndex < 0 || safeIndex >= cells || mine[safeIndex]) return false;
  revealWithFlood(safeIndex);

  const isSolved = (): boolean => {
    for (let index = 0; index < cells; index++) if (!mine[index] && knowledge[index] !== 1) return false;
    return true;
  };

  for (let pass = 0; pass < cells; pass++) {
    if (isSolved()) return true;
    const constraints: Constraint[] = [];
    for (let index = 0; index < cells; index++) {
      if (knowledge[index] !== 1 || count[index] === 0) continue;
      const hidden: number[] = [];
      let flagged = 0;
      for (const neighbor of neighborsOf(cols, rows, index)) {
        if (knowledge[neighbor] === 0) hidden.push(neighbor);
        else if (knowledge[neighbor] === 2) flagged++;
      }
      if (hidden.length > 0) constraints.push({ hidden, remaining: count[index] - flagged });
    }

    const safeToReveal = new Set<number>();
    const minesToFlag = new Set<number>();
    const consider = (hidden: readonly number[], remaining: number): void => {
      if (remaining === 0) for (const cell of hidden) safeToReveal.add(cell);
      else if (remaining === hidden.length) for (const cell of hidden) minesToFlag.add(cell);
    };
    for (const constraint of constraints) consider(constraint.hidden, constraint.remaining);

    // Subset reasoning: when one number's hidden neighbors sit inside
    // another's, the difference carries the difference of the counts.
    for (let i = 0; i < constraints.length; i++) {
      for (let j = 0; j < constraints.length; j++) {
        if (i === j) continue;
        const inner = constraints[i];
        const outer = constraints[j];
        if (inner.hidden.length >= outer.hidden.length) continue;
        const outerSet = new Set(outer.hidden);
        if (!inner.hidden.every((cell) => outerSet.has(cell))) continue;
        const innerSet = new Set(inner.hidden);
        const difference = outer.hidden.filter((cell) => !innerSet.has(cell));
        consider(difference, outer.remaining - inner.remaining);
      }
    }

    if (safeToReveal.size === 0 && minesToFlag.size === 0) return false;
    for (const cell of minesToFlag) if (knowledge[cell] === 0) knowledge[cell] = 2;
    for (const cell of safeToReveal) revealWithFlood(cell);
  }
  return isSolved();
}

/**
 * Tries up to `maxAttempts` random placements (seeded `random`, mines kept
 * out of `safeIndex` and its neighbors) and returns the first sorted
 * placement that `solvesByLogic` accepts, or null when the budget runs out.
 * Callers that must guarantee a solvable board retry with fresh attempts
 * (for example one slice per frame) until a placement comes back.
 */
export function generateMines(
  config: LevelConfig,
  safeIndex: number,
  random: () => number,
  maxAttempts: number,
): number[] | null {
  const { cols, rows, mines } = config;
  const forbidden = new Set<number>([safeIndex, ...neighborsOf(cols, rows, safeIndex)]);
  const candidates: number[] = [];
  for (let index = 0; index < cols * rows; index++) if (!forbidden.has(index)) candidates.push(index);
  if (candidates.length < mines) return null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    // Fisher-Yates partial shuffle driven by the caller's seeded source.
    const pool = [...candidates];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const tmp = pool[i];
      pool[i] = pool[j];
      pool[j] = tmp;
    }
    const picked = pool.slice(0, mines).sort((a, b) => a - b);
    if (solvesByLogic(config, picked, safeIndex)) return picked;
  }
  return null;
}

/**
 * Logical view size. At a 360x640 window the shell leaves about
 * 336 x 494 CSS px for the canvas, so the view keeps that 336:494
 * ratio: at 360 wide that is 360 x 529, and the shell scale is about
 * 336/360 in BOTH dimensions — the whole canvas is used, with no
 * letterboxing on either side.
 */
export const VIEW_WIDTH = 360;
export const VIEW_HEIGHT = 529;

/** Toolbar holding the uncover/mark switch and the remaining-marks count. */
export const TOOLBAR_X = 8;
export const TOOLBAR_Y = 8;
export const TOOLBAR_WIDTH = VIEW_WIDTH - 16;
export const TOOLBAR_HEIGHT = 52;

export const BOARD_TOP = TOOLBAR_Y + TOOLBAR_HEIGHT + 6;
export const BOARD_BOTTOM = VIEW_HEIGHT - 4;
export const BOARD_SIDE = 4;
export const CELL_GAP = 2;

export interface BoardLayout {
  cell: number;
  gap: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Square cells fitting both the usable width and the height under the
 * toolbar, centered in the free rectangle. Every level fits the portrait
 * view without scrolling, so the whole field stays visible for deduction:
 * Facile cells reach 42 logical units, Moyen 36 and Difficile 33 — the
 * largest squares this view holds for each grid (about 39.2, 33.6 and
 * 30.8 CSS px at the real 336/360 scale). Together with the aim
 * bubble shown while a finger is down (see index.ts), that is the aiming
 * aid for cells smaller than a fingertip.
 */
export function layoutFor(config: LevelConfig): BoardLayout {
  const availableWidth = VIEW_WIDTH - BOARD_SIDE * 2;
  const availableHeight = BOARD_BOTTOM - BOARD_TOP;
  const byWidth = (availableWidth - (config.cols - 1) * CELL_GAP) / config.cols;
  const byHeight = (availableHeight - (config.rows - 1) * CELL_GAP) / config.rows;
  const cell = Math.floor(Math.min(byWidth, byHeight));
  const width = config.cols * cell + (config.cols - 1) * CELL_GAP;
  const height = config.rows * cell + (config.rows - 1) * CELL_GAP;
  return {
    cell,
    gap: CELL_GAP,
    left: Math.round((VIEW_WIDTH - width) / 2),
    top: BOARD_TOP + Math.round((availableHeight - height) / 2),
    width,
    height,
  };
}

export function cellRect(layout: BoardLayout, cols: number, index: number): { x: number; y: number; size: number } {
  const step = layout.cell + layout.gap;
  return {
    x: layout.left + colOf(cols, index) * step,
    y: layout.top + rowOf(cols, index) * step,
    size: layout.cell,
  };
}

export function cellCenter(layout: BoardLayout, cols: number, index: number): { x: number; y: number } {
  const rect = cellRect(layout, cols, index);
  return { x: rect.x + rect.size / 2, y: rect.y + rect.size / 2 };
}

/** Cell containing the point, or null outside the board rectangle. */
export function cellAt(layout: BoardLayout, config: LevelConfig, x: number, y: number): number | null {
  const step = layout.cell + layout.gap;
  const col = Math.floor((x - layout.left) / step);
  const row = Math.floor((y - layout.top) / step);
  if (col < 0 || col >= config.cols || row < 0 || row >= config.rows) return null;
  return indexOf(config.cols, row, col);
}

/**
 * Aim assistance for a finger: the cell whose center is nearest to the
 * point, when the point lies within half a cell of the board rectangle.
 * Edge cells therefore accept releases that land just outside them.
 */
export function nearestCellAt(layout: BoardLayout, config: LevelConfig, x: number, y: number): number | null {
  const margin = layout.cell / 2;
  if (
    x < layout.left - margin ||
    x > layout.left + layout.width + margin ||
    y < layout.top - margin ||
    y > layout.top + layout.height + margin
  ) {
    return null;
  }
  let best: number | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < config.cols * config.rows; index++) {
    const center = cellCenter(layout, config.cols, index);
    const distance = Math.hypot(center.x - x, center.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = index;
    }
  }
  return best;
}


