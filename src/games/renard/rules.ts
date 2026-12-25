/** The Fox and the Geese: a cross of 33 places, one fox that jumps, geese that surround it. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

/** The places lie on a grid of 7 by 7, without its corners, named by row and column. */
export const SIZE = { columns: 7, rows: 7 };
export const isPlace = (cell: number): boolean => {
  const [row, column] = [Math.floor(cell / 7), cell % 7];
  return cell >= 0 && cell < 49 && ((row > 1 && row < 5) || (column > 1 && column < 5));
};
export const PLACES: readonly number[] = Array.from({ length: 49 }, (_, cell) => cell).filter(isPlace);
const COUNT = PLACES.length;
const placeAt = new Map(PLACES.map((cell, place) => [cell, place]));

/** Down the board first, then aside: the geese go only there. */
const WAYS = [[1, 0], [0, -1], [0, 1], [-1, 0]];
const GOOSE_WAYS = 3;
const placeOf = (cell: number, [down, across]: readonly number[]) => {
  const [row, column] = [Math.floor(cell / 7) + down, (cell % 7) + across];
  return row < 0 || column < 0 || column > 6 ? -1 : (placeAt.get(row * 7 + column) ?? -1);
};
const ROW = PLACES.map((cell) => Math.floor(cell / 7));
/** The place next to each one, for each way, or -1. */
const toWay: readonly (readonly number[])[] = PLACES.map((cell) => WAYS.map((way) => placeOf(cell, way)));

/** Thirteen, fifteen and seventeen geese are all usual. With seventeen, both sides win between players of the same strength: docs/BOARD_FAMILY.md. */
const FLOCK = PLACES.filter((cell) => cell < 21).concat(21, 27, 28, 34);
export const GEESE = FLOCK.length;
/** Two more, side by side with the others: an easier round for who has the geese. */
export const MORE = [29, 33];
const DEN = 24;
/** So many geese caught, and the others are too few to trap the fox. */
export const EATEN = 10;
/** Against the easy level: a round of about thirty turns instead of ninety, that the fox wins as often. */
export const EATEN_EASY = 7;
/** Moves without a goose that goes forward or is caught, both sides together, before the fox gets away. */
export const QUIET_MOVES = 40;

export const FOX = 1;
export const GOOSE = 2;
/**
 * A step is where from and where to; a row of jumps, from this number on, is its ways in base 5, the first one in the lowest digit.
 * A jump keeps the fox on rows and columns of the same parity, and each goose is jumped once: from there, 16 places at most can hold one. 16 digits of base 5 are below 2^53.
 */
const JUMPS = COUNT * COUNT;
const BASE = WAYS.length + 1;

/** Numbers that make the key of a position: one for each piece on each place, one for the side to play. */
const noise = Array.from({ length: 80 }, (_, i) => {
  // 0x9e3779b1 is the first prime of xxHash (Yann Collet), the two others end MurmurHash3 (Austin Appleby).
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});
/** For `value`: the places seen so far, and in which look. */
const queue = new Int8Array(COUNT);
const seen = new Int32Array(COUNT);
let look = 0;

export const isJump = (move: number): boolean => move >= JUMPS;

export class Chase implements Position {
  readonly board = new Int8Array(49);
  private readonly at = new Int8Array(COUNT);
  turn: Side = 0;
  fox: number;
  geese = 0;
  /** The rows that the geese have come down, all together. */
  private advance = 0;
  /** Moves since a goose went forward or was caught. */
  private quiet = 0;
  private hash = 0;
  private readonly past: { from: number; to: number; taken: number[]; quiet: number; hash: number }[] = [];

  private readonly all: number;
  readonly enough: number;

  /** `enough`: the geese caught that make the fox win. */
  constructor(more = false, enough = EATEN) {
    this.enough = enough;
    this.fox = placeAt.get(DEN)!;
    this.put(this.fox, FOX);
    for (const cell of more ? [...FLOCK, ...MORE] : FLOCK) this.put(placeAt.get(cell)!, GOOSE);
    this.all = this.geese;
  }

  private put(place: number, piece: number): void {
    const before = this.at[place];
    this.at[place] = piece;
    this.board[PLACES[place]] = piece;
    const which = before || piece;
    this.hash ^= noise[which === GOOSE ? place : place + 33];
    if (which === GOOSE) {
      const sign = before ? -1 : 1;
      this.geese += sign;
      this.advance += sign * Math.floor(PLACES[place] / 7);
    }
  }

  get eaten(): number {
    return this.all - this.geese;
  }

  /** The geese that the fox can jump now. */
  threats(): number {
    return toWay[this.fox].filter((over, way) => over >= 0 && this.at[over] === GOOSE && toWay[over][way] >= 0 && this.at[toWay[over][way]] === 0).length;
  }

  /** The turns that are left before the fox gets away. */
  get left(): number {
    return Math.ceil((QUIET_MOVES - this.quiet) / 2);
  }

  key(): number {
    return this.hash ^ (this.turn ? noise[70] : 0);
  }

  moves(): number[] {
    const { at, fox } = this;
    const all: number[] = [];
    if (this.turn === 0) {
      this.jumps(fox, 0, 1, all);
      for (const to of toWay[fox]) if (to >= 0 && at[to] === 0) all.push(fox * COUNT + to);
      return all;
    }
    for (let from = COUNT - 1; from >= 0; from--) {
      if (at[from] !== GOOSE) continue;
      const ways = toWay[from];
      for (let way = 0; way < GOOSE_WAYS; way++) if (ways[way] >= 0 && at[ways[way]] === 0) all.push(from * COUNT + ways[way]);
    }
    return all;
  }

