/** Breakthrough (8x8): two rows of pawns per side, move one square forward, capture diagonally only. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

export const SIZE = { columns: 8, rows: 8 };
const PAWN = 120;
const ROW_SCORE = [0, 0, 10, 22, 38, 64, 115, 300];
const COL_SCORE = [0, 4, 7, 8, 8, 7, 4, 0];
/** Score by number of pawns still standing on the camp's home row (0..8); empty home row carries a heavy penalty. */
const HOME_BONUS = [-65, -20, -4, 6, 12, 14, 14, 12, 10];

// Zobrist numbers: 64 cells x 2 camps, plus 1 side-to-play flag.
const NOISE = Array.from({ length: 129 }, (_, i) => {
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});

interface Past { move: number; taken: number; hash: number }

export class Breakthrough implements Position {
  /** 0 = empty, 1 = side 0 (dark, rows 6-7 moving up), 2 = side 1 (light, rows 0-1 moving down). */
  readonly board = new Int8Array(64);
  readonly count: [number, number] = [16, 16];
  turn: Side = 0;
  private hash = 0;
  private readonly past: Past[] = [];

  constructor() {
    for (let i = 0; i < 16; i++) {
      this.board[i] = 2;
      this.hash ^= NOISE[2 * i + 1];
      this.board[48 + i] = 1;
      this.hash ^= NOISE[2 * (48 + i)];
    }
  }

  get lastMove(): number {
    return this.past.length > 0 ? this.past[this.past.length - 1].move : -1;
  }

  key(): number {
    return (this.hash ^ (this.turn ? NOISE[128] : 0)) | 0;
  }

  isCapture(move: number): boolean {
    return this.board[move & 63] !== 0;
  }

  isWinMove(move: number): boolean {
    const to = move & 63;
    return (to >> 3) === (this.turn === 0 ? 0 : 7) || (this.board[to] !== 0 && this.count[1 - this.turn] === 1);
  }

  private isProtected(cell: number, side: Side): boolean {
    const behind = (cell >> 3) + (side === 0 ? 1 : -1);
    if (behind < 0 || behind > 7) return false;
    const col = cell & 7;
    const piece = side + 1;
    const base = behind << 3;
    return (col > 0 && this.board[base + col - 1] === piece) || (col < 7 && this.board[base + col + 1] === piece);
  }

  private isAttacked(cell: number, side: Side): boolean {
    const ahead = (cell >> 3) + (side === 0 ? -1 : 1);
    if (ahead < 0 || ahead > 7) return false;
    const col = cell & 7;
    const enemy = 2 - side;
    const base = ahead << 3;
    return (col > 0 && this.board[base + col - 1] === enemy) || (col < 7 && this.board[base + col + 1] === enemy);
  }

  private canStepToGoal(cell: number, side: Side): boolean {
    if ((cell >> 3) !== (side === 0 ? 1 : 6)) return false;
    const col = cell & 7;
    const piece = side + 1;
    const base = (side === 0 ? 0 : 7) << 3;
    return this.board[base + col] === 0
      || (col > 0 && this.board[base + col - 1] !== piece)
      || (col < 7 && this.board[base + col + 1] !== piece);
  }

  /** True when no enemy pawn lies inside the forward cone that can intercept a straight march to the goal row. */
  isUnstoppable(cell: number, side: Side): boolean {
    const row = cell >> 3;
    const col = cell & 7;
    const enemy = 2 - side;
    const dir = side === 0 ? -1 : 1;
    const limit = side === 0 ? row : 7 - row;
    for (let d = 1; d <= limit; d++) {
      const base = (row + d * dir) << 3;
      const left = col - d > 0 ? col - d : 0;
      const right = col + d < 7 ? col + d : 7;
      for (let c = left; c <= right; c++) if (this.board[base + c] === enemy) return false;
    }
    return true;
  }

  moves(): number[] {
    const list: number[] = [];
    const piece = this.turn + 1;
    const dir = this.turn === 0 ? -1 : 1;
    for (let cell = 0; cell < 64; cell++) {
      if (this.board[cell] !== piece) continue;
      const nr = (cell >> 3) + dir;
      if (nr < 0 || nr > 7) continue;
      const col = cell & 7;
      const base = nr << 3;
      if (col > 0 && this.board[base + col - 1] !== piece) list.push((cell << 6) | (base + col - 1));
      if (this.board[base + col] === 0) list.push((cell << 6) | (base + col));
      if (col < 7 && this.board[base + col + 1] !== piece) list.push((cell << 6) | (base + col + 1));
    }
    return list;
  }

