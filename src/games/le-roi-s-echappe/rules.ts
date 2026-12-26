/** Le roi s’échappe (7x7): 8 besiegers against 1 king and 4 guards. No drawing, no time. */
import type { End, Position, Side, Step } from '../../boards/types';

export const SIZE = { columns: 7, rows: 7 };
export const MIDDLE = 24;
export const CORNERS: readonly number[] = [0, 6, 42, 48];
export const BESIEGER = 1;
export const GUARD = 2;
export const KING = 3;
export const MAX_PLIES = 200;

/** Evaluation weights (positive magnitudes; plain mutable object for tuning by measurement). */
export const WEIGHTS = {
  /** Value of each living guard. */
  guard: 145,
  /** Value of each living besieger. */
  besieger: 110,
  /** King bonus per corner at 1 slide move. */
  cornerAt1: 260,
  /** King bonus when at least one corner is at 1 move and king is to play. */
  cornerAt1KingTurn: 12000,
  /** King bonus when at least two corners are at 1 move and besiegers are to play. */
  cornerAt1Double: 9000,
  /** King bonus per corner at 2 slide moves. */
  cornerAt2: 180,
  /** King bonus per corner at 2 slide moves when king is to play. */
  cornerAt2KingTurn: 110,
  /** King bonus per extra way (beyond 1) to reach a corner at 2 slide moves. */
  cornerAt2MultiWay: 240,
  /** King bonus per corner at 3 slide moves. */
  cornerAt3: 65,
  /** Besieger bonus per corner with no king path in 3 moves. */
  heldCorner: 110,
  /** Besieger bonus per cell outside the king's reachable region (49 - reachable). */
  kingRegion: 10,
  /** Besieger bonus per besieger that cannot be taken on the next move. */
  safeBesieger: 28,
  /** Defender bonus per besieger that can be taken on the next move (defenders to play). */
  capturableBesiegerNow: 75,
  /** Defender bonus per besieger that can be taken on the next move (besiegers to play). */
  capturableBesiegerLater: 22,
  /** Besieger bonus per side of the king closed by a besieger or an empty middle beside him. */
  kingClosedSide: 45,
  /** Besieger bonus when the king can be captured on the next move (besiegers to play). */
  kingCaughtNow: 15000,
  /** Besieger bonus per pinch axis against the king (besiegers to play). */
  kingPinchNow: 95,
  /** Besieger bonus per pinch axis against the king (defenders to play). */
  kingPinchLater: 35,
  /** King bonus per guard adjacent to the king. */
  adjGuard: 16,
  /** King bonus per legal 1-move destination of the king. */
  kingMobility: 6,
  /** King bonus per Manhattan step closer than 6 to the nearest corner. */
  cornerProximity: 12,
  /** Besieger bonus per unit of Manhattan closeness to the king (10 - min(dist, 10)). */
  ring: 6,
  /** Besieger bonus per besieger standing on a corner guard cell. */
  cornerGuard: 24,
};

const START_BESIEGERS: readonly number[] = [3, 10, 21, 22, 26, 27, 38, 45];
const START_GUARDS: readonly number[] = [17, 23, 25, 31];
const DR = [-1, 1, 0, 0];
const DC = [0, 0, -1, 1];
const CORNER_GUARDS = new Uint8Array(49);
for (const c of [1, 5, 7, 13, 35, 41, 43, 47]) CORNER_GUARDS[c] = 1;

const MAX_STACK = 256;
const STACK_TAKEN = MAX_STACK * 4;

const mixKey = (n: number) => {
  let t = Math.imul(n, 0x9e3779b1);
  t = Math.imul(t ^ (t >>> 15), 0x85ebca6b);
  return Math.imul(t ^ (t >>> 13), 0xc2b2ae35) ^ (t >>> 16);
};
// Two independent 32-bit Zobrist tables (49 cells * 4 codes, plus turn flag).
const makeNoise = (seed: number) => Array.from({ length: 197 }, (_, i) => mixKey(i + seed));
const NOISE1 = makeNoise(1);
const NOISE2 = makeNoise(997);
const TURN1 = NOISE1[196];
const TURN2 = NOISE2[196];
const SEEN_KEY = [0, mixKey(4099), mixKey(4111)];
const PLY_TAIL = 16;

