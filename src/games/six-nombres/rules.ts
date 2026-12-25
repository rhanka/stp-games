export type LevelId = 'facile' | 'moyen' | 'difficile';
export type Op = 'add' | 'sub' | 'mul' | 'div';
export type StoneKind = 'wood' | 'brass' | 'made';
export type Tier = 'exact' | 'close1' | 'close5' | 'try';
export const TOTALS_PER_ROUND = 5;
export const OPS: readonly Op[] = ['add', 'sub', 'mul', 'div'];
export const OP_SYM: Readonly<Record<Op, string>> = { add: '+', sub: '−', mul: '×', div: '÷' };
const OP_CODE: Readonly<Record<Op, string>> = { add: 'a', sub: 's', mul: 'm', div: 'd' };
const CODE_OP: Readonly<Record<string, Op>> = { a: 'add', s: 'sub', m: 'mul', d: 'div' };

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly count: number;
  readonly minTarget: number;
  readonly maxTarget: number;
  readonly minOps: number;
}
export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', count: 4, minTarget: 5, maxTarget: 40, minOps: 2 },
  moyen: { code: 'm', count: 5, minTarget: 20, maxTarget: 200, minOps: 3 },
  difficile: { code: 'd', count: 6, minTarget: 101, maxTarget: 999, minOps: 4 },
};
const CODE_LEVEL: Readonly<Record<string, LevelId>> = { f: 'facile', m: 'moyen', d: 'difficile' };

const POOL_EASY = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const POOL_MED = [...POOL_EASY, 25, 50];
const POOL_HARD = [...POOL_MED, 75, 100];
const MAX_VAL = 100_000;

export interface Step { readonly a: number; readonly b: number; readonly op: Op; readonly result: number }
export interface Stone { readonly id: number; readonly value: number; readonly kind: StoneKind }
export interface Move { readonly a: number; readonly b: number; readonly op: Op }
export interface Deal {
  readonly level: LevelId;
  readonly seed: number;
  readonly stones: readonly number[];
  readonly target: number;
  readonly addSubOnly: boolean;
  readonly solution: readonly Step[];
}
export interface SolveResult {
  readonly exact: boolean;
  readonly best: number;
  readonly steps: readonly Step[];
  readonly aborted: boolean;
}

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const deriveSeed = (seed: number, index: number): number => ((seed ^ Math.imul(index + 1, 0x9e3779b1)) >>> 0) || 1;
export const stoneKindFor = (value: number): StoneKind => (value >= 25 ? 'brass' : 'wood');
export const makeStones = (values: readonly number[]): Stone[] => values.map((value, id) => ({ id, value, kind: stoneKindFor(value) }));
export const formatStep = (s: Step): string => `${s.a} ${OP_SYM[s.op]} ${s.b} = ${s.result}`;

export function evalOp(a: number, op: Op, b: number): number | null {
  if (op === 'add') return a + b;
  if (op === 'sub') return a > b ? a - b : null;
  if (op === 'mul') return a * b;
  return b > 0 && a % b === 0 ? a / b : null;
}

export function opBlockReason(a: number, op: Op, b: number): 'sub' | 'div' | null {
  if (op === 'sub' && a <= b) return 'sub';
  if (op === 'div' && (b <= 0 || a % b !== 0)) return 'div';
  return null;
}

export function applyMove(stones: readonly Stone[], idxA: number, idxB: number, op: Op, nextId: number) {
  if (idxA < 0 || idxB < 0 || idxA === idxB || idxA >= stones.length || idxB >= stones.length) return null;
  const sA = stones[idxA], sB = stones[idxB];
  const result = evalOp(sA.value, op, sB.value);
  if (result === null) return null;
  const next = stones.slice();
  const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
  next.splice(hi, 1);
  next.splice(lo, 1);
  const made: Stone = { id: nextId, value: result, kind: 'made' };
  next.push(made);
  return { stones: next, made, step: { a: sA.value, b: sB.value, op, result } as Step };
}

export function nearestStone(stones: readonly Stone[], target: number): number {
  let best = stones[0]?.value ?? 0;
  let dist = Math.abs(best - target);
  for (let i = 1; i < stones.length; i++) {
    const d = Math.abs(stones[i].value - target);
    if (d < dist) { dist = d; best = stones[i].value; }
  }
  return best;
}

export function scoreFor(reached: number, target: number): { points: number; tier: Tier } {
  const diff = Math.abs(reached - target);
  if (diff === 0) return { points: 10, tier: 'exact' };
  if (diff <= 1 || diff * 100 <= target) return { points: 7, tier: 'close1' };
  if (diff * 20 <= target) return { points: 4, tier: 'close5' };
  return { points: 1, tier: 'try' };
}

