/**
 * Computer player: iterative deepening alpha-beta with an explicit stack, so that the search can stop after
 * any number of positions and go on in the next frame. The budget counts positions, not time: the same seed
 * gives the same game on every device.
 */
import { randomInt } from '../../core/random';
import {
  type Move, type Side, type State,
  BLACK, EMPTY, KING, MAN, WHITE, destination, distinctMoves, endgameLimit, generateMoves, pieceAfter, positionKey, rowOf,
  columnOf,
} from './rules';

export type Level = 'facile' | 'moyen' | 'difficile';

interface Settings {
  maxDepth: number;
  /** Total number of positions examined for one answer. */
  maxNodes: number;
  /** Moves this close to the best one (a man is worth 100) are played with equal chance. */
  tolerance: number;
  /** Chance of playing any legal move. */
  distraction: number;
}

/** Positions examined in one fixed step of 1/60 s. */
export const NODES_PER_STEP = 500;

export const LEVELS: Readonly<Record<Level, Settings>> = {
  facile: { maxDepth: 1, maxNodes: 4000, tolerance: 40, distraction: 0.35 },
  moyen: { maxDepth: 3, maxNodes: 4000, tolerance: 10, distraction: 0.05 },
  difficile: { maxDepth: 12, maxNodes: 8000, tolerance: 0, distraction: 0 },
};

const WIN = 100_000;
const INFINITE = 1_000_000;
const KING_VALUE = 320;

/** Value of a white man on each square: advance, centre, and a guard kept on the home row. */
const MAN_VALUE: readonly number[] = Array.from({ length: 50 }, (_, square) => {
  const advance = 9 - rowOf(square);
  const centre = 4.5 - Math.abs(columnOf(square) - 4.5);
  return MAN * 100 + advance * 2 + centre + (advance === 0 ? 8 : 0);
});

/** Score of a quiet position for `side`, in hundredths of a man. */
export function evaluate(board: readonly number[], side: Side): number {
  let score = 0;
  let pieces = 0;
  for (let square = 0; square < 50; square++) {
    const cell = board[square];
    if (cell === EMPTY) continue;
    pieces++;
    if (cell === MAN) score += MAN_VALUE[square];
    else if (cell === -MAN) score -= MAN_VALUE[49 - square];
    else score += cell === KING ? KING_VALUE : -KING_VALUE;
  }
  // Two pieces rarely beat a lone king.
  if (pieces <= 3 && endgameLimit(board) !== null) score /= 10;
  return score * side;
}

interface Frame {
  side: Side;
  depth: number;
  alpha: number;
  beta: number;
  best: number;
  moves: Move[];
  next: number;
  /** Saved cells of the move being explored. */
  moved: number;
  taken: number[];
}

export class Search {
  /** Best move known so far. Final once `run` returns true. */
  choice: Move;

  private readonly board: number[];
  private readonly state: State;
  private readonly settings: Settings;
  private readonly random: () => number;
  private readonly stack: Frame[] = [];
  private rootMoves: Move[];
  private scores: number[] = [];
  private depth = 1;
  private nodes = 0;
  private done = false;

  constructor(state: State, level: Level, random: () => number) {
    this.state = state;
    this.board = [...state.board];
    this.settings = LEVELS[level];
    this.random = random;
    this.rootMoves = distinctMoves(generateMoves(this.board, state.turn));
    if (this.rootMoves.length === 0) throw new Error('Search: no legal move');
    this.choice = this.rootMoves[0];
    if (this.rootMoves.length === 1) {
      this.done = true;
    } else if (random() < this.settings.distraction) {
      this.choice = this.rootMoves[randomInt(random, this.rootMoves.length)];
      this.done = true;
    } else {
      this.startIteration();
    }
  }

  /** Examines at most `budget` positions. Returns true once the choice is final. */
  run(budget: number): boolean {
    const stopAt = Math.min(this.nodes + budget, this.settings.maxNodes);
    while (!this.done && this.nodes < stopAt) this.advance();
    if (this.nodes >= this.settings.maxNodes) this.done = true;
    return this.done;
  }

  private startIteration(): void {
    this.scores = [];
    this.stack.push(this.frame(this.state.turn, this.depth, -INFINITE, INFINITE, this.rootMoves));
  }

  private frame(side: Side, depth: number, alpha: number, beta: number, moves: Move[]): Frame {
    return { side, depth, alpha, beta, best: -INFINITE, moves, next: 0, moved: EMPTY, taken: [] };
  }

  private advance(): void {
    const frame = this.stack[this.stack.length - 1];
    if (frame.next >= frame.moves.length || frame.alpha >= frame.beta) {
      this.stack.pop();
      const parent = this.stack[this.stack.length - 1];
      if (parent) this.credit(parent, -frame.best);
      else this.finishIteration();
      return;
    }

    this.play(frame, frame.moves[frame.next]);
    this.nodes++;
    const side: Side = frame.side === WHITE ? BLACK : WHITE;
    const moves = distinctMoves(generateMoves(this.board, side));
    const depth = frame.depth - 1;
    if (moves.length === 0) {
      this.credit(frame, WIN - this.stack.length); // the sooner the better
    } else if (depth <= 0 && moves[0].captured.length === 0) {
      this.credit(frame, -evaluate(this.board, side));
    } else {
      // Pending captures are always played out before judging a position.
      this.stack.push(this.frame(side, depth, -frame.beta, -frame.alpha, moves));
    }
  }

  /** Records the value of the move being explored, seen from the side that played it, and takes it back. */
  private credit(frame: Frame, value: number): void {
    const root = this.stack.length === 1;
    if (root) {
      // Going back to a known position leads to a draw by repetition.
      const turn: Side = frame.side === WHITE ? BLACK : WHITE;
      if (this.state.seen[positionKey(this.board, turn)]) value = 0;
      this.scores.push(value);
    }
    this.takeBack(frame, frame.moves[frame.next]);
    frame.next++;
    if (value > frame.best) frame.best = value;
    // At the root, scores close to the best one must stay exact because the choice is drawn among them.
    const bound = root ? frame.best - this.settings.tolerance - 1 : frame.best;
    if (bound > frame.alpha) frame.alpha = bound;
  }

  private finishIteration(): void {
    const best = Math.max(...this.scores);
    const close = this.rootMoves.filter((_, i) => this.scores[i] >= best - this.settings.tolerance);
    this.choice = close[randomInt(this.random, close.length)];
    // Trying the best moves first makes the next, deeper pass faster.
    const order = this.rootMoves.map((move, i) => ({ move, score: this.scores[i] }));
    this.rootMoves = order.sort((a, b) => b.score - a.score).map(({ move }) => move);
    this.depth++;
    if (this.depth > this.settings.maxDepth || Math.abs(best) > WIN / 2) this.done = true;
    else this.startIteration();
  }

  private play(frame: Frame, move: Move): void {
    const { board } = this;
    const to = destination(move);
    frame.moved = board[move.from];
    frame.taken = move.captured.map((square) => board[square]);
    board[move.from] = EMPTY;
    for (const square of move.captured) board[square] = EMPTY;
    board[to] = pieceAfter(frame.moved, to);
  }

  private takeBack(frame: Frame, move: Move): void {
    const { board } = this;
    board[destination(move)] = EMPTY;
    move.captured.forEach((square, i) => { board[square] = frame.taken[i]; });
    board[move.from] = frame.moved;
  }
}
