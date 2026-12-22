import { COLUMNS, landingRow, LINES, opponent, ROWS, type Board, type Player } from './rules';

export type Level = 'facile' | 'moyen' | 'difficile';

/** Updates before the answer, at every level: 0.25 s, so that the move can be followed. */
export const SLICES = 15;
/** Search steps in one update. A count, not a duration: the same seed gives the same game on every device. */
const SLICE_STEPS = 6000;

const WIN = 100_000;
const CENTRE_FIRST = [3, 2, 4, 1, 5, 0, 6];
/** Value of an open line by number of pieces of one side. */
const WORTH = [0, 1, 6, 30, 0];
/**
 * Added by the hard level to a line that lacks one cell in a good row: when the grid fills up, the side that
 * started gets the odd rows, counted from the bottom, and the other side the even ones.
 */
const GOOD_ROW = 60;

/** Indices in LINES of the lines through each cell. */
const LINES_BY_CELL = Array.from({ length: COLUMNS * ROWS }, (_, cell) =>
  LINES.flatMap((line, index) => (line.includes(cell) ? [index] : [])));

export interface Thinker {
  /** Call once per update. Gives the chosen column at the last slice, null before. */
  think(): number | null;
}

/** The board must have a free column. */
export function createThinker(board: Board, player: Player, level: Level, random: () => number): Thinker {
  const position = createPosition(board, level === 'difficile' ? GOOD_ROW : 0);
  const search = level === 'difficile' ? createSearch(position, player) : null;
  let left = SLICES;
  return {
    think() {
      search?.run(SLICE_STEPS);
      if (--left > 0) return null;
      if (search) return pick(search.best(), random);
      return level === 'facile' ? easy(position, player, random) : medium(position, player, random);
    },
  };
}

const pick = (columns: readonly number[], random: () => number) => columns[Math.floor(random() * columns.length)];

/** Board that plays and takes back moves in place, with its evaluation kept up to date. */
function createPosition(board: Board, goodRow: number) {
  const heights = Array.from({ length: COLUMNS }, (_, column) => landingRow(board, column));
  const counts = [new Int8Array(LINES.length), new Int8Array(LINES.length)];
  /** Sum of the empty cells of each line: the missing cell itself when only one is left. */
  const missing = Int16Array.from(LINES, (line) => line.reduce((sum, cell) => sum + cell, 0));
  const worth = (side: Player, count: number, cell: number) =>
    count === 3 && Math.floor(cell / COLUMNS) % 2 === side % 2 ? WORTH[3] + goodRow : WORTH[count];
  let free = 0;
  let score = 0; // from the side of player 1

  /** Adds (1) or removes (-1) a piece. True when it completes a line. */
  const change = (cell: number, side: Player, step: 1 | -1): boolean => {
    const own = counts[side - 1];
    const other = counts[2 - side];
    const lines = LINES_BY_CELL[cell];
    let gain = 0;
    let won = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const before = own[line];
      const after = before + step;
      own[line] = after;
      const cellsBefore = missing[line];
      const cellsAfter = cellsBefore - step * cell;
      missing[line] = cellsAfter;
      if (other[line] === 0) gain += worth(side, after, cellsAfter) - worth(side, before, cellsBefore);
      else if (before === 0) gain += worth(opponent(side), other[line], cellsBefore);
      else if (after === 0) gain -= worth(opponent(side), other[line], cellsAfter);
      if (after === 4) won = true;
    }
    score += side === 1 ? gain : -gain;
    return won;
  };

  board.forEach((side, cell) => {
    if (side === 0) free++;
    else change(cell, side, 1);
  });

  const play = (column: number, side: Player): boolean => {
    const cell = heights[column] * COLUMNS + column;
    heights[column]--;
    free--;
    return change(cell, side, 1);
  };
  const undo = (column: number, side: Player) => {
    heights[column]++;
    free++;
    change(heights[column] * COLUMNS + column, side, -1);
  };

  return {
    play,
    undo,
    isOpen: (column: number) => heights[column] >= 0,
    freeCells: () => free,
    /** Open lines of `side` against those of the other side. */
    evaluate: (side: Player) => (side === 1 ? score : -score),
  };
}

