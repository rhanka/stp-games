/** The Lily Pond: two frogs on 7 by 7 pads. A turn is a hop to a pad next to the frog, then a pad that sinks. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

const SIDE = 7;
export const SIZE = { columns: SIDE, rows: SIDE };
const CELLS = SIDE * SIDE;
/** The dark frog starts at the front, the light one faces it. */
export const FIRST: readonly [number, number] = [45, 3];

/** The pads around each one, corners included. */
export const AROUND: readonly (readonly number[])[] = Array.from({ length: CELLS }, (_, cell) =>
  [-8, -7, -6, -1, 1, 6, 7, 8].map((way) => cell + way).filter((next) => next >= 0 && next < CELLS && Math.abs((next % SIDE) - (cell % SIDE)) <= 1));

const noise = Array.from({ length: 3 * CELLS + 1 }, (_, i) => {
  // 0x9e3779b1 is the first prime of xxHash (Yann Collet), the two others end MurmurHash3 (Austin Appleby).
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});
/** A row of the pond is seven bits: how many are set, and the same with a neighbour on both sides. */
const COUNT = Int8Array.from({ length: 128 }, (_, row) => [1, 2, 4, 8, 16, 32, 64].filter((bit) => row & bit).length);
const WIDER = Int16Array.from({ length: 128 }, (_, row) => (row | (row << 1) | (row >> 1)) & 127);
/** For `value`: what each frog has reached, and what is left. */
const [mine, theirs, left] = [new Int16Array(SIDE), new Int16Array(SIDE), new Int16Array(SIDE)];
/** One hop further, from all that `reached` holds. True when there is something new. */
function spread(reached: Int16Array): boolean {
  let before = 0;
  let more = false;
  for (let row = 0; row < SIDE; row++) {
    const now = WIDER[reached[row]];
    const found = (before | now | (row < SIDE - 1 ? WIDER[reached[row + 1]] : 0)) & left[row];
    before = now;
    if (found === 0) continue;
    more = true;
    left[row] &= ~found;
    reached[row] |= found;
  }
  return more;
}

export const partsOf = (move: number) => ({ to: Math.floor(move / CELLS), sunk: move % CELLS });

export class Pond implements Position {
  readonly board = new Int8Array(CELLS);
  /** 1 for a pad that floats, a frog on it or not. */
  readonly pads = new Int8Array(CELLS).fill(1);
  /** The pads without a frog, a row in seven bits. */
  private readonly free = new Int16Array(SIDE).fill(127);
  readonly frogs: [number, number] = [-1, -1];
  turn: Side = 0;
  private hash = 0;
  private readonly past: { from: number; sunk: number }[] = [];

  constructor() {
    for (const side of [0, 1] as const) this.put(side, FIRST[side]);
  }

  private put(side: Side, cell: number): void {
    const from = this.frogs[side];
    if (from >= 0) {
      this.board[from] = 0;
      this.free[Math.floor(from / SIDE)] |= 1 << from % SIDE;
      this.hash ^= noise[(side + 1) * CELLS + from];
    }
    this.frogs[side] = cell;
    this.board[cell] = side + 1;
    this.free[Math.floor(cell / SIDE)] &= ~(1 << cell % SIDE);
    this.hash ^= noise[(side + 1) * CELLS + cell];
  }

  private float(cell: number, afloat: 0 | 1): void {
    this.pads[cell] = afloat;
    this.free[Math.floor(cell / SIDE)] ^= 1 << cell % SIDE;
    this.hash ^= noise[cell];
  }

  isFree(cell: number): boolean {
    return this.pads[cell] === 1 && this.board[cell] === 0;
  }

  /** The hops that the frog of this side has now. */
  hops(side: Side): number {
    return AROUND[this.frogs[side]].reduce((count, cell) => count + (this.isFree(cell) ? 1 : 0), 0);
  }

  key(): number {
    return this.hash ^ (this.turn ? noise[3 * CELLS] : 0);
  }

  moves(): number[] {
    const from = this.frogs[this.turn];
    const free = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => this.isFree(cell) || cell === from);
    return AROUND[from].filter((to) => this.isFree(to)).flatMap((to) => free.filter((cell) => cell !== to).map((cell) => to * CELLS + cell));
  }

  /** Only a pad next to the other frog is worth sinking. */
  likely(): number[] {
    const from = this.frogs[this.turn];
    const other = this.frogs[1 - this.turn];
    const room = (cell: number) => AROUND[cell].reduce((count, next) => count + (this.isFree(next) || next === from ? 1 : 0), 0);
    const targets = AROUND[other].filter((cell) => this.isFree(cell) || cell === from).map((cell) => ({ cell, room: room(cell) })).sort((a, b) => b.room - a.room);
    const hops = AROUND[from].filter((to) => this.isFree(to)).map((cell) => ({ cell, room: room(cell) })).sort((a, b) => b.room - a.room);
    return hops.flatMap(({ cell: to }) => {
      const sinks = targets.filter(({ cell }) => cell !== to);
      // The other frog has nowhere to go any more: any pad will do.
      return sinks.length > 0 ? sinks.map(({ cell }) => to * CELLS + cell) : [to * CELLS + from];
    });
  }

  play(move: number): void {
    const { to, sunk } = partsOf(move);
    this.past.push({ from: this.frogs[this.turn], sunk });
    this.put(this.turn, to);
    this.float(sunk, 0);
    this.turn = this.turn === 0 ? 1 : 0;
  }

  undo(): void {
    const { from, sunk } = this.past.pop()!;
    this.turn = this.turn === 0 ? 1 : 0;
    this.float(sunk, 1);
    this.put(this.turn, from);
  }

  end(): End | null {
    for (const cell of AROUND[this.frogs[this.turn]]) if (this.isFree(cell)) return null;
    return { winner: this.turn === 0 ? 1 : 0, reason: 'stuck', cells: [this.frogs[this.turn]] };
  }

  /** The pads that each frog reaches first, the one to play before the other, then the hops that it has now. */
  value(): number {
    const { turn, frogs, free } = this;
    const other: Side = turn === 0 ? 1 : 0;
    left.set(free);
    mine.fill(0);
    theirs.fill(0);
    mine[Math.floor(frogs[turn] / SIDE)] = 1 << frogs[turn] % SIDE;
    theirs[Math.floor(frogs[other] / SIDE)] = 1 << frogs[other] % SIDE;
    for (let goes = true; goes;) {
      const first = spread(mine);
      goes = spread(theirs) || first;
    }
    let pads = 0;
    for (let row = 0; row < SIDE; row++) pads += COUNT[mine[row]] - COUNT[theirs[row]];
    return 10 * pads + 6 * (this.hops(turn) - this.hops(other));
  }

  steps(move: number): readonly Step[] {
    const { to, sunk } = partsOf(move);
    return [{ does: 'lift', cell: this.frogs[this.turn] }, { does: 'land', cell: to }, { does: 'sink', cell: sunk }];
  }
}
