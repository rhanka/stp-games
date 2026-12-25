/** Nine Men's Morris: 24 points on three squares, nine pieces each. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

/** The points lie on a grid of 7 by 7, named by row and column. */
export const SIZE = { columns: 7, rows: 7 };
const PLACES = [0, 3, 6, 8, 10, 12, 16, 17, 18, 21, 22, 23, 25, 26, 27, 30, 31, 32, 36, 38, 40, 42, 45, 48];
export const POINTS: readonly number[] = PLACES;
const pointAt = new Map(PLACES.map((cell, point) => [cell, point]));
export const isPoint = (cell: number): boolean => pointAt.has(cell);

/** The sixteen lines of three points. */
export const LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12, 13, 14], [15, 16, 17], [18, 19, 20], [21, 22, 23],
  [0, 9, 21], [3, 10, 18], [6, 11, 15], [1, 4, 7], [16, 19, 22], [8, 12, 17], [5, 13, 20], [2, 14, 23],
];
const linesOf = PLACES.map((_, point) => LINES.filter((line) => line.includes(point)).map((line) => line.filter((other) => other !== point)));
/** Along a line, a piece goes to the next point. */
export const NEXT: readonly (readonly number[])[] = PLACES.map((_, point) => LINES.flatMap((line) => {
  const at = line.indexOf(point);
  return at < 0 ? [] : [line[at - 1], line[at + 1]].filter((other) => other !== undefined);
}));

const HAND = 9;
/** With three pieces, they fly: any empty point can be reached. */
const FLYING = 3;
/** Moves without a capture, both sides together, before a round without a winner. */
export const QUIET_MOVES = 60;

/** A move: where from, or `NOWHERE` for a piece of the hand, where to, and the piece taken, or `NOWHERE`. */
const NOWHERE = 24;
const BASE = 25;
const moveOf = (from: number, to: number, taken: number) => (from * BASE + to) * BASE + taken;
export const partsOf = (move: number) => ({ from: Math.floor(move / BASE / BASE), to: Math.floor(move / BASE) % BASE, taken: move % BASE });

/** Numbers that make the key of a position: one for each piece on each point, one for each hand, one for the side to play. */
const noise = Array.from({ length: 80 }, (_, i) => {
  // 0x9e3779b1 is the first prime of xxHash (Yann Collet), the two others end MurmurHash3 (Austin Appleby).
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});

export class Morris implements Position {
  readonly board = new Int8Array(49);
  turn: Side = 0;
  readonly hands: [number, number] = [HAND, HAND];
  readonly counts: [number, number] = [0, 0];
  /** Moves since the last piece was placed or taken. */
  private quiet = 0;
  private hash = 0;
  private readonly past: { move: number; quiet: number; hash: number }[] = [];

  at(point: number): number {
    return this.board[PLACES[point]];
  }

  private put(point: number, piece: number): void {
    const cell = PLACES[point];
    const before = this.board[cell];
    this.board[cell] = piece;
    this.hash ^= noise[2 * point + (before || piece) - 1];
    this.counts[(before || piece) - 1] += before ? -1 : 1;
  }

  key(): number {
    return this.hash ^ noise[50 + this.hands[0]] ^ noise[60 + this.hands[1]] ^ (this.turn ? noise[70] : 0);
  }

  /** True when a piece of this side on `to`, once it has left `from`, makes a line of three. */
  closes(piece: number, to: number, from = NOWHERE): boolean {
    return linesOf[to].some(([a, b]) => a !== from && b !== from && this.at(a) === piece && this.at(b) === piece);
  }

  /** The pieces that can be taken: those outside a line of three, or any when all are in one. */
  private victims(piece: number): number[] {
    const all: number[] = [];
    const free: number[] = [];
    for (let point = 0; point < 24; point++) {
      if (this.at(point) !== piece) continue;
      all.push(point);
      if (!this.closes(piece, point)) free.push(point);
    }
    return free.length > 0 ? free : all;
  }

