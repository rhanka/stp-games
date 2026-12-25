/**
 * International draughts, 10x10. Pure rules.
 * Squares are indexed 0 to 49, which is the usual 1 to 50 numbering minus one: row by row from the
 * black side, dark squares only. White starts at the bottom and moves towards square 0.
 */

/** 1 is white, -1 is black. */
export type Side = 1 | -1;
export const WHITE: Side = 1;
export const BLACK: Side = -1;

export const EMPTY = 0;
export const MAN = 1;
export const KING = 2;
/** Marks, during a capture, a piece already jumped: it still blocks the way and cannot be jumped again. */
const TAKEN = 9;

export interface Move {
  readonly from: number;
  /** Landing squares in order. One entry for a plain move, one per captured piece for a capture. */
  readonly path: readonly number[];
  /** Captured squares, in the same order as `path`. Empty for a plain move. */
  readonly captured: readonly number[];
}

export interface State {
  /** 50 cells: `EMPTY`, or `MAN` / `KING` multiplied by the side. */
  readonly board: readonly number[];
  readonly turn: Side;
  /** Successive single moves made by kings without any capture. */
  readonly kingRun: number;
  /** Single moves played since the current kind of limited endgame was reached. */
  readonly endgameRun: number;
  /** Occurrences of each position since the last man move or capture. */
  readonly seen: Readonly<Record<string, number>>;
}

export type Result =
  | { readonly winner: Side; readonly reason: 'captured' | 'blocked' }
  | { readonly winner: null; readonly reason: 'repetition' | 'kings' | 'endgame' };

export const rowOf = (square: number): number => Math.floor(square / 5);
export const columnOf = (square: number): number => (square % 5) * 2 + (rowOf(square) % 2 === 0 ? 1 : 0);

/** Square at a row and a column, or null for a light square or a position outside the board. */
export function squareAtCell(row: number, column: number): number | null {
  if (row < 0 || row > 9 || column < 0 || column > 9 || (row + column) % 2 === 0) return null;
  return row * 5 + Math.floor(column / 2);
}

/** The first two directions go up the board (forward for white), the last two go down. */
const DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;

/** RAYS[square][direction]: the squares met when leaving `square`, nearest first. */
const RAYS: readonly (readonly (readonly number[])[])[] = Array.from({ length: 50 }, (_, square) =>
  DIRECTIONS.map(([dr, dc]) => {
    const ray: number[] = [];
    for (let i = 1; ; i++) {
      const next = squareAtCell(rowOf(square) + dr * i, columnOf(square) + dc * i);
      if (next === null) return ray;
      ray.push(next);
    }
  }),
);

export const sideOf = (cell: number): Side | 0 => (cell > 0 ? WHITE : cell < 0 ? BLACK : 0);
export const isKing = (cell: number): boolean => Math.abs(cell) === KING;
export const isCapture = (move: Move): boolean => move.captured.length > 0;
export const destination = (move: Move): number => move.path[move.path.length - 1];

/** What stands on the arrival square: a man is promoted only when its move ends on the last row. */
export function pieceAfter(cell: number, to: number): number {
  if (cell === MAN && to < 5) return KING;
  if (cell === -MAN && to >= 45) return -KING;
  return cell;
}

/**
 * Every legal move. Captures are compulsory and only those taking the most pieces are kept.
 * `board` is used as a scratch pad and restored before returning.
 */
export function generateMoves(board: number[], side: Side): Move[] {
  let moves: Move[] = [];
  let most = 0;
  const path: number[] = [];
  const captured: number[] = [];

  const explore = (from: number, at: number, king: boolean): void => {
    let extended = false;
    for (let d = 0; d < 4; d++) {
      const ray = RAYS[at][d];
      let i = 0;
      if (king) while (i < ray.length && board[ray[i]] === EMPTY) i++;
      if (i + 1 >= ray.length) continue;
      const victim = ray[i];
      const cell = board[victim];
      if (cell !== -side * MAN && cell !== -side * KING) continue;
      const last = king ? ray.length : i + 2;
      for (let j = i + 1; j < last && board[ray[j]] === EMPTY; j++) {
        extended = true;
        board[victim] = TAKEN;
        path.push(ray[j]);
        captured.push(victim);
        explore(from, ray[j], king);
        path.pop();
        captured.pop();
        board[victim] = cell;
      }
    }
    if (extended || captured.length === 0 || captured.length < most) return;
    if (captured.length > most) {
      most = captured.length;
      moves = [];
    }
    moves.push({ from, path: [...path], captured: [...captured] });
  };

  for (let square = 0; square < 50; square++) {
    const cell = board[square];
    if (cell * side <= 0) continue;
    // The starting square is free during the capture: the piece may cross it or land on it.
    board[square] = EMPTY;
    explore(square, square, isKing(cell));
    board[square] = cell;
  }
  if (most > 0) return moves;

  for (let square = 0; square < 50; square++) {
    const cell = board[square];
    if (cell * side <= 0) continue;
    const king = isKing(cell);
    const firstDirection = king || side === WHITE ? 0 : 2;
    const lastDirection = king || side === BLACK ? 4 : 2;
    for (let d = firstDirection; d < lastDirection; d++) {
      for (const to of RAYS[square][d]) {
        if (board[to] !== EMPTY) break;
        moves.push({ from: square, path: [to], captured: [] });
        if (!king) break;
      }
    }
  }
  return moves;
}

