/**
 * Computer player: iterative deepening alpha-beta with a quiescence search.
 *
 * The tree is walked with an explicit stack instead of recursion, so `run` can stop after any number of positions and
 * resume on the next frame. The budget is counted in positions, not in milliseconds: the same seed and the same moves
 * always give the same answer.
 */
import {
  BISHOP, KING, KNIGHT, PAWN, QUEEN, ROOK, WHITE,
  isEnPassant, moveFrom, movePromotion, moveTo,
  type Match, type Move, type Position, type Side,
} from './rules';

/** The rung of the computer: 1 to `RUNGS`. */
export type Level = number;

export interface Strength {
  depth: number;
  /** Follow captures past the last level, so that an exchange is counted to its end. */
  quiescence: boolean;
  /** Random bonus given to each candidate move, in hundredths of a pawn. */
  noise: number;
  /** Share of the moves chosen without looking at the reply. */
  slips: number;
}

const strength = (depth: number, noise: number, quiescence = true, slips = 0): Strength => ({ depth, quiescence, noise, slips });
/**
 * From the weakest to the strongest. Each one was measured against the one before (ladder.test.ts, docs/CHESS_LADDER.md): change none without a
 * new measure. A lower rung sees one move ahead and judges badly what it sees; a higher one sees further and judges better.
 * Rungs 1, 7 and 10 are the levels "Facile", "Moyen" and "Difficile" of the earlier releases, unchanged.
 */
export const STRENGTHS: readonly Strength[] = [
  strength(2, 70, false, 0.3), strength(1, 700), strength(1, 390), strength(1, 170), strength(2, 300),
  strength(2, 140), strength(2, 24), strength(12, 180), strength(12, 45), strength(12, 6),
];
export const RUNGS = STRENGTHS.length;
/** The three levels of the earlier releases: these rungs play as they did. */
export const EARLIER_LEVELS = { facile: '1', moyen: '7', difficile: '10' };

const INFINITY = 1_000_000;
const MATE = 100_000;
const MATE_ZONE = MATE - 1000;
const MAX_PLY = 40;
const MAX_QUIET_DEPTH = 8;

// Evaluation tables. Middle game and endgame values are blended by the material left on the board.
const VALUES = [0, 100, 320, 335, 500, 950, 0];
const PHASES = [0, 0, 1, 1, 2, 4, 0];
const FULL_PHASE = 24;

/** Bonus of a white piece; `rank` is 0 on its first row. */
function placement(kind: number, rank: number, file: number, endgame: boolean): number {
  const fileCentre = 3.5 - Math.abs(file - 3.5); // 0 on the edge, 3 in the centre
  const rankCentre = 3.5 - Math.abs(rank - 3.5);
  const centre = fileCentre + rankCentre;
  switch (kind) {
    case PAWN:
      if (endgame) return 5 + rank * rank * 3;
      return (rank - 1) * 4 + (fileCentre >= 3 ? [0, -14, 4, 22, 26, 28, 30, 0][rank] : 0) - (file === 0 || file === 7 ? 6 : 0);
    case KNIGHT:
      return centre * 9 - 32 - (rank === 0 ? 10 : 0);
    case BISHOP:
      return centre * 5 - 14 - (rank === 0 ? 12 : 0);
    case ROOK:
      return endgame ? 0 : (rank === 6 ? 18 : 0) + (rank === 0 ? fileCentre * 4 : 0);
    case QUEEN:
      return endgame ? centre * 4 - 10 : centre * 1.5 - 4;
    case KING:
      if (endgame) return centre * 10 - 30;
      return -rank * 22 + (rank === 0 ? (file >= 6 || file <= 2 ? 26 : 0) : 0) - (rank === 0 && file === 3 ? 4 : 0);
    default:
      return 0;
  }
}

/** Signed values, White positive, indexed by `(piece + 6) * 64 + square`. */
function buildTable(endgame: boolean): Int16Array {
  const table = new Int16Array(13 * 64);
  for (let kind = PAWN; kind <= KING; kind++) {
    for (let square = 0; square < 64; square++) {
      const row = square >> 3;
      const file = square & 7;
      table[(kind + 6) * 64 + square] = VALUES[kind] + placement(kind, 7 - row, file, endgame);
      table[(6 - kind) * 64 + square] = -VALUES[kind] - placement(kind, row, file, endgame);
    }
  }
  return table;
}
const MIDDLE = buildTable(false);
const END = buildTable(true);

interface Frame {
  moves: Move[];
  order: number[];
  index: number;
  legal: number;
  depth: number;
  alpha: number;
  beta: number;
  best: number;
  check: boolean;
  quiet: boolean;
  /** Move being explored from this position. */
  current: Move;
  middle: number;
  end: number;
  phase: number;
}

interface RootMove {
  move: Move;
  noise: number;
  total: number;
  /** Leads to a position already seen: worth a draw. */
  repeats: boolean;
}

