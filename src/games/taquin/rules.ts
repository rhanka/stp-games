// Pure rules of Taquin: board state, parity, multi-tile slides, constructive hint solver and save format.
import { randomInt } from '../../core/random';

export const LEVELS = ['facile', 'moyen', 'difficile'] as const;
export type LevelId = (typeof LEVELS)[number];
export const MODES = ['image', 'nombres'] as const;
export type ModeId = (typeof MODES)[number];
export const PICS = ['phare', 'ballon', 'jardin', 'train'] as const;
export type PicId = (typeof PICS)[number];
export type Dir = 'up' | 'down' | 'left' | 'right';

export interface LevelSpec {
  readonly n: number; readonly scramble: number; readonly minDist: number; readonly undo: number; readonly stars: readonly [number, number];
}
export const LEVEL_SPEC: Readonly<Record<LevelId, LevelSpec>> = {
  facile: { n: 3, scramble: 40, minDist: 8, undo: Infinity, stars: [40, 75] },
  moyen: { n: 4, scramble: 120, minDist: 28, undo: 10, stars: [120, 210] },
  difficile: { n: 5, scramble: 260, minDist: 60, undo: 3, stars: [220, 380] },
};

const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]] as const;
const DIR_EMPTY: Readonly<Record<Dir, readonly [number, number]>> = { up: [1, 0], down: [-1, 0], left: [0, 1], right: [0, -1] };

export function solvedBoard(n: number): number[] {
  const b = Array<number>(n * n);
  for (let i = 0; i < n * n - 1; i++) b[i] = i + 1;
  b[n * n - 1] = 0;
  return b;
}

export function isSolved(board: readonly number[], n: number): boolean {
  for (let i = 0; i < n * n - 1; i++) if (board[i] !== i + 1) return false;
  return board[n * n - 1] === 0;
}

export function manhattan(board: readonly number[], n: number): number {
  let sum = 0;
  for (let i = 0; i < board.length; i++) {
    const v = board[i];
    if (!v) continue;
    sum += Math.abs(Math.floor(i / n) - Math.floor((v - 1) / n)) + Math.abs((i % n) - ((v - 1) % n));
  }
  return sum;
}

export function isSolvable(board: readonly number[], n: number): boolean {
  if (board.length !== n * n) return false;
  let inv = 0;
  const seen = new Uint8Array(n * n);
  for (let i = 0; i < board.length; i++) {
    const a = board[i];
    if (!Number.isInteger(a) || a < 0 || a >= n * n || seen[a]) return false;
    seen[a] = 1;
    if (!a) continue;
    for (let j = i + 1; j < board.length; j++) if (board[j] > 0 && board[j] < a) inv++;
  }
  const emptyRowFromBottom = n - Math.floor(board.indexOf(0) / n);
  return n % 2 === 1 ? inv % 2 === 0 : (inv + emptyRowFromBottom) % 2 === 1;
}

export interface SlideResult { readonly board: number[]; readonly moved: number[]; readonly from: number[]; readonly to: number[]; readonly prevEmpty: number }

/** Slides the tile at `index` and every tile between it and the empty cell. Returns null if illegal. */
export function applySlide(board: readonly number[], n: number, index: number): SlideResult | null {
  if (!Number.isInteger(index) || index < 0 || index >= n * n) return null;
  const empty = board.indexOf(0);
  if (empty < 0 || index === empty) return null;
  const er = Math.floor(empty / n), ec = empty % n, tr = Math.floor(index / n), tc = index % n;
  if (er !== tr && ec !== tc) return null;
  const dr = Math.sign(tr - er), dc = Math.sign(tc - ec);
  const next = board.slice(), moved: number[] = [], from: number[] = [], to: number[] = [];
  let cur = empty;
  while (cur !== index) {
    const src = cur + dr * n + dc;
    const val = next[src];
    next[cur] = val; moved.push(val); from.push(src); to.push(cur); cur = src;
  }
  next[index] = 0;
  return { board: next, moved, from, to, prevEmpty: empty };
}

export function slideByDir(board: readonly number[], n: number, dir: Dir): SlideResult | null {
  const empty = board.indexOf(0), er = Math.floor(empty / n), ec = empty % n;
  const nr = er + DIR_EMPTY[dir][0], nc = ec + DIR_EMPTY[dir][1];
  return nr < 0 || nr >= n || nc < 0 || nc >= n ? null : applySlide(board, n, nr * n + nc);
}

export function shuffle(random: () => number, level: LevelId): number[] {
  const { n, scramble, minDist } = LEVEL_SPEC[level];
  const b = solvedBoard(n);
  let empty = n * n - 1, prev = -1;
  for (let step = 0; step < 2000 && (step < scramble || manhattan(b, n) < minDist); step++) {
    const r = Math.floor(empty / n), c = empty - r * n, opts: number[] = [];
    for (let d = 0; d < 4; d++) {
      const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
      if (nr >= 0 && nr < n && nc >= 0 && nc < n) { const ne = nr * n + nc; if (ne !== prev) opts.push(ne); }
    }
    const pick = opts[randomInt(random, opts.length)];
    b[empty] = b[pick]; b[pick] = 0; prev = empty; empty = pick;
  }
  return b;
}

