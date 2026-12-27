/** Custodial capture (8x8): slide orthogonally onto empty squares; flank enemy runs or corners to capture. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

export const SIZE = { columns: 8, rows: 8 };
export const CORNERS: readonly number[] = [0, 7, 56, 63];

const STONE = 140;
const MOBILITY = 6;
const CENTRE = 4;
const PAIR = 8;
const EXPOSED = 35;
export const QUIET_LIMIT = 40;
export const QUIET_MARGIN = 3;
const WIN_STONES = 3;

const DR = [-1, 1, 0, 0] as const;
const DC = [0, 0, -1, 1] as const;
const CENTRE_WEIGHT = [0, 1, 2, 3, 3, 2, 1, 0] as const;

export function isCentre(cell: number): boolean {
  const r = cell >> 3;
  const c = cell & 7;
  return r >= 3 && r <= 4 && c >= 3 && c <= 4;
}

// Zobrist numbers: 64 cells x 2 camps, plus 1 side-to-play flag.
const NOISE = Array.from({ length: 129 }, (_, i) => {
  let t = Math.imul(i + 1, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
});

/** Reused buffer for synchronous capture scans so play and ordering allocate nothing. */
const SCRATCH = new Int8Array(12);

interface Past {
  move: number;
  hash: number;
  quiet: number;
  captured: number[] | null;
}

export class Sandwich implements Position {
  /** 0 = empty, 1 = side 0 (obsidian, moves first), 2 = side 1 (alabaster). */
  readonly board = new Int8Array(64);
  readonly count: [number, number] = [10, 10];
  turn: Side = 0;
  private hash = 0;
  private quiet = 0;
  private readonly past: Past[] = [];
  private readonly keys: number[] = [];

  constructor() {
    for (let c = 0; c < 8; c++) {
      this.placeInitial(c, 1);
      this.placeInitial(56 + c, 0);
    }
    this.placeInitial(18, 1);
    this.placeInitial(21, 1);
    this.placeInitial(42, 0);
    this.placeInitial(45, 0);
    this.keys.push(this.key());
  }

  private placeInitial(cell: number, side: Side): void {
    this.board[cell] = side + 1;
    this.hash ^= NOISE[2 * cell + side];
  }

  get lastMove(): number {
    return this.past.length > 0 ? this.past[this.past.length - 1].move : -1;
  }

  get quietCount(): number {
    return this.quiet;
  }

  key(): number {
    return (this.hash ^ (this.turn ? NOISE[128] : 0)) | 0;
  }

