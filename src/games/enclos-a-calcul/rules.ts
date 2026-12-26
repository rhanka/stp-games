export type LevelId = 'facile' | 'moyen' | 'difficile';
export type ModeId = 'libre' | 'jour';
export type PenOp = '+' | '-' | '*' | '/' | '=';
export type Difficulty = 0 | 1 | 2;

export type HintReason =
  | 'error-digit'
  | 'error-note'
  | 'single'
  | 'naked-single'
  | 'pen-last'
  | 'hidden-single'
  | 'pen-domain'
  | 'locked-line'
  | 'naked-pair'
  | 'prime-factor'
  | 'line-sum'
  | 'line-conflict'
  | 'tuple-conflict';

export const HINT_REASONS: ReadonlySet<string> = new Set<HintReason>([
  'error-digit',
  'error-note',
  'single',
  'naked-single',
  'pen-last',
  'hidden-single',
  'pen-domain',
  'locked-line',
  'naked-pair',
  'prime-factor',
  'line-sum',
  'line-conflict',
  'tuple-conflict',
]);

export type FaultKind = 'row' | 'column' | 'penFull' | 'penImpossible' | 'emptyDomain';

export const MAX_UNDO = 120;
export const MAX_HINTS = 3;
export const MAX_SAVE_EDITS = 600;

export const OP_SYMBOL: Readonly<Record<PenOp, string>> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷',
  '=': '=',
};

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly size: number;
  readonly diff: Difficulty;
  readonly roundSize: number;
  readonly ops: readonly PenOp[];
  readonly maxAttempts: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', size: 4, diff: 0, roundSize: 3, ops: ['+', '-'], maxAttempts: 72 },
  moyen: { code: 'm', size: 5, diff: 1, roundSize: 3, ops: ['+', '-', '*'], maxAttempts: 120 },
  difficile: { code: 'd', size: 6, diff: 2, roundSize: 2, ops: ['+', '-', '*', '/'], maxAttempts: 180 },
};

export const LEVEL_IDS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];

export function puzzlesPerRound(level: LevelId): number {
  return LEVELS[level].roundSize;
}

export interface Pen {
  readonly id: number;
  readonly cells: readonly number[];
  readonly anchor: number;
  readonly op: PenOp;
  readonly target: number;
  readonly tuples: readonly (readonly number[])[];
}

export interface Puzzle {
  readonly level: LevelId;
  readonly seed: number;
  readonly puzzleIndex: number;
  readonly size: number;
  readonly diff: Difficulty;
  readonly penOf: readonly number[];
  readonly pens: readonly Pen[];
  readonly solution: readonly number[];
  readonly fallback: boolean;
}

export interface Fault {
  readonly kind: FaultKind;
  readonly cells: readonly number[];
  readonly penId?: number;
}

export interface Hint {
  readonly cell: number;
  readonly digit: number;
  readonly isError: boolean;
  readonly isElim: boolean;
  readonly reason: HintReason;
  readonly whyCells: readonly number[];
  readonly penId?: number;
  readonly lineKind?: 'row' | 'column';
  readonly lineIndex?: number;
}

export interface SavedEdit {
  readonly cell: number;
  readonly prevVal: number;
  readonly prevNote: number;
}

export interface SavedRound {
  readonly level: LevelId;
  readonly mode: ModeId;
  readonly seed: number;
  readonly puzzleIndex: number;
  readonly elapsedMs: number;
  readonly hintsUsed: number;
  readonly starsSum: number;
  readonly pencil: boolean;
  readonly values: number[];
  readonly notes: number[];
  readonly history: SavedEdit[][];
  readonly shownKeys: string[];
}

export interface BestEntry {
  readonly stars: number;
  readonly ms: number;
}

export type BestMap = Partial<Record<LevelId, BestEntry>>;

export interface PuzzleStepper {
  readonly done: boolean;
  readonly result: Puzzle | null;
  step(): Puzzle | null;
}

export interface RuleStep {
  readonly tier: Difficulty;
  readonly reason: HintReason;
  readonly cell: number;
  readonly digit: number;
  readonly isElim: boolean;
  readonly whyCells: readonly number[];
  readonly penId?: number;
  readonly lineKind?: 'row' | 'column';
  readonly lineIndex?: number;
  readonly updates: readonly (readonly [number, number])[];
}

const bit = (d: number): number => 1 << (d - 1);
const fullMask = (size: number): number => (1 << size) - 1;
const isOne = (mask: number): boolean => mask !== 0 && (mask & (mask - 1)) === 0;
const singleDigit = (mask: number): number => 32 - Math.clz32(mask);
const popCount = (mask: number): number => {
  let n = 0;
  for (let m = mask; m !== 0; m &= m - 1) n++;
  return n;
};
const firstDigit = (mask: number): number => {
  if (mask === 0) return 0;
  return 32 - Math.clz32(mask & -mask);
};

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailySeed(date: Date = new Date()): number {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const key = y * 10000 + m * 100 + d;
  return ((Math.imul(key, 0x9e3779b1) >>> 0) % 0x7ffffffd) + 1;
}

export function starsForHints(hintsUsed: number): number {
  if (hintsUsed <= 0) return 3;
  if (hintsUsed === 1) return 2;
  return 1;
}

export function evalPen(op: PenOp, vals: readonly number[]): number {
  if (vals.length === 0) return 0;
  if (op === '=') return vals[0];
  if (op === '+') {
    let s = 0;
    for (let i = 0; i < vals.length; i++) s += vals[i];
    return s;
  }
  if (op === '*') {
    let p = 1;
    for (let i = 0; i < vals.length; i++) p *= vals[i];
    return p;
  }
  if (vals.length !== 2) return -1;
  const a = vals[0];
  const b = vals[1];
  const hi = a >= b ? a : b;
  const lo = a >= b ? b : a;
  if (op === '-') return hi - lo;
  return lo > 0 && hi % lo === 0 ? hi / lo : -1;
}

export function checkPen(pen: Pick<Pen, 'op' | 'target'>, vals: readonly number[]): boolean {
  if (vals.length === 0) return false;
  if ((pen.op === '-' || pen.op === '/') && vals.length !== 2) return false;
  if (pen.op === '=' && vals.length !== 1) return false;
  return evalPen(pen.op, vals) === pen.target;
}

export function computePenTuples(
  size: number,
  cells: readonly number[],
  op: PenOp,
  target: number,
  limit = 96,
): number[][] {
  const k = cells.length;
  const out: number[][] = [];
  if (k === 1) {
    if (op === '=' && target >= 1 && target <= size) out.push([target]);
    return out;
  }
  if ((op === '-' || op === '/') && k !== 2) return out;
  const rows = cells.map((c) => (c / size) | 0);
  const cols = cells.map((c) => c % size);
  const cur = new Array<number>(k);
  const dfs = (idx: number, acc: number): void => {
    if (out.length >= limit) return;
    if (idx === k) {
      if (op === '+' || op === '*') {
        if (acc === target) out.push(cur.slice());
      } else {
        const a = cur[0];
        const b = cur[1];
        const hi = a >= b ? a : b;
        const lo = a >= b ? b : a;
        if (op === '-' ? hi - lo === target : lo > 0 && hi === target * lo) out.push(cur.slice());
      }
      return;
    }
    const left = k - idx - 1;
    for (let d = 1; d <= size; d++) {
      let clash = false;
      for (let j = 0; j < idx; j++) {
        if (cur[j] === d && (rows[j] === rows[idx] || cols[j] === cols[idx])) {
          clash = true;
          break;
        }
      }
      if (clash) continue;
      if (op === '+') {
        const next = acc + d;
        if (next + left > target || next + left * size < target) continue;
        cur[idx] = d;
        dfs(idx + 1, next);
      } else if (op === '*') {
        if (target % d !== 0) continue;
        const next = acc * d;
        if (next > target || target % next !== 0) continue;
        cur[idx] = d;
        dfs(idx + 1, next);
      } else {
        cur[idx] = d;
        dfs(idx + 1, acc);
      }
      if (out.length >= limit) return;
    }
  };
  dfs(0, op === '*' ? 1 : 0);
  return out;
}