export function starsFor(level: LevelId, moves: number): 1 | 2 | 3 {
  const [three, two] = LEVEL_SPEC[level].stars;
  return moves <= three ? 3 : moves <= two ? 2 : 1;
}

// Reusable BFS buffers for constructive hints: rows, last 2 rows by column, then final 2 x 3 search.
const seenS = new Int32Array(625), firstS = new Int16Array(625), qS = new Int32Array(625);
const seenP = new Int32Array(15625), firstP = new Int16Array(15625), qP = new Int32Array(15625);
const seenE = new Int32Array(7776), firstE = new Int16Array(7776), qE = new Int32Array(7776);
let stampS = 0, stampP = 0, stampE = 0;
const END_ADJ = [[1, 3], [0, 2, 4], [1, 5], [0, 4], [1, 3, 5], [2, 4]] as const;
const tmp6 = [0, 0, 0, 0, 0, 0];

function bfsSingle(board: readonly number[], n: number, locked: Uint8Array, tile: number, target: number): number {
  if (++stampS === 0x7fffffff) { seenS.fill(0); stampS = 1; }
  const start = board.indexOf(0) * 25 + board.indexOf(tile);
  seenS[start] = stampS; firstS[start] = -1; qS[0] = start;
  let head = 0, tail = 1;
  while (head < tail) {
    const cur = qS[head++], ce = Math.floor(cur / 25), ca = cur - ce * 25, r = Math.floor(ce / n), c = ce - r * n;
    for (let d = 0; d < 4; d++) {
      const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const ne = nr * n + nc;
      if (locked[ne]) continue;
      const na = ca === ne ? ce : ca, move = cur === start ? ne : firstS[cur];
      if (na === target) return move;
      const next = ne * 25 + na;
      if (seenS[next] !== stampS) { seenS[next] = stampS; firstS[next] = move; qS[tail++] = next; }
    }
  }
  return -1;
}

function bfsPair(board: readonly number[], n: number, locked: Uint8Array, tA: number, pA: number, tB: number, pB: number): number {
  if (++stampP === 0x7fffffff) { seenP.fill(0); stampP = 1; }
  const start = (board.indexOf(0) * 25 + board.indexOf(tA)) * 25 + board.indexOf(tB);
  seenP[start] = stampP; firstP[start] = -1; qP[0] = start;
  let head = 0, tail = 1;
  while (head < tail) {
    const cur = qP[head++], cb = cur % 25, t = (cur - cb) / 25, ca = t % 25, ce = (t - ca) / 25;
    const r = Math.floor(ce / n), c = ce - r * n;
    for (let d = 0; d < 4; d++) {
      const nr = r + DIRS[d][0], nc = c + DIRS[d][1];
      if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
      const ne = nr * n + nc;
      if (locked[ne]) continue;
      const na = ca === ne ? ce : ca, nb = cb === ne ? ce : cb, move = cur === start ? ne : firstP[cur];
      if (na === pA && nb === pB) return move;
      const next = (ne * 25 + na) * 25 + nb;
      if (seenP[next] !== stampP) { seenP[next] = stampP; firstP[next] = move; qP[tail++] = next; }
    }
  }
  return -1;
}

const enc6 = (s: readonly number[]) => (((s[0] * 6 + s[1]) * 6 + s[2]) * 6 + s[3]) * 6 + s[4];
function bfsEnd(board: readonly number[], n: number): number {
  const top = (n - 2) * n + n - 3, bot = (n - 1) * n + n - 3;
  const cells = [top, top + 1, top + 2, bot, bot + 1, bot + 2];
  const rank = new Int8Array(n * n + 1).fill(-1);
  for (let k = 0; k < 5; k++) rank[cells[k] + 1] = k;
  rank[0] = 5;
  for (let k = 0; k < 6; k++) tmp6[k] = rank[board[cells[k]]];
  const start = enc6(tmp6);
  if (start === 310) return -1;
  if (++stampE === 0x7fffffff) { seenE.fill(0); stampE = 1; }
  seenE[start] = stampE; firstE[start] = -1; qE[0] = start;
  let head = 0, tail = 1;
  while (head < tail) {
    const cur = qE[head++];
    let v = cur, sum = 15, e = 0;
    for (let k = 4; k >= 0; k--) { const d = v % 6; tmp6[k] = d; sum -= d; v = (v - d) / 6; if (d === 5) e = k; }
    tmp6[5] = sum; if (sum === 5) e = 5;
    for (const ne of END_ADJ[e]) {
      const held = tmp6[ne]; tmp6[ne] = 5; tmp6[e] = held;
      const next = enc6(tmp6), move = cur === start ? ne : firstE[cur];
      if (next === 310) return cells[move];
      if (seenE[next] !== stampE) { seenE[next] = stampE; firstE[next] = move; qE[tail++] = next; }
      tmp6[e] = 5; tmp6[ne] = held;
    }
  }
  return -1;
}