type Position = ReturnType<typeof createPosition>;

const openColumns = (position: Position) => CENTRE_FIRST.filter(position.isOpen);

/** Columns where `side` completes a line at once. */
const winningColumns = (position: Position, side: Player) =>
  openColumns(position).filter((column) => {
    const won = position.play(column, side);
    position.undo(column, side);
    return won;
  });

/** Takes a win, misses every other threat, and otherwise plays anywhere, more often near the centre. */
function easy(position: Position, player: Player, random: () => number): number {
  const wins = winningColumns(position, player);
  if (wins.length > 0) return wins[0];
  const threats = winningColumns(position, opponent(player));
  if (threats.length > 0 && random() < 0.5) return threats[0];
  return pick(openColumns(position).flatMap((column) => Array<number>(4 - Math.abs(column - 3)).fill(column)), random);
}

/** Takes a win, blocks a threat, does not offer a win, then builds its lines. Never sees a double threat coming. */
function medium(position: Position, player: Player, random: () => number): number {
  const other = opponent(player);
  const wins = winningColumns(position, player);
  if (wins.length > 0) return wins[0];
  const threats = winningColumns(position, other);
  if (threats.length > 0) return threats[0];

  let top = -Infinity;
  let columns: number[] = [];
  for (const column of openColumns(position)) {
    position.play(column, player);
    const value = position.evaluate(player) - (winningColumns(position, other).length > 0 ? WIN : 0);
    position.undo(column, player);
    if (value > top) {
      top = value;
      columns = [];
    }
    if (value === top) columns.push(column);
  }
  return pick(columns, random);
}

/**
 * Alpha-beta search, one move deeper at each pass. Its own stack replaces recursion, so that it can stop
 * after any number of steps and resume at the next update.
 */
function createSearch(position: Position, player: Player) {
  const lastDepth = position.freeCells();
  const sides = [player, opponent(player)];
  // One entry per move from the current board.
  const next = new Int8Array(lastDepth);
  const played = new Int8Array(lastDepth);
  const alpha = new Float64Array(lastDepth);
  const beta = new Float64Array(lastDepth);
  const top = new Float64Array(lastDepth);

  let order = openColumns(position);
  let best = order; // equal columns of the last complete pass
  let columns: number[] = []; // same, for the current pass
  let depth = 1;
  let ply = 0;
  let done = false;

  const enter = (from: number, to: number) => {
    next[ply] = 0;
    alpha[ply] = from;
    beta[ply] = to;
    top[ply] = -Infinity;
  };
  enter(-Infinity, Infinity);

  /** Takes back the move of the current ply and keeps its value. */
  const record = (value: number) => {
    const column = played[ply];
    position.undo(column, sides[ply % 2]);
    if (ply === 0 && value >= top[0]) {
      if (value > top[0]) columns = [];
      columns.push(column);
    }
    if (value > top[ply]) top[ply] = value;
  };

  const endPass = () => {
    best = columns;
    done = depth === lastDepth || Math.abs(top[0]) > WIN / 2;
    if (done) return;
    depth++;
    order = [...best, ...order.filter((column) => !best.includes(column))];
    columns = [];
    enter(-Infinity, Infinity);
  };

  const step = () => {
    const moves = ply === 0 ? order : CENTRE_FIRST;
    if (next[ply] === moves.length || top[ply] >= beta[ply]) {
      if (ply === 0) return endPass();
      const value = -top[ply];
      ply--;
      return record(value);
    }
    const column = moves[next[ply]++];
    if (!position.isOpen(column)) return;
    const side = sides[ply % 2];
    played[ply] = column;
    if (position.play(column, side)) return record(WIN - ply); // a quick win is worth more than a late one
    if (position.freeCells() === 0) return record(0);
    if (ply + 1 === depth) return record(position.evaluate(side));
    // At the root, one below the best value keeps equal values exact.
    const floor = ply === 0 ? top[0] - 1 : Math.max(alpha[ply], top[ply]);
    const ceiling = beta[ply];
    ply++;
    enter(-ceiling, -floor);
  };

  return {
    run(steps: number) {
      for (let i = 0; i < steps && !done; i++) step();
    },
    best: (): readonly number[] => best,
  };
}