function buildPen(id: number, size: number, cells: readonly number[], op: PenOp, target: number): Pen {
  const sorted = cells.slice().sort((a, b) => a - b);
  return {
    id,
    cells: sorted,
    anchor: sorted[0],
    op,
    target,
    tuples: computePenTuples(size, sorted, op, target, 128),
  };
}

export function formatPuzzle(p: Puzzle): string {
  const rows: string[] = [];
  for (let r = 0; r < p.size; r++) {
    let s = '';
    for (let c = 0; c < p.size; c++) s += p.penOf[r * p.size + c].toString(36);
    rows.push(s);
  }
  const clues = p.pens.map((pen) => `${pen.target}${pen.op}`).join(',');
  return `${p.size}:${rows.join('/')}:${clues}:${p.solution.join('')}`;
}

export function parsePuzzle(text: string, level: LevelId, seed = 1, puzzleIndex = 0, fallback = false): Puzzle {
  const segs = text.split(':');
  if (segs.length !== 4) throw new Error('Invalid puzzle format');
  const size = Number(segs[0]);
  if (!Number.isInteger(size) || size < 4 || size > 6) throw new Error('Invalid puzzle size');
  const rowStrs = segs[1].split('/');
  if (rowStrs.length !== size) throw new Error('Invalid pen rows');
  const penOf = new Array<number>(size * size);
  const cellGroups = new Map<number, number[]>();
  for (let r = 0; r < size; r++) {
    const rs = rowStrs[r];
    if (rs.length !== size) throw new Error('Invalid pen row length');
    for (let c = 0; c < size; c++) {
      const pid = parseInt(rs[c], 36);
      if (!Number.isInteger(pid) || pid < 0) throw new Error('Invalid pen id');
      const idx = r * size + c;
      penOf[idx] = pid;
      let grp = cellGroups.get(pid);
      if (!grp) { grp = []; cellGroups.set(pid, grp); }
      grp.push(idx);
    }
  }
  const clueStrs = segs[2].split(',');
  const pens: Pen[] = new Array(clueStrs.length);
  for (let pid = 0; pid < clueStrs.length; pid++) {
    const m = /^(\d+)([+\-*/=])$/.exec(clueStrs[pid]);
    const cells = cellGroups.get(pid);
    if (!m || !cells || cells.length === 0) throw new Error(`Invalid clue ${pid}`);
    const op = m[2] as PenOp;
    const target = Number(m[1]);
    pens[pid] = buildPen(pid, size, cells, op, target);
  }
  const solStr = segs[3];
  if (solStr.length !== size * size) throw new Error('Invalid solution length');
  const solution: number[] = new Array(size * size);
  for (let i = 0; i < solStr.length; i++) {
    const d = Number(solStr[i]);
    if (!Number.isInteger(d) || d < 1 || d > size) throw new Error('Invalid solution digit');
    solution[i] = d;
  }
  return { level, seed, puzzleIndex, size, diff: LEVELS[level].diff, penOf, pens, solution, fallback };
}

export function isPenSatisfied(puzzle: Puzzle, values: ArrayLike<number>, penId: number): boolean {
  const pen = puzzle.pens[penId];
  if (!pen) return false;
  const k = pen.cells.length;
  if (k === 0) return false;
  if (pen.op === '=') return k === 1 && values[pen.cells[0]] === pen.target;
  if (pen.op === '+') {
    let sum = 0;
    for (let i = 0; i < k; i++) {
      const v = values[pen.cells[i]];
      if (v <= 0) return false;
      sum += v;
    }
    return sum === pen.target;
  }
  if (pen.op === '*') {
    let prod = 1;
    for (let i = 0; i < k; i++) {
      const v = values[pen.cells[i]];
      if (v <= 0) return false;
      prod *= v;
    }
    return prod === pen.target;
  }
  if (k !== 2) return false;
  const a = values[pen.cells[0]];
  const b = values[pen.cells[1]];
  if (a <= 0 || b <= 0) return false;
  const hi = a >= b ? a : b;
  const lo = a >= b ? b : a;
  return pen.op === '-' ? hi - lo === pen.target : pen.target >= 0 && hi === pen.target * lo;
}

export function isSolved(puzzle: Puzzle, values: ArrayLike<number>): boolean {
  const n = puzzle.size;
  for (let r = 0; r < n; r++) {
    let seen = 0;
    for (let c = 0; c < n; c++) {
      const v = values[r * n + c];
      if (v < 1 || v > n) return false;
      const b = bit(v);
      if (seen & b) return false;
      seen |= b;
    }
  }
  for (let c = 0; c < n; c++) {
    let seen = 0;
    for (let r = 0; r < n; r++) {
      const v = values[r * n + c];
      const b = bit(v);
      if (seen & b) return false;
      seen |= b;
    }
  }
  for (let p = 0; p < puzzle.pens.length; p++) {
    if (!isPenSatisfied(puzzle, values, p)) return false;
  }
  return true;
}

export function findFault(puzzle: Puzzle, values: ArrayLike<number>, notes?: ArrayLike<number>): Fault | null {
  const n = puzzle.size;
  // Row duplicates
  for (let r = 0; r < n; r++) {
    for (let c1 = 0; c1 < n; c1++) {
      const i1 = r * n + c1;
      const v = values[i1];
      if (v <= 0) continue;
      for (let c2 = c1 + 1; c2 < n; c2++) {
        const i2 = r * n + c2;
        if (values[i2] === v) return { kind: 'row', cells: [i1, i2] };
      }
    }
  }
  // Column duplicates
  for (let c = 0; c < n; c++) {
    for (let r1 = 0; r1 < n; r1++) {
      const i1 = r1 * n + c;
      const v = values[i1];
      if (v <= 0) continue;
      for (let r2 = r1 + 1; r2 < n; r2++) {
        const i2 = r2 * n + c;
        if (values[i2] === v) return { kind: 'column', cells: [i1, i2] };
      }
    }
  }
  // Pen full wrong or partial impossible
  for (let pid = 0; pid < puzzle.pens.length; pid++) {
    const pen = puzzle.pens[pid];
    let filled = 0;
    const vals: number[] = new Array(pen.cells.length);
    for (let j = 0; j < pen.cells.length; j++) {
      const v = values[pen.cells[j]];
      vals[j] = v;
      if (v > 0) filled++;
    }
    if (filled === pen.cells.length) {
      if (!checkPen(pen, vals)) return { kind: 'penFull', cells: pen.cells, penId: pid };
    } else if (filled > 0) {
      let ok = false;
      for (let ti = 0; ti < pen.tuples.length; ti++) {
        const tup = pen.tuples[ti];
        let match = true;
        for (let j = 0; j < vals.length; j++) {
          if (vals[j] > 0 && vals[j] !== tup[j]) { match = false; break; }
        }
        if (match) { ok = true; break; }
      }
      if (!ok) return { kind: 'penImpossible', cells: pen.cells, penId: pid };
    }
  }
  // Empty domain from placed peers or player notes
  const all = fullMask(n);
  for (let i = 0; i < n * n; i++) {
    if (values[i] > 0) continue;
    const r = (i / n) | 0;
    const c = i % n;
    let used = 0;
    for (let k = 0; k < n; k++) {
      const rv = values[r * n + k];
      if (rv > 0) used |= bit(rv);
      const cv = values[k * n + c];
      if (cv > 0) used |= bit(cv);
    }
    const avail = all & ~used;
    const nm = notes ? notes[i] : 0;
    if (avail === 0 || (nm > 0 && (avail & nm) === 0)) {
      return { kind: 'emptyDomain', cells: [i] };
    }
  }
  return null;
}