// Scratch buffers for move ordering and value BFS (never held across calls).
const block1Buf = new Int16Array(128);
const capBuf = new Int16Array(128);
const block2Buf = new Int16Array(128);
const keyBuf = new Int16Array(128);
const restBuf = new Int16Array(128);
const capCells = new Int8Array(4);
const blockMask = new Uint8Array(49);
const bfsQueue = new Int8Array(49);
const bfsDist = new Int8Array(49);
const bfsWays = new Uint8Array(49);
const bfsSeen = new Int32Array(49);
let bfsStamp = 0;

const END_LIMIT: End = { winner: null, reason: 'limit' };
const END_REP: End = { winner: null, reason: 'repetition' };
const END_BLOCKED_0: End = { winner: 0, reason: 'blocked' };
const END_BLOCKED_1: End = { winner: 1, reason: 'blocked' };

export const isCorner = (cell: number): boolean => cell === 0 || cell === 6 || cell === 42 || cell === 48;
export const moveFrom = (move: number): number => (move / 49) | 0;
export const moveTo = (move: number): number => move % 49;

export class KingEscape implements Position {
  /** 0 = empty, 1 = besieger (side 0), 2 = guard (side 1), 3 = king (side 1). */
  readonly board = new Int8Array(49);
  readonly count: [number, number] = [0, 0];
  turn: Side = 0;
  king = MIDDLE;
  kingTakenAt = -1;
  ply = 0;

  private hash1 = 0;
  private hash2 = 0;
  private repStart = 0;
  private twiceMark = 0;
  private seenCount = 0;

  private readonly histH1 = new Int32Array(MAX_STACK);
  private readonly histH2 = new Int32Array(MAX_STACK);
  private readonly pastMove = new Int16Array(MAX_STACK);
  private readonly pastRep = new Uint8Array(MAX_STACK);
  private readonly pastTwice = new Int32Array(MAX_STACK);
  private readonly pastSeen = new Uint8Array(MAX_STACK);
  private readonly pastKing = new Int8Array(MAX_STACK);
  private readonly pastKingAt = new Int8Array(MAX_STACK);
  private readonly pastTakenLen = new Uint8Array(MAX_STACK);
  private readonly pastTakenCell = new Int8Array(STACK_TAKEN);
  private readonly pastTakenPiece = new Int8Array(STACK_TAKEN);

  constructor() {
    this.setPosition(START_BESIEGERS, START_GUARDS, MIDDLE, 0);
  }

  /** Replaces the board cleanly (used by the constructor and unit tests). */
  setPosition(besiegers: readonly number[], guards: readonly number[], king: number, turn: Side): void {
    this.board.fill(0);
    this.count[0] = 0;
    this.count[1] = 0;
    this.hash1 = 0;
    this.hash2 = 0;
    this.turn = turn;
    this.king = king;
    this.kingTakenAt = -1;
    this.ply = 0;
    this.repStart = 0;
    this.twiceMark = 0;
    this.seenCount = 0;
    for (const c of besiegers) this.put(c, BESIEGER);
    for (const c of guards) this.put(c, GUARD);
    if (king >= 0) this.put(king, KING);
    if (turn === 1) {
      this.hash1 ^= TURN1;
      this.hash2 ^= TURN2;
    }
    this.histH1[0] = this.hash1;
    this.histH2[0] = this.hash2;
  }

  private put(cell: number, piece: number): void {
    const prev = this.board[cell];
    if (prev !== 0) {
      this.hash1 ^= NOISE1[cell * 4 + prev];
      this.hash2 ^= NOISE2[cell * 4 + prev];
      this.count[prev === BESIEGER ? 0 : 1]--;
    }
    this.board[cell] = piece;
    if (piece !== 0) {
      this.hash1 ^= NOISE1[cell * 4 + piece];
      this.hash2 ^= NOISE2[cell * 4 + piece];
      this.count[piece === BESIEGER ? 0 : 1]++;
    }
  }

  key(): number {
    let k = this.hash1 ^ this.twiceMark ^ SEEN_KEY[this.seenCount];
    if (this.ply >= MAX_PLIES - PLY_TAIL) k ^= mixKey(8191 + this.ply);
    return k | 0;
  }

  /** Side `victimSide` treats enemy pieces (never the king), corners, and the empty middle as hostile. */
  private isHostile(cell: number, victimSide: Side): boolean {
    const p = this.board[cell];
    if (p === 0) return cell === MIDDLE || isCorner(cell);
    return victimSide === 0 ? p === GUARD : p === BESIEGER;
  }

