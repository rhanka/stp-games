/**
 * Complete chess rules, without any drawing or timing.
 *
 * Squares are numbered 0 to 63 as they are read on a diagram seen from White: 0 is a8, 7 is h8, 63 is h1.
 * A piece is a kind (1 to 6) multiplied by its side: positive for White, negative for Black, 0 for an empty square.
 * A move is one integer, which keeps the computer search free of allocations.
 */

export type Side = 1 | -1;
export const WHITE: Side = 1;
export const BLACK: Side = -1;

export const PAWN = 1;
export const KNIGHT = 2;
export const BISHOP = 3;
export const ROOK = 4;
export const QUEEN = 5;
export const KING = 6;
export type Kind = 1 | 2 | 3 | 4 | 5 | 6;
/** Promotion choices, most frequent first. */
export const PROMOTIONS = [QUEEN, ROOK, BISHOP, KNIGHT] as const;

/** from (6 bits) | to (6 bits) | promotion kind (3 bits) | flag (2 bits) */
export type Move = number;
const FLAG_EN_PASSANT = 1 << 15;
const FLAG_CASTLE = 2 << 15;

export const moveFrom = (move: Move): number => move & 63;
export const moveTo = (move: Move): number => (move >> 6) & 63;
export const movePromotion = (move: Move): number => (move >> 12) & 7;
export const isEnPassant = (move: Move): boolean => (move & FLAG_EN_PASSANT) !== 0;
export const isCastle = (move: Move): boolean => (move & FLAG_CASTLE) !== 0;

/** Square of the rook that castles with this move, or -1. Allocates nothing: a view can ask at every frame. */
export function castlingRookSquare(move: Move): number {
  if (!isCastle(move)) return -1;
  const to = moveTo(move);
  return to > moveFrom(move) ? to + 1 : to - 2;
}

/** Squares of the rook that moves with the king, or null when the move is not castling. */
export function castlingRook(move: Move): { from: number; to: number } | null {
  const from = castlingRookSquare(move);
  return from < 0 ? null : { from, to: (moveFrom(move) + moveTo(move)) / 2 };
}

export const rowOf = (square: number): number => square >> 3;
export const colOf = (square: number): number => square & 7;
export const squareName = (square: number): string => 'abcdefgh'[colOf(square)] + String(8 - rowOf(square));
export const squareFrom = (name: string): number => (8 - Number(name[1])) * 8 + 'abcdefgh'.indexOf(name[0]);
export const kindOf = (piece: number): Kind => Math.abs(piece) as Kind;

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const LETTERS = ' PNBRQK';

const CASTLE_WHITE_SHORT = 1;
const CASTLE_WHITE_LONG = 2;
const CASTLE_BLACK_SHORT = 4;
const CASTLE_BLACK_LONG = 8;

/** Castling rights that survive a move from or to each square. */
const CASTLE_KEEP = new Uint8Array(64).fill(15);
CASTLE_KEEP[60] = 15 & ~(CASTLE_WHITE_SHORT | CASTLE_WHITE_LONG);
CASTLE_KEEP[63] = 15 & ~CASTLE_WHITE_SHORT;
CASTLE_KEEP[56] = 15 & ~CASTLE_WHITE_LONG;
CASTLE_KEEP[4] = 15 & ~(CASTLE_BLACK_SHORT | CASTLE_BLACK_LONG);
CASTLE_KEEP[7] = 15 & ~CASTLE_BLACK_SHORT;
CASTLE_KEEP[0] = 15 & ~CASTLE_BLACK_LONG;

const ORTHOGONALS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const DIAGONALS = [[-1, -1], [-1, 1], [1, -1], [1, 1]] as const;
const KNIGHT_JUMPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]] as const;

const offsetSquare = (square: number, dRow: number, dCol: number): number => {
  const row = rowOf(square) + dRow;
  const col = colOf(square) + dCol;
  return row >= 0 && row < 8 && col >= 0 && col < 8 ? row * 8 + col : -1;
};