function buildMasks(puzzle: Puzzle, values: ArrayLike<number>): Uint16Array {
  const n = puzzle.size;
  const all = fullMask(n);
  const masks = new Uint16Array(n * n);
  for (let i = 0; i < n * n; i++) masks[i] = values[i] > 0 ? bit(values[i]) : all;
  eliminatePeers(n, masks);
  return masks;
}

function eliminatePeers(size: number, masks: Uint16Array): boolean {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < size * size; i++) {
      const m = masks[i];
      if (m === 0) return false;
      if (!isOne(m)) continue;
      const r = (i / size) | 0;
      const c = i % size;
      for (let k = 0; k < size; k++) {
        const ri = r * size + k;
        if (ri !== i && (masks[ri] & m) !== 0) {
          masks[ri] &= ~m;
          if (masks[ri] === 0) return false;
          changed = true;
        }
        const ci = k * size + c;
        if (ci !== i && (masks[ci] & m) !== 0) {
          masks[ci] &= ~m;
          if (masks[ci] === 0) return false;
          changed = true;
        }
      }
    }
  }
  return true;
}

function eliminatePeersConflict(
  size: number,
  masks: Uint16Array,
): { lineKind: 'row' | 'column'; lineIndex: number; emptyCell: number } | null {
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < size * size; i++) {
      const m = masks[i];
      if (m === 0) return { lineKind: 'row', lineIndex: (i / size) | 0, emptyCell: i };
      if (!isOne(m)) continue;
      const r = (i / size) | 0;
      const c = i % size;
      for (let k = 0; k < size; k++) {
        const ri = r * size + k;
        if (ri !== i && (masks[ri] & m) !== 0) {
          masks[ri] &= ~m;
          if (masks[ri] === 0) return { lineKind: 'row', lineIndex: r, emptyCell: ri };
          changed = true;
        }
        const ci = k * size + c;
        if (ci !== i && (masks[ci] & m) !== 0) {
          masks[ci] &= ~m;
          if (masks[ci] === 0) return { lineKind: 'column', lineIndex: c, emptyCell: ci };
          changed = true;
        }
      }
    }
  }
  return null;
}

function tupleMatchesMasks(tup: readonly number[], cells: readonly number[], masks: Uint16Array): boolean {
  for (let j = 0; j < cells.length; j++) {
    if ((masks[cells[j]] & bit(tup[j])) === 0) return false;
  }
  return true;
}