  /** Fills `capCells` with pieces taken when `side` lands at `to`. Returns the count. */
  private findCaptures(to: number, side: Side, moverIsKing: boolean): number {
    if (moverIsKing) return 0;
    const b = this.board;
    const tr = (to / 7) | 0;
    const tc = to % 7;
    const victimSide: Side = side === 0 ? 1 : 0;
    let n = 0;
    for (let d = 0; d < 4; d++) {
      const mr = tr + DR[d];
      const mc = tc + DC[d];
      if (mr < 0 || mr > 6 || mc < 0 || mc > 6) continue;
      const mid = mr * 7 + mc;
      const mp = b[mid];
      if (mp === 0 || (side === 0 ? mp === BESIEGER : mp !== BESIEGER)) continue;
      const fr = mr + DR[d];
      const fc = mc + DC[d];
      if (fr >= 0 && fr <= 6 && fc >= 0 && fc <= 6 && this.isHostile(fr * 7 + fc, victimSide)) {
        capCells[n++] = mid;
      }
    }
    return n;
  }

  private wouldRepeat(from: number, to: number): boolean {
    if (this.ply < 2) return false;
    const piece = this.board[from];
    const nh1 = this.hash1 ^ NOISE1[from * 4 + piece] ^ NOISE1[to * 4 + piece] ^ TURN1;
    const nh2 = this.hash2 ^ NOISE2[from * 4 + piece] ^ NOISE2[to * 4 + piece] ^ TURN2;
    let matches = 0;
    for (let i = this.ply - 1; i >= this.repStart; i -= 2) {
      if (this.histH1[i] === nh1 && this.histH2[i] === nh2) {
        matches++;
        if (matches >= 2) return true;
      }
    }
    return false;
  }

  private isForbidden(from: number, to: number): boolean {
    return this.wouldRepeat(from, to) && this.findCaptures(to, this.turn, this.board[from] === KING) === 0;
  }