const allSquares = Array.from({ length: 64 }, (_, square) => square);
const jumps = (steps: readonly (readonly [number, number])[]): number[][] =>
  allSquares.map((square) => steps.map(([r, c]) => offsetSquare(square, r, c)).filter((target) => target >= 0));
const KNIGHT_TARGETS = jumps(KNIGHT_JUMPS);
const KING_TARGETS = jumps([...ORTHOGONALS, ...DIAGONALS]);
/** RAYS[square][direction]: squares met in order; directions 0 to 3 are orthogonal, 4 to 7 diagonal. */
const RAYS = allSquares.map((square) =>
  [...ORTHOGONALS, ...DIAGONALS].map(([r, c]) => {
    const ray: number[] = [];
    for (let next = offsetSquare(square, r, c); next >= 0; next = offsetSquare(next, r, c)) ray.push(next);
    return ray;
  }),
);

export class Position {
  readonly board = new Int8Array(64);
  turn: Side = WHITE;
  castling = 0;
  /** Square passed over by a pawn that just moved two squares next to an enemy pawn, else -1. */
  enPassant = -1;
  /** Half moves since the last capture or pawn move. */
  halfmove = 0;
  fullmove = 1;
  private whiteKing = -1;
  private blackKing = -1;
  /** Four numbers per move played: captured piece, castling, enPassant, halfmove. */
  private readonly log: number[] = [];

  static fromFen(fen: string): Position {
    const [placement, turn, castling, enPassant, halfmove, fullmove] = fen.split(' ');
    const position = new Position();
    let square = 0;
    for (const char of placement) {
      if (char === '/') continue;
      if (char >= '1' && char <= '8') {
        square += Number(char);
        continue;
      }
      const upper = char.toUpperCase();
      const piece = LETTERS.indexOf(upper) * (char === upper ? WHITE : BLACK);
      if (piece === KING) position.whiteKing = square;
      if (piece === -KING) position.blackKing = square;
      position.board[square++] = piece;
    }
    position.turn = turn === 'b' ? BLACK : WHITE;
    [...'KQkq'].forEach((letter, bit) => {
      if (castling?.includes(letter)) position.castling |= 1 << bit;
    });
    position.enPassant = enPassant && enPassant !== '-' ? squareFrom(enPassant) : -1;
    position.halfmove = Number(halfmove ?? 0);
    position.fullmove = Number(fullmove ?? 1);
    return position;
  }

  toFen(): string {
    const rows = Array.from({ length: 8 }, (_, row) =>
      Array.from(this.board.subarray(row * 8, row * 8 + 8), (piece) => {
        const letter = LETTERS[Math.abs(piece)];
        return piece < 0 ? letter.toLowerCase() : letter;
      }).join('').replace(/ +/g, (gap) => String(gap.length)),
    );
    const castling = [...'KQkq'].filter((_, bit) => this.castling & (1 << bit)).join('') || '-';
    const enPassant = this.enPassant >= 0 ? squareName(this.enPassant) : '-';
    return [rows.join('/'), this.turn === WHITE ? 'w' : 'b', castling, enPassant, this.halfmove, this.fullmove].join(' ');
  }

  clone(): Position {
    return Position.fromFen(this.toFen());
  }

  /** Identifies the position for the repetition rule. En passant counts only when that capture is legal. */
  key(): string {
    const enPassant = this.enPassant >= 0 && this.legalMoves().some(isEnPassant) ? this.enPassant : -1;
    return `${this.board.join('')}|${this.turn}|${this.castling}|${enPassant}`;
  }

  kingSquare(side: Side): number {
    return side === WHITE ? this.whiteKing : this.blackKing;
  }