function findRuleStepNoConflict(puzzle: Puzzle, masks: Uint16Array, maxTier: Difficulty): RuleStep | null {
  const n = puzzle.size;
  // Tier 0: single '=' pen
  for (let pid = 0; pid < puzzle.pens.length; pid++) {
    const pen = puzzle.pens[pid];
    if (pen.op === '=' && pen.cells.length === 1) {
      const c = pen.cells[0];
      const m = bit(pen.target);
      if (masks[c] !== m) {
        return {
          tier: 0, reason: 'single', cell: c, digit: pen.target, isElim: false,
          whyCells: [c], penId: pid, updates: [[c, m]],
        };
      }
    }
  }
  // Tier 0: pen-last (1 undecided cell in a pen with exactly 1 valid digit)
  for (let pid = 0; pid < puzzle.pens.length; pid++) {
    const pen = puzzle.pens[pid];
    if (pen.cells.length < 2) continue;
    let openIdx = -1;
    let openCount = 0;
    for (let j = 0; j < pen.cells.length; j++) {
      if (!isOne(masks[pen.cells[j]])) { openCount++; openIdx = j; }
    }
    if (openCount === 1) {
      let allowed = 0;
      for (let ti = 0; ti < pen.tuples.length; ti++) {
        const tup = pen.tuples[ti];
        if (tupleMatchesMasks(tup, pen.cells, masks)) allowed |= bit(tup[openIdx]);
      }
      const c = pen.cells[openIdx];
      if (isOne(allowed) && masks[c] !== allowed) {
        return {
          tier: 0, reason: 'pen-last', cell: c, digit: singleDigit(allowed), isElim: false,
          whyCells: pen.cells, penId: pid, updates: [[c, allowed]],
        };
      }
    }
  }
  // Tier 0: hidden single in row or column
  for (let kind = 0; kind < 2; kind++) {
    for (let idx = 0; idx < n; idx++) {
      for (let d = 1; d <= n; d++) {
        const b = bit(d);
        let count = 0;
        let onlyCell = -1;
        for (let k = 0; k < n; k++) {
          const cell = kind === 0 ? idx * n + k : k * n + idx;
          if ((masks[cell] & b) !== 0) { count++; onlyCell = cell; }
        }
        if (count === 1 && !isOne(masks[onlyCell])) {
          return {
            tier: 0, reason: 'hidden-single', cell: onlyCell, digit: d, isElim: false,
            whyCells: [onlyCell],
            lineKind: kind === 0 ? 'row' : 'column', lineIndex: idx,
            updates: [[onlyCell, b]],
          };
        }
      }
    }
  }
  // Tier 0: pen domain pruning
  for (let pid = 0; pid < puzzle.pens.length; pid++) {
    const pen = puzzle.pens[pid];
    const k = pen.cells.length;
    const union = new Uint16Array(k);
    for (let ti = 0; ti < pen.tuples.length; ti++) {
      const tup = pen.tuples[ti];
      if (!tupleMatchesMasks(tup, pen.cells, masks)) continue;
      for (let j = 0; j < k; j++) union[j] |= bit(tup[j]);
    }
    const updates: [number, number][] = [];
    for (let j = 0; j < k; j++) {
      const c = pen.cells[j];
      const next = masks[c] & union[j];
      if (next !== 0 && next !== masks[c]) updates.push([c, next]);
    }
    if (updates.length > 0) {
      // Prefer a direct single-digit placement if this pen fixes one!
      const single = updates.find(([, m]) => isOne(m));
      const [tc, tm] = single ?? updates[0];
      const isDirect = isOne(tm);
      const digit = isDirect ? singleDigit(tm) : firstDigit(masks[tc] & ~tm);
      return {
        tier: 0, reason: 'pen-domain', cell: tc, digit, isElim: !isDirect,
        whyCells: pen.cells, penId: pid, updates,
      };
    }
  }
  if (maxTier < 1) return null;

  // Tier 1: locked-in-line (digit required in every valid tuple of a pen lies in one row/col)
  for (let pid = 0; pid < puzzle.pens.length; pid++) {
    const pen = puzzle.pens[pid];
    if (pen.cells.length < 2) continue;
    let mustAll = fullMask(n);
    let anyTuple = false;
    for (let ti = 0; ti < pen.tuples.length; ti++) {
      const tup = pen.tuples[ti];
      if (!tupleMatchesMasks(tup, pen.cells, masks)) continue;
      anyTuple = true;
      let present = 0;
      for (let j = 0; j < tup.length; j++) present |= bit(tup[j]);
      mustAll &= present;
      if (mustAll === 0) break;
    }
    if (!anyTuple || mustAll === 0) continue;
    for (let d = 1; d <= n; d++) {
      const b = bit(d);
      if ((mustAll & b) === 0) continue;
      let r0 = -1;
      let c0 = -1;
      let sameRow = true;
      let sameCol = true;
      const holders: number[] = [];
      for (let j = 0; j < pen.cells.length; j++) {
        const cell = pen.cells[j];
        if ((masks[cell] & b) === 0) continue;
        holders.push(cell);
        const r = (cell / n) | 0;
        const c = cell % n;
        if (r0 < 0) { r0 = r; c0 = c; }
        else { if (r !== r0) sameRow = false; if (c !== c0) sameCol = false; }
      }
      if (holders.length === 0) continue;
      if (sameRow) {
        const updates: [number, number][] = [];
        for (let k = 0; k < n; k++) {
          const cell = r0 * n + k;
          if (puzzle.penOf[cell] !== pid && (masks[cell] & b) !== 0) {
            updates.push([cell, masks[cell] & ~b]);
          }
        }
        if (updates.length > 0) {
          const single = updates.find(([, m]) => isOne(m));
          const [tc, tm] = single ?? updates[0];
          return {
            tier: 1, reason: 'locked-line', cell: tc,
            digit: isOne(tm) ? singleDigit(tm) : d, isElim: !isOne(tm),
            whyCells: holders, penId: pid, lineKind: 'row', lineIndex: r0, updates,
          };
        }
      }
      if (sameCol) {
        const updates: [number, number][] = [];
        for (let k = 0; k < n; k++) {
          const cell = k * n + c0;
          if (puzzle.penOf[cell] !== pid && (masks[cell] & b) !== 0) {
            updates.push([cell, masks[cell] & ~b]);
          }
        }
        if (updates.length > 0) {
          const single = updates.find(([, m]) => isOne(m));
          const [tc, tm] = single ?? updates[0];
          return {
            tier: 1, reason: 'locked-line', cell: tc,
            digit: isOne(tm) ? singleDigit(tm) : d, isElim: !isOne(tm),
            whyCells: holders, penId: pid, lineKind: 'column', lineIndex: c0, updates,
          };
        }
      }
    }
  }

  // Tier 1: naked pair in row or column
  for (let kind = 0; kind < 2; kind++) {
    for (let idx = 0; idx < n; idx++) {
      const pairs: number[] = [];
      for (let k = 0; k < n; k++) {
        const cell = kind === 0 ? idx * n + k : k * n + idx;
        if (popCount(masks[cell]) === 2) pairs.push(cell);
      }
      for (let i = 0; i < pairs.length; i++) {
        for (let j = i + 1; j < pairs.length; j++) {
          const a = pairs[i];
          const b = pairs[j];
          const m = masks[a];
          if (masks[b] !== m) continue;
          const updates: [number, number][] = [];
          for (let k = 0; k < n; k++) {
            const cell = kind === 0 ? idx * n + k : k * n + idx;
            if (cell !== a && cell !== b && (masks[cell] & m) !== 0) {
              updates.push([cell, masks[cell] & ~m]);
            }
          }
          if (updates.length > 0) {
            const single = updates.find(([, next]) => isOne(next));
            const [tc, tm] = single ?? updates[0];
            return {
              tier: 1, reason: 'naked-pair', cell: tc,
              digit: isOne(tm) ? singleDigit(tm) : firstDigit(masks[tc] & m),
              isElim: !isOne(tm), whyCells: [a, b],
              lineKind: kind === 0 ? 'row' : 'column', lineIndex: idx, updates,
            };
          }
        }
      }
    }
  }

  // Tier 1: prime-factor lock on '*' pens (multiples of 3 on 6x6 when a line-locked pen requires both 3 and 6)
  if (n === 6) {
    const mult3 = bit(3) | bit(6);
    for (let pid = 0; pid < puzzle.pens.length; pid++) {
      const pen = puzzle.pens[pid];
      if (pen.op !== '*' || pen.target % 9 !== 0 || pen.cells.length < 2) continue;
      let r0 = -1;
      let c0 = -1;
      let sameRow = true;
      let sameCol = true;
      for (let j = 0; j < pen.cells.length; j++) {
        const cell = pen.cells[j];
        const r = (cell / n) | 0;
        const c = cell % n;
        if (r0 < 0) { r0 = r; c0 = c; }
        else { if (r !== r0) sameRow = false; if (c !== c0) sameCol = false; }
      }
      if (!sameRow && !sameCol) continue;
      let alwaysTwo = true;
      for (let ti = 0; ti < pen.tuples.length; ti++) {
        const tup = pen.tuples[ti];
        if (!tupleMatchesMasks(tup, pen.cells, masks)) continue;
        let cnt = 0;
        for (let j = 0; j < tup.length; j++) if (tup[j] === 3 || tup[j] === 6) cnt++;
        if (cnt < 2) { alwaysTwo = false; break; }
      }
      if (!alwaysTwo) continue;
      const updates: [number, number][] = [];
      for (let k = 0; k < n; k++) {
        const cell = sameRow ? r0 * n + k : k * n + c0;
        if (puzzle.penOf[cell] !== pid && (masks[cell] & mult3) !== 0) {
          updates.push([cell, masks[cell] & ~mult3]);
        }
      }
      if (updates.length > 0) {
        const single = updates.find(([, m]) => isOne(m));
        const [tc, tm] = single ?? updates[0];
        return {
          tier: 1, reason: 'prime-factor', cell: tc,
          digit: isOne(tm) ? singleDigit(tm) : firstDigit(masks[tc] & mult3),
          isElim: !isOne(tm), whyCells: pen.cells, penId: pid,
          lineKind: sameRow ? 'row' : 'column', lineIndex: sameRow ? r0 : c0, updates,
        };
      }
    }
  }

  if (maxTier < 2) return null;

  // Tier 2: line-sum overflow (single row or column, sum = N(N+1)/2)
  const lineTarget = (n * (n + 1)) / 2;
  for (let kind = 0; kind < 2; kind++) {
    for (let idx = 0; idx < n; idx++) {
      let allSum = true;
      const seenPens = new Set<number>();
      let innerSum = 0;
      let crossCount = 0;
      let crossPenId = -1;
      let outsideCell = -1;
      let insideCell = -1;
      const lineCells: number[] = [];
      for (let k = 0; k < n; k++) {
        const cell = kind === 0 ? idx * n + k : k * n + idx;
        lineCells.push(cell);
        seenPens.add(puzzle.penOf[cell]);
      }
      for (const pid of seenPens) {
        const pen = puzzle.pens[pid];
        let inCount = 0;
        let outLast = -1;
        let inLast = -1;
        for (let j = 0; j < pen.cells.length; j++) {
          const cell = pen.cells[j];
          const inLine = kind === 0 ? ((cell / n) | 0) === idx : cell % n === idx;
          if (inLine) { inCount++; inLast = cell; }
          else outLast = cell;
        }
        if (inCount === pen.cells.length) {
          if (pen.op === '+' || pen.op === '=') innerSum += pen.target;
          else { allSum = false; break; }
        } else {
          crossCount++;
          crossPenId = pid;
          if (pen.cells.length - inCount === 1) outsideCell = outLast;
          if (inCount === 1) insideCell = inLast;
        }
      }
      if (!allSum || crossCount !== 1 || crossPenId < 0) continue;
      const crossPen = puzzle.pens[crossPenId];
      if (crossPen.op !== '+') continue;
      const inSum = lineTarget - innerSum;
      if (outsideCell >= 0) {
        const val = crossPen.target - inSum;
        if (val >= 1 && val <= n && !isOne(masks[outsideCell]) && (masks[outsideCell] & bit(val)) !== 0) {
          return {
            tier: 2, reason: 'line-sum', cell: outsideCell, digit: val, isElim: false,
            whyCells: lineCells, penId: crossPenId,
            lineKind: kind === 0 ? 'row' : 'column', lineIndex: idx,
            updates: [[outsideCell, bit(val)]],
          };
        }
      }
      if (insideCell >= 0) {
        const val = inSum;
        if (val >= 1 && val <= n && !isOne(masks[insideCell]) && (masks[insideCell] & bit(val)) !== 0) {
          return {
            tier: 2, reason: 'line-sum', cell: insideCell, digit: val, isElim: false,
            whyCells: lineCells, penId: crossPenId,
            lineKind: kind === 0 ? 'row' : 'column', lineIndex: idx,
            updates: [[insideCell, bit(val)]],
          };
        }
      }
    }
  }

  return null;
}