  private hasPseudoMove(): boolean {
    const b = this.board;
    const side = this.turn;
    for (let from = 0; from < 49; from++) {
      const p = b[from];
      if (p === 0 || (side === 0 ? p !== BESIEGER : p < GUARD)) continue;
      const isK = p === KING;
      const r = (from / 7) | 0;
      const c = from % 7;
      for (let d = 0; d < 4; d++) {
        let nr = r + DR[d];
        let nc = c + DC[d];
        while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
          const to = nr * 7 + nc;
          if (b[to] !== 0) break;
          if (isK || (to !== MIDDLE && !isCorner(to))) return true;
          nr += DR[d];
          nc += DC[d];
        }
      }
    }
    return false;
  }

  private hasLegalMove(): boolean {
    const b = this.board;
    const side = this.turn;
    for (let from = 0; from < 49; from++) {
      const p = b[from];
      if (p === 0 || (side === 0 ? p !== BESIEGER : p < GUARD)) continue;
      const isK = p === KING;
      const r = (from / 7) | 0;
      const c = from % 7;
      for (let d = 0; d < 4; d++) {
        let nr = r + DR[d];
        let nc = c + DC[d];
        while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
          const to = nr * 7 + nc;
          if (b[to] !== 0) break;
          if ((isK || (to !== MIDDLE && !isCorner(to))) && !this.isForbidden(from, to)) {
            return true;
          }
          nr += DR[d];
          nc += DC[d];
        }
      }
    }
    return false;
  }

  moves(): number[] {
    const list: number[] = [];
    const b = this.board;
    const side = this.turn;
    for (let from = 0; from < 49; from++) {
      const p = b[from];
      if (p === 0 || (side === 0 ? p !== BESIEGER : p < GUARD)) continue;
      const isK = p === KING;
      const r = (from / 7) | 0;
      const c = from % 7;
      for (let d = 0; d < 4; d++) {
        let nr = r + DR[d];
        let nc = c + DC[d];
        while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
          const to = nr * 7 + nc;
          if (b[to] !== 0) break;
          if ((isK || (to !== MIDDLE && !isCorner(to))) && !this.isForbidden(from, to)) {
            list.push(from * 49 + to);
          }
          nr += DR[d];
          nc += DC[d];
        }
      }
    }
    return list;
  }

  /** Marks empty squares along direct 1-move (2) and open 2-move (1) king lines to corners. */
  private markCornerLines(): void {
    blockMask.fill(0);
    const k = this.king;
    if (k < 0) return;
    const b = this.board;
    const kr = (k / 7) | 0;
    const kc = k % 7;
    for (let d = 0; d < 4; d++) {
      let nr = kr + DR[d];
      let nc = kc + DC[d];
      let clear = true;
      while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
        const cell = nr * 7 + nc;
        if (b[cell] !== 0) {
          clear = false;
          break;
        }
        if (isCorner(cell)) {
          let pr = kr + DR[d];
          let pc = kc + DC[d];
          while (pr !== nr || pc !== nc) {
            blockMask[pr * 7 + pc] = 2;
            pr += DR[d];
            pc += DC[d];
          }
          clear = false;
          break;
        }
        nr += DR[d];
        nc += DC[d];
      }
      if (!clear) continue;
      const er = nr < 0 ? 0 : nr > 6 ? 6 : kr;
      const ec = nc < 0 ? 0 : nc > 6 ? 6 : kc;
      if (er === kr && ec === kc) continue;
      let openEdge = false;
      if (er === 0 || er === 6) {
        const rowBase = er * 7;
        let ok = true;
        for (let c = ec - 1; c > 0; c--) if (b[rowBase + c] !== 0) { ok = false; break; }
        if (ok && b[rowBase] === 0) {
          openEdge = true;
          for (let c = ec; c > 0; c--) if (blockMask[rowBase + c] < 1) blockMask[rowBase + c] = 1;
        }
        ok = true;
        for (let c = ec + 1; c < 6; c++) if (b[rowBase + c] !== 0) { ok = false; break; }
        if (ok && b[rowBase + 6] === 0) {
          openEdge = true;
          for (let c = ec; c < 6; c++) if (blockMask[rowBase + c] < 1) blockMask[rowBase + c] = 1;
        }
      } else {
        let ok = true;
        for (let r = er - 1; r > 0; r--) if (b[r * 7 + ec] !== 0) { ok = false; break; }
        if (ok && b[ec] === 0) {
          openEdge = true;
          for (let r = er; r > 0; r--) if (blockMask[r * 7 + ec] < 1) blockMask[r * 7 + ec] = 1;
        }
        ok = true;
        for (let r = er + 1; r < 6; r++) if (b[r * 7 + ec] !== 0) { ok = false; break; }
        if (ok && b[42 + ec] === 0) {
          openEdge = true;
          for (let r = er; r < 6; r++) if (blockMask[r * 7 + ec] < 1) blockMask[r * 7 + ec] = 1;
        }
      }
      if (openEdge) {
        let pr = kr + DR[d];
        let pc = kc + DC[d];
        while (pr >= 0 && pr <= 6 && pc >= 0 && pc <= 6) {
          const cell = pr * 7 + pc;
          if (blockMask[cell] < 1) blockMask[cell] = 1;
          pr += DR[d];
          pc += DC[d];
        }
      }
    }
  }

  /** Orders winning moves, direct blocks, captures, corner-line blocks and king threats ahead of quiet moves. */
  likely(): number[] {
    const b = this.board;
    const side = this.turn;
    const kr = this.king >= 0 ? (this.king / 7) | 0 : -10;
    const kc = this.king >= 0 ? this.king % 7 : -10;
    if (side === 0) this.markCornerLines();
    let nBlock1 = 0;
    let nCap = 0;
    let nBlock2 = 0;
    let nKey = 0;
    let nRest = 0;
    for (let from = 0; from < 49; from++) {
      const p = b[from];
      if (p === 0 || (side === 0 ? p !== BESIEGER : p < GUARD)) continue;
      const isK = p === KING;
      const r = (from / 7) | 0;
      const c = from % 7;
      for (let d = 0; d < 4; d++) {
        let nr = r + DR[d];
        let nc = c + DC[d];
        while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
          const to = nr * 7 + nc;
          if (b[to] !== 0) break;
          if (!isK && (to === MIDDLE || isCorner(to))) {
            nr += DR[d];
            nc += DC[d];
            continue;
          }
          const caps = this.findCaptures(to, side, isK);
          if (caps === 0 && this.wouldRepeat(from, to)) {
            nr += DR[d];
            nc += DC[d];
            continue;
          }
          const move = from * 49 + to;
          if (isK && isCorner(to)) return [move];
          if (caps > 0 && side === 0) {
            for (let i = 0; i < caps; i++) if (capCells[i] === this.king) return [move];
          }
          if (side === 0 && blockMask[to] === 2) {
            block1Buf[nBlock1++] = move;
          } else if (caps > 0) {
            capBuf[nCap++] = move;
          } else if (side === 0 && blockMask[to] === 1) {
            block2Buf[nBlock2++] = move;
          } else if (isK || (side === 0 && (Math.abs(nr - kr) + Math.abs(nc - kc) === 1 || CORNER_GUARDS[to] === 1))) {
            keyBuf[nKey++] = move;
          } else {
            restBuf[nRest++] = move;
          }
          nr += DR[d];
          nc += DC[d];
        }
      }
    }
    const total = nBlock1 + nCap + nBlock2 + nKey + nRest;
    const out = new Array<number>(total);
    let k = 0;
    for (let i = 0; i < nBlock1; i++) out[k++] = block1Buf[i];
    for (let i = 0; i < nCap; i++) out[k++] = capBuf[i];
    for (let i = 0; i < nBlock2; i++) out[k++] = block2Buf[i];
    for (let i = 0; i < nKey; i++) out[k++] = keyBuf[i];
    for (let i = 0; i < nRest; i++) out[k++] = restBuf[i];
    return out;
  }

  /** Number of pieces captured by `move` (without mutating the board). */
  capturesCount(move: number): number {
    return this.findCaptures(moveTo(move), this.turn, this.board[moveFrom(move)] === KING);
  }

  /** True when `move` captures the king. */
  takesKing(move: number): boolean {
    if (this.turn !== 0) return false;
    const n = this.findCaptures(moveTo(move), 0, false);
    for (let i = 0; i < n; i++) if (capCells[i] === this.king) return true;
    return false;
  }

  /** True when `move` moves the king to a corner. */
  escapesCorner(move: number): boolean {
    return this.turn === 1 && this.board[moveFrom(move)] === KING && isCorner(moveTo(move));
  }

  /** True when the straight orthogonal segment from `(r1, c1)` (exclusive) to `(r2, c2)` (inclusive) is empty. */
  private clearWay(r1: number, c1: number, r2: number, c2: number): boolean {
    const dr = r2 === r1 ? 0 : r2 > r1 ? 1 : -1;
    const dc = c2 === c1 ? 0 : c2 > c1 ? 1 : -1;
    let r = r1 + dr;
    let c = c1 + dc;
    while (r !== r2 || c !== c2) {
      if (this.board[r * 7 + c] !== 0) return false;
      r += dr;
      c += dc;
    }
    return this.board[r2 * 7 + c2] === 0;
  }

  /** Bitmask of corners the king can reach in 1 or 2 straight slides. */
  private openCorners(): number {
    const k = this.king;
    if (k < 0) return 0;
    const kr = (k / 7) | 0;
    const kc = k % 7;
    let mask = 0;
    for (let i = 0; i < 4; i++) {
      const corner = CORNERS[i];
      const cr = (corner / 7) | 0;
      const cc = corner % 7;
      if (kr === cr || kc === cc) {
        if (this.clearWay(kr, kc, cr, cc)) mask |= 1 << i;
      } else if (
        (this.clearWay(kr, kc, kr, cc) && this.clearWay(kr, cc, cr, cc)) ||
        (this.clearWay(kr, kc, cr, kc) && this.clearWay(cr, kc, cr, cc))
      ) {
        mask |= 1 << i;
      }
    }
    return mask;
  }

  /** True when the besiegers could capture the king on their next move. */
  private kingCapturable(): boolean {
    const k = this.king;
    if (k < 0) return false;
    const kr = (k / 7) | 0;
    const kc = k % 7;
    for (let d = 0; d < 4; d++) {
      const ar = kr + DR[d];
      const ac = kc + DC[d];
      const or = kr - DR[d];
      const oc = kc - DC[d];
      if (ar < 0 || ar > 6 || ac < 0 || ac > 6 || or < 0 || or > 6 || oc < 0 || oc > 6) continue;
      const oCell = or * 7 + oc;
      if (this.isHostile(ar * 7 + ac, 1) && this.board[oCell] === 0 && this.canBesTakeAt(oCell)) return true;
    }
    return false;
  }

  /** True when a besieger move leaves the king capturable on the next besieger move. */
  threatensKing(move: number): boolean {
    if (this.turn !== 0 || this.king < 0) return false;
    this.play(move);
    const threat = this.ply < MAX_PLIES - 1 && this.kingCapturable();
    this.undo();
    return threat;
  }

  /** True when a besieger move closes a corner the king could reach in 1 or 2 moves. */
  guardsCorner(move: number): boolean {
    if (this.turn !== 0 || this.king < 0) return false;
    const before = this.openCorners();
    if (before === 0) return false;
    this.play(move);
    const after = this.openCorners();
    this.undo();
    return (before & ~after) !== 0;
  }

  /** True when `move` captures a piece against a corner. */
  capturesAgainstCorner(move: number): boolean {
    const to = moveTo(move);
    const n = this.findCaptures(to, this.turn, this.board[moveFrom(move)] === KING);
    if (n === 0) return false;
    const tr = (to / 7) | 0;
    const tc = to % 7;
    for (let i = 0; i < n; i++) {
      const mid = capCells[i];
      const mr = (mid / 7) | 0;
      const mc = mid % 7;
      const fr = mr + (mr - tr);
      const fc = mc + (mc - tc);
      if (fr >= 0 && fr <= 6 && fc >= 0 && fc <= 6 && isCorner(fr * 7 + fc)) return true;
    }
    return false;
  }

  play(move: number): void {
    const from = moveFrom(move);
    const to = moveTo(move);
    const side = this.turn;
    const piece = this.board[from];
    const p = this.ply;
    this.pastMove[p] = move;
    this.pastRep[p] = this.repStart;
    this.pastTwice[p] = this.twiceMark;
    this.pastSeen[p] = this.seenCount;
    this.pastKing[p] = this.king;
    this.pastKingAt[p] = this.kingTakenAt;

    this.put(from, 0);
    this.put(to, piece);
    if (piece === KING) this.king = to;

    const taken = this.findCaptures(to, side, piece === KING);
    this.pastTakenLen[p] = taken;
    const base = p * 4;
    for (let i = 0; i < taken; i++) {
      const cell = capCells[i];
      const cp = this.board[cell];
      this.pastTakenCell[base + i] = cell;
      this.pastTakenPiece[base + i] = cp;
      if (cp === KING) {
        this.king = -1;
        this.kingTakenAt = cell;
      }
      this.put(cell, 0);
    }

    this.hash1 ^= TURN1;
    this.hash2 ^= TURN2;
    this.turn = side === 0 ? 1 : 0;
    this.ply = p + 1;
    if (taken > 0) {
      this.repStart = this.ply;
      this.twiceMark = 0;
      this.seenCount = 0;
    } else {
      let matches = 0;
      for (let i = this.ply - 2; i >= this.repStart; i -= 2) {
        if (this.histH1[i] === this.hash1 && this.histH2[i] === this.hash2) {
          matches++;
          if (matches >= 2) break;
        }
      }
      this.seenCount = matches;
      if (matches === 1) this.twiceMark ^= this.hash2;
    }
    this.histH1[this.ply] = this.hash1;
    this.histH2[this.ply] = this.hash2;
  }

  undo(): void {
    const p = this.ply - 1;
    this.ply = p;
    const move = this.pastMove[p];
    const from = moveFrom(move);
    const to = moveTo(move);
    const side: Side = this.turn === 0 ? 1 : 0;
    this.turn = side;
    const piece = this.board[to];
    this.board[to] = 0;
    this.board[from] = piece;
    const taken = this.pastTakenLen[p];
    const base = p * 4;
    for (let i = 0; i < taken; i++) {
      const cell = this.pastTakenCell[base + i];
      const cp = this.pastTakenPiece[base + i];
      this.board[cell] = cp;
      this.count[cp === BESIEGER ? 0 : 1]++;
    }
    this.repStart = this.pastRep[p];
    this.king = this.pastKing[p];
    this.kingTakenAt = this.pastKingAt[p];
    this.hash1 = this.histH1[p];
    this.hash2 = this.histH2[p];
    this.twiceMark = this.pastTwice[p];
    this.seenCount = this.pastSeen[p];
  }

  end(): End | null {
    if (this.king >= 0 && isCorner(this.king)) return { winner: 1, reason: 'escaped', cells: [this.king] };
    if (this.king < 0) return { winner: 0, reason: 'captured', cells: [this.kingTakenAt] };
    if (this.ply >= MAX_PLIES) return END_LIMIT;
    if (this.hasLegalMove()) return null;
    return this.hasPseudoMove() ? END_REP : this.turn === 0 ? END_BLOCKED_1 : END_BLOCKED_0;
  }

  /** True when a besieger can legally slide onto empty `target` (ignoring repetition). */
  private canBesTakeAt(target: number): boolean {
    if (this.board[target] !== 0 || target === MIDDLE || isCorner(target)) return false;
    const tr = (target / 7) | 0;
    const tc = target % 7;
    const b = this.board;
    for (let d = 0; d < 4; d++) {
      let nr = tr + DR[d];
      let nc = tc + DC[d];
      while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
        const p = b[nr * 7 + nc];
        if (p !== 0) {
          if (p === BESIEGER) return true;
          break;
        }
        nr += DR[d];
        nc += DC[d];
      }
    }
    return false;
  }

  /** True when a guard can slide onto empty `target` (ignoring repetition). */
  private canDefTakeAt(target: number): boolean {
    if (this.board[target] !== 0 || target === MIDDLE || isCorner(target)) return false;
    const tr = (target / 7) | 0;
    const tc = target % 7;
    const b = this.board;
    for (let d = 0; d < 4; d++) {
      let nr = tr + DR[d];
      let nc = tc + DC[d];
      while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
        const p = b[nr * 7 + nc];
        if (p !== 0) {
          if (p === GUARD) return true;
          break;
        }
        nr += DR[d];
        nc += DC[d];
      }
    }
    return false;
  }

  /** True when the defender side can capture the besieger at `(r, c)` on its next move. */
  private isBesiegerCapturable(cell: number, r: number, c: number): boolean {
    const b = this.board;
    if (r > 0 && r < 6) {
      const up = cell - 7;
      const dn = cell + 7;
      if (this.isHostile(up, 0) && b[dn] === 0 && this.canDefTakeAt(dn)) return true;
      if (this.isHostile(dn, 0) && b[up] === 0 && this.canDefTakeAt(up)) return true;
    }
    if (c > 0 && c < 6) {
      const lf = cell - 1;
      const rt = cell + 1;
      if (this.isHostile(lf, 0) && b[rt] === 0 && this.canDefTakeAt(rt)) return true;
      if (this.isHostile(rt, 0) && b[lf] === 0 && this.canDefTakeAt(lf)) return true;
    }
    return false;
  }

  /** Evaluates from the king's side, then flips for side 0. Zero allocation. */
  value(): number {
    const w = WEIGHTS;
    const k = this.king;
    if (k < 0) return this.turn === 0 ? w.kingCaughtNow : -w.kingCaughtNow;
    if (isCorner(k)) return this.turn === 1 ? w.cornerAt1KingTurn : -w.cornerAt1KingTurn;

    const b = this.board;
    const kr = (k / 7) | 0;
    const kc = k % 7;

    // Breadth-first search over king slides for exact distance <= 3 to corners,
    // followed by 1-step neighbor flood fill to finish the exact reachable region size.
    bfsStamp = (bfsStamp + 1) | 0;
    if (bfsStamp === 0) {
      bfsSeen.fill(0);
      bfsStamp = 1;
    }
    const stamp = bfsStamp;
    let head = 0;
    let tail = 0;
    bfsSeen[k] = stamp;
    bfsDist[k] = 0;
    bfsWays[k] = 1;
    bfsQueue[tail++] = k;

    let kingMobility = 0;
    while (head < tail) {
      const cur = bfsQueue[head++];
      const dCur = bfsDist[cur];
      const r = (cur / 7) | 0;
      const c = cur % 7;
      if (dCur < 3) {
        const nextDist = dCur + 1;
        for (let d = 0; d < 4; d++) {
          let nr = r + DR[d];
          let nc = c + DC[d];
          while (nr >= 0 && nr <= 6 && nc >= 0 && nc <= 6) {
            const to = nr * 7 + nc;
            if (b[to] !== 0) break;
            if (dCur === 0) kingMobility++;
            if (bfsSeen[to] !== stamp) {
              bfsSeen[to] = stamp;
              bfsDist[to] = nextDist;
              bfsWays[to] = 1;
              bfsQueue[tail++] = to;
            } else if (bfsDist[to] === nextDist && bfsWays[to] < 4) {
              bfsWays[to]++;
            }
            nr += DR[d];
            nc += DC[d];
          }
        }
      } else {
        for (let d = 0; d < 4; d++) {
          const nr = r + DR[d];
          const nc = c + DC[d];
          if (nr < 0 || nr > 6 || nc < 0 || nc > 6) continue;
          const to = nr * 7 + nc;
          if (b[to] === 0 && bfsSeen[to] !== stamp) {
            bfsSeen[to] = stamp;
            bfsDist[to] = 4;
            bfsQueue[tail++] = to;
          }
        }
      }
    }

    const reachable = tail;
    let corners1 = 0;
    let corners2 = 0;
    let corners2ExtraWays = 0;
    let corners3 = 0;
    let heldCorners = 0;
    for (let i = 0; i < 4; i++) {
      const corner = CORNERS[i];
      if (bfsSeen[corner] === stamp) {
        const dist = bfsDist[corner];
        if (dist === 1) {
          corners1++;
        } else if (dist === 2) {
          corners2++;
          if (bfsWays[corner] > 1) corners2ExtraWays += bfsWays[corner] - 1;
        } else if (dist === 3) {
          corners3++;
        } else {
          heldCorners++;
        }
      } else {
        heldCorners++;
      }
    }

    // Closed sides of the king, adjacent guards, and 2-sided capture threats against the king.
    let closedKingSides = 0;
    let adjGuards = 0;
    for (let d = 0; d < 4; d++) {
      const nr = kr + DR[d];
      const nc = kc + DC[d];
      if (nr < 0 || nr > 6 || nc < 0 || nc > 6) continue;
      const adj = nr * 7 + nc;
      const p = b[adj];
      if (p === BESIEGER || (p === 0 && adj === MIDDLE)) {
        closedKingSides++;
      } else if (p === GUARD) {
        adjGuards++;
      }
    }

    let kingCapturableNow = false;
    let kingPinches = 0;
    for (let d = 0; d < 4; d++) {
      const ar = kr + DR[d];
      const ac = kc + DC[d];
      const or = kr - DR[d];
      const oc = kc - DC[d];
      if (ar < 0 || ar > 6 || ac < 0 || ac > 6 || or < 0 || or > 6 || oc < 0 || oc > 6) continue;
      const oCell = or * 7 + oc;
      if (this.isHostile(ar * 7 + ac, 1) && b[oCell] === 0) {
        kingPinches++;
        if (!kingCapturableNow && this.canBesTakeAt(oCell)) kingCapturableNow = true;
      }
    }

    // Ring tightness, corner blocking, and safe vs capturable besiegers.
    let ring = 0;
    let cornerBlock = 0;
    let safeBesiegers = 0;
    let capturableBesiegers = 0;
    for (let i = 0; i < 49; i++) {
      if (b[i] !== BESIEGER) continue;
      const r = (i / 7) | 0;
      const c = i % 7;
      const dist = Math.abs(r - kr) + Math.abs(c - kc);
      ring += 10 - (dist > 10 ? 10 : dist);
      if (CORNER_GUARDS[i] === 1) cornerBlock++;
      if (this.isBesiegerCapturable(i, r, c)) capturableBesiegers++;
      else safeBesiegers++;
    }

    // Material score (guards exclude the king).
    let score = (this.count[1] - 1) * w.guard - this.count[0] * w.besieger;

    if (this.turn === 1 && corners1 >= 1) {
      score += w.cornerAt1KingTurn;
    } else if (this.turn === 0 && kingCapturableNow) {
      score -= w.kingCaughtNow;
    } else if (this.turn === 0 && corners1 >= 2) {
      score += w.cornerAt1Double;
    }

    score += corners1 * w.cornerAt1;
    score += corners2 * (this.turn === 1 ? w.cornerAt2 + w.cornerAt2KingTurn : w.cornerAt2);
    score += corners2ExtraWays * w.cornerAt2MultiWay;
    score += corners3 * w.cornerAt3;
    score -= heldCorners * w.heldCorner;
    score -= (49 - reachable) * w.kingRegion;
    score += kingMobility * w.kingMobility;

    // Manhattan distance to the nearest corner.
    let minCorner = kr + kc;
    const d1 = kr + (6 - kc);
    const d2 = 6 - kr + kc;
    const d3 = 6 - kr + (6 - kc);
    if (d1 < minCorner) minCorner = d1;
    if (d2 < minCorner) minCorner = d2;
    if (d3 < minCorner) minCorner = d3;
    score += (6 - minCorner) * w.cornerProximity;

    score -= closedKingSides * w.kingClosedSide;
    if (kingPinches > 0) score -= kingPinches * (this.turn === 0 ? w.kingPinchNow : w.kingPinchLater);
    score += adjGuards * w.adjGuard;

    score -= safeBesiegers * w.safeBesieger;
    score += capturableBesiegers * (this.turn === 1 ? w.capturableBesiegerNow : w.capturableBesiegerLater);
    score -= ring * w.ring + cornerBlock * w.cornerGuard;

    return this.turn === 1 ? score : -score;
  }

  steps(move: number): readonly Step[] {
    return [{ does: 'lift', cell: moveFrom(move) }, { does: 'land', cell: moveTo(move) }];
  }
}