  isAttacked(square: number, by: Side): boolean {
    const { board } = this;
    const knight = KNIGHT * by;
    for (const from of KNIGHT_TARGETS[square]) if (board[from] === knight) return true;
    const king = KING * by;
    for (const from of KING_TARGETS[square]) if (board[from] === king) return true;
    // A white pawn attacks upwards, so it stands one row below its target.
    const pawnRow = square + 8 * by;
    if (pawnRow >= 0 && pawnRow < 64) {
      const pawn = PAWN * by;
      const col = square & 7;
      if (col > 0 && board[pawnRow - 1] === pawn) return true;
      if (col < 7 && board[pawnRow + 1] === pawn) return true;
    }
    const queen = QUEEN * by;
    const rays = RAYS[square];
    for (let direction = 0; direction < 8; direction++) {
      const slider = (direction < 4 ? ROOK : BISHOP) * by;
      for (const from of rays[direction]) {
        const piece = board[from];
        if (piece === 0) continue;
        if (piece === slider || piece === queen) return true;
        break;
      }
    }
    return false;
  }

  inCheck(side: Side = this.turn): boolean {
    return this.isAttacked(this.kingSquare(side), -side as Side);
  }

  /**
   * Appends the moves of the side to move, ignoring whether its king ends up attacked.
   * With `forcing`, only captures and promotions.
   */
  generate(out: Move[], forcing = false): void {
    const { board, turn } = this;
    for (let from = 0; from < 64; from++) {
      const piece = board[from] * turn;
      if (piece <= 0) continue;
      if (piece === PAWN) {
        this.generatePawn(from, out, forcing);
      } else if (piece === KNIGHT || piece === KING) {
        for (const to of (piece === KNIGHT ? KNIGHT_TARGETS : KING_TARGETS)[from]) {
          const target = board[to] * turn;
          if (target < 0 || (target === 0 && !forcing)) out.push(from | (to << 6));
        }
        if (piece === KING && !forcing) this.generateCastling(from, out);
      } else {
        const rays = RAYS[from];
        const last = piece === ROOK ? 4 : 8;
        for (let direction = piece === BISHOP ? 4 : 0; direction < last; direction++) {
          for (const to of rays[direction]) {
            const target = board[to] * turn;
            if (target > 0) break;
            if (target < 0 || !forcing) out.push(from | (to << 6));
            if (target < 0) break;
          }
        }
      }
    }
  }

  private generatePawn(from: number, out: Move[], forcing: boolean): void {
    const { board, turn } = this;
    const ahead = from - 8 * turn;
    const row = from >> 3;
    const col = from & 7;
    const promotes = row === (turn === WHITE ? 1 : 6);
    const push = (to: number) => {
      if (promotes) for (const kind of PROMOTIONS) out.push(from | (to << 6) | (kind << 12));
      else out.push(from | (to << 6));
    };
    if (board[ahead] === 0 && (promotes || !forcing)) {
      push(ahead);
      const double = ahead - 8 * turn;
      if (row === (turn === WHITE ? 6 : 1) && board[double] === 0) out.push(from | (double << 6));
    }
    for (const side of [-1, 1]) {
      if (col + side < 0 || col + side > 7) continue;
      const to = ahead + side;
      if (board[to] * turn < 0) push(to);
      else if (to === this.enPassant) out.push(from | (to << 6) | FLAG_EN_PASSANT);
    }
  }

  private generateCastling(from: number, out: Move[]): void {
    const { board, turn } = this;
    const enemy = -turn as Side;
    const short = this.castling & (turn === WHITE ? CASTLE_WHITE_SHORT : CASTLE_BLACK_SHORT);
    const long = this.castling & (turn === WHITE ? CASTLE_WHITE_LONG : CASTLE_BLACK_LONG);
    if ((!short && !long) || this.isAttacked(from, enemy)) return;
    // The arrival square is checked with every other move, once the king has moved.
    if (short && !board[from + 1] && !board[from + 2] && !this.isAttacked(from + 1, enemy)) {
      out.push(from | ((from + 2) << 6) | FLAG_CASTLE);
    }
    if (long && !board[from - 1] && !board[from - 2] && !board[from - 3] && !this.isAttacked(from - 1, enemy)) {
      out.push(from | ((from - 2) << 6) | FLAG_CASTLE);
    }
  }