// Tier 2: tuple conflict (single-cell contradiction with peer pens after 1-pass propagation)
function findTupleConflictRange(
  puzzle: Puzzle,
  masks: Uint16Array,
  fromCell: number,
  toCell: number,
  scratch: Uint16Array,
): RuleStep | null {
  const n = puzzle.size;
  for (let c = fromCell; c < toCell; c++) {
    const m = masks[c];
    if (isOne(m)) continue;
    for (let d = 1; d <= n; d++) {
      const b = bit(d);
      if ((m & b) === 0) continue;
      scratch.set(masks);
      scratch[c] = b;
      const lineConflict = eliminatePeersConflict(n, scratch);
      let conflictPenId = -1;
      if (!lineConflict) {
        for (let pid = 0; pid < puzzle.pens.length; pid++) {
          const pen = puzzle.pens[pid];
          const k = pen.cells.length;
          let any = false;
          for (let ti = 0; ti < pen.tuples.length; ti++) {
            const tup = pen.tuples[ti];
            if (!tupleMatchesMasks(tup, pen.cells, scratch)) continue;
            any = true;
            break;
          }
          if (!any) { conflictPenId = pid; break; }
          // Check each cell of the pen still has at least one matching digit
          for (let j = 0; j < k; j++) {
            let cellUnion = 0;
            for (let ti = 0; ti < pen.tuples.length; ti++) {
              const tup = pen.tuples[ti];
              if (tupleMatchesMasks(tup, pen.cells, scratch)) cellUnion |= bit(tup[j]);
            }
            if ((scratch[pen.cells[j]] & cellUnion) === 0) { conflictPenId = pid; break; }
          }
          if (conflictPenId >= 0) break;
        }
      }
      if (lineConflict) {
        const next = m & ~b;
        const direct = isOne(next);
        const lineCells = new Array<number>(n);
        for (let k = 0; k < n; k++) {
          lineCells[k] = lineConflict.lineKind === 'row'
            ? lineConflict.lineIndex * n + k
            : k * n + lineConflict.lineIndex;
        }
        return {
          tier: 2, reason: 'line-conflict', cell: c,
          digit: direct ? singleDigit(next) : d, isElim: !direct,
          whyCells: lineCells, lineKind: lineConflict.lineKind, lineIndex: lineConflict.lineIndex,
          updates: [[c, next]],
        };
      }
      if (conflictPenId >= 0) {
        const next = m & ~b;
        const direct = isOne(next);
        return {
          tier: 2, reason: 'tuple-conflict', cell: c,
          digit: direct ? singleDigit(next) : d, isElim: !direct,
          whyCells: puzzle.pens[conflictPenId].cells, penId: conflictPenId,
          updates: [[c, next]],
        };
      }
    }
  }
  return null;
}

export function findTupleConflict(puzzle: Puzzle, masks: Uint16Array): RuleStep | null {
  const total = puzzle.size * puzzle.size;
  return findTupleConflictRange(puzzle, masks, 0, total, new Uint16Array(total));
}

function findRuleStep(puzzle: Puzzle, masks: Uint16Array, maxTier: Difficulty): RuleStep | null {
  const step = findRuleStepNoConflict(puzzle, masks, maxTier);
  if (step || maxTier < 2) return step;
  const total = puzzle.size * puzzle.size;
  return findTupleConflictRange(puzzle, masks, 0, total, new Uint16Array(total));
}

export function measureDifficulty(puzzle: Puzzle): Difficulty | -1 {
  const n = puzzle.size;
  const all = fullMask(n);
  const masks = new Uint16Array(n * n).fill(all);
  let hardest: Difficulty = 0;
  for (let guard = 0; guard < 220; guard++) {
    if (!eliminatePeers(n, masks)) return -1;
    let done = true;
    for (let i = 0; i < n * n; i++) if (!isOne(masks[i])) { done = false; break; }
    if (done) {
      const vals = new Array<number>(n * n);
      for (let i = 0; i < n * n; i++) vals[i] = singleDigit(masks[i]);
      return isSolved(puzzle, vals) ? hardest : -1;
    }
    const step = findRuleStep(puzzle, masks, 2);
    if (!step) return -1;
    if (step.tier > hardest) hardest = step.tier;
    for (let i = 0; i < step.updates.length; i++) {
      const [cell, next] = step.updates[i];
      if (next === 0) return -1;
      masks[cell] = next;
    }
  }
  return -1;
}

export interface CountResult {
  readonly count: number;
  readonly solution: number[] | null;
  readonly aborted: boolean;
}

export function countSolutions(puzzle: Puzzle, limit = 2, maxNodes = 1800): CountResult {
  const n = puzzle.size;
  let count = 0;
  let nodes = 0;
  let aborted = false;
  let solution: number[] | null = null;
  const search = (cur: Uint16Array): void => {
    if (count >= limit || aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!eliminatePeers(n, cur)) return;
    // Domain prune every pen once per node
    let pruned = true;
    while (pruned) {
      pruned = false;
      for (let pid = 0; pid < puzzle.pens.length; pid++) {
        const pen = puzzle.pens[pid];
        const k = pen.cells.length;
        const union = new Uint16Array(k);
        let any = false;
        for (let ti = 0; ti < pen.tuples.length; ti++) {
          const tup = pen.tuples[ti];
          if (!tupleMatchesMasks(tup, pen.cells, cur)) continue;
          any = true;
          for (let j = 0; j < k; j++) union[j] |= bit(tup[j]);
        }
        if (!any) return;
        for (let j = 0; j < k; j++) {
          const cell = pen.cells[j];
          const next = cur[cell] & union[j];
          if (next === 0) return;
          if (next !== cur[cell]) {
            cur[cell] = next;
            pruned = true;
          }
        }
      }
      if (pruned && !eliminatePeers(n, cur)) return;
    }
    let pick = -1;
    let best = n + 1;
    for (let i = 0; i < n * n; i++) {
      const cnt = popCount(cur[i]);
      if (cnt === 0) return;
      if (cnt > 1 && cnt < best) { best = cnt; pick = i; }
    }
    if (pick < 0) {
      const sol = new Array<number>(n * n);
      for (let i = 0; i < n * n; i++) sol[i] = singleDigit(cur[i]);
      if (isSolved(puzzle, sol)) {
        count++;
        if (!solution) solution = sol;
      }
      return;
    }
    const m = cur[pick];
    for (let d = 1; d <= n; d++) {
      const b = bit(d);
      if ((m & b) === 0) continue;
      const next = cur.slice();
      next[pick] = b;
      search(next);
      if (count >= limit || aborted) return;
    }
  };
  search(new Uint16Array(n * n).fill(fullMask(n)));
  return { count, solution, aborted };
}

export function solvePuzzle(puzzle: Puzzle): number[] | null {
  const res = countSolutions(puzzle, 2, 4000);
  return res.count === 1 ? res.solution : null;
}