/** Keeps one move among captures that differ only by their route. */
export function distinctMoves(moves: Move[]): Move[] {
  if (moves.length < 2 || moves[0].captured.length < 2) return moves;
  const known = new Set<string>();
  return moves.filter((move) => {
    const key = `${move.from}>${destination(move)}:${[...move.captured].sort((a, b) => a - b).join()}`;
    if (known.has(key)) return false;
    known.add(key);
    return true;
  });
}

export const positionKey = (board: readonly number[], turn: Side): string => `${turn}:${board.join()}`;

export function createState(board: readonly number[], turn: Side): State {
  return { board: [...board], turn, kingRun: 0, endgameRun: 0, seen: { [positionKey(board, turn)]: 1 } };
}

export function initialState(): State {
  return createState(
    Array.from({ length: 50 }, (_, square) => (square < 20 ? -MAN : square >= 30 ? MAN : EMPTY)),
    WHITE,
  );
}

export const legalMoves = (state: State): Move[] => generateMoves([...state.board], state.turn);

export function countPieces(board: readonly number[], side: Side): { men: number; kings: number } {
  let men = 0;
  let kings = 0;
  for (const cell of board) {
    if (cell === side * MAN) men++;
    else if (cell === side * KING) kings++;
  }
  return { men, kings };
}

/**
 * Single moves allowed in an endgame against a lone king, or null when no limit applies:
 * 16 moves each against three pieces, 5 moves each against one or two, with at least one king among them.
 */
export function endgameLimit(board: readonly number[]): 32 | 10 | null {
  const white = countPieces(board, WHITE);
  const black = countPieces(board, BLACK);
  const alone = (count: { men: number; kings: number }) => count.men === 0 && count.kings === 1;
  const other = alone(white) ? black : alone(black) ? white : null;
  if (!other || other.kings === 0) return null;
  const total = other.men + other.kings;
  return total === 3 ? 32 : total <= 2 ? 10 : null;
}

/** Plays a legal move. Captured pieces leave the board only here, once the whole capture is over. */
export function applyMove(state: State, move: Move): State {
  const board = [...state.board];
  const cell = board[move.from];
  board[move.from] = EMPTY;
  for (const square of move.captured) board[square] = EMPTY;
  board[destination(move)] = pieceAfter(cell, destination(move));

  const turn: Side = state.turn === WHITE ? BLACK : WHITE;
  const reversible = isKing(cell) && !isCapture(move);
  const limit = endgameLimit(board);
  const key = positionKey(board, turn);
  const seen = reversible ? state.seen : {};
  return {
    board,
    turn,
    kingRun: reversible ? state.kingRun + 1 : 0,
    endgameRun: limit !== null && limit === endgameLimit(state.board) ? state.endgameRun + 1 : 0,
    seen: { ...seen, [key]: (seen[key] ?? 0) + 1 },
  };
}

/** Result of the position, or null while the game goes on. */
export function resultOf(state: State, moves: readonly Move[] = legalMoves(state)): Result | null {
  if (moves.length === 0) {
    const { men, kings } = countPieces(state.board, state.turn);
    return { winner: state.turn === WHITE ? BLACK : WHITE, reason: men + kings === 0 ? 'captured' : 'blocked' };
  }
  if (state.seen[positionKey(state.board, state.turn)] >= 3) return { winner: null, reason: 'repetition' };
  if (state.kingRun >= 50) return { winner: null, reason: 'kings' };
  const limit = endgameLimit(state.board);
  if (limit !== null && state.endgameRun >= limit) return { winner: null, reason: 'endgame' };
  return null;
}

/** Usual notation with squares 1 to 50, such as `32-28` or `28×19`. */
export function notation(move: Move): string {
  return `${move.from + 1}${isCapture(move) ? '×' : '-'}${destination(move) + 1}`;
}
