export const COLUMNS = 7;
export const ROWS = 6;

export type Player = 1 | 2;
export type Cell = 0 | Player;
/** Row by row from the top left corner: index = row * COLUMNS + column. */
export type Board = readonly Cell[];

export const emptyBoard = (): Board => Array<Cell>(COLUMNS * ROWS).fill(0);

export const opponent = (player: Player): Player => (player === 1 ? 2 : 1);

/** Every group of four aligned cells. */
export const LINES: readonly (readonly number[])[] = (() => {
  const lines: number[][] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      for (const [dc, dr] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const lastColumn = column + 3 * dc;
        if (lastColumn < 0 || lastColumn >= COLUMNS || row + 3 * dr >= ROWS) continue;
        lines.push([0, 1, 2, 3].map((i) => (row + i * dr) * COLUMNS + column + i * dc));
      }
    }
  }
  return lines;
})();

/** Row where a piece dropped in this column lands, or -1 when the column is full. */
export function landingRow(board: Board, column: number): number {
  for (let row = ROWS - 1; row >= 0; row--) {
    if (board[row * COLUMNS + column] === 0) return row;
  }
  return -1;
}

/** New board after a drop. Throws when the column is full. */
export function drop(board: Board, column: number, player: Player): Board {
  const row = landingRow(board, column);
  if (row < 0) throw new Error(`Column ${column} is full`);
  const next = [...board];
  next[row * COLUMNS + column] = player;
  return next;
}

/** Cells of every completed line, without duplicates; empty when nobody has won. */
export function winningCells(board: Board): number[] {
  const cells = LINES.filter(([a, b, c, d]) => board[a] !== 0 && board[a] === board[b] && board[a] === board[c] && board[a] === board[d]);
  return [...new Set(cells.flat())];
}

export const isFull = (board: Board): boolean => board.every((cell) => cell !== 0);