export function findHint(puzzle: Puzzle, values: ArrayLike<number>, notes?: ArrayLike<number>): Hint {
  const n = puzzle.size;
  // 1. Always show a wrong placed digit first!
  for (let i = 0; i < n * n; i++) {
    if (values[i] > 0 && values[i] !== puzzle.solution[i]) {
      return {
        cell: i, digit: values[i], isError: true, isElim: false,
        reason: 'error-digit', whyCells: [i], penId: puzzle.penOf[i],
      };
    }
  }
  // 2. If a player's own pencil notes accidentally exclude the true digit, show it next.
  if (notes) {
    for (let i = 0; i < n * n; i++) {
      if (values[i] === 0 && notes[i] > 0 && (notes[i] & bit(puzzle.solution[i])) === 0) {
        return {
          cell: i, digit: puzzle.solution[i], isError: true, isElim: false,
          reason: 'error-note', whyCells: [i], penId: puzzle.penOf[i],
        };
      }
    }
  }
  // 3. Find the first truthful logical deduction from current masks.
  const masks = buildMasks(puzzle, values);
  for (let guard = 0; guard < 20; guard++) {
    const step = findRuleStep(puzzle, masks, 2);
    if (!step) break;
    // Check if this cell is still empty (all steps on undecided cells are).
    if (values[step.cell] === 0) {
      return {
        cell: step.cell,
        digit: step.digit,
        isError: false,
        isElim: step.isElim,
        reason: step.reason,
        whyCells: step.whyCells,
        penId: step.penId,
        lineKind: step.lineKind,
        lineIndex: step.lineIndex,
      };
    }
    for (let i = 0; i < step.updates.length; i++) masks[step.updates[i][0]] = step.updates[i][1];
    eliminatePeers(n, masks);
  }
  // 4. Fallback safety: if a single empty cell remains, point to it truthfully.
  for (let i = 0; i < n * n; i++) {
    if (values[i] === 0) {
      return {
        cell: i, digit: puzzle.solution[i], isError: false, isElim: false,
        reason: 'naked-single', whyCells: [i], penId: puzzle.penOf[i],
      };
    }
  }
  return {
    cell: 0, digit: puzzle.solution[0], isError: false, isElim: false,
    reason: 'naked-single', whyCells: [0], penId: puzzle.penOf[0],
  };
}

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function randomLatinSquare(size: number, rng: () => number): number[] {
  const rows = Array.from({ length: size }, (_, i) => i);
  const cols = Array.from({ length: size }, (_, i) => i);
  const digits = Array.from({ length: size }, (_, i) => i + 1);
  shuffle(rows, rng);
  shuffle(cols, rng);
  shuffle(digits, rng);
  const grid = new Array<number>(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      grid[r * size + c] = digits[(rows[r] + cols[c]) % size];
    }
  }
  return grid;
}

function partitionGrid(size: number, maxSingle: number, maxPenSize: number, rng: () => number): number[][] | null {
  const total = size * size;
  const assigned = new Int16Array(total).fill(-1);
  const pens: number[][] = [];
  const order = Array.from({ length: total }, (_, i) => i);
  shuffle(order, rng);
  let singles = 0;
  for (let oi = 0; oi < total; oi++) {
    const start = order[oi];
    if (assigned[start] >= 0) continue;
    const pid = pens.length;
    const cells: number[] = [start];
    assigned[start] = pid;
    const roll = rng();
    const target = maxPenSize >= 4 && roll > 0.78 ? 4 : roll > 0.34 ? 3 : 2;
    while (cells.length < target) {
      const cands: number[] = [];
      for (let ci = 0; ci < cells.length; ci++) {
        const cur = cells[ci];
        const r = (cur / size) | 0;
        const c = cur % size;
        if (r > 0 && assigned[cur - size] < 0 && !cands.includes(cur - size)) cands.push(cur - size);
        if (r + 1 < size && assigned[cur + size] < 0 && !cands.includes(cur + size)) cands.push(cur + size);
        if (c > 0 && assigned[cur - 1] < 0 && !cands.includes(cur - 1)) cands.push(cur - 1);
        if (c + 1 < size && assigned[cur + 1] < 0 && !cands.includes(cur + 1)) cands.push(cur + 1);
      }
      if (cands.length === 0) break;
      const pick = cands[Math.floor(rng() * cands.length)];
      assigned[pick] = pid;
      cells.push(pick);
    }
    if (cells.length === 1) singles++;
    pens.push(cells);
  }
  // Try merging excess singletons into a neighbor pen of size < maxPenSize
  for (let pid = pens.length - 1; pid >= 0 && singles > maxSingle; pid--) {
    if (pens[pid].length !== 1) continue;
    const cell = pens[pid][0];
    const r = (cell / size) | 0;
    const c = cell % size;
    const nbs: number[] = [];
    if (r > 0) nbs.push(cell - size);
    if (r + 1 < size) nbs.push(cell + size);
    if (c > 0) nbs.push(cell - 1);
    if (c + 1 < size) nbs.push(cell + 1);
    for (let i = 0; i < nbs.length; i++) {
      const otherPid = assigned[nbs[i]];
      if (otherPid !== pid && pens[otherPid].length < maxPenSize) {
        pens[otherPid].push(cell);
        assigned[cell] = otherPid;
        pens[pid] = [];
        singles--;
        break;
      }
    }
  }
  if (singles > maxSingle) return null;
  return pens.filter((p) => p.length > 0);
}

function choosePenOp(cells: readonly number[], solution: readonly number[], ops: readonly PenOp[], rng: () => number): { op: PenOp; target: number } {
  const vals = cells.map((c) => solution[c]);
  if (vals.length === 1) return { op: '=', target: vals[0] };
  if (vals.length === 2) {
    const hi = Math.max(vals[0], vals[1]);
    const lo = Math.min(vals[0], vals[1]);
    const canDiv = ops.includes('/') && hi % lo === 0 && hi / lo >= 2;
    const canMul = ops.includes('*');
    const canSub = ops.includes('-');
    const roll = rng();
    if (canDiv && roll < 0.34) return { op: '/', target: hi / lo };
    if (canMul && roll < (canDiv ? 0.62 : 0.38)) return { op: '*', target: hi * lo };
    if (canSub && roll < 0.78) return { op: '-', target: hi - lo };
    return { op: '+', target: hi + lo };
  }
  let sum = 0;
  let prod = 1;
  for (let i = 0; i < vals.length; i++) { sum += vals[i]; prod *= vals[i]; }
  const maxProd = vals.length === 3 ? 120 : 360;
  if (ops.includes('*') && prod <= maxProd && rng() < 0.42) return { op: '*', target: prod };
  return { op: '+', target: sum };
}

const FALLBACK_STRINGS: Readonly<Record<LevelId, readonly string[]>> = {
  facile: [
    '4:0122/3144/3556/7756:1=,7+,5+,6+,3-,5+,6+,5+:1423234141323214',
    '4:0122/3144/3556/7756:2=,4+,3-,3-,5+,10+,4+,5+:2314413214233241',
    '4:0012/3342/5644/5677:4+,4=,5+,6+,5+,3-,5+,6+:3142241342311324',
  ],
  moyen: [
    '5:00122/34155/34667/899a7/8bbac:2*,12*,20*,6*,12*,4-,5*,5+,9+,6+,6*,3+,4=:1234523451345124512351234',
  ],
  difficile: [
    '6:001122/334556/784996/78aabb/cddeef/cgghhf:3+,12*,30*,5+,20*,11+,2/,7+,9+,5-,6/,6*,11+,5-,5+,20*,2/,1-:123456234561345612456123561234612345',
  ],
};

export function fallbackPuzzle(level: LevelId, index: number, seed = 1): Puzzle {
  const list = FALLBACK_STRINGS[level];
  const slot = ((index % list.length) + list.length) % list.length;
  return parsePuzzle(list[slot], level, seed, index, true);
}