  /** Every row of jumps, each one to its end; True when there is one from here. */
  private jumps(from: number, code: number, unit: number, all: number[]): boolean {
    const { at } = this;
    let went = false;
    for (let way = 0; way < WAYS.length; way++) {
      const over = toWay[from][way];
      if (over < 0 || at[over] !== GOOSE) continue;
      const to = toWay[over][way];
      if (to < 0 || (at[to] !== 0 && to !== this.fox)) continue;
      went = true;
      at[over] = 0;
      const next = code + unit * (way + 1);
      if (!this.jumps(to, next, unit * BASE, all)) all.push(JUMPS + next);
      at[over] = GOOSE;
    }
    return went;
  }

  play(move: number): void {
    const taken: number[] = [];
    const hash = this.key();
    let from = Math.floor(move / COUNT);
    let to = move % COUNT;
    if (move >= JUMPS) {
      from = to = this.fox;
      for (let code = move - JUMPS; code > 0; code = Math.floor(code / BASE)) {
        const way = (code % BASE) - 1;
        const over = toWay[to][way];
        taken.push(over);
        to = toWay[over][way];
      }
    }
    this.past.push({ from, to, taken, quiet: this.quiet, hash });
    const { turn } = this;
    this.put(from, 0);
    for (const place of taken) this.put(place, 0);
    this.put(to, turn === 0 ? FOX : GOOSE);
    if (turn === 0) this.fox = to;
    this.quiet = taken.length > 0 || (turn === 1 && Math.floor(PLACES[from] / 7) !== Math.floor(PLACES[to] / 7)) ? 0 : this.quiet + 1;
    this.turn = turn === 0 ? 1 : 0;
  }

  undo(): void {
    const { from, to, taken, quiet } = this.past.pop()!;
    const turn: Side = this.turn === 0 ? 1 : 0;
    this.turn = turn;
    this.quiet = quiet;
    this.put(to, 0);
    for (const place of taken) this.put(place, GOOSE);
    this.put(from, turn === 0 ? FOX : GOOSE);
    if (turn === 0) this.fox = from;
  }

  private foxMoves(): boolean {
    const { at, fox } = this;
    for (let way = 0; way < WAYS.length; way++) {
      const next = toWay[fox][way];
      if (next < 0) continue;
      if (at[next] === 0) return true;
      const to = toWay[next][way];
      if (to >= 0 && at[to] === 0) return true;
    }
    return false;
  }

  private gooseMoves(): boolean {
    const { at } = this;
    for (let from = 0; from < COUNT; from++) if (at[from] === GOOSE) for (let way = 0; way < GOOSE_WAYS; way++) if (toWay[from][way] >= 0 && at[toWay[from][way]] === 0) return true;
    return false;
  }

  end(): End | null {
    if (this.eaten >= this.enough) return { winner: 0, reason: 'few' };
    if (this.turn === 0 && !this.foxMoves()) return { winner: 1, reason: 'caught' };
    if (this.turn === 1 && !this.gooseMoves()) return { winner: 0, reason: 'stuck' };
    if (this.quiet >= QUIET_MOVES) return { winner: 0, reason: 'quiet' };
    return null;
  }

  value(): number {
    const { at, fox } = this;
    look++;
    let [head, tail, danger, open] = [0, 1, 0, 0];
    queue[0] = fox;
    seen[fox] = look;
    // The places that the fox can reach by steps, and the geese that it could jump from there.
    while (head < tail) {
      const from = queue[head++];
      for (let way = 0; way < WAYS.length; way++) {
        const to = toWay[from][way];
        if (to < 0) continue;
        if (at[to] === GOOSE) {
          const over = toWay[to][way];
          if (over >= 0 && at[over] === 0) {
            if (from === fox) open++;
            else danger++;
          }
        } else if (seen[to] !== look) {
          seen[to] = look;
          queue[tail++] = to;
        }
      }
    }
    // A goose that the fox can jump now is as good as gone, unless it is the turn of the geese.
    const gone = open === 0 ? 0 : this.turn === 0 ? 75 + 15 * open : 12 * open;
    // A goose below the fox cannot come back: it no longer helps to trap it.
    let past = 0;
    const line = ROW[fox];
    for (let place = COUNT - 1; ROW[place] > line; place--) if (at[place] === GOOSE) past += ROW[place] - line;
    const geese = 100 * (9 - this.eaten) + 5 * this.advance - 10 * tail - 4 * danger - gone - 8 * this.quiet - 20 * past;
    return this.turn === 1 ? geese : -geese;
  }

  steps(move: number): readonly Step[] {
    if (move < JUMPS) return [{ does: 'lift', cell: PLACES[Math.floor(move / COUNT)] }, { does: 'land', cell: PLACES[move % COUNT] }];
    const steps: Step[] = [{ does: 'lift', cell: PLACES[this.fox] }];
    let at = this.fox;
    for (let code = move - JUMPS; code > 0; code = Math.floor(code / BASE)) {
      const way = (code % BASE) - 1;
      const over = toWay[at][way];
      at = toWay[over][way];
      steps.push({ does: 'land', cell: PLACES[at], over: PLACES[over] });
    }
    return steps;
  }
}