  /** Plays a generated move, without checking the safety of the king. */
  make(move: Move): void {
    const { board, turn } = this;
    const from = move & 63;
    const to = (move >> 6) & 63;
    const piece = board[from];
    const kind = piece * turn;
    const captureSquare = move & FLAG_EN_PASSANT ? to + 8 * turn : to;
    const captured = board[captureSquare];
    this.log.push(captured, this.castling, this.enPassant, this.halfmove);

    board[captureSquare] = 0;
    board[from] = 0;
    const promotion = (move >> 12) & 7;
    board[to] = promotion ? promotion * turn : piece;
    this.enPassant = -1;
    if (kind === KING) {
      if (turn === WHITE) this.whiteKing = to;
      else this.blackKing = to;
      if (move & FLAG_CASTLE) {
        const short = to > from;
        board[short ? to + 1 : to - 2] = 0;
        board[short ? to - 1 : to + 1] = ROOK * turn;
      }
    } else if (kind === PAWN && Math.abs(to - from) === 16) {
      const col = to & 7;
      const enemy = -PAWN * turn;
      if ((col > 0 && board[to - 1] === enemy) || (col < 7 && board[to + 1] === enemy)) this.enPassant = (from + to) >> 1;
    }
    this.castling &= CASTLE_KEEP[from] & CASTLE_KEEP[to];
    this.halfmove = captured || kind === PAWN ? 0 : this.halfmove + 1;
    if (turn === BLACK) this.fullmove++;
    this.turn = -turn as Side;
  }

  /** Takes back `move`, which must be the last one played. */
  unmake(move: Move): void {
    const { board, log } = this;
    const turn = -this.turn as Side;
    this.turn = turn;
    if (turn === BLACK) this.fullmove--;
    this.halfmove = log.pop()!;
    this.enPassant = log.pop()!;
    this.castling = log.pop()!;
    const captured = log.pop()!;
    const from = move & 63;
    const to = (move >> 6) & 63;
    const piece = (move >> 12) & 7 ? PAWN * turn : board[to];
    board[to] = 0;
    board[move & FLAG_EN_PASSANT ? to + 8 * turn : to] = captured;
    board[from] = piece;
    if (piece === KING * turn) {
      if (turn === WHITE) this.whiteKing = from;
      else this.blackKing = from;
      if (move & FLAG_CASTLE) {
        const short = to > from;
        board[short ? to - 1 : to + 1] = 0;
        board[short ? to + 1 : to - 2] = ROOK * turn;
      }
    }
  }

  legalMoves(): Move[] {
    const moves: Move[] = [];
    this.generate(moves);
    const side = this.turn;
    return moves.filter((move) => {
      this.make(move);
      const safe = !this.inCheck(side);
      this.unmake(move);
      return safe;
    });
  }

  /** True when no sequence of moves can give checkmate: bare kings, one minor piece, or bishops all on one colour. */
  hasInsufficientMaterial(): boolean {
    let knights = 0;
    let lightBishops = 0;
    let darkBishops = 0;
    for (let square = 0; square < 64; square++) {
      const kind = Math.abs(this.board[square]);
      if (kind === PAWN || kind === ROOK || kind === QUEEN) return false;
      if (kind === KNIGHT) knights++;
      if (kind === BISHOP) {
        if (((square >> 3) + square) & 1) darkBishops++;
        else lightBishops++;
      }
    }
    if (knights) return knights + lightBishops + darkBishops === 1;
    return !lightBishops || !darkBishops;
  }
}

/** Number of leaf positions after `depth` half moves: the usual proof of a move generator. */
export function perft(position: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = position.legalMoves();
  if (depth === 1) return moves.length;
  let total = 0;
  for (const move of moves) {
    position.make(move);
    total += perft(position, depth - 1);
    position.unmake(move);
  }
  return total;
}

export type Ending = 'checkmate' | 'stalemate' | 'material' | 'repetition' | 'fifty';