export function tutorialPuzzle(): Puzzle {
  return parsePuzzle('4:0122/3144/3556/7756:1=,7+,5+,6+,3-,5+,6+,5+:1423234141323214', 'facile', 1, 0, true);
}

export function createPuzzleStepper(level: LevelId, seed: number, puzzleIndex = 0): PuzzleStepper {
  const cfg = LEVELS[level];
  const n = cfg.size;
  const totalCells = n * n;
  const allMask = fullMask(n);
  const maxSingle = level === 'facile' ? 1 : level === 'moyen' ? 1 : 0;
  const maxPenSize = level === 'facile' ? 3 : level === 'moyen' ? 3 : 4;
  const pensPerStep = n >= 6 ? 1 : 2;
  const tcCellsPerStep = 6;
  const countNodesPerStep = 25;

  const mixed = (Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul((puzzleIndex + 1) | 0, 0xc2b2ae35) ^ (n * 131)) | 0;
  const rng = mulberry32(mixed || 1);

  let attempt = 0;
  let result: Puzzle | null = null;
  let phase: 'setup' | 'pens' | 'measure' | 'count' = 'setup';
  let curSolution: number[] | null = null;
  let curGroups: number[][] | null = null;
  let curPenOf: number[] = [];
  let curPens: Pen[] = [];
  let curCandidate: Puzzle | null = null;
  let buildIdx = 0;

  const measureMasks = new Uint16Array(totalCells);
  const measureScratch = new Uint16Array(totalCells);
  let hardest: Difficulty = 0;
  let measureGuard = 0;
  let tcCell = -1;

  const countStack: Uint16Array[] = [];
  const countUnion = new Uint16Array(Math.max(4, maxPenSize));
  let countFound = 0;
  let countNodes = 0;
  let countAborted = false;

  const finishFallback = (): Puzzle => {
    const slot = (Math.abs(seed) + puzzleIndex) % FALLBACK_STRINGS[level].length;
    result = parsePuzzle(FALLBACK_STRINGS[level][slot], level, seed, puzzleIndex, true);
    return result;
  };

  const failAttempt = (): Puzzle | null => {
    curSolution = null;
    curGroups = null;
    curPenOf = [];
    curPens = [];
    curCandidate = null;
    countStack.length = 0;
    tcCell = -1;
    phase = 'setup';
    if (attempt >= cfg.maxAttempts) return finishFallback();
    return null;
  };

  const applyMeasureStep = (step: RuleStep): boolean => {
    if (step.tier > hardest) hardest = step.tier;
    for (let i = 0; i < step.updates.length; i++) {
      const [cell, next] = step.updates[i];
      if (next === 0) return false;
      measureMasks[cell] = next;
    }
    measureGuard++;
    return true;
  };

  return {
    get done() { return result !== null; },
    get result() { return result; },
    step() {
      if (result) return result;

      if (phase === 'setup') {
        if (attempt >= cfg.maxAttempts) return finishFallback();
        attempt++;
        const solution = randomLatinSquare(n, rng);
        const groups = partitionGrid(n, maxSingle, maxPenSize, rng);
        if (!groups) return failAttempt();
        curSolution = solution;
        curGroups = groups;
        curPenOf = new Array<number>(totalCells);
        curPens = [];
        buildIdx = 0;
        phase = 'pens';
        return null;
      }

      if (phase === 'pens') {
        const groups = curGroups!;
        const solution = curSolution!;
        const end = Math.min(groups.length, buildIdx + pensPerStep);
        while (buildIdx < end) {
          const cells = groups[buildIdx];
          for (let i = 0; i < cells.length; i++) curPenOf[cells[i]] = buildIdx;
          const { op, target } = choosePenOp(cells, solution, cfg.ops, rng);
          curPens.push(buildPen(buildIdx, n, cells, op, target));
          buildIdx++;
        }
        if (buildIdx >= groups.length) {
          curCandidate = {
            level, seed, puzzleIndex, size: n, diff: cfg.diff,
            penOf: curPenOf, pens: curPens, solution, fallback: false,
          };
          measureMasks.fill(allMask);
          hardest = 0;
          measureGuard = 0;
          tcCell = -1;
          phase = 'measure';
        }
        return null;
      }

      if (phase === 'measure') {
        const candidate = curCandidate!;
        if (tcCell < 0) {
          if (measureGuard >= 220) return failAttempt();
          if (!eliminatePeers(n, measureMasks)) return failAttempt();
          let solved = true;
          for (let i = 0; i < totalCells; i++) {
            if (!isOne(measureMasks[i])) { solved = false; break; }
          }
          if (solved) {
            const vals = new Array<number>(totalCells);
            for (let i = 0; i < totalCells; i++) vals[i] = singleDigit(measureMasks[i]);
            if (!isSolved(candidate, vals)) return failAttempt();
            // Match difficulty cleanly while keeping generation fast.
            if (level === 'facile' && hardest > 1) return failAttempt();
            if (level === 'moyen' && hardest !== 1) return failAttempt();
            if (level === 'difficile' && hardest < 1) return failAttempt();
            countStack.length = 0;
            countStack.push(new Uint16Array(totalCells).fill(allMask));
            countFound = 0;
            countNodes = 0;
            countAborted = false;
            phase = 'count';
            return null;
          }
          const step = findRuleStepNoConflict(candidate, measureMasks, 2);
          if (step) {
            if (!applyMeasureStep(step)) return failAttempt();
            return null;
          }
          tcCell = 0;
          return null;
        }
        const end = Math.min(totalCells, tcCell + tcCellsPerStep);
        const step = findTupleConflictRange(candidate, measureMasks, tcCell, end, measureScratch);
        if (step) {
          tcCell = -1;
          if (!applyMeasureStep(step)) return failAttempt();
          return null;
        }
        tcCell = end;
        if (tcCell >= totalCells) return failAttempt();
        return null;
      }

      // phase === 'count': exact iterative DFS matching countSolutions(candidate, 2, 1600)
      const candidate = curCandidate!;
      let processed = 0;
      while (countStack.length > 0 && countFound < 2 && !countAborted && processed < countNodesPerStep) {
        const cur = countStack.pop()!;
        if (++countNodes > 1600) { countAborted = true; break; }
        processed++;
        if (!eliminatePeers(n, cur)) continue;
        let pruned = true;
        let dead = false;
        while (pruned && !dead) {
          pruned = false;
          for (let pid = 0; pid < candidate.pens.length; pid++) {
            const pen = candidate.pens[pid];
            const k = pen.cells.length;
            countUnion.fill(0, 0, k);
            let any = false;
            for (let ti = 0; ti < pen.tuples.length; ti++) {
              const tup = pen.tuples[ti];
              if (!tupleMatchesMasks(tup, pen.cells, cur)) continue;
              any = true;
              for (let j = 0; j < k; j++) countUnion[j] |= bit(tup[j]);
            }
            if (!any) { dead = true; break; }
            for (let j = 0; j < k; j++) {
              const cell = pen.cells[j];
              const next = cur[cell] & countUnion[j];
              if (next === 0) { dead = true; break; }
              if (next !== cur[cell]) {
                cur[cell] = next;
                pruned = true;
              }
            }
            if (dead) break;
          }
          if (!dead && pruned && !eliminatePeers(n, cur)) dead = true;
        }
        if (dead) continue;
        let pick = -1;
        let best = n + 1;
        for (let i = 0; i < totalCells; i++) {
          const cnt = popCount(cur[i]);
          if (cnt === 0) { dead = true; break; }
          if (cnt > 1 && cnt < best) { best = cnt; pick = i; }
        }
        if (dead) continue;
        if (pick < 0) {
          const sol = new Array<number>(totalCells);
          for (let i = 0; i < totalCells; i++) sol[i] = singleDigit(cur[i]);
          if (isSolved(candidate, sol)) countFound++;
          continue;
        }
        const m = cur[pick];
        for (let d = n; d >= 1; d--) {
          const b = bit(d);
          if ((m & b) === 0) continue;
          const next = cur.slice();
          next[pick] = b;
          countStack.push(next);
        }
      }

      if (countAborted || countFound >= 2 || countStack.length === 0) {
        if (!countAborted && countFound === 1) {
          result = candidate;
          countStack.length = 0;
          return result;
        }
        return failAttempt();
      }
      return null;
    },
  };
}