const newFrame = (): Frame => ({
  moves: [], order: [], index: 0, legal: 0, depth: 0, alpha: 0, beta: 0, best: 0,
  check: false, quiet: false, current: 0, middle: 0, end: 0, phase: 0,
});

export class Search {
  /** Best move so far. Always legal, even when the search is stopped early. */
  best: Move;
  done = false;
  /** Last depth searched completely. */
  depth = 0;
  /** Positions visited. */
  visited = 0;

  private readonly position: Position;
  private readonly root: RootMove[];
  private readonly strength: Strength;
  private readonly maxDepth: number;
  private readonly frames = Array.from({ length: MAX_PLY + 1 }, newFrame);
  private readonly killers = new Int32Array((MAX_PLY + 1) * 2);
  private readonly quietHistory = new Int32Array(13 * 64);
  private ply = 0;
  private rootIndex = 0;
  private bestTotal = -INFINITY;

  constructor(match: Match, level: Level | Strength, random: () => number) {
    this.strength = typeof level === 'number' ? STRENGTHS[level - 1] : level;
    this.maxDepth = random() < this.strength.slips ? 1 : this.strength.depth;
    this.position = match.position.clone();
    const seen = new Set(match.seen);
    this.root = match.legal.map((move) => {
      this.position.make(move);
      const repeats = seen.has(this.position.key());
      this.position.unmake(move);
      return { move, noise: Math.floor(random() * this.strength.noise), total: this.score(move, 0), repeats };
    });
    this.root.sort((a, b) => b.total - a.total);
    this.best = this.root[0].move;
    this.done = this.root.length === 1;

    const base = this.frames[0];
    for (let square = 0; square < 64; square++) {
      const piece = this.position.board[square];
      const entry = (piece + 6) * 64 + square;
      base.middle += MIDDLE[entry];
      base.end += END[entry];
      base.phase += PHASES[Math.abs(piece)];
    }
    base.depth = 1;
  }

  /** Visits at most `positions` positions. Returns true once the search is complete. */
  run(positions: number): boolean {
    for (let left = positions; left > 0 && !this.done; left--) {
      if (this.ply === 0) this.stepRoot();
      else this.stepNode();
    }
    return this.done;
  }

  private stepRoot(): void {
    const { root } = this;
    if (this.rootIndex >= root.length) {
      const frame = this.frames[0];
      this.depth = frame.depth;
      if (frame.depth >= this.maxDepth || Math.abs(this.bestTotal) > MATE_ZONE) {
        this.done = true;
        return;
      }
      // The sort is stable and refuted moves share an upper bound, so the best move comes first in the next pass.
      root.sort((a, b) => b.total - a.total);
      frame.depth++;
      this.rootIndex = 0;
      this.bestTotal = -INFINITY;
      return;
    }
    const candidate = root[this.rootIndex];
    if (candidate.repeats) {
      this.receiveRoot(0);
      return;
    }
    // The noise is part of the comparison, so it shifts the window of each move.
    this.descend(this.frames[0], candidate.move, -INFINITY, candidate.noise - this.bestTotal);
  }

  private receiveRoot(score: number): void {
    const candidate = this.root[this.rootIndex++];
    const total = Math.abs(score) > MATE_ZONE ? score : score + candidate.noise;
    if (total > this.bestTotal) {
      this.bestTotal = total;
      this.best = candidate.move;
      candidate.total = total;
    } else {
      candidate.total = Math.min(total, this.bestTotal - 1);
    }
  }

  private stepNode(): void {
    const frame = this.frames[this.ply];
    if (frame.index >= frame.moves.length) {
      const exhaustive = frame.check || !frame.quiet;
      if (frame.legal > 0 || !exhaustive) this.back(frame.best);
      else this.back(frame.check ? this.ply - MATE : 0);
      return;
    }
    // Selection sort, one move at a time: most positions are left after a few moves.
    const { moves, order } = frame;
    let pick = frame.index;
    for (let i = pick + 1; i < moves.length; i++) if (order[i] > order[pick]) pick = i;
    const move = moves[pick];
    moves[pick] = moves[frame.index];
    order[pick] = order[frame.index];
    frame.index++;
    this.descend(frame, move, -frame.beta, -frame.alpha);
  }