  private collectCaptures(to: number, piece: number, enemy: number): number {
    const tr = to >> 3;
    const tc = to & 7;
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const dr = DR[d];
      const dc = DC[d];
      let r = tr + dr;
      let c = tc + dc;
      let run = 0;
      while (r >= 0 && r < 8 && c >= 0 && c < 8 && this.board[(r << 3) | c] === enemy) {
        run++;
        r += dr;
        c += dc;
      }
      if (run >= 1 && run <= 6 && r >= 0 && r < 8 && c >= 0 && c < 8 && this.board[(r << 3) | c] === piece) {
        let cr = tr + dr;
        let cc = tc + dc;
        for (let k = 0; k < run; k++) {
          SCRATCH[n++] = (cr << 3) | cc;
          cr += dr;
          cc += dc;
        }
      }
    }
    if (to === 1 && this.board[0] === enemy && this.board[8] === piece) SCRATCH[n++] = 0;
    else if (to === 8 && this.board[0] === enemy && this.board[1] === piece) SCRATCH[n++] = 0;
    if (to === 6 && this.board[7] === enemy && this.board[15] === piece) SCRATCH[n++] = 7;
    else if (to === 15 && this.board[7] === enemy && this.board[6] === piece) SCRATCH[n++] = 7;
    if (to === 48 && this.board[56] === enemy && this.board[57] === piece) SCRATCH[n++] = 56;
    else if (to === 57 && this.board[56] === enemy && this.board[48] === piece) SCRATCH[n++] = 56;
    if (to === 55 && this.board[63] === enemy && this.board[62] === piece) SCRATCH[n++] = 63;
    else if (to === 62 && this.board[63] === enemy && this.board[55] === piece) SCRATCH[n++] = 63;
    return n;
  }

  captureCount(move: number): number {
    const from = move >> 6;
    const to = move & 63;
    const piece = this.turn + 1;
    const enemy = 3 - piece;
    const savedFrom = this.board[from];
    const savedTo = this.board[to];
    this.board[from] = 0;
    this.board[to] = piece;
    const count = this.collectCaptures(to, piece, enemy);
    this.board[from] = savedFrom;
    this.board[to] = savedTo;
    return count;
  }

  isCornerCapture(move: number): boolean {
    const from = move >> 6;
    const to = move & 63;
    const piece = this.turn + 1;
    const enemy = 3 - piece;
    const savedFrom = this.board[from];
    this.board[from] = 0;
    const clamped = (to === 1 && this.board[0] === enemy && this.board[8] === piece)
      || (to === 8 && this.board[0] === enemy && this.board[1] === piece)
      || (to === 6 && this.board[7] === enemy && this.board[15] === piece)
      || (to === 15 && this.board[7] === enemy && this.board[6] === piece)
      || (to === 48 && this.board[56] === enemy && this.board[57] === piece)
      || (to === 57 && this.board[56] === enemy && this.board[48] === piece)
      || (to === 55 && this.board[63] === enemy && this.board[62] === piece)
      || (to === 62 && this.board[63] === enemy && this.board[55] === piece);
    this.board[from] = savedFrom;
    return clamped;
  }

  isSelfInserted(move: number): boolean {
    const from = move >> 6;
    const to = move & 63;
    const piece = this.turn + 1;
    const enemy = 3 - piece;
    const tr = to >> 3;
    const tc = to & 7;
    const savedFrom = this.board[from];
    const savedTo = this.board[to];
    this.board[from] = 0;
    this.board[to] = piece;
    const horiz = tc > 0 && tc < 7 && this.board[to - 1] === enemy && this.board[to + 1] === enemy;
    const vert = tr > 0 && tr < 7 && this.board[to - 8] === enemy && this.board[to + 8] === enemy;
    const corner = (to === 0 && this.board[1] === enemy && this.board[8] === enemy)
      || (to === 7 && this.board[6] === enemy && this.board[15] === enemy)
      || (to === 56 && this.board[48] === enemy && this.board[57] === enemy)
      || (to === 63 && this.board[55] === enemy && this.board[62] === enemy);
    this.board[from] = savedFrom;
    this.board[to] = savedTo;
    return horiz || vert || corner;
  }

  isWinMove(move: number): boolean {
    const mover = this.turn;
    this.play(move);
    const over = this.end();
    this.undo();
    return over !== null && over.winner === mover;
  }

  private hasAnyMove(side: Side): boolean {
    const piece = side + 1;
    for (let cell = 0; cell < 64; cell++) {
      if (this.board[cell] !== piece) continue;
      const r = cell >> 3;
      const c = cell & 7;
      if (r > 0 && this.board[cell - 8] === 0) return true;
      if (r < 7 && this.board[cell + 8] === 0) return true;
      if (c > 0 && this.board[cell - 1] === 0) return true;
      if (c < 7 && this.board[cell + 1] === 0) return true;
    }
    return false;
  }

  private mobilityOf(piece: number): number {
    let total = 0;
    for (let cell = 0; cell < 64; cell++) {
      if (this.board[cell] !== piece) continue;
      const row = cell >> 3;
      const col = cell & 7;
      for (let d = 0; d < 4; d++) {
        const dr = DR[d];
        const dc = DC[d];
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8 && this.board[(r << 3) | c] === 0) {
          total++;
          r += dr;
          c += dc;
        }
      }
    }
    return total;
  }

  private isExposedAt(cell: number, enemy: number): boolean {
    const r = cell >> 3;
    const c = cell & 7;
    if (cell === 0) return (this.board[1] === enemy && this.board[8] === 0) || (this.board[8] === enemy && this.board[1] === 0);
    if (cell === 7) return (this.board[6] === enemy && this.board[15] === 0) || (this.board[15] === enemy && this.board[6] === 0);
    if (cell === 56) return (this.board[48] === enemy && this.board[57] === 0) || (this.board[57] === enemy && this.board[48] === 0);
    if (cell === 63) return (this.board[55] === enemy && this.board[62] === 0) || (this.board[62] === enemy && this.board[55] === 0);
    if (c > 0 && c < 7) {
      const left = this.board[cell - 1];
      const right = this.board[cell + 1];
      if ((left === enemy && right === 0) || (right === enemy && left === 0)) return true;
    }
    if (r > 0 && r < 7) {
      const up = this.board[cell - 8];
      const down = this.board[cell + 8];
      if ((up === enemy && down === 0) || (down === enemy && up === 0)) return true;
    }
    return false;
  }

  moves(): number[] {
    const list: number[] = [];
    const piece = this.turn + 1;
    for (let cell = 0; cell < 64; cell++) {
      if (this.board[cell] !== piece) continue;
      const row = cell >> 3;
      const col = cell & 7;
      const shifted = cell << 6;
      for (let d = 0; d < 4; d++) {
        const dr = DR[d];
        const dc = DC[d];
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const to = (r << 3) | c;
          if (this.board[to] !== 0) break;
          list.push(shifted | to);
          r += dr;
          c += dc;
        }
      }
    }
    return list;
  }

  /** Orders winning moves, multi-captures, corner clamps and safe central slides ahead of exposed moves. */
  likely(): number[] {
    const all = this.moves();
    const high: number[] = [];
    const mid: number[] = [];
    const low: number[] = [];
    const piece = this.turn + 1;
    const enemy = 3 - piece;
    const enemyCount = this.count[1 - this.turn];
    for (let i = 0; i < all.length; i++) {
      const move = all[i];
      const from = move >> 6;
      const to = move & 63;
      const savedFrom = this.board[from];
      this.board[from] = 0;
      this.board[to] = piece;
      const caps = this.collectCaptures(to, piece, enemy);
      const exposed = caps === 0 && this.isExposedAt(to, enemy);
      this.board[to] = 0;
      this.board[from] = savedFrom;
      if (caps > 0 && enemyCount - caps <= WIN_STONES) return [move];
      if (caps > 0) high.push(move);
      else if (exposed) low.push(move);
      else mid.push(move);
    }
    return high.concat(mid, low);
  }

  play(move: number): void {
    const from = move >> 6;
    const to = move & 63;
    const side = this.turn;
    const enemySide: Side = side === 0 ? 1 : 0;
    const piece = side + 1;
    const enemyPiece = enemySide + 1;
    const prevHash = this.hash;
    const prevQuiet = this.quiet;

    this.board[from] = 0;
    this.hash ^= NOISE[2 * from + side];
    this.board[to] = piece;
    this.hash ^= NOISE[2 * to + side];

    const capCount = this.collectCaptures(to, piece, enemyPiece);
    let captured: number[] | null = null;
    if (capCount > 0) {
      captured = [];
      for (let i = 0; i < capCount; i++) {
        const cell = SCRATCH[i];
        this.board[cell] = 0;
        this.hash ^= NOISE[2 * cell + enemySide];
        captured.push(cell);
      }
      this.count[enemySide] -= capCount;
      this.quiet = 0;
    } else {
      this.quiet++;
    }

    this.past.push({ move, hash: prevHash, quiet: prevQuiet, captured });
    this.turn = enemySide;
    this.keys.push(this.key());
  }

  undo(): void {
    const last = this.past.pop()!;
    this.keys.pop();
    const from = last.move >> 6;
    const to = last.move & 63;
    const enemySide = this.turn;
    const side: Side = enemySide === 0 ? 1 : 0;
    this.turn = side;
    this.board[to] = 0;
    this.board[from] = side + 1;
    if (last.captured !== null) {
      const enemyPiece = enemySide + 1;
      for (let i = 0; i < last.captured.length; i++) {
        this.board[last.captured[i]] = enemyPiece;
      }
      this.count[enemySide] += last.captured.length;
    }
    this.hash = last.hash;
    this.quiet = last.quiet;
  }

  end(): End | null {
    if (this.count[1] <= WIN_STONES) return { winner: 0, reason: 'captured' };
    if (this.count[0] <= WIN_STONES) return { winner: 1, reason: 'captured' };
    if (!this.hasAnyMove(this.turn)) return { winner: this.turn === 0 ? 1 : 0, reason: 'blocked' };
    const len = this.keys.length;
    const curKey = this.keys[len - 1];
    const minIdx = Math.max(0, len - 1 - this.quiet);
    let seen = 1;
    for (let i = len - 3; i >= minIdx; i -= 2) {
      if (this.keys[i] === curKey && ++seen >= 3) return { winner: null, reason: 'repetition' };
    }
    if (this.quiet >= QUIET_LIMIT) {
      const diff = this.count[0] - this.count[1];
      if (diff >= QUIET_MARGIN) return { winner: 0, reason: 'count' };
      if (diff <= -QUIET_MARGIN) return { winner: 1, reason: 'count' };
      return { winner: null, reason: 'quiet' };
    }
    return null;
  }

  value(): number {
    let centre0 = 0;
    let centre1 = 0;
    let pairs0 = 0;
    let pairs1 = 0;
    let exposed0 = 0;
    let exposed1 = 0;
    for (let cell = 0; cell < 64; cell++) {
      const piece = this.board[cell];
      if (piece === 0) continue;
      const r = cell >> 3;
      const c = cell & 7;
      const cw = CENTRE_WEIGHT[r] + CENTRE_WEIGHT[c];
      if (piece === 1) {
        centre0 += cw;
        if (c < 7 && this.board[cell + 1] === 1) pairs0++;
        if (r < 7 && this.board[cell + 8] === 1) pairs0++;
        if (this.isExposedAt(cell, 2)) exposed0++;
      } else {
        centre1 += cw;
        if (c < 7 && this.board[cell + 1] === 2) pairs1++;
        if (r < 7 && this.board[cell + 8] === 2) pairs1++;
        if (this.isExposedAt(cell, 1)) exposed1++;
      }
    }
    const mob0 = this.mobilityOf(1);
    const mob1 = this.mobilityOf(2);
    const score0 = (this.count[0] - this.count[1]) * STONE
      + (mob0 - mob1) * MOBILITY
      + (centre0 - centre1) * CENTRE
      + (pairs0 - pairs1) * PAIR
      - (exposed0 - exposed1) * EXPOSED;
    return this.turn === 0 ? score0 : -score0;
  }

  steps(move: number): readonly Step[] {
    return [{ does: 'lift', cell: move >> 6 }, { does: 'land', cell: move & 63 }];
  }
}