  /** Those that take come first. */
  moves(): number[] {
    const { turn } = this;
    const piece = turn + 1;
    const taking: number[] = [];
    const quiet: number[] = [];
    let victims: number[] | null = null;
    const add = (from: number, to: number) => {
      if (this.closes(piece, to, from)) {
        victims ??= this.victims(2 - turn);
        for (const taken of victims) taking.push(moveOf(from, to, taken));
        if (victims.length === 0) quiet.push(moveOf(from, to, NOWHERE));
      } else quiet.push(moveOf(from, to, NOWHERE));
    };
    const flies = this.hands[turn] === 0 && this.counts[turn] <= FLYING;
    for (let from = 0; from < 24 && this.hands[turn] === 0; from++) {
      if (this.at(from) !== piece) continue;
      if (flies) {
        for (let to = 0; to < 24; to++) if (this.at(to) === 0) add(from, to);
      } else for (const to of NEXT[from]) if (this.at(to) === 0) add(from, to);
    }
    if (this.hands[turn] > 0) for (let to = 0; to < 24; to++) if (this.at(to) === 0) add(NOWHERE, to);
    return taking.concat(quiet);
  }

  play(move: number): void {
    const { from, to, taken } = partsOf(move);
    const { turn } = this;
    this.past.push({ move, quiet: this.quiet, hash: this.key() });
    this.quiet++;
    if (from === NOWHERE) {
      this.hands[turn]--;
      this.quiet = 0;
    } else this.put(from, 0);
    this.put(to, turn + 1);
    if (taken !== NOWHERE) {
      this.put(taken, 0);
      this.quiet = 0;
    }
    this.turn = turn === 0 ? 1 : 0;
  }

  undo(): void {
    const { move, quiet } = this.past.pop()!;
    const { from, to, taken } = partsOf(move);
    const turn: Side = this.turn === 0 ? 1 : 0;
    this.turn = turn;
    this.quiet = quiet;
    if (taken !== NOWHERE) this.put(taken, 2 - turn);
    this.put(to, 0);
    if (from === NOWHERE) this.hands[turn]++;
    else this.put(from, turn + 1);
  }

  /** How many times the side can go to a next point. */
  private freedom(side: Side): number {
    let free = 0;
    for (let point = 0; point < 24; point++) {
      if (this.at(point) !== side + 1) continue;
      for (const next of NEXT[point]) if (this.at(next) === 0) free++;
    }
    return free;
  }

  end(): End | null {
    const { turn, counts, hands } = this;
    const winner: Side = turn === 0 ? 1 : 0;
    if (hands[turn] > 0) return null;
    if (counts[turn] < FLYING) return { winner, reason: 'two' };
    if (counts[turn] > FLYING && this.freedom(turn) === 0) return { winner, reason: 'blocked' };
    if (this.quiet >= QUIET_MOVES) return { winner: null, reason: 'quiet' };
    if (this.quiet < 8) return null;
    const key = this.key();
    let seen = 1;
    for (let i = this.past.length - 2; i >= this.past.length - this.quiet && i >= 0; i -= 2) if (this.past[i].hash === key) seen++;
    return seen >= 3 ? { winner: null, reason: 'again' } : null;
  }

  value(): number {
    const { counts, hands, turn } = this;
    let value = 0;
    for (const side of [0, 1] as const) {
      const [piece, other] = [side + 1, 2 - side];
      let good = 100 * (counts[side] + hands[side]);
      for (const [a, b, c] of LINES) {
        const [x, y, z] = [this.at(a), this.at(b), this.at(c)];
        if (x === other || y === other || z === other) continue;
        const mine = Number(x === piece) + Number(y === piece) + Number(z === piece);
        good += mine === 3 ? 16 : mine === 2 ? 22 : mine;
      }
      good += 4 * this.freedom(side);
      // The next to play is ahead by a little: it can close the line that waits.
      value += side === turn ? good + 6 : -good;
    }
    return value;
  }

  steps(move: number): readonly Step[] {
    const { from, to, taken } = partsOf(move);
    return [
      ...(from === NOWHERE ? [{ does: 'place', cell: PLACES[to] } as const] : [{ does: 'lift', cell: PLACES[from] }, { does: 'land', cell: PLACES[to] }] as const),
      ...(taken === NOWHERE ? [] : [{ does: 'take', cell: PLACES[taken] } as const]),
    ];
  }
}