/** Why the king cannot castle with a rook. The first two last until the end of the game. */
export type CastlingRefusal = 'king-moved' | 'rook-moved' | 'check' | 'blocked' | 'crossing' | 'arrival';

export interface PlayedMove {
  move: Move;
  /** Signed piece before any promotion. */
  piece: number;
  /** Signed captured piece, or 0. */
  captured: number;
}

/** A game in progress: the position, its history, and the end of game rules that depend on it. */
export class Match {
  position: Position;
  readonly history: PlayedMove[] = [];
  legal: Move[] = [];
  ending: Ending | null = null;
  check = false;
  private readonly keys: string[] = [];
  /** How many times each position was met. */
  private readonly met = new Map<string, number>();

  constructor(fen: string = START) {
    this.position = Position.fromFen(fen);
    this.meet();
    this.refresh();
  }

  /** Another position, as a new game from there. */
  restart(fen: string): void {
    this.position = Position.fromFen(fen);
    this.history.length = 0;
    this.keys.length = 0;
    this.met.clear();
    this.meet();
    this.refresh();
  }

  get turn(): Side {
    return this.position.turn;
  }

  get last(): PlayedMove | undefined {
    return this.history.at(-1);
  }

  /** Every position reached so far, as given by `Position.key`. */
  get seen(): readonly string[] {
    return this.keys;
  }

  movesFrom(square: number): Move[] {
    return this.legal.filter((move) => moveFrom(move) === square);
  }

  /** Why the side to move cannot castle with its rook on `rook`, or null when it can. */
  castlingRefusal(rook: number): CastlingRefusal | null {
    const { position, turn, history } = this;
    const king = position.kingSquare(turn);
    const home = turn === WHITE ? 60 : 4;
    if (king !== home || history.some(({ piece }) => piece === KING * turn)) return 'king-moved';
    const short = rook > king;
    const right = turn === WHITE
      ? (short ? CASTLE_WHITE_SHORT : CASTLE_WHITE_LONG)
      : (short ? CASTLE_BLACK_SHORT : CASTLE_BLACK_LONG);
    if (rook !== (short ? home + 3 : home - 4) || !(position.castling & right)) return 'rook-moved';
    if (this.check) return 'check';
    const step = short ? 1 : -1;
    for (let square = king + step; square !== rook; square += step) if (position.board[square]) return 'blocked';
    const enemy = -turn as Side;
    if (position.isAttacked(king + step, enemy)) return 'crossing';
    return position.isAttacked(king + 2 * step, enemy) ? 'arrival' : null;
  }

  /** Plays a legal move. Returns false, and changes nothing, when it is not legal or the game is over. */
  play(move: Move): boolean {
    if (this.ending || !this.legal.includes(move)) return false;
    const { board, turn } = this.position;
    const piece = board[moveFrom(move)];
    const captured = isEnPassant(move) ? -PAWN * turn : board[moveTo(move)];
    this.position.make(move);
    this.history.push({ move, piece, captured });
    this.meet();
    this.refresh();
    return true;
  }

  takeBack(): boolean {
    const last = this.history.pop();
    if (!last) return false;
    this.position.unmake(last.move);
    const key = this.keys.pop()!;
    this.met.set(key, this.met.get(key)! - 1);
    this.refresh();
    return true;
  }

  private meet(): void {
    const key = this.position.key();
    this.keys.push(key);
    this.met.set(key, (this.met.get(key) ?? 0) + 1);
  }

  private refresh(): void {
    const { position } = this;
    this.legal = position.legalMoves();
    this.check = position.inCheck();
    if (!this.legal.length) this.ending = this.check ? 'checkmate' : 'stalemate';
    else if (position.hasInsufficientMaterial()) this.ending = 'material';
    else if (this.met.get(this.keys.at(-1)!)! >= 3) this.ending = 'repetition';
    else if (position.halfmove >= 100) this.ending = 'fifty';
    else this.ending = null;
  }
}