// Iterative-deepening DFS with sorted-stone memoization for shortest exact solutions.
export function solve(
  values: readonly number[], target: number,
  opts: { allowMul?: boolean; allowDiv?: boolean; maxNodes?: number } = {},
): SolveResult {
  const allowMul = opts.allowMul ?? true;
  const allowDiv = opts.allowDiv ?? true;
  const maxNodes = opts.maxNodes ?? 120_000;
  const n = values.length;
  if (n === 0) return { exact: false, best: 0, steps: [], aborted: false };
  const start = values.slice().sort((x, y) => x - y);
  let best = start[0], bestDiff = Math.abs(best - target);
  for (const v of start) {
    const d = Math.abs(v - target);
    if (d < bestDiff) { bestDiff = d; best = v; }
    if (d === 0) return { exact: true, best: target, steps: [], aborted: false };
  }
  const bufs = Array.from({ length: n }, () => new Float64Array(n));
  bufs[0].set(start);
  const path: Step[] = [];
  const memo = new Map<string, number>();
  let nodes = 0, aborted = false;

  const note = (v: number) => {
    const d = Math.abs(v - target);
    if (d < bestDiff) { bestDiff = d; best = v; }
  };

  const insertSorted = (src: Float64Array, len: number, i: number, j: number, v: number, dst: Float64Array) => {
    let w = 0, put = false;
    for (let k = 0; k < len; k++) {
      if (k === i || k === j) continue;
      if (!put && v <= src[k]) { dst[w++] = v; put = true; }
      dst[w++] = src[k];
    }
    if (!put) dst[w] = v;
  };

  const dfs = (depth: number, len: number, rem: number): boolean => {
    if (aborted) return false;
    if (++nodes > maxNodes) { aborted = true; return false; }
    const arr = bufs[depth];
    if (rem === 1) {
      for (let i = 0; i < len; i++) {
        const b = arr[i];
        if (i > 0 && b === arr[i - 1]) continue;
        for (let j = i + 1; j < len; j++) {
          const a = arr[j];
          if (j > i + 1 && a === arr[j - 1]) continue;
          const s = a + b; note(s);
          if (s === target) { path.push({ a, b, op: 'add', result: s }); return true; }
          if (a > b) { const m = a - b; note(m); if (m === target) { path.push({ a, b, op: 'sub', result: m }); return true; } }
          if (allowMul && b > 1) {
            const p = a * b;
            if (p <= MAX_VAL) { note(p); if (p === target) { path.push({ a, b, op: 'mul', result: p }); return true; } }
          }
          if (allowDiv && b > 1 && a % b === 0) {
            const q = a / b; note(q);
            if (q === target) { path.push({ a, b, op: 'div', result: q }); return true; }
          }
        }
      }
      return false;
    }
    let key = '';
    for (let k = 0; k < len; k++) key += (k ? ',' : '') + arr[k];
    if ((memo.get(key) ?? 0) >= rem) return false;
    const dst = bufs[depth + 1];
    for (let i = 0; i < len; i++) {
      const b = arr[i];
      if (i > 0 && b === arr[i - 1]) continue;
      for (let j = i + 1; j < len; j++) {
        const a = arr[j];
        if (j > i + 1 && a === arr[j - 1]) continue;
        const tryVal = (op: Op, v: number): boolean => {
          note(v);
          if (v === target) { path.push({ a, b, op, result: v }); return true; }
          insertSorted(arr, len, i, j, v, dst);
          path.push({ a, b, op, result: v });
          if (dfs(depth + 1, len - 1, rem - 1)) return true;
          path.pop();
          return false;
        };
        if (tryVal('add', a + b)) return true;
        if (a > b && tryVal('sub', a - b)) return true;
        if (allowMul && b > 1 && a * b <= MAX_VAL && tryVal('mul', a * b)) return true;
        if (allowDiv && b > 1 && a % b === 0 && tryVal('div', a / b)) return true;
        if (aborted) return false;
      }
    }
    if (!aborted) memo.set(key, rem);
    return false;
  };

  for (let maxD = 1; maxD < n && !aborted; maxD++) {
    if (dfs(0, n, maxD)) return { exact: true, best: target, steps: path, aborted: false };
  }
  return { exact: false, best, steps: [], aborted };
}

export function pairForStep(stones: readonly Stone[], step: Step): [number, number] | null {
  const iA = stones.findIndex((s) => s.value === step.a);
  if (iA < 0) return null;
  const iB = stones.findIndex((s, i) => i !== iA && s.value === step.b);
  return iB >= 0 ? [iA, iB] : null;
}

const shufflePick = (pool: readonly number[], count: number, rng: () => number): number[] => {
  const arr = pool.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
};

