import { createRandom } from '../../core/random';
import {
  apply,
  bit,
  countOf,
  isOne,
  type Masks,
  narrow,
  type Puzzle,
  type Rule,
  type Solved,
  type Step,
  valueOf,
} from '../../grids/logic';
import { FALLBACK_GRIDS, type LevelId, SHAPE_COUNT, type ShapeDef, SHAPES, shapesOfLevel, sizeForLevel } from './puzzles';
import { texts } from './texts';

export type { LevelId };
export { FALLBACK_GRIDS, SHAPE_COUNT, SHAPES, shapesOfLevel, sizeForLevel };

export const LEVELS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
export const ROUND_STAGES = 3;
export const MAX_HINTS = 3;
export const MAX_UNDO = 16;
export const ALL_DIGITS = 0x1ff; // bits 0..8 represent digits 1..9

export interface RunDef {
  readonly id: number;
  readonly dir: 'across' | 'down';
  readonly clueCell: number;
  readonly sum: number;
  readonly cells: readonly number[];
}

export interface CrossPuzzle extends Puzzle {
  readonly index: number;
  readonly level: LevelId;
  readonly nameIndex: number;
  readonly size: 4 | 5;
  readonly columns: number;
  readonly rows: number;
  /** Solution digit index 0..8 (= digit 1..9) for open white cells, -1 for solid/clue cells. */
  readonly solution: readonly number[];
  /** 1 for non-playable cells (solid walls & clue keystones), 0 for open white cells. */
  readonly given: readonly number[];
  /** Down clue sum at each cell index (0 = none). */
  readonly downClue: readonly number[];
  /** Across clue sum at each cell index (0 = none). */
  readonly acrossClue: readonly number[];
  readonly runs: readonly RunDef[];
  /** Index into runs for each cell's across/down run, or -1. */
  readonly acrossRunOf: readonly number[];
  readonly downRunOf: readonly number[];
  readonly whiteCells: readonly number[];
}

export function isLevelId(value: string | undefined): value is LevelId {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

// ---------------------------------------------------------------------------
// Shape geometry & deterministic seeded puzzle generator
// ---------------------------------------------------------------------------

interface RunGeometry {
  readonly id: number;
  readonly dir: 'across' | 'down';
  readonly clueCell: number;
  readonly cells: readonly number[];
}

interface ShapeGeometry {
  readonly level: LevelId;
  readonly nameIndex: number;
  readonly size: 4 | 5;
  readonly given: readonly number[];
  readonly runs: readonly RunGeometry[];
  readonly acrossRunOf: readonly number[];
  readonly downRunOf: readonly number[];
  readonly whiteCells: readonly number[];
}

function buildShapeGeometry(shape: ShapeDef): ShapeGeometry {
  const n = shape.size;
  const total = n * n;
  const given = new Array<number>(total).fill(1);
  const acrossRunOf = new Array<number>(total).fill(-1);
  const downRunOf = new Array<number>(total).fill(-1);
  const whiteCells: number[] = [];

  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (shape.rows[r][c] === '.') {
        const idx = r * n + c;
        given[idx] = 0;
        whiteCells.push(idx);
      }
    }
  }

  const runs: RunGeometry[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const idx = r * n + c;
      if (given[idx] !== 0) continue;
      if (c === 0 || given[r * n + (c - 1)] === 1) {
        const cells: number[] = [];
        for (let cc = c; cc < n && given[r * n + cc] === 0; cc++) {
          const ci = r * n + cc;
          cells.push(ci);
          acrossRunOf[ci] = runs.length;
        }
        runs.push({ id: runs.length, dir: 'across', clueCell: r * n + (c - 1), cells });
      }
      if (r === 0 || given[(r - 1) * n + c] === 1) {
        const cells: number[] = [];
        for (let rr = r; rr < n && given[rr * n + c] === 0; rr++) {
          const ci = rr * n + c;
          cells.push(ci);
          downRunOf[ci] = runs.length;
        }
        runs.push({ id: runs.length, dir: 'down', clueCell: (r - 1) * n + c, cells });
      }
    }
  }

  return {
    level: shape.level,
    nameIndex: shape.nameIndex,
    size: shape.size,
    given,
    runs,
    acrossRunOf,
    downRunOf,
    whiteCells,
  };
}

const SHAPE_GEOS: readonly ShapeGeometry[] = SHAPES.map(buildShapeGeometry);

function buildFromFill(geo: ShapeGeometry, sol: Int8Array): CrossPuzzle {
  const total = geo.size * geo.size;
  const solution = Array.from(sol);
  const downClue = new Array<number>(total).fill(0);
  const acrossClue = new Array<number>(total).fill(0);
  const runs: RunDef[] = geo.runs.map((r) => {
    let sum = 0;
    for (let i = 0; i < r.cells.length; i++) sum += sol[r.cells[i]] + 1;
    if (r.dir === 'across') acrossClue[r.clueCell] = sum;
    else downClue[r.clueCell] = sum;
    return { id: r.id, dir: r.dir, clueCell: r.clueCell, sum, cells: r.cells };
  });

  return {
    index: geo.nameIndex,
    level: geo.level,
    nameIndex: geo.nameIndex,
    size: geo.size,
    columns: geo.size,
    rows: geo.size,
    solution,
    given: geo.given,
    downClue,
    acrossClue,
    runs,
    acrossRunOf: geo.acrossRunOf,
    downRunOf: geo.downRunOf,
    whiteCells: geo.whiteCells,
  };
}