  /** Orders winning moves, safe captures and advancing threats ahead of hanging moves. */
  likely(): number[] {
    const high: number[] = [];
    const mid: number[] = [];
    const low: number[] = [];
    const side = this.turn;
    for (const move of this.moves()) {
      if (this.isWinMove(move)) return [move];
      const to = move & 63;
      const adv = side === 0 ? 7 - (to >> 3) : to >> 3;
      const safe = !this.isAttacked(to, side) || this.isProtected(to, side);
      if (this.board[to] !== 0 && safe) high.push(move);
      else if (safe && adv >= 5) high.push(move);
      else if (safe) mid.push(move);
      else low.push(move);
    }
    return high.concat(mid, low);
  }

  play(move: number): void {
    const from = move >> 6;
    const to = move & 63;
    const piece = this.turn + 1;
    const taken = this.board[to];
    this.past.push({ move, taken, hash: this.hash });
    this.board[from] = 0;
    this.hash ^= NOISE[2 * from + this.turn];
    if (taken !== 0) {
      this.hash ^= NOISE[2 * to + (taken - 1)];
      this.count[taken - 1]--;
    }
    this.board[to] = piece;
    this.hash ^= NOISE[2 * to + this.turn];
    this.turn = this.turn === 0 ? 1 : 0;
  }

  undo(): void {
    const last = this.past.pop()!;
    const from = last.move >> 6;
    const to = last.move & 63;
    this.turn = this.turn === 0 ? 1 : 0;
    this.board[from] = this.turn + 1;
    this.board[to] = last.taken;
    if (last.taken !== 0) this.count[last.taken - 1]++;
    this.hash = last.hash;
  }

  end(): End | null {
    for (let c = 0; c < 8; c++) {
      if (this.board[c] === 1) return { winner: 0, reason: 'breakthrough', cells: [c] };
      if (this.board[56 + c] === 2) return { winner: 1, reason: 'breakthrough', cells: [56 + c] };
    }
    if (this.count[1] === 0) return { winner: 0, reason: 'captured' };
    if (this.count[0] === 0) return { winner: 1, reason: 'captured' };
    return null;
  }

  value(): number {
    let s0 = 0;
    let s1 = 0;
    let home0 = 0;
    let home1 = 0;
    let best0 = 8;
    let best1 = 8;
    for (let cell = 0; cell < 64; cell++) {
      const piece = this.board[cell];
      if (piece === 0) continue;
      const side: Side = piece === 1 ? 0 : 1;
      const row = cell >> 3;
      const col = cell & 7;
      const adv = side === 0 ? 7 - row : row;
      let pts = PAWN + ROW_SCORE[adv] + COL_SCORE[col];
      if (adv === 0) { if (side === 0) home0++; else home1++; }
      // Side-by-side pawns form a phalanx that protects both diagonals ahead.
      if (col < 7 && this.board[cell + 1] === piece) pts += adv >= 3 ? 24 : 14;
      const defended = this.isProtected(cell, side);
      if (defended) pts += adv >= 4 ? 26 : 16;
      else if (this.isAttacked(cell, side)) pts -= this.turn === side ? 18 : 50;
      if (this.isUnstoppable(cell, side)) {
        pts += 360 + adv * 110;
        const dist = 7 - adv;
        if (side === 0 && dist < best0) best0 = dist;
        if (side === 1 && dist < best1) best1 = dist;
      }
      if (this.turn === side && this.canStepToGoal(cell, side)) pts += 260;
      if (side === 0) s0 += pts;
      else s1 += pts;
    }
    s0 += HOME_BONUS[home0];
    s1 += HOME_BONUS[home1];
    if (best0 < 8 && (best0 < best1 || (best0 === best1 && this.turn === 0))) s0 += 350;
    else if (best1 < 8 && (best1 < best0 || (best1 === best0 && this.turn === 1))) s1 += 350;
    return this.turn === 0 ? s0 - s1 : s1 - s0;
  }

  steps(move: number): readonly Step[] {
    const to = move & 63;
    return [{ does: 'lift', cell: move >> 6 }, this.board[to] !== 0 ? { does: 'land', cell: to, over: to } : { does: 'land', cell: to }];
  }
}

/** Strictly positive sum of remaining distances to goal; every legal move decreases it by at least 1. */
export function potential(position: Breakthrough): number {
  let sum = 0;
  for (let cell = 0; cell < 64; cell++) {
    const piece = position.board[cell];
    if (piece === 1) sum += cell >> 3;
    else if (piece === 2) sum += 7 - (cell >> 3);
  }
  return sum;
}