export function generateDeal(level: LevelId, seed: number): Deal {
  const cfg = LEVELS[level];
  const rng = mulberry32(seed);
  const pool = level === 'facile' ? POOL_EASY : level === 'moyen' ? POOL_MED : POOL_HARD;
  const addSubOnly = level === 'facile' && rng() < 0.5;
  const walkOps: readonly Op[] = addSubOnly ? ['add', 'sub'] : level === 'facile' ? ['add', 'sub', 'mul'] : OPS;

  for (let hand = 0; hand < 80; hand++) {
    const stones = shufflePick(pool, cfg.count, rng);
    const stoneSet = new Set(stones);
    for (let walk = 0; walk < 24; walk++) {
      const cur = stones.slice();
      const cands: number[] = [];
      while (cur.length > 1) {
        const i = Math.floor(rng() * cur.length);
        let j = Math.floor(rng() * (cur.length - 1));
        if (j >= i) j++;
        const a = Math.max(cur[i], cur[j]), b = Math.min(cur[i], cur[j]);
        const valid: number[] = [];
        for (const op of walkOps) {
          if ((op === 'mul' || op === 'div') && b <= 1) continue;
          const v = evalOp(a, op, b);
          if (v !== null && v <= cfg.maxTarget * 4) valid.push(v);
        }
        if (!valid.length) break;
        const v = valid[Math.floor(rng() * valid.length)];
        const [lo, hi] = i < j ? [i, j] : [j, i];
        cur.splice(hi, 1); cur.splice(lo, 1); cur.push(v);
        if (v >= cfg.minTarget && v <= cfg.maxTarget && !stoneSet.has(v)) cands.push(v);
      }
      if (!cands.length) continue;
      const target = cands[cands.length - 1];
      if (level === 'facile') {
        const r = solve(stones, target, { allowMul: !addSubOnly, allowDiv: false, maxNodes: 40_000 });
        if (!r.exact || r.aborted) continue;
        const full = solve(stones, target, { maxNodes: 40_000 });
        if (full.exact && !full.aborted && full.steps.length >= cfg.minOps) {
          return { level, seed, stones, target, addSubOnly, solution: r.steps };
        }
      } else {
        const r = solve(stones, target, { maxNodes: 90_000 });
        if (r.exact && !r.aborted && r.steps.length >= cfg.minOps) {
          return { level, seed, stones, target, addSubOnly: false, solution: r.steps };
        }
      }
    }
  }
  const fb: readonly number[] = level === 'facile' ? [2, 5, 7, 9] : level === 'moyen' ? [2, 3, 4, 7, 25] : [3, 5, 7, 9, 25, 100];
  const target = level === 'facile' ? 23 : level === 'moyen' ? 119 : 743;
  return { level, seed, stones: fb, target, addSubOnly, solution: solve(fb, target, { allowMul: !addSubOnly, allowDiv: false }).steps };
}

export const tutorialDeal = (): Deal => ({
  level: 'facile', seed: 1, stones: [6, 4, 3, 2], target: 24, addSubOnly: false,
  solution: [{ a: 6, b: 4, op: 'mul', result: 24 }],
});

export interface SavedRound {
  readonly level: LevelId;
  readonly chrono: boolean;
  readonly seed: number;
  readonly index: number;
  readonly phase: 'playing' | 'review';
  readonly elapsedMs: number;
  readonly scores: readonly number[];
  readonly moves: readonly Move[];
}

export function encodeSave(s: SavedRound): string {
  const sc = s.scores.length ? s.scores.join(',') : '-';
  const mv = s.moves.length ? s.moves.map((m) => `${m.a}-${m.b}-${OP_CODE[m.op]}`).join(',') : '-';
  return ['1', LEVELS[s.level].code, s.chrono ? '1' : '0', s.seed.toString(36), String(s.index),
    s.phase === 'review' ? 'r' : 'p', Math.max(0, Math.round(s.elapsedMs)).toString(36), sc, mv].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; deal: Deal; stones: Stone[]; history: Step[]; nextId: number } | null {
  if (!text) return null;
  const p = text.split('|');
  if (p.length !== 9 || p[0] !== '1') return null;
  const level = Object.hasOwn(CODE_LEVEL, p[1]) ? CODE_LEVEL[p[1]] : null;
  if (!level || !/^[01]$/.test(p[2]) || !/^[0-9a-z]+$/.test(p[3]) || !/^[0-4]$/.test(p[4]) || !/^[pr]$/.test(p[5])) return null;
  if (!/^[0-9a-z]+$/.test(p[6])) return null;
  const seed = parseInt(p[3], 36), index = Number(p[4]), elapsedMs = parseInt(p[6], 36);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff || !Number.isSafeInteger(elapsedMs)) return null;
  const phase = p[5] === 'r' ? 'review' : 'playing';
  const expectedScores = index + (phase === 'review' ? 1 : 0);
  const scores = p[7] === '-' ? [] : p[7].split(',').map(Number);
  if (scores.length !== expectedScores || scores.some((v) => ![1, 4, 7, 10].includes(v))) return null;
  const deal = generateDeal(level, deriveSeed(seed, index));
  let stones = makeStones(deal.stones);
  let nextId = stones.length;
  const history: Step[] = [];
  const moves: Move[] = [];
  if (p[8] !== '-') {
    for (const tok of p[8].split(',')) {
      const m = /^(\d)-(\d)-([asmd])$/.exec(tok);
      if (!m) return null;
      const a = Number(m[1]), b = Number(m[2]), op = CODE_OP[m[3]];
      const res = applyMove(stones, a, b, op, nextId++);
      if (!res) return null;
      stones = res.stones;
      history.push(res.step);
      moves.push({ a, b, op });
    }
  }
  return { saved: { level, chrono: p[2] === '1', seed, index, phase, elapsedMs, scores, moves }, deal, stones, history, nextId };
}