function shuffleInPlace(rng: () => number, arr: number[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function tryFillShape(
  geo: ShapeGeometry,
  rng: () => number,
  mode: number,
  sol: Int8Array,
  runUsed: Uint16Array,
  maxSteps: number,
  stats: { steps: number },
): boolean {
  const n = geo.size;
  const whites = geo.whiteCells;
  const whiteCount = whites.length;

  const uniform = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const low = [0, 1, 2];
  const mid = [3, 4, 5];
  const high = [6, 7, 8];
  shuffleInPlace(rng, uniform);
  shuffleInPlace(rng, low);
  shuffleInPlace(rng, mid);
  shuffleInPlace(rng, high);

  const lowHigh = [low[0], low[1], low[2], high[0], high[1], high[2], mid[0], mid[1], mid[2]];
  const highLow = [high[0], high[1], high[2], low[0], low[1], low[2], mid[0], mid[1], mid[2]];
  const extMix = rng() < 0.5
    ? [low[0], high[0], low[1], high[1], low[2], high[2], mid[0], mid[1], mid[2]]
    : [high[0], low[0], high[1], low[1], high[2], low[2], mid[0], mid[1], mid[2]];
  const flip = mode !== 0 && rng() < 0.5;
  const flipCell = mode === 6 || mode === 7 ? Math.floor(rng() * whiteCount) : -1;
  const runPol = mode === 4 ? new Int8Array(geo.runs.length) : null;
  if (runPol) {
    for (let r = 0; r < geo.runs.length; r++) {
      runPol[r] = rng() < 0.5 ? -1 : 1;
    }
  }

  const cellOrders: (readonly number[])[] = new Array(whiteCount);
  for (let i = 0; i < whiteCount; i++) {
    if (mode === 0) {
      cellOrders[i] = uniform;
      continue;
    }
    const idx = whites[i];
    const r = Math.floor(idx / n);
    const c = idx % n;
    if (runPol) {
      const ap = runPol[geo.acrossRunOf[idx]];
      const dp = runPol[geo.downRunOf[idx]];
      cellOrders[i] = ap < 0 && dp < 0 ? lowHigh : ap > 0 && dp > 0 ? highLow : extMix;
      continue;
    }
    if (mode === 8) {
      cellOrders[i] = extMix;
      continue;
    }
    let pickLow: boolean;
    if (mode === 1 || mode === 6) pickLow = (r & 1) === 0;
    else if (mode === 2 || mode === 7) pickLow = (c & 1) === 0;
    else if (mode === 3) pickLow = ((r + c) & 1) === 0;
    else {
      const aLen = geo.runs[geo.acrossRunOf[idx]].cells.length;
      const dLen = geo.runs[geo.downRunOf[idx]].cells.length;
      pickLow = aLen === 2 || dLen === 2;
    }
    if (flip) pickLow = !pickLow;
    if (i === flipCell) pickLow = !pickLow;
    cellOrders[i] = pickLow ? lowHigh : highLow;
  }

  sol.fill(-1);
  runUsed.fill(0);
  let steps = 0;

  function fill(pos: number): boolean {
    if (pos === whiteCount) return true;
    if (++steps > maxSteps) return false;
    stats.steps++;
    const idx = whites[pos];
    const aId = geo.acrossRunOf[idx];
    const dId = geo.downRunOf[idx];
    const used = runUsed[aId] | runUsed[dId];
    const order = cellOrders[pos];
    for (let k = 0; k < 9; k++) {
      const d = order[k];
      const b = 1 << d;
      if ((used & b) !== 0) continue;
      sol[idx] = d;
      runUsed[aId] |= b;
      runUsed[dId] |= b;
      if (fill(pos + 1)) return true;
      runUsed[aId] ^= b;
      runUsed[dId] ^= b;
    }
    sol[idx] = -1;
    return false;
  }

  return fill(0);
}

function buildFallbackPuzzle(geo: ShapeGeometry): CrossPuzzle {
  const rows = FALLBACK_GRIDS[geo.nameIndex];
  const n = geo.size;
  const sol = new Int8Array(n * n).fill(-1);
  for (let r = 0; r < n; r++) {
    const row = rows[r];
    for (let c = 0; c < n; c++) {
      const ch = row[c];
      if (ch >= '1' && ch <= '9') {
        sol[r * n + c] = ch.charCodeAt(0) - 49;
      }
    }
  }
  return buildFromFill(geo, sol);
}

export function fallbackPuzzleForShape(shape: ShapeDef): CrossPuzzle {
  return buildFallbackPuzzle(SHAPE_GEOS[shape.nameIndex]);
}

function resetStartMasks(geo: ShapeGeometry, out: Masks): void {
  const total = geo.size * geo.size;
  for (let i = 0; i < total; i++) {
    out[i] = geo.given[i] === 1 ? 0 : ALL_DIGITS;
  }
}

export const MAX_GEN_ATTEMPTS = 48;
export const MAX_UNIQUE_NODES = 20_000;
const MAX_RANDOM_TRIES = 8;
const MAX_FILL_STEPS = 400;
const MAX_TOTAL_FILL_STEPS = 12_000;

/**
 * Generates a unique, zero-guess solvable CrossPuzzle for the given block shape and seed
 * within a strict attempt and backtracking-step budget. Falls back to the shipped,
 * test-proven FALLBACK_GRIDS entry whenever the budget is exhausted.
 */
export function generatePuzzleForShape(
  shape: ShapeDef,
  seed: number,
  maxAttempts = MAX_GEN_ATTEMPTS,
): CrossPuzzle {
  const geo = SHAPE_GEOS[shape.nameIndex];
  const limit = Math.max(0, Math.min(MAX_GEN_ATTEMPTS, maxAttempts));
  if (limit === 0) return buildFallbackPuzzle(geo);

  const total = geo.size * geo.size;
  const rng = createRandom(seed >>> 0);
  const sol = new Int8Array(total);
  const runUsed = new Uint16Array(geo.runs.length);
  const startMasks = new Uint16Array(total);
  resetStartMasks(geo, startMasks);

  let fallback: CrossPuzzle | null = null;
  const stats = { steps: 0 };
  for (let t = 0; t < limit && stats.steps < MAX_TOTAL_FILL_STEPS; t++) {
    const mode = t < MAX_RANDOM_TRIES ? 0 : 1 + ((t - MAX_RANDOM_TRIES) % 8);
    const stepCap = Math.min(MAX_FILL_STEPS, MAX_TOTAL_FILL_STEPS - stats.steps);
    if (!tryFillShape(geo, rng, mode, sol, runUsed, stepCap, stats)) continue;
    const candidate = buildFromFill(geo, sol);
    if (countSolutions(candidate, 2, MAX_UNIQUE_NODES) !== 1) continue;
    const res = solveCross(candidate, RULES, startMasks, 2);
    if (res.broken || !res.done) continue;
    if (!fallback) fallback = candidate;
    const ideal =
      geo.level === 'facile'
        ? t >= 20 || res.level === 0
        : t >= 24 || res.level >= 1;
    if (ideal) return candidate;
  }
  return fallback ?? buildFallbackPuzzle(geo);
}

/** Picks 3 distinct shape indices for a round of `level` from `roundSeed`. */
export function pickRoundShapeIndices(level: LevelId, roundSeed: number): readonly number[] {
  const rng = createRandom((roundSeed ^ 0xa53c9e1b) >>> 0);
  const pool = shapesOfLevel(level).map((s) => s.nameIndex);
  shuffleInPlace(rng, pool);
  return pool.slice(0, ROUND_STAGES);
}

/** Deterministically generates stage `stagePos` (0..ROUND_STAGES-1) of a round. */
export function generateStage(level: LevelId, roundSeed: number, stagePos: number): CrossPuzzle {
  const pos = ((stagePos % ROUND_STAGES) + ROUND_STAGES) % ROUND_STAGES;
  const shapeIndices = pickRoundShapeIndices(level, roundSeed);
  const shape = SHAPES[shapeIndices[pos]];
  const stageSeed = (Math.imul((roundSeed >>> 0) ^ 0x9e3779b1, 0x85ebca6b) + Math.imul(pos + 1, 0xc2b2ae35)) >>> 0;
  return generatePuzzleForShape(shape, stageSeed);
}

// ---------------------------------------------------------------------------
// Precomputed partition table PARTITIONS[len][sum] for len 2..6, sum 3..45
// ---------------------------------------------------------------------------

const PARTITIONS: number[][][] = Array.from({ length: 7 }, () =>
  Array.from({ length: 46 }, () => []),
);
const PART_UNION: number[][] = Array.from({ length: 7 }, () =>
  new Array<number>(46).fill(0),
);

(function buildPartitions() {
  for (let mask = 1; mask <= ALL_DIGITS; mask++) {
    const len = countOf(mask);
    if (len < 2 || len > 6) continue;
    let sum = 0;
    for (let d = 0; d < 9; d++) {
      if ((mask & bit(d)) !== 0) sum += d + 1;
    }
    PARTITIONS[len][sum].push(mask);
    PART_UNION[len][sum] |= mask;
  }
})();

export function partitionsFor(len: number, sum: number): readonly number[] {
  if (len < 2 || len > 6 || sum < 3 || sum > 45) return [];
  return PARTITIONS[len][sum];
}

/** Returns formatted remaining valid digit combinations (e.g. "7+9") for a run given current values. */
export function remainingCombos(run: RunDef, values: ArrayLike<number>): string[] {
  const parts = partitionsFor(run.cells.length, run.sum);
  let placedMask = 0;
  let hasDup = false;
  for (let i = 0; i < run.cells.length; i++) {
    const v = values[run.cells[i]];
    if (v >= 0) {
      const b = bit(v);
      if ((placedMask & b) !== 0) hasDup = true;
      placedMask |= b;
    }
  }
  if (hasDup) return [];
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const m = parts[i];
    if ((m & placedMask) !== placedMask) continue;
    let label = '';
    for (let d = 0; d < 9; d++) {
      if ((m & bit(d)) !== 0) label = label ? `${label}+${d + 1}` : `${d + 1}`;
    }
    out.push(label);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Exact run domain solver & fault checks
// ---------------------------------------------------------------------------

const DOMAIN_MASKS = new Int32Array(9);
const DOMAIN_CHOSEN = new Int32Array(9);
const DOMAIN_MIN = new Int32Array(10);
const DOMAIN_MAX = new Int32Array(10);

/** Computes the exact allowed candidate mask for each cell of `run` given current cell masks. */
export function exactRunDomains(run: RunDef, masks: Masks): number[] {
  const len = run.cells.length;
  const out = new Array<number>(len).fill(0);
  const info = unionOfValidPartitions(run, masks);
  if (info.count === 0) return out;

  for (let i = 0; i < len; i++) {
    const cm = masks[run.cells[i]] & info.union;
    if (cm === 0) return out;
    DOMAIN_MASKS[i] = cm;
  }

  if (len === 2) {
    const m0 = DOMAIN_MASKS[0];
    const m1 = DOMAIN_MASKS[1];
    for (let d = 0; d < 9; d++) {
      const other = run.sum - (d + 1) - 1;
      if (other === d || other < 0 || other >= 9) continue;
      if ((m0 & (1 << d)) !== 0 && (m1 & (1 << other)) !== 0) {
        out[0] |= 1 << d;
        out[1] |= 1 << other;
      }
    }
    return out;
  }

  DOMAIN_MIN[len] = 0;
  DOMAIN_MAX[len] = 0;
  for (let i = len - 1; i >= 0; i--) {
    let lo = 9;
    let hi = 1;
    const cm = DOMAIN_MASKS[i];
    for (let d = 0; d < 9; d++) {
      if ((cm & (1 << d)) !== 0) {
        if (d + 1 < lo) lo = d + 1;
        if (d + 1 > hi) hi = d + 1;
      }
    }
    DOMAIN_MIN[i] = DOMAIN_MIN[i + 1] + lo;
    DOMAIN_MAX[i] = DOMAIN_MAX[i + 1] + hi;
  }

  function dfs(pos: number, used: number, rem: number): void {
    if (rem < DOMAIN_MIN[pos] || rem > DOMAIN_MAX[pos]) return;
    if (pos === len) {
      if (rem !== 0) return;
      for (let i = 0; i < len; i++) out[i] |= 1 << DOMAIN_CHOSEN[i];
      return;
    }
    const cm = DOMAIN_MASKS[pos] & ~used;
    for (let d = 0; d < 9; d++) {
      const b = 1 << d;
      if ((cm & b) === 0) continue;
      DOMAIN_CHOSEN[pos] = d;
      dfs(pos + 1, used | b, rem - (d + 1));
    }
  }

  dfs(0, 0, run.sum);
  return out;
}

export function masksFromState(puzzle: CrossPuzzle, values: ArrayLike<number>, without?: ArrayLike<number>): Masks {
  const total = puzzle.size * puzzle.size;
  const masks = new Uint16Array(total);
  for (let i = 0; i < total; i++) {
    if (puzzle.given[i] === 1) {
      masks[i] = 0;
    } else if (values[i] >= 0) {
      masks[i] = bit(values[i]);
    } else {
      masks[i] = ALL_DIGITS & ~(without ? without[i] : 0);
    }
  }
  return masks;
}

export interface RunFault {
  readonly kind: 'repeatInRun' | 'runWrongSum' | 'runImpossible';
  readonly runId: number;
  readonly cells: readonly number[];
  readonly clueCell: number;
  readonly got: number;
  readonly want: number;
}

function minDistinctSum(k: number, usedMask: number): number {
  let sum = 0;
  let picked = 0;
  for (let d = 0; d < 9 && picked < k; d++) {
    if ((usedMask & (1 << d)) === 0) {
      sum += d + 1;
      picked++;
    }
  }
  return picked === k ? sum : 999;
}

function maxDistinctSum(k: number, usedMask: number): number {
  let sum = 0;
  let picked = 0;
  for (let d = 8; d >= 0 && picked < k; d--) {
    if ((usedMask & (1 << d)) === 0) {
      sum += d + 1;
      picked++;
    }
  }
  return picked === k ? sum : -1;
}

/**
 * Reports the highest-priority run fault:
 * 1. repeatInRun (duplicate digit inside a run)
 * 2. runWrongSum (completed run whose sum differs from its clue)
 * 3. runImpossible (incomplete run whose sum can no longer be reached)
 */
export function detectFault(puzzle: CrossPuzzle, values: ArrayLike<number>): RunFault | null {
  let wrongSum: RunFault | null = null;
  let impossible: RunFault | null = null;

  for (let r = 0; r < puzzle.runs.length; r++) {
    const run = puzzle.runs[r];
    let used = 0;
    let partial = 0;
    let empty = 0;
    for (let i = 0; i < run.cells.length; i++) {
      const v = values[run.cells[i]];
      if (v < 0) {
        empty++;
        continue;
      }
      const b = bit(v);
      if ((used & b) !== 0) {
        return { kind: 'repeatInRun', runId: run.id, cells: run.cells, clueCell: run.clueCell, got: partial, want: run.sum };
      }
      used |= b;
      partial += v + 1;
    }
    if (empty === 0 && partial !== run.sum && !wrongSum) {
      wrongSum = { kind: 'runWrongSum', runId: run.id, cells: run.cells, clueCell: run.clueCell, got: partial, want: run.sum };
    } else if (empty > 0 && !impossible) {
      const lo = partial + minDistinctSum(empty, used);
      const hi = partial + maxDistinctSum(empty, used);
      if (run.sum < lo || run.sum > hi) {
        impossible = { kind: 'runImpossible', runId: run.id, cells: run.cells, clueCell: run.clueCell, got: partial, want: run.sum };
      }
    }
  }
  return wrongSum ?? impossible;
}

export function isRunSatisfied(run: RunDef, values: ArrayLike<number>): boolean {
  let used = 0;
  let sum = 0;
  for (let i = 0; i < run.cells.length; i++) {
    const v = values[run.cells[i]];
    if (v < 0) return false;
    const b = bit(v);
    if ((used & b) !== 0) return false;
    used |= b;
    sum += v + 1;
  }
  return sum === run.sum;
}

export function isDone(puzzle: CrossPuzzle, values: ArrayLike<number>): boolean {
  for (let i = 0; i < puzzle.whiteCells.length; i++) {
    const idx = puzzle.whiteCells[i];
    if (values[idx] !== puzzle.solution[idx]) return false;
  }
  return true;
}

export function emptyWhiteCount(puzzle: CrossPuzzle, values: ArrayLike<number>): number {
  let empty = 0;
  for (let i = 0; i < puzzle.whiteCells.length; i++) {
    if (values[puzzle.whiteCells[i]] < 0) empty++;
  }
  return empty;
}

// ---------------------------------------------------------------------------
// Deduction solver rules (zero-guess)
// ---------------------------------------------------------------------------

function unionOfValidPartitions(run: RunDef, masks: Masks): { count: number; union: number } {
  const parts = partitionsFor(run.cells.length, run.sum);
  let placed = 0;
  for (let i = 0; i < run.cells.length; i++) {
    const m = masks[run.cells[i]];
    if (isOne(m)) {
      if ((placed & m) !== 0) return { count: 0, union: 0 };
      placed |= m;
    }
  }
  let union = 0;
  let count = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if ((p & placed) !== placed) continue;
    let ok = true;
    for (let j = 0; j < run.cells.length; j++) {
      if ((masks[run.cells[j]] & p) === 0) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    union |= p;
    count++;
  }
  return { count, union };
}

function buildRuleCrossSingle(): Rule<CrossPuzzle> {
  return {
    name: 'crossSingle',
    level: 0,
    find(puzzle, masks) {
      for (let i = 0; i < puzzle.whiteCells.length; i++) {
        const idx = puzzle.whiteCells[i];
        if (isOne(masks[idx])) continue;
        const aRun = puzzle.runs[puzzle.acrossRunOf[idx]];
        const dRun = puzzle.runs[puzzle.downRunOf[idx]];
        const au = unionOfValidPartitions(aRun, masks);
        const du = unionOfValidPartitions(dRun, masks);
        const cand = masks[idx] & au.union & du.union;
        if (isOne(cand)) {
          return {
            cells: [{ at: idx, mask: cand }],
            parts: [aRun.id, dRun.id],
            why: [aRun.clueCell, dRun.clueCell],
            text: texts.hintShort.cross(valueOf(cand) + 1),
          };
        }
      }
      return null;
    },
  };
}

function buildRuleRunLast(): Rule<CrossPuzzle> {
  return {
    name: 'runLast',
    level: 0,
    find(puzzle, masks) {
      for (let r = 0; r < puzzle.runs.length; r++) {
        const run = puzzle.runs[r];
        let unknownIdx = -1;
        let unknownCount = 0;
        let used = 0;
        let sum = 0;
        for (let i = 0; i < run.cells.length; i++) {
          const ci = run.cells[i];
          if (isOne(masks[ci])) {
            used |= masks[ci];
            sum += valueOf(masks[ci]) + 1;
          } else {
            unknownCount++;
            unknownIdx = ci;
          }
        }
        if (unknownCount === 1) {
          const d = run.sum - sum - 1;
          if (d >= 0 && d < 9 && (used & bit(d)) === 0 && (masks[unknownIdx] & bit(d)) !== 0) {
            return {
              cells: [{ at: unknownIdx, mask: bit(d) }],
              parts: [run.id],
              why: [run.clueCell],
              text: texts.hintShort.last(run.sum, d + 1),
            };
          }
        }
      }
      return null;
    },
  };
}

function buildRuleUniquePartition(): Rule<CrossPuzzle> {
  return {
    name: 'uniquePartition',
    level: 0,
    find(puzzle, masks) {
      for (let r = 0; r < puzzle.runs.length; r++) {
        const run = puzzle.runs[r];
        const info = unionOfValidPartitions(run, masks);
        if (info.count !== 1) continue;
        const changes: [number, number][] = [];
        for (let i = 0; i < run.cells.length; i++) {
          const ci = run.cells[i];
          if (!isOne(masks[ci])) changes.push([ci, info.union]);
        }
        const narrowed = narrow(masks, changes);
        if (narrowed) {
          const single = narrowed.find((c) => isOne(c.mask));
          return {
            cells: narrowed,
            parts: [run.id],
            why: [run.clueCell],
            text: single
              ? texts.hintShort.unique(run.sum, valueOf(single.mask) + 1)
              : texts.hintShort.filter(valueOf(narrowed[0].mask) + 1),
          };
        }
      }
      return null;
    },
  };
}

function buildRuleRunDomainFilter(): Rule<CrossPuzzle> {
  return {
    name: 'runDomainFilter',
    level: 1,
    find(puzzle, masks) {
      for (let r = 0; r < puzzle.runs.length; r++) {
        const run = puzzle.runs[r];
        const domains = exactRunDomains(run, masks);
        const changes: [number, number][] = [];
        for (let i = 0; i < run.cells.length; i++) {
          changes.push([run.cells[i], domains[i]]);
        }
        const narrowed = narrow(masks, changes);
        if (narrowed) {
          const single = narrowed.find((c) => isOne(c.mask));
          return {
            cells: narrowed,
            parts: [run.id],
            why: [run.clueCell],
            text: texts.hintShort.filter(single ? valueOf(single.mask) + 1 : valueOf(narrowed[0].mask) + 1),
          };
        }
      }
      return null;
    },
  };
}

function propagateDomainStep(puzzle: CrossPuzzle, masks: Masks): boolean {
  for (;;) {
    let changed = false;
    for (let r = 0; r < puzzle.runs.length; r++) {
      const run = puzzle.runs[r];
      const domains = exactRunDomains(run, masks);
      for (let i = 0; i < run.cells.length; i++) {
        const ci = run.cells[i];
        const next = masks[ci] & domains[i];
        if (next === 0) return false;
        if (next !== masks[ci]) {
          masks[ci] = next;
          changed = true;
        }
      }
    }
    if (!changed) return true;
  }
}

function buildRulePairCrossBalance(): Rule<CrossPuzzle> {
  return {
    name: 'sectorSumBalance',
    level: 2,
    find(puzzle, masks) {
      for (let i = 0; i < puzzle.whiteCells.length; i++) {
        const idx = puzzle.whiteCells[i];
        const m = masks[idx];
        if (isOne(m)) continue;
        for (let d = 0; d < 9; d++) {
          if ((m & bit(d)) === 0) continue;
          const probe = masks.slice();
          probe[idx] = bit(d);
          if (!propagateDomainStep(puzzle, probe)) {
            const nextMask = m & ~bit(d);
            const aRun = puzzle.runs[puzzle.acrossRunOf[idx]];
            const dRun = puzzle.runs[puzzle.downRunOf[idx]];
            return {
              cells: [{ at: idx, mask: nextMask }],
              parts: [aRun.id, dRun.id],
              why: [aRun.clueCell, dRun.clueCell],
              text: texts.hintShort.pair(isOne(nextMask) ? valueOf(nextMask) + 1 : valueOf(m) + 1),
            };
          }
        }
      }
      return null;
    },
  };
}

export const RULES: readonly Rule<CrossPuzzle>[] = [
  buildRuleRunLast(),
  buildRuleCrossSingle(),
  buildRuleUniquePartition(),
  buildRuleRunDomainFilter(),
  buildRulePairCrossBalance(),
];

/**
 * Runs zero-guess deduction rules checking only playable `whiteCells` (solid/clue cells always carry mask 0).
 */
export function solveCross(
  puzzle: CrossPuzzle,
  rules: readonly Rule<CrossPuzzle>[],
  start: Masks,
  most = 2,
): Solved {
  const masks = start.slice();
  const used: Record<string, number> = {};
  let level = 0;
  const whites = puzzle.whiteCells;
  for (;;) {
    let found = false;
    for (let r = 0; r < rules.length; r++) {
      const rule = rules[r];
      if (rule.level > most) continue;
      const step = rule.find(puzzle, masks);
      if (!step) continue;
      apply(masks, step);
      used[rule.name] = (used[rule.name] ?? 0) + 1;
      if (rule.level > level) level = rule.level;
      found = true;
      break;
    }
    if (!found) break;
    let broken = false;
    for (let i = 0; i < whites.length; i++) {
      if (masks[whites[i]] === 0) {
        broken = true;
        break;
      }
    }
    if (broken) break;
  }
  let broken = false;
  let done = true;
  for (let i = 0; i < whites.length; i++) {
    const m = masks[whites[i]];
    if (m === 0) {
      broken = true;
      done = false;
      break;
    }
    if (!isOne(m)) done = false;
  }
  return { masks, done, broken, level, used };
}

/**
 * Counts solutions independently of RULES up to `limit` (pass 2 to prove uniqueness).
 * Returns `-1` when the search exceeds `maxNodes` so callers reject over-budget grids.
 */
export function countSolutions(
  puzzle: CrossPuzzle,
  limit = 2,
  maxNodes = MAX_UNIQUE_NODES,
): number {
  const runCount = puzzle.runs.length;
  const runUsed = new Uint16Array(runCount);
  const runSum = new Int32Array(runCount);
  const runEmpty = new Int32Array(runCount);
  const runUnion = new Uint16Array(runCount);
  for (let r = 0; r < runCount; r++) {
    const run = puzzle.runs[r];
    const len = run.cells.length;
    runEmpty[r] = len;
    const u = len >= 2 && len <= 6 && run.sum >= 3 && run.sum <= 45 ? PART_UNION[len][run.sum] : 0;
    if (u === 0) return 0;
    runUnion[r] = u;
  }

  const total = puzzle.size * puzzle.size;
  const cellDomain = new Uint16Array(total);
  for (let i = 0; i < puzzle.whiteCells.length; i++) {
    const idx = puzzle.whiteCells[i];
    const dom = runUnion[puzzle.acrossRunOf[idx]] & runUnion[puzzle.downRunOf[idx]];
    if (dom === 0) return 0;
    cellDomain[idx] = dom;
  }

  const order = puzzle.whiteCells.slice().sort((a, b) => {
    const da = countOf(cellDomain[a]);
    const db = countOf(cellDomain[b]);
    if (da !== db) return da - db;
    const pa = puzzle.runs[puzzle.acrossRunOf[a]].cells.length * puzzle.runs[puzzle.downRunOf[a]].cells.length;
    const pb = puzzle.runs[puzzle.acrossRunOf[b]].cells.length * puzzle.runs[puzzle.downRunOf[b]].cells.length;
    return pa - pb;
  });
  const whiteCount = order.length;
  let found = 0;
  let nodes = 0;
  let aborted = false;

  function dfs(pos: number): void {
    if (found >= limit || aborted) return;
    if (++nodes > maxNodes) {
      aborted = true;
      return;
    }
    if (pos === whiteCount) {
      found++;
      return;
    }
    const idx = order[pos];
    const aId = puzzle.acrossRunOf[idx];
    const dId = puzzle.downRunOf[idx];
    const aTarget = puzzle.runs[aId].sum;
    const dTarget = puzzle.runs[dId].sum;
    const aNextEmpty = runEmpty[aId] - 1;
    const dNextEmpty = runEmpty[dId] - 1;
    const aBaseUsed = runUsed[aId];
    const dBaseUsed = runUsed[dId];
    const aBaseSum = runSum[aId];
    const dBaseSum = runSum[dId];
    const allowed = cellDomain[idx] & ~(aBaseUsed | dBaseUsed);
    if (allowed === 0) return;

    runEmpty[aId] = aNextEmpty;
    runEmpty[dId] = dNextEmpty;
    for (let d = 0; d < 9; d++) {
      const b = 1 << d;
      if ((allowed & b) === 0) continue;
      const aS = aBaseSum + d + 1;
      const aU = aBaseUsed | b;
      if (aNextEmpty === 0) {
        if (aS !== aTarget) continue;
      } else if (aTarget < aS + minDistinctSum(aNextEmpty, aU) || aTarget > aS + maxDistinctSum(aNextEmpty, aU)) {
        continue;
      }
      const dS = dBaseSum + d + 1;
      const dU = dBaseUsed | b;
      if (dNextEmpty === 0) {
        if (dS !== dTarget) continue;
      } else if (dTarget < dS + minDistinctSum(dNextEmpty, dU) || dTarget > dS + maxDistinctSum(dNextEmpty, dU)) {
        continue;
      }
      runUsed[aId] = aU;
      runSum[aId] = aS;
      runUsed[dId] = dU;
      runSum[dId] = dS;
      dfs(pos + 1);
      if (found >= limit || aborted) break;
    }
    runUsed[aId] = aBaseUsed;
    runSum[aId] = aBaseSum;
    runEmpty[aId] = aNextEmpty + 1;
    runUsed[dId] = dBaseUsed;
    runSum[dId] = dBaseSum;
    runEmpty[dId] = dNextEmpty + 1;
  }

  dfs(0);
  return aborted ? -1 : found;
}

// ---------------------------------------------------------------------------
// Hint helper (explains step and identifies target cell + clue keystones)
// ---------------------------------------------------------------------------

export interface CrossHint {
  readonly kind: 'none' | 'error' | 'place';
  readonly rule: string;
  readonly cell: number;
  readonly digit: number; // 0..8
  readonly clueCells: readonly number[];
  readonly text: string;
}

export function computeHint(
  puzzle: CrossPuzzle,
  values: ArrayLike<number>,
  _without: ArrayLike<number>,
  hintsLeftAfter: number,
): CrossHint {
  // First flag any placed digit that contradicts the unique solution.
  for (let i = 0; i < puzzle.whiteCells.length; i++) {
    const idx = puzzle.whiteCells[i];
    if (values[idx] >= 0 && values[idx] !== puzzle.solution[idx]) {
      const aRun = puzzle.runs[puzzle.acrossRunOf[idx]];
      const dRun = puzzle.runs[puzzle.downRunOf[idx]];
      return {
        kind: 'error',
        rule: 'mistake',
        cell: idx,
        digit: puzzle.solution[idx],
        clueCells: [aRun.clueCell, dRun.clueCell],
        text: texts.hintShort.error,
      };
    }
  }

  // Pencil marks are player candidates, never exclusions, so derive masks from placed digits only.
  const masks = masksFromState(puzzle, values);
  const sim = masks.slice();
  for (let guard = 0; guard < 40; guard++) {
    let progressed = false;
    for (let r = 0; r < RULES.length; r++) {
      const step: Step | null = RULES[r].find(puzzle, sim);
      if (!step) continue;
      for (let k = 0; k < step.cells.length; k++) {
        const ch = step.cells[k];
        if (isOne(ch.mask) && values[ch.at] < 0) {
          const digit = valueOf(ch.mask);
          const aRun = puzzle.runs[puzzle.acrossRunOf[ch.at]];
          const dRun = puzzle.runs[puzzle.downRunOf[ch.at]];
          const clueCells = step.why && step.why.length > 0 ? step.why : [aRun.clueCell, dRun.clueCell];
          const run = puzzle.runs[step.parts?.[0] ?? aRun.id];
          const msg =
            RULES[r].name === 'uniquePartition'
              ? texts.status.hintUnique(run.sum, run.cells.length, hintsLeftAfter)
              : RULES[r].name === 'runLast'
                ? texts.status.hintLast(run.sum, digit + 1, hintsLeftAfter)
                : RULES[r].name === 'crossSingle'
                  ? texts.status.hintCross(digit + 1, hintsLeftAfter)
                  : RULES[r].name === 'runDomainFilter'
                    ? texts.status.hintFilter(digit + 1, hintsLeftAfter)
                    : texts.status.hintPair(digit + 1, hintsLeftAfter);
          return {
            kind: 'place',
            rule: RULES[r].name,
            cell: ch.at,
            digit,
            clueCells,
            text: msg.length <= 60 ? msg : step.text,
          };
        }
        sim[ch.at] = ch.mask;
      }
      progressed = true;
      break;
    }
    if (!progressed) break;
  }

  for (let i = 0; i < puzzle.whiteCells.length; i++) {
    const idx = puzzle.whiteCells[i];
    if (values[idx] < 0) {
      const aRun = puzzle.runs[puzzle.acrossRunOf[idx]];
      const dRun = puzzle.runs[puzzle.downRunOf[idx]];
      return {
        kind: 'place',
        rule: 'crossSingle',
        cell: idx,
        digit: puzzle.solution[idx],
        clueCells: [aRun.clueCell, dRun.clueCell],
        text: texts.status.hintCross(puzzle.solution[idx] + 1, hintsLeftAfter),
      };
    }
  }
  return { kind: 'none', rule: 'none', cell: -1, digit: 0, clueCells: [], text: texts.status.hintNone };
}

// ---------------------------------------------------------------------------
// Scoring / stars
// ---------------------------------------------------------------------------

export function starsForStage(puzzle: CrossPuzzle, actions: number, helped: boolean): number {
  if (helped) return 1;
  const par = puzzle.whiteCells.length;
  return actions <= par + 2 ? 3 : 2;
}

// ---------------------------------------------------------------------------
// Save & progress encoding (strict closed validation, no object-key lookup)
// ---------------------------------------------------------------------------

export interface UndoEntry {
  readonly cell: number;
  readonly prevVal: number; // -1..8
  readonly prevMask: number; // 0..0x1ff
}

export interface SaveState {
  readonly level: LevelId;
  readonly seed: number;
  readonly stagePos: number;
  readonly values: readonly number[];
  readonly without: readonly number[];
  readonly hints: number;
  readonly helped: boolean;
  readonly actions: number;
  readonly totalActions: number;
  readonly totalStars: number;
  readonly undo: readonly UndoEntry[];
  readonly hintPending: boolean;
}

const VALID_SAVE_PREFIX = 'sc2';
const RE_DIGITS = /^\d+$/;
const RE_BASE36_1 = /^[0-9a-z]$/;
const RE_BASE36_2 = /^[0-9a-z]{2}$/;

function parseStrictInt(raw: string, min: number, max: number): number | null {
  if (!RE_DIGITS.test(raw) || raw.length > 10) return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}

function encodeUndo(undo: readonly UndoEntry[]): string {
  if (undo.length === 0) return '-';
  let out = '';
  for (let i = 0; i < undo.length; i++) {
    const u = undo[i];
    const c = u.cell.toString(36);
    const v = (u.prevVal + 1).toString(10); // '0'..'9'
    const m = u.prevMask.toString(36).padStart(2, '0');
    out += c + v + m;
  }
  return out;
}

function decodeUndo(raw: string, cellCount: number): UndoEntry[] | null {
  if (raw === '-') return [];
  if (raw.length % 4 !== 0 || raw.length > MAX_UNDO * 4) return null;
  const out: UndoEntry[] = [];
  for (let i = 0; i < raw.length; i += 4) {
    const cellChar = raw[i];
    const valChar = raw[i + 1];
    const maskStr = raw.slice(i + 2, i + 4);
    if (!RE_BASE36_1.test(cellChar) || !RE_BASE36_2.test(maskStr)) return null;
    const cell = parseInt(cellChar, 36);
    const mask = parseInt(maskStr, 36);
    if (!Number.isInteger(cell) || cell < 0 || cell >= cellCount) return null;
    if (valChar < '0' || valChar > '9') return null;
    if (!Number.isInteger(mask) || mask < 0 || mask > ALL_DIGITS) return null;
    out.push({ cell, prevVal: Number(valChar) - 1, prevMask: mask });
  }
  return out;
}

export function encodeSave(s: SaveState): string {
  const vals = s.values.map((v) => (v < 0 ? '.' : String(v + 1))).join('');
  const masks = s.without.map((m) => m.toString(36).padStart(2, '0')).join('');
  return [
    VALID_SAVE_PREFIX,
    s.level,
    String(s.seed >>> 0),
    String(s.stagePos),
    vals,
    masks,
    String(s.hints),
    s.helped ? '1' : '0',
    String(s.actions),
    String(s.totalActions),
    String(s.totalStars),
    encodeUndo(s.undo),
    s.hintPending ? '1' : '0',
  ].join('|');
}

export const TUTORIAL_F0 = encodeSave({
  level: 'facile',
  seed: 1,
  stagePos: 0,
  values: new Array<number>(16).fill(-1),
  without: Array.from({ length: 16 }, (_, i) => (i === 6 ? 1 : 0)),
  hints: 0,
  helped: false,
  actions: 1,
  totalActions: 0,
  totalStars: 0,
  undo: [{ cell: 6, prevVal: -1, prevMask: 0 }],
  hintPending: false,
});

export interface DecodedSave extends SaveState {
  readonly puzzle: CrossPuzzle;
}

export function decodeSave(raw: string): DecodedSave | null {
  if (!raw || raw.length > 512) return null;
  const parts = raw.split('|');
  if (parts.length !== 13 || parts[0] !== VALID_SAVE_PREFIX) return null;
  const levelRaw = parts[1];
  if (!isLevelId(levelRaw)) return null;
  const seed = parseStrictInt(parts[2], 0, 0xffffffff);
  if (seed === null) return null;
  const stagePos = parseStrictInt(parts[3], 0, ROUND_STAGES - 1);
  if (stagePos === null) return null;

  const puzzle = generateStage(levelRaw, seed, stagePos);
  const cellCount = puzzle.size * puzzle.size;
  const valsRaw = parts[4];
  const masksRaw = parts[5];
  if (valsRaw.length !== cellCount || masksRaw.length !== cellCount * 2) return null;

  const values: number[] = [];
  for (let i = 0; i < cellCount; i++) {
    const ch = valsRaw[i];
    if (ch === '.') values.push(-1);
    else if (ch >= '1' && ch <= '9') {
      if (puzzle.given[i] === 1) return null;
      values.push(Number(ch) - 1);
    } else return null;
  }

  const without: number[] = [];
  for (let i = 0; i < cellCount; i++) {
    const mStr = masksRaw.slice(i * 2, i * 2 + 2);
    if (!RE_BASE36_2.test(mStr)) return null;
    const m = parseInt(mStr, 36);
    if (!Number.isInteger(m) || m < 0 || m > ALL_DIGITS) return null;
    without.push(puzzle.given[i] === 1 ? 0 : m);
  }

  const hints = parseStrictInt(parts[6], 0, MAX_HINTS);
  if (hints === null) return null;
  if (parts[7] !== '0' && parts[7] !== '1') return null;
  const helped = parts[7] === '1';
  const actions = parseStrictInt(parts[8], 0, 9999);
  const totalActions = parseStrictInt(parts[9], 0, 99999);
  const totalStars = parseStrictInt(parts[10], 0, ROUND_STAGES * 3);
  if (actions === null || totalActions === null || totalStars === null) return null;
  const undo = decodeUndo(parts[11], cellCount);
  if (!undo) return null;
  if (parts[12] !== '0' && parts[12] !== '1') return null;

  return {
    level: levelRaw,
    seed,
    stagePos,
    values,
    without,
    hints,
    helped,
    actions,
    totalActions,
    totalStars,
    undo,
    hintPending: parts[12] === '1',
    puzzle,
  };
}

export interface ProgressState {
  readonly stars: number[];
}

export function decodeProgress(raw: string): ProgressState {
  const stars = new Array<number>(SHAPE_COUNT).fill(0);
  if (!raw || raw.length > SHAPE_COUNT) return { stars };
  for (let i = 0; i < raw.length && i < SHAPE_COUNT; i++) {
    const ch = raw[i];
    if (ch === '1') stars[i] = 1;
    else if (ch === '2') stars[i] = 2;
    else if (ch === '3') stars[i] = 3;
    else stars[i] = 0;
  }
  return { stars };
}

export function encodeProgress(p: ProgressState): string {
  return p.stars.map((s) => (s >= 1 && s <= 3 ? String(s) : '0')).join('');
}

export function totalProgressStars(p: ProgressState): number {
  let sum = 0;
  for (let i = 0; i < p.stars.length; i++) sum += p.stars[i];
  return sum;
}
