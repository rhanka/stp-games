import { COLUMNS, drop, landingRow, LINES, opponent, ROWS, winningCells, type Board, type Player } from './rules';

export type Level = 'facile' | 'difficile';

const SEARCH_DEPTH = 7;
const WIN = 100_000;
const CENTRE_FIRST = [3, 2, 4, 1, 5, 0, 6];
/** Value of an open line by number of pieces of one side. */
const WORTH = [0, 1, 6, 30, 0];

const LINES_BY_CELL = Array.from({ length: COLUMNS * ROWS }, (_, cell) => LINES.filter((line) => line.includes(cell)));

/** Column chosen by the computer. The board must have a free column. */
export function chooseColumn(board: Board, player: Player, level: Level, random: () => number): number {
  return level === 'facile' ? easy(board, player, random) : search(board, player, random);
}

const pick = (columns: readonly number[], random: () => number) => columns[Math.floor(random() * columns.length)];

/** Sees one move ahead, and misses a threat from time to time. */
function easy(board: Board, player: Player, random: () => number): number {
  const free = CENTRE_FIRST.filter((column) => landingRow(board, column) >= 0);
  const wins = (side: Player) => free.find((column) => winningCells(drop(board, column, side)).length > 0);
  const win = wins(player);
  if (win !== undefined) return win;
  const threat = wins(opponent(player));
  if (threat !== undefined && random() < 0.75) return threat;
  return pick(free, random);
}

/** Alpha-beta search at a fixed depth, with a random choice between equal columns. */
function search(board: Board, player: Player, random: () => number): number {
  const cells = Int8Array.from(board);
  const heights = Array.from({ length: COLUMNS }, (_, column) => landingRow(board, column));

  const completes = (cell: number, side: Player) =>
    LINES_BY_CELL[cell].some((line) => cells[line[0]] === side && cells[line[1]] === side && cells[line[2]] === side && cells[line[3]] === side);

  const evaluate = (side: Player) => {
    let total = 0;
    for (const line of LINES) {
      let own = 0;
      let other = 0;
      for (let i = 0; i < 4; i++) {
        const cell = cells[line[i]];
        if (cell === side) own++;
        else if (cell !== 0) other++;
      }
      if (other === 0) total += WORTH[own];
      else if (own === 0) total -= WORTH[other];
    }
    return total;
  };

  /** Score of a drop for `side`; a quick win is worth more than a late one. */
  const score = (column: number, side: Player, depth: number, alpha: number, beta: number): number => {
    const cell = heights[column] * COLUMNS + column;
    cells[cell] = side;
    heights[column]--;
    const value = completes(cell, side) ? WIN + depth : -best(opponent(side), depth - 1, -beta, -alpha);
    heights[column]++;
    cells[cell] = 0;
    return value;
  };

  const best = (side: Player, depth: number, alpha: number, beta: number): number => {
    if (heights.every((row) => row < 0)) return 0;
    if (depth === 0) return evaluate(side);
    let top = -Infinity;
    for (const column of CENTRE_FIRST) {
      if (heights[column] < 0) continue;
      top = Math.max(top, score(column, side, depth, Math.max(alpha, top), beta));
      if (top >= beta) break;
    }
    return top;
  };

  let top = -Infinity;
  let columns: number[] = [];
  for (const column of CENTRE_FIRST) {
    if (heights[column] < 0) continue;
    // One below the best score keeps equal scores exact.
    const value = score(column, player, SEARCH_DEPTH, top - 1, Infinity);
    if (value > top) {
      top = value;
      columns = [column];
    } else if (value === top) {
      columns.push(column);
    }
  }
  return pick(columns, random);
}