  /** Plays `move` and opens the resulting position, or takes it back when it is illegal. */
  private descend(frame: Frame, move: Move, alpha: number, beta: number): void {
    const { position } = this;
    const { board, turn } = position;
    const from = moveFrom(move);
    const to = moveTo(move);
    const piece = board[from];
    const captureSquare = isEnPassant(move) ? to + 8 * turn : to;
    const captured = board[captureSquare];
    const placed = movePromotion(move) ? movePromotion(move) * turn : piece;
    position.make(move);
    this.visited++;
    if (position.inCheck(turn)) {
      position.unmake(move);
      return;
    }
    frame.legal++;
    frame.current = move;
    const leave = (piece + 6) * 64 + from;
    const arrive = (placed + 6) * 64 + to;
    const taken = (captured + 6) * 64 + captureSquare;
    // The rook of a castling move is not counted: the king bonus already rewards castling.
    const child = this.frames[++this.ply];
    child.middle = frame.middle - MIDDLE[leave] + MIDDLE[arrive] - MIDDLE[taken];
    child.end = frame.end - END[leave] + END[arrive] - END[taken];
    child.phase = frame.phase - PHASES[Math.abs(captured)] + PHASES[Math.abs(placed)] - PHASES[Math.abs(piece)];
    this.open(child, frame.depth - 1, alpha, beta);
  }

  private open(frame: Frame, depth: number, alpha: number, beta: number): void {
    const { position } = this;
    if (position.halfmove >= 100 || (frame.phase <= 1 && position.hasInsufficientMaterial())) {
      this.back(0);
      return;
    }
    frame.check = position.inCheck();
    frame.quiet = depth <= 0;
    frame.depth = depth;
    frame.alpha = alpha;
    frame.beta = beta;
    frame.best = -INFINITY;
    frame.index = 0;
    frame.legal = 0;
    frame.moves.length = 0;
    if (frame.quiet && !frame.check) {
      const stand = this.evaluate(frame);
      if (stand >= beta || !this.strength.quiescence || depth <= -MAX_QUIET_DEPTH || this.ply >= MAX_PLY) {
        this.back(stand);
        return;
      }
      frame.best = stand;
      if (stand > alpha) frame.alpha = stand;
      position.generate(frame.moves, true);
    } else {
      if (depth <= -MAX_QUIET_DEPTH || this.ply >= MAX_PLY) {
        this.back(this.evaluate(frame));
        return;
      }
      position.generate(frame.moves);
    }
    for (let i = 0; i < frame.moves.length; i++) frame.order[i] = this.score(frame.moves[i], this.ply);
  }

  /** Closes the current position and hands its value to the parent, seen from the parent's side. */
  private back(value: number): void {
    const parent = this.frames[--this.ply];
    const move = parent.current;
    this.position.unmake(move);
    const score = -value;
    if (this.ply === 0) {
      this.receiveRoot(score);
      return;
    }
    if (score > parent.best) parent.best = score;
    if (score > parent.alpha) parent.alpha = score;
    if (parent.alpha >= parent.beta) {
      if (this.position.board[moveTo(move)] === 0) this.rememberCutoff(move, parent.depth);
      parent.index = parent.moves.length; // cutoff
    }
  }

  private rememberCutoff(move: Move, depth: number): void {
    const slot = this.ply * 2;
    if (this.killers[slot] !== move) {
      this.killers[slot + 1] = this.killers[slot];
      this.killers[slot] = move;
    }
    const entry = (this.position.board[moveFrom(move)] + 6) * 64 + moveTo(move);
    this.quietHistory[entry] = Math.min(8000, this.quietHistory[entry] + Math.max(1, depth * depth));
  }

  /** Move ordering: good captures, then moves that refuted a sibling position, then the others. */
  private score(move: Move, ply: number): number {
    const { board } = this.position;
    const piece = board[moveFrom(move)];
    const captured = Math.abs(board[moveTo(move)]);
    const promotion = movePromotion(move);
    if (captured || promotion || isEnPassant(move)) {
      return 20_000 + VALUES[captured || PAWN] * 10 + VALUES[promotion] * 10 - VALUES[Math.abs(piece)];
    }
    if (move === this.killers[ply * 2]) return 10_000;
    if (move === this.killers[ply * 2 + 1]) return 9_000;
    return this.quietHistory[(piece + 6) * 64 + moveTo(move)];
  }

  /** Value of the position for the side to move. */
  private evaluate(frame: Frame): number {
    const phase = Math.min(frame.phase, FULL_PHASE);
    let value = (frame.middle * phase + frame.end * (FULL_PHASE - phase)) / FULL_PHASE;
    // With a large lead in a bare endgame, push the losing king to the edge and bring the other king closer.
    if (phase <= 8 && Math.abs(frame.end) > 300) {
      const leader: Side = frame.end > 0 ? 1 : -1;
      const winner = this.position.kingSquare(leader);
      const loser = this.position.kingSquare(-leader as Side);
      const rows = Math.abs((winner >> 3) - (loser >> 3));
      const cols = Math.abs((winner & 7) - (loser & 7));
      const edge = Math.abs((loser >> 3) - 3.5) + Math.abs((loser & 7) - 3.5);
      value += leader * (edge * 12 + (14 - rows - cols) * 6);
    }
    return Math.round(this.position.turn === WHITE ? value : -value);
  }
}
