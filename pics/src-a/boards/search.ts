/**
 * The computer of the family: alpha-beta, one level deeper at a time. It can stop after any number of positions and go on in the next frame.
 * The budget counts positions and not time: the same seed gives the same game on every device.
 */
import { shuffled } from '../core/random';
import type { Position } from './types';

export interface Strength {
  /** Moves ahead. */
  depth: number;
  /** Positions looked at for one answer, at most; one with many moves counts for more. */
  nodes: number;
  /** Any move so close to the best one can be played. */
  spread: number;
  /** Chance of a move at random, from 0 to 1: how a beginner overlooks things. */
  slip: number;
}

/** A won position is worth this, less the number of moves to get there. */
export const WIN = 1_000_000;
const NEAR_WIN = WIN / 2;
/** Moves without a choice that are followed beyond the depth, at most. */
const FORCED = 10;
/** The last moves ahead are searched in one go. With two of them, a frame of Le moulin looked at half as many positions again as it should. */
const IN_ONE_GO = 1;

const ENTRIES = 1 << 16;
/** What is known of the positions already seen: key, value, move, then depth and kind of value. One table for all the searches: each empties it. */
const keys = new Int32Array(ENTRIES);
const values = new Int32Array(ENTRIES);
/** A move can be a number beyond 32 bits, such as a long row of jumps. */
const best = new Float64Array(ENTRIES);
const kinds = new Int8Array(ENTRIES);
const depths = new Int8Array(ENTRIES);
let owner: Thinker | null = null;
const [EXACT, LEAST, MOST] = [1, 2, 3];

export class Thinker {
  /** The answer, once `run` has returned true. */
  choice: number;
  /** Its value for the side to play. */
  value = 0;
  /** Positions looked at so far. */
  count = 0;
  /** The number of positions where the search stops next. */
  private goal = 0;
  private stopped = false;
  private readonly work: Iterator<void> | null;
  private readonly position: Position;
  private readonly strength: Strength;

  /** `position` belongs to the search until it has answered: give a copy. `among`: the moves to choose from. */
  constructor(position: Position, strength: Strength, random: () => number, among = position.likely?.() ?? position.moves()) {
    this.position = position;
    this.strength = strength;
    const moves = shuffled(random, among);
    this.choice = moves[0];
    const slips = random() < strength.slip;
    this.work = moves.length < 2 || slips ? null : this.deepen(moves);
  }

  /** Looks at `budget` more positions, or a few more. True once it has answered. */
  run(budget: number): boolean {
    if (!this.work) return true;
    if (owner !== this) {
      // Another search used the table meanwhile, or none did.
      owner = this;
      kinds.fill(0);
    }
    this.goal = this.count + budget;
    return this.work.next().done === true;
  }

  private *deepen(moves: number[]): Generator<void> {
    const { depth: deepest, spread } = this.strength;
    /** The order of chance: with a spread, the first of the close moves in it is played. */
    const order = new Map(moves.map((move, i) => [move, i]));
    for (let depth = 1; depth <= deepest; depth++) {
      const found: { move: number; value: number }[] = [];
      let most = -Infinity;
      for (const move of moves) {
        // Below the window, a value is only a limit: far enough from the best one, it does not matter.
        const value = yield* this.after(move, depth - 1, -WIN, Math.max(-WIN, most - spread - 1), 1);
        if (this.stopped) break;
        found.push({ move, value });
        most = Math.max(most, value);
      }
      if (found.length === 0) break;
      // A depth that was cut short still counts for the moves that it has seen: the best one of before came first.
      const close = found.filter(({ value }) => value >= most - spread);
      this.choice = close[0].move;
      this.value = most;
      if (spread > 0) this.choice = close.reduce((a, b) => (order.get(a.move)! < order.get(b.move)! ? a : b)).move;
      if (this.stopped || Math.abs(most) > NEAR_WIN) break;
      found.sort((a, b) => b.value - a.value);
      moves = found.map(({ move }) => move);
    }
  }

