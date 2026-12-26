/** Nested Noughts (Ultimate Tic-Tac-Toe): nine 3x3 small grids inside one 3x3 grid. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

export const SIZE = { columns: 9, rows: 9 };
export const WIN_LINES: readonly (readonly [number, number, number])[] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

export const subOf = (cell: number): number => Math.floor(Math.floor(cell / 9) / 3) * 3 + Math.floor((cell % 9) / 3);
export const locOf = (cell: number): number => (Math.floor(cell / 9) % 3) * 3 + (cell % 3);
export const cellOf = (sub: number, loc: number): number =>
  (Math.floor(sub / 3) * 3 + Math.floor(loc / 3)) * 9 + (sub % 3) * 3 + (loc % 3);

export const SUB_CELLS: readonly (readonly number[])[] = Array.from({ length: 9 }, (_, s) =>
  Array.from({ length: 9 }, (_, l) => cellOf(s, l)),
);
const CELL_SUB = Uint8Array.from({ length: 81 }, (_, cell) => subOf(cell));
const CELL_LOC = Uint8Array.from({ length: 81 }, (_, cell) => locOf(cell));
const LINES_OF = Array.from({ length: 9 }, (_, loc) =>
  WIN_LINES.filter((line) => line.includes(loc)).map((line) => line.filter((other) => other !== loc) as [number, number]),
);
const POS_WEIGHT = [3, 2, 3, 2, 5, 2, 3, 2, 3];

// Zobrist numbers: 81 cells x 2 pieces, 10 forced states (-1..8), 1 side-to-play flag.
const noise = Array.from({ length: 173 }, (_, i) => {
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});

interface Past { move: number; forced: number; prevSub: number; hash: number }

export class Nested implements Position {
  readonly board = new Int8Array(81);
  /** 0 = open, 1 = won by side 0, 2 = won by side 1, 3 = full without winner. */
  readonly subs = new Int8Array(9);
  readonly fills = new Int8Array(9);
  readonly won: [number, number] = [0, 0];
  turn: Side = 0;
  /** Forced small grid (0..8), or -1 when any open small grid may be played. */
  forced = -1;
  private hash = 0;
  private readonly past: Past[] = [];

  key(): number {
    return (this.hash ^ noise[162 + this.forced + 1] ^ (this.turn ? noise[172] : 0)) | 0;
  }

  private closes(cell: number, piece: number): boolean {
    const cells = SUB_CELLS[CELL_SUB[cell]];
    return LINES_OF[CELL_LOC[cell]].some(([a, b]) => this.board[cells[a]] === piece && this.board[cells[b]] === piece);
  }

  winsSub(cell: number): boolean {
    return this.closes(cell, this.turn + 1);
  }

  blocksSub(cell: number): boolean {
    return this.closes(cell, 2 - this.turn);
  }

  sendsFree(cell: number): boolean {
    const next = CELL_LOC[cell];
    return next === CELL_SUB[cell] ? this.winsSub(cell) || this.fills[next] === 8 : this.subs[next] !== 0;
  }

  moves(): number[] {
    const list: number[] = [];
    const from = this.forced >= 0 ? this.forced : 0;
    const to = this.forced >= 0 ? this.forced : 8;
    for (let s = from; s <= to; s++) {
      if (this.subs[s] !== 0) continue;
      for (const cell of SUB_CELLS[s]) if (this.board[cell] === 0) list.push(cell);
    }
    return list;
  }

  /** Orders winning and blocking moves first, and moves giving a free choice last. */
  likely(): number[] {
    const high: number[] = [];
    const mid: number[] = [];
    const low: number[] = [];
    const from = this.forced >= 0 ? this.forced : 0;
    const to = this.forced >= 0 ? this.forced : 8;
    for (let s = from; s <= to; s++) {
      if (this.subs[s] !== 0) continue;
      for (const cell of SUB_CELLS[s]) {
        if (this.board[cell] !== 0) continue;
        if (this.winsSub(cell)) high.push(cell);
        else if (this.sendsFree(cell)) low.push(cell);
        else if (this.blocksSub(cell) || CELL_LOC[cell] === 4) high.push(cell);
        else mid.push(cell);
      }
    }
    return high.concat(mid, low);
  }

  play(move: number): void {
    const sub = CELL_SUB[move];
    const loc = CELL_LOC[move];
    const piece = this.turn + 1;
    this.past.push({ move, forced: this.forced, prevSub: this.subs[sub], hash: this.hash });
    this.board[move] = piece;
    this.hash ^= noise[2 * move + this.turn];
    this.fills[sub]++;
    if (this.closes(move, piece)) {
      this.subs[sub] = piece;
      this.won[this.turn]++;
    } else if (this.fills[sub] === 9) {
      this.subs[sub] = 3;
    }
    this.forced = this.subs[loc] === 0 ? loc : -1;
    this.turn = this.turn === 0 ? 1 : 0;
  }

  undo(): void {
    const last = this.past.pop()!;
    const sub = CELL_SUB[last.move];
    this.turn = this.turn === 0 ? 1 : 0;
    if (last.prevSub === 0 && this.subs[sub] !== 0) {
      if (this.subs[sub] < 3) this.won[this.subs[sub] - 1]--;
      this.subs[sub] = 0;
    }
    this.fills[sub]--;
    this.board[last.move] = 0;
    this.forced = last.forced;
    this.hash = last.hash;
  }

  end(): End | null {
    for (const [a, b, c] of WIN_LINES) {
      const owner = this.subs[a];
      if ((owner === 1 || owner === 2) && this.subs[b] === owner && this.subs[c] === owner) {
        return { winner: (owner - 1) as Side, reason: 'line', cells: [SUB_CELLS[a][4], SUB_CELLS[b][4], SUB_CELLS[c][4]] };
      }
    }
    for (let s = 0; s < 9; s++) if (this.subs[s] === 0) return null;
    if (this.won[0] !== this.won[1]) return { winner: this.won[0] > this.won[1] ? 0 : 1, reason: 'more' };
    return { winner: null, reason: 'draw' };
  }

  value(): number {
    let s0 = 0;
    let s1 = 0;
    for (const [a, b, c] of WIN_LINES) {
      const [x, y, z] = [this.subs[a], this.subs[b], this.subs[c]];
      if (x === 3 || y === 3 || z === 3) continue;
      const n0 = (x === 1 ? 1 : 0) + (y === 1 ? 1 : 0) + (z === 1 ? 1 : 0);
      const n1 = (x === 2 ? 1 : 0) + (y === 2 ? 1 : 0) + (z === 2 ? 1 : 0);
      if (n0 > 0 && n1 === 0) s0 += n0 === 2 ? 140 : 20;
      else if (n1 > 0 && n0 === 0) s1 += n1 === 2 ? 140 : 20;
    }
    for (let s = 0; s < 9; s++) {
      const w = POS_WEIGHT[s];
      const owner = this.subs[s];
      if (owner === 1) { s0 += 95 + 6 * w; continue; }
      if (owner === 2) { s1 += 95 + 6 * w; continue; }
      if (owner === 3) continue;
      const cells = SUB_CELLS[s];
      if (this.board[cells[4]] === 1) s0 += 3;
      else if (this.board[cells[4]] === 2) s1 += 3;
      for (const [a, b, c] of WIN_LINES) {
        const [x, y, z] = [this.board[cells[a]], this.board[cells[b]], this.board[cells[c]]];
        const n0 = (x === 1 ? 1 : 0) + (y === 1 ? 1 : 0) + (z === 1 ? 1 : 0);
        const n1 = (x === 2 ? 1 : 0) + (y === 2 ? 1 : 0) + (z === 2 ? 1 : 0);
        if (n0 > 0 && n1 === 0) s0 += n0 === 2 ? 6 * w : w;
        else if (n1 > 0 && n0 === 0) s1 += n1 === 2 ? 6 * w : w;
      }
    }
    return (this.turn === 0 ? s0 - s1 : s1 - s0) + (this.forced === -1 ? 55 : 0);
  }

  steps(move: number): readonly Step[] {
    return [{ does: 'place', cell: move }];
  }
}