/** Returns the index of ONE tile adjacent to the empty cell along a cycle-free constructive solution, or -1 if solved. */
export function nextHint(board: readonly number[], n: number): number {
  if (isSolved(board, n) || !isSolvable(board, n)) return -1;
  const locked = new Uint8Array(n * n);
  for (let r = 0; r < n - 2; r++) {
    for (let c = 0; c < n - 2; c++) {
      const p = r * n + c;
      if (board[p] !== p + 1) return bfsSingle(board, n, locked, p + 1, p);
      locked[p] = 1;
    }
    const pA = r * n + n - 2, pB = pA + 1;
    if (board[pA] !== pA + 1 || board[pB] !== pB + 1) return bfsPair(board, n, locked, pA + 1, pA, pB + 1, pB);
    locked[pA] = locked[pB] = 1;
  }
  for (let c = 0; c < n - 3; c++) {
    const pT = (n - 2) * n + c, pB = pT + n;
    if (board[pT] !== pT + 1 || board[pB] !== pB + 1) return bfsPair(board, n, locked, pT + 1, pT, pB + 1, pB);
    locked[pT] = locked[pB] = 1;
  }
  return bfsEnd(board, n);
}

export const MAX_UNDO_HISTORY = 2000;
export interface SaveState { level: LevelId; mode: ModeId; pic: PicId; board: number[]; moves: number; tenths: number; undosUsed: number; undo: number[] }
export function encodeSave(s: SaveState): string {
  const cap = LEVEL_SPEC[s.level].undo;
  const maxUndo = Number.isFinite(cap) ? Math.max(0, cap - s.undosUsed) : MAX_UNDO_HISTORY;
  const undo = maxUndo === 0 ? [] : s.undo.slice(-maxUndo);
  return [s.level, s.mode, s.pic, s.board.join(','), s.moves, s.tenths, s.undosUsed, undo.map(u => u.toString(36)).join('')].join('|');
}
export function parseSave(text: string | undefined): SaveState | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 8) return null;
  const [level, mode, pic, boardStr, movesStr, tenthsStr, undosUsedStr, undoStr] = parts;
  if (!(LEVELS as readonly string[]).includes(level) || !(MODES as readonly string[]).includes(mode) || !(PICS as readonly string[]).includes(pic)) return null;
  if (!/^\d+(,\d+)*$/.test(boardStr) || !/^\d+$/.test(movesStr) || !/^\d+$/.test(tenthsStr)
    || !/^\d+$/.test(undosUsedStr) || !/^[0-9a-z]*$/.test(undoStr)) return null;
  const lvl = level as LevelId, spec = LEVEL_SPEC[lvl], n = spec.n, size = n * n;
  const board = boardStr.split(',').map(Number);
  if (board.length !== size || !isSolvable(board, n) || isSolved(board, n)) return null;
  const moves = Number(movesStr), tenths = Number(tenthsStr), undosUsed = Number(undosUsedStr);
  if (!Number.isSafeInteger(moves) || moves > 99999 || !Number.isSafeInteger(tenths) || tenths > 360000) return null;
  if (!Number.isSafeInteger(undosUsed) || (Number.isFinite(spec.undo) ? undosUsed > spec.undo : undosUsed !== 0)) return null;
  const maxUndo = Number.isFinite(spec.undo) ? spec.undo - undosUsed : MAX_UNDO_HISTORY;
  if (undoStr.length > maxUndo) return null;
  const undo: number[] = [];
  let check = board.slice();
  for (let i = undoStr.length - 1; i >= 0; i--) {
    const prevEmpty = parseInt(undoStr[i], 36);
    if (!Number.isInteger(prevEmpty) || prevEmpty < 0 || prevEmpty >= size) return null;
    const step = applySlide(check, n, prevEmpty);
    if (!step) return null;
    check = step.board; undo.unshift(prevEmpty);
  }
  return { level: lvl, mode: mode as ModeId, pic: pic as PicId, board, moves, tenths, undosUsed, undo };
}

export type BestMoves = Partial<Record<LevelId, number>>;
const LEVEL_KEY: Readonly<Record<LevelId, string>> = { facile: 'e', moyen: 'm', difficile: 'h' };
export function parseBest(text: string | undefined): BestMoves {
  const out: BestMoves = {};
  if (!text) return out;
  for (const pair of text.split(',')) {
    const [k, v] = pair.split(':'), n = Number(v);
    if (!/^\d+$/.test(v ?? '') || !Number.isSafeInteger(n) || n <= 0) continue;
    for (const lvl of LEVELS) if (k === LEVEL_KEY[lvl]) out[lvl] = n;
  }
  return out;
}
export const encodeBest = (best: BestMoves): string => LEVELS.filter(l => best[l] !== undefined).map(l => `${LEVEL_KEY[l]}:${best[l]}`).join(',');
export const formatTime = (seconds: number): string => {
  const whole = Math.max(0, Math.floor(seconds)), m = Math.floor(whole / 60), s = whole % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};