export function generatePuzzle(level: LevelId, seed: number, puzzleIndex = 0): Puzzle {
  const stepper = createPuzzleStepper(level, seed, puzzleIndex);
  while (!stepper.done) stepper.step();
  return stepper.result!;
}

export function trimHistory(history: SavedEdit[][]): void {
  let total = 0;
  for (let i = 0; i < history.length; i++) total += history[i].length;
  while (history.length > MAX_UNDO || total > MAX_SAVE_EDITS) {
    const dropped = history.shift();
    if (!dropped) break;
    total -= dropped.length;
  }
}

export function encodeSave(s: SavedRound): string {
  const kept: SavedEdit[][] = [];
  let editsTotal = 0;
  for (let i = s.history.length - 1; i >= 0 && kept.length < MAX_UNDO; i--) {
    const g = s.history[i];
    if (!g.length || editsTotal + g.length > MAX_SAVE_EDITS) break;
    kept.push(g);
    editsTotal += g.length;
  }
  kept.reverse();
  const hist = kept.map((g) => g.map((e) => `${e.cell}:${e.prevVal}:${e.prevNote.toString(36)}`).join(',')).join(';');
  const notes = s.notes.map((m) => m.toString(36)).join(',');
  const shown = s.shownKeys.slice(-MAX_HINTS).join(',');
  return [
    '2',
    LEVELS[s.level].code,
    s.mode === 'jour' ? 'j' : 'l',
    (s.seed >>> 0).toString(36),
    String(s.puzzleIndex),
    Math.max(0, Math.round(s.elapsedMs)).toString(36),
    String(s.hintsUsed),
    String(s.starsSum),
    s.pencil ? '1' : '0',
    s.values.join(''),
    notes,
    hist,
    shown,
  ].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; puzzle: Puzzle } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 13 || parts[0] !== '2') return null;
  const level: LevelId | null = parts[1] === 'f' ? 'facile' : parts[1] === 'm' ? 'moyen' : parts[1] === 'd' ? 'difficile' : null;
  const mode: ModeId | null = parts[2] === 'l' ? 'libre' : parts[2] === 'j' ? 'jour' : null;
  if (!level || !mode) return null;
  if (!/^[0-9a-z]+$/.test(parts[3]) || !/^[0-2]$/.test(parts[4]) || !/^[0-9a-z]+$/.test(parts[5])) return null;
  if (!/^\d+$/.test(parts[6]) || !/^\d+$/.test(parts[7])) return null;
  if (parts[8] !== '0' && parts[8] !== '1') return null;
  const seed = parseInt(parts[3], 36);
  const puzzleIndex = Number(parts[4]);
  const elapsedMs = parseInt(parts[5], 36);
  const hintsUsed = Number(parts[6]);
  const starsSum = Number(parts[7]);
  const pencil = parts[8] === '1';
  const maxPuzzles = puzzlesPerRound(level);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff) return null;
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0) return null;
  if (puzzleIndex >= maxPuzzles || hintsUsed > MAX_HINTS || starsSum < puzzleIndex || starsSum > puzzleIndex * 3) return null;
  const puzzle = generatePuzzle(level, seed, puzzleIndex);
  const totalCells = puzzle.size * puzzle.size;
  const maxMask = fullMask(puzzle.size);
  const rawVals = parts[9];
  if (rawVals.length !== totalCells) return null;
  const values: number[] = new Array(totalCells);
  for (let i = 0; i < totalCells; i++) {
    const ch = rawVals[i];
    const v = ch.charCodeAt(0) - 48;
    if (v < 0 || v > puzzle.size) return null;
    values[i] = v;
  }
  const rawNotes = parts[10].split(',');
  if (rawNotes.length !== totalCells) return null;
  const notes: number[] = new Array(totalCells);
  for (let i = 0; i < totalCells; i++) {
    if (!/^[0-9a-z]+$/.test(rawNotes[i])) return null;
    const nm = parseInt(rawNotes[i], 36);
    if (!Number.isInteger(nm) || nm < 0 || nm > maxMask) return null;
    notes[i] = nm;
  }
  const history: SavedEdit[][] = [];
  if (parts[11] !== '') {
    const groups = parts[11].split(';');
    if (groups.length > MAX_UNDO) return null;
    let totalEdits = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      if (!grp) return null;
      const tokens = grp.split(',');
      const edits: SavedEdit[] = [];
      for (let ti = 0; ti < tokens.length; ti++) {
        const m = /^(\d{1,2}):([0-6]):([0-9a-z]+)$/.exec(tokens[ti]);
        if (!m) return null;
        const cell = Number(m[1]);
        const prevVal = Number(m[2]);
        const prevNote = parseInt(m[3], 36);
        if (cell >= totalCells || prevVal > puzzle.size || prevNote < 0 || prevNote > maxMask || ++totalEdits > MAX_SAVE_EDITS) return null;
        edits.push({ cell, prevVal, prevNote });
      }
      history.push(edits);
    }
  }
  const shownKeys: string[] = [];
  if (parts[12] !== '') {
    const tokens = parts[12].split(',');
    if (tokens.length > MAX_HINTS || tokens.length > hintsUsed) return null;
    const seenShown = new Set<string>();
    for (let i = 0; i < tokens.length; i++) {
      const m = /^([a-z-]+):(\d{1,2}):([1-6])$/.exec(tokens[i]);
      if (!m || !HINT_REASONS.has(m[1])) return null;
      const cell = Number(m[2]);
      const digit = Number(m[3]);
      if (cell >= totalCells || digit > puzzle.size || seenShown.has(tokens[i])) return null;
      seenShown.add(tokens[i]);
      shownKeys.push(tokens[i]);
    }
  }
  return {
    saved: { level, mode, seed, puzzleIndex, elapsedMs, hintsUsed, starsSum, pencil, values, notes, history, shownKeys },
    puzzle,
  };
}

export function decodeProgress(text: string | undefined): BestMap {
  const out: BestMap = {};
  if (!text) return out;
  const parts = text.split('|');
  if (parts.length !== 4 || parts[0] !== '1') return out;
  for (let i = 0; i < LEVEL_IDS.length; i++) {
    const seg = parts[i + 1];
    if (!seg) continue;
    const m = /^([1-9]),(\d+)$/.exec(seg);
    if (!m) continue;
    const stars = Number(m[1]);
    const ms = Number(m[2]);
    if (Number.isSafeInteger(ms) && ms > 0) out[LEVEL_IDS[i]] = { stars, ms };
  }
  return out;
}

export function recordBest(progress: string | undefined, level: LevelId, stars: number, elapsedMs: number): string {
  const best = decodeProgress(progress);
  const clampedStars = Math.max(1, Math.min(9, Math.round(stars)));
  const ms = Math.max(1000, Math.round(elapsedMs));
  const cur = best[level];
  if (!cur || clampedStars > cur.stars || (clampedStars === cur.stars && ms < cur.ms)) {
    best[level] = { stars: clampedStars, ms };
  }
  return [
    '1',
    ...LEVEL_IDS.map((k) => {
      const e = best[k];
      return e ? `${e.stars},${Math.round(e.ms)}` : '';
    }),
  ].join('|');
}