  /** The value of a move for the side that plays it. `low` and `alpha`: the limits, the first one as the other side sees it. */
  private *after(move: number, depth: number, low: number, alpha: number, ply: number): Generator<void, number> {
    const { position } = this;
    position.play(move);
    const value = depth > IN_ONE_GO ? -(yield* this.deep(depth, low, -alpha, ply)) : -this.plain(depth, low, -alpha, ply);
    position.undo();
    if (this.count >= this.goal) yield;
    return value;
  }

  private *deep(depth: number, alpha: number, beta: number, ply: number): Generator<void, number> {
    const known = this.enter(depth, alpha, beta, ply);
    if (known !== null) return known;
    let most = -WIN;
    let first = -1;
    const from = alpha;
    const moves = this.ordered();
    const next = this.left(depth, ply, moves.length);
    for (const move of moves) {
      const value = yield* this.after(move, next, -beta, alpha, ply + 1);
      if (this.stopped) return 0;
      if (value > most) [most, first] = [value, move];
      if (most > alpha) alpha = most;
      if (alpha >= beta) break;
    }
    this.keep(depth, most, first, from, beta, ply);
    return most;
  }

  /** The same without a stop: a function that can stop costs more than the positions that it looks at. */
  private plain(depth: number, alpha: number, beta: number, ply: number): number {
    const known = this.enter(depth, alpha, beta, ply);
    if (known !== null) return known;
    const { position } = this;
    let most = -WIN;
    let first = -1;
    const from = alpha;
    const moves = this.ordered();
    const next = this.left(depth, ply, moves.length);
    for (const move of moves) {
      position.play(move);
      const value = -this.plain(next, -beta, -alpha, ply + 1);
      position.undo();
      if (this.stopped) return 0;
      if (value > most) [most, first] = [value, move];
      if (most > alpha) alpha = most;
      if (alpha >= beta) break;
    }
    this.keep(depth, most, first, from, beta, ply);
    return most;
  }

  /** Moves ahead after this one. An answer without a choice costs nothing: what it leads to is seen. */
  private left(depth: number, ply: number, moves: number): number {
    return moves === 1 && ply < this.strength.depth + FORCED ? depth : depth - 1;
  }

  /** The value of the position when nothing has to be searched, or null. */
  private enter(depth: number, alpha: number, beta: number, ply: number): number | null {
    const { position } = this;
    this.count++;
    this.stopped ||= this.count >= this.strength.nodes;
    if (this.stopped) return 0;
    const end = position.end();
    if (end) return end.winner === null ? 0 : (end.winner === position.turn ? 1 : -1) * (WIN - ply);
    if (depth <= 0) return position.value();
    if (!position.key) return null;
    const key = position.key();
    const at = key & (ENTRIES - 1);
    if (kinds[at] === 0 || keys[at] !== key || depths[at] < depth) return null;
    const kept = values[at];
    const value = kept > NEAR_WIN ? kept - ply : kept < -NEAR_WIN ? kept + ply : kept;
    const kind = kinds[at];
    return kind === EXACT || (kind === LEAST && value >= beta) || (kind === MOST && value <= alpha) ? value : null;
  }

  private keep(depth: number, value: number, move: number, alpha: number, beta: number, ply: number): void {
    const key = this.position.key?.();
    if (key === undefined) return;
    const at = key & (ENTRIES - 1);
    keys[at] = key;
    values[at] = value > NEAR_WIN ? value + ply : value < -NEAR_WIN ? value - ply : value;
    best[at] = move;
    depths[at] = depth;
    kinds[at] = value >= beta ? LEAST : value <= alpha ? MOST : EXACT;
  }

  /** The best move of an earlier look goes first; the game gives the others from the likely ones to the others. */
  private ordered(): number[] {
    const { position } = this;
    const moves = position.likely?.() ?? position.moves();
    // A position with many moves takes longer: it counts for more.
    this.count += moves.length >> 3;
    const key = position.key?.();
    if (key === undefined) return moves;
    const at = key & (ENTRIES - 1);
    if (kinds[at] === 0 || keys[at] !== key) return moves;
    const place = moves.indexOf(best[at]);
    if (place > 0) {
      moves.splice(place, 1);
      moves.unshift(best[at]);
    }
    return moves;
  }
}
