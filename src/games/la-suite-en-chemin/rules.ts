export type LevelId = 'facile' | 'moyen' | 'difficile';
export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly size: number;
  readonly maxRatio: number;
  readonly checks: number;
  readonly minHoles: number;
  readonly maxHoles: number;
  readonly baseScore: number;
}
export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', size: 5, maxRatio: 0.45, checks: Infinity, minHoles: 0, maxHoles: 3, baseScore: 1000 },
  moyen: { code: 'm', size: 6, maxRatio: 0.35, checks: 3, minHoles: 1, maxHoles: 5, baseScore: 1500 },
  difficile: { code: 'd', size: 7, maxRatio: 0.28, checks: 1, minHoles: 2, maxHoles: 7, baseScore: 2000 },
};
const CODE_TO_LEVEL: Readonly<Record<string, LevelId>> = { f: 'facile', m: 'moyen', d: 'difficile' };
const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

export interface Board {
  readonly level: LevelId;
  readonly seed: number;
  readonly size: number;
  readonly stones: number;
  readonly holes: readonly boolean[];
  readonly givens: readonly number[];
  readonly solution: readonly number[];
  readonly adj: readonly (readonly number[])[];
  readonly dist: Uint8Array;
}
export type HintReason =
  | { readonly kind: 'between'; readonly prev: number; readonly next: number }
  | { readonly kind: 'only-neighbour'; readonly from: number; readonly value: number }
  | { readonly kind: 'only-spot'; readonly value: number }
  | { readonly kind: 'only-value'; readonly value: number }
  | { readonly kind: 'fix'; readonly value: number }
  | { readonly kind: 'next-step'; readonly value: number };
export interface Hint { readonly cell: number; readonly value: number; readonly reason: HintReason }
export interface SolveResult { readonly count: number; readonly aborted: boolean; readonly solution: number[] | null }

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildGraph(size: number, holes: readonly boolean[]): { adj: number[][]; dist: Uint8Array; stones: number } {
  const m = size * size;
  const adj: number[][] = Array.from({ length: m }, () => []);
  let stones = 0;
  for (let i = 0; i < m; i++) {
    if (holes[i]) continue;
    stones++;
    const r = Math.floor(i / size);
    const c = i % size;
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !holes[nr * size + nc]) adj[i].push(nr * size + nc);
    }
  }
  const dist = new Uint8Array(m * m).fill(255);
  const q = new Int16Array(m);
  for (let s = 0; s < m; s++) {
    if (holes[s]) continue;
    const base = s * m;
    dist[base + s] = 0;
    let head = 0, tail = 0;
    q[tail++] = s;
    while (head < tail) {
      const u = q[head++];
      const d = dist[base + u] + 1;
      for (const v of adj[u]) if (dist[base + v] === 255) { dist[base + v] = d; q[tail++] = v; }
    }
  }
  return { adj, dist, stones };
}

export const areAdjacent = (size: number, a: number, b: number): boolean =>
  a >= 0 && b >= 0 && a !== b && Math.abs(Math.floor(a / size) - Math.floor(b / size)) <= 1 && Math.abs((a % size) - (b % size)) <= 1;

export function countSolutions(
  size: number, holes: readonly boolean[], givens: readonly number[], limit = 2, maxSteps = 2000,
  pre?: { adj: readonly (readonly number[])[]; dist: Uint8Array; stones: number },
): SolveResult {
  const m = size * size;
  const { adj, dist, stones: n } = pre ?? buildGraph(size, holes);
  const val = new Int16Array(m);
  const pos = new Int16Array(n + 1).fill(-1);
  const trail: number[] = [];
  for (let i = 0; i < m; i++) {
    if (holes[i]) { val[i] = -1; continue; }
    const g = givens[i];
    if (g > 0) {
      if (g > n || pos[g] !== -1) return { count: 0, aborted: false, solution: null };
      val[i] = g; pos[g] = i;
    }
  }
  const canPlace = (c: number, v: number): boolean => {
    if (v > 1 && pos[v - 1] !== -1 && dist[c * m + pos[v - 1]] !== 1) return false;
    if (v < n && pos[v + 1] !== -1 && dist[c * m + pos[v + 1]] !== 1) return false;
    for (let lo = v - 1; lo >= 1; lo--) if (pos[lo] !== -1) { if (dist[pos[lo] * m + c] > v - lo) return false; break; }
    for (let hi = v + 1; hi <= n; hi++) if (pos[hi] !== -1) { if (dist[c * m + pos[hi]] > hi - v) return false; break; }
    return true;
  };
  const place = (c: number, v: number) => { val[c] = v; pos[v] = c; trail.push(c); };
  const undoTo = (mark: number) => {
    while (trail.length > mark) { const c = trail.pop()!; pos[val[c]] = -1; val[c] = 0; }
  };
  const propagate = (): boolean => {
    let prev = 0;
    for (let v = 1; v <= n; v++) {
      if (pos[v] === -1) continue;
      if (prev > 0 && dist[pos[prev] * m + pos[v]] > v - prev) return false;
      prev = v;
    }
    let changed = true;
    while (changed) {
      changed = false;
      for (let v = 1; v <= n; v++) {
        if (pos[v] !== -1) continue;
        let cnt = 0, only = -1;
        for (let c = 0; c < m; c++) if (val[c] === 0 && canPlace(c, v)) { only = c; if (++cnt > 1) break; }
        if (cnt === 0) return false;
        if (cnt === 1) { place(only, v); changed = true; }
      }
      for (let c = 0; c < m; c++) {
        if (val[c] !== 0) continue;
        let cnt = 0, only = 0;
        for (let v = 1; v <= n; v++) if (pos[v] === -1 && canPlace(c, v)) { only = v; if (++cnt > 1) break; }
        if (cnt === 0) return false;
        if (cnt === 1) { place(c, only); changed = true; }
      }
      if (pos[1] !== -1 && pos[n] !== -1) {
        for (let c = 0; c < m; c++) {
          if (val[c] !== 0) continue;
          let open = 0;
          for (const nb of adj[c]) {
            const u = val[nb];
            if (u === 0 || (u > 1 && pos[u - 1] === -1) || (u < n && pos[u + 1] === -1)) open++;
          }
          if (open < 2) return false;
        }
      }
    }
    return true;
  };
  let count = 0, steps = 0, aborted = false;
  let solution: number[] | null = null;
  const search = () => {
    if (count >= limit || aborted) return;
    if (++steps > maxSteps) { aborted = true; return; }
    const mark = trail.length;
    if (!propagate()) { undoTo(mark); return; }
    let bestV = -1, bestLen = m + 1, bestCands: number[] = [];
    for (let v = 1; v <= n; v++) {
      if (pos[v] !== -1) continue;
      const cands: number[] = [];
      for (let c = 0; c < m; c++) if (val[c] === 0 && canPlace(c, v)) cands.push(c);
      if (cands.length === 0) { undoTo(mark); return; }
      const score = cands.length * 2 - ((v > 1 && pos[v - 1] !== -1) || (v < n && pos[v + 1] !== -1) ? 1 : 0);
      if (score < bestLen) { bestLen = score; bestV = v; bestCands = cands; if (cands.length === 2) break; }
    }
    if (bestV === -1) {
      count++;
      if (!solution) solution = Array.from(val);
      undoTo(mark);
      return;
    }
    for (const c of bestCands) {
      if (count >= limit || aborted) break;
      const m2 = trail.length;
      place(c, bestV);
      search();
      undoTo(m2);
    }
    undoTo(mark);
  };
  search();
  return { count, aborted, solution };
}

function makeFallback(level: LevelId, seed: number, rng: () => number): Board {
  const { size, maxRatio } = LEVELS[level];
  const m = size * size;
  const holes = Array<boolean>(m).fill(true);
  const path: number[] = [];
  for (let r = 0; r < size; r++) {
    if (r % 2 === 0) {
      const cols = r % 4 === 0 ? Array.from({ length: size }, (_, c) => c) : Array.from({ length: size }, (_, c) => size - 1 - c);
      for (const c of cols) path.push(r * size + c);
    } else {
      path.push(r * size + (r % 4 === 1 ? size - 1 : 0));
    }
  }
  const flip = rng() < 0.5;
  const rot = Math.floor(rng() * 4);
  const xform = (cell: number) => {
    let r = Math.floor(cell / size), c = flip ? size - 1 - (cell % size) : cell % size;
    for (let k = 0; k < rot; k++) { const nr = c; c = size - 1 - r; r = nr; }
    return r * size + c;
  };
  let tPath = path.map(xform);
  if (rng() < 0.5) tPath = tPath.reverse();
  const solution = Array<number>(m).fill(-1);
  tPath.forEach((cell, i) => { holes[cell] = false; solution[cell] = i + 1; });
  const givens = Array<number>(m).fill(-1);
  tPath.forEach((cell) => { givens[cell] = 0; });
  givens[tPath[0]] = 1;
  givens[tPath[tPath.length - 1]] = tPath.length;
  const extra = Math.max(0, Math.min(Math.floor(tPath.length * maxRatio) - 2, Math.floor(tPath.length / 7)));
  for (let k = 1; k <= extra; k++) {
    const idx = Math.floor((k * tPath.length) / (extra + 1));
    givens[tPath[idx]] = idx + 1;
  }
  const g = buildGraph(size, holes);
  return { level, seed, size, stones: g.stones, holes, givens, solution, adj: g.adj, dist: g.dist };
}

function randomHoles(size: number, target: number, rng: () => number): boolean[] {
  const m = size * size;
  const holes = Array<boolean>(m).fill(false);
  const order = Array.from({ length: m }, (_, i) => i);
  for (let i = m - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  let made = 0;
  for (const cand of order) {
    if (made >= target) break;
    holes[cand] = true;
    const g = buildGraph(size, holes);
    let ones = 0, ok = true;
    let first = -1;
    for (let i = 0; i < m; i++) {
      if (holes[i]) continue;
      if (first < 0) first = i;
      if (g.adj[i].length === 0) { ok = false; break; }
      if (g.adj[i].length === 1) ones++;
    }
    if (ok && ones <= 2 && first >= 0) {
      let reach = 0;
      for (let i = 0; i < m; i++) if (!holes[i] && g.dist[first * m + i] < 255) reach++;
      if (reach === g.stones) { made++; continue; }
    }
    holes[cand] = false;
  }
  return holes;
}

function findPath(size: number, holes: readonly boolean[], adj: readonly (readonly number[])[], stones: number, rng: () => number): number[] | null {
  const m = size * size;
  const used = Array<boolean>(m).fill(false);
  const path: number[] = [];
  const startPool = [];
  for (let i = 0; i < m; i++) if (!holes[i] && adj[i].length === 1) startPool.push(i);
  if (startPool.length === 0) for (let i = 0; i < m; i++) if (!holes[i]) startPool.push(i);
  const start = startPool[Math.floor(rng() * startPool.length)];
  let nodes = 0;
  const dfs = (u: number): boolean => {
    used[u] = true; path.push(u);
    if (path.length === stones) return true;
    if (++nodes > 260) { used[u] = false; path.pop(); return false; }
    const nexts = adj[u].filter((v) => !used[v]);
    const scored = nexts.map((v) => ({ v, deg: adj[v].filter((w) => !used[w]).length, r: rng() }))
      .sort((a, b) => a.deg - b.deg || a.r - b.r);
    for (const { v } of scored) if (dfs(v)) return true;
    used[u] = false; path.pop();
    return false;
  };
  return dfs(start) ? path : null;
}

export function generateBoard(level: LevelId, seed: number): Board {
  const cfg = LEVELS[level];
  const { size, maxRatio } = cfg;
  const m = size * size;
  const rng = mulberry32(seed);
  let best: Board | null = null;
  let totalBudget = 12000;
  for (let attempt = 0; attempt < 10 && totalBudget > 400; attempt++) {
    const holeTarget = attempt < 5
      ? cfg.minHoles + Math.floor(rng() * (cfg.maxHoles - cfg.minHoles + 1))
      : cfg.maxHoles + Math.min(4, attempt - 3);
    const holes = randomHoles(size, holeTarget, rng);
    const g = buildGraph(size, holes);
    const path = findPath(size, holes, g.adj, g.stones, rng);
    if (!path) continue;
    const solution = Array<number>(m).fill(-1);
    const givens = Array<number>(m).fill(-1);
    path.forEach((cell, i) => { solution[cell] = i + 1; givens[cell] = i + 1; });
    const maxClues = Math.floor(g.stones * maxRatio);
    let count = g.stones;
    const removable = path.slice(1, path.length - 1);
    for (let i = removable.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [removable[i], removable[j]] = [removable[j], removable[i]];
    }
    for (const cell of removable) {
      if (totalBudget <= 200) break;
      const keep = givens[cell];
      givens[cell] = 0;
      const res = countSolutions(size, holes, givens, 2, Math.min(350, totalBudget), g);
      totalBudget -= 120;
      if (res.count === 1 && !res.aborted) count--;
      else givens[cell] = keep;
    }
    if (count <= maxClues) return { level, seed, size, stones: g.stones, holes, givens, solution, adj: g.adj, dist: g.dist };
    if (!best || count < best.givens.filter((v) => v > 0).length) {
      best = { level, seed, size, stones: g.stones, holes, givens: givens.slice(), solution, adj: g.adj, dist: g.dist };
    }
  }
  return makeFallback(level, seed, rng);
}

export function tutorialBoard(): Board {
  const size = 5, m = 25;
  const holes = Array<boolean>(m).fill(false);
  const solution: number[] = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) solution.push(r * 5 + (r % 2 === 0 ? c : 4 - c) + 1);
  const givens = Array<number>(m).fill(0);
  for (const v of [1, 3, 6, 11, 15, 21, 25]) givens[solution.indexOf(v)] = v;
  const g = buildGraph(size, holes);
  return { level: 'facile', seed: 1, size, stones: 25, holes, givens, solution, adj: g.adj, dist: g.dist };
}

export function isSolved(board: Board, cells: readonly number[]): boolean {
  const seen = new Int16Array(board.stones + 1).fill(-1);
  for (let i = 0; i < board.size * board.size; i++) {
    if (board.holes[i]) continue;
    const v = cells[i];
    if (v < 1 || v > board.stones || seen[v] !== -1) return false;
    if (board.givens[i] > 0 && v !== board.givens[i]) return false;
    seen[v] = i;
  }
  for (let v = 1; v < board.stones; v++) if (!areAdjacent(board.size, seen[v], seen[v + 1])) return false;
  return true;
}

export const findWrongCells = (board: Board, cells: readonly number[]): number[] =>
  cells.flatMap((v, i) => (v > 0 && board.givens[i] === 0 && v !== board.solution[i] ? [i] : []));

export function findHint(board: Board, cells: readonly number[]): Hint {
  const { size, stones: n, holes, solution, adj, dist } = board;
  const m = size * size;
  const good = cells.map((v, i) => (holes[i] ? -1 : v > 0 && v === solution[i] ? v : 0));
  const pos = new Int16Array(n + 1).fill(-1);
  const solPos = new Int16Array(n + 1).fill(-1);
  for (let i = 0; i < m; i++) {
    if (good[i] > 0) pos[good[i]] = i;
    if (solution[i] > 0) solPos[solution[i]] = i;
  }
  for (let v = 2; v < n; v++) {
    if (pos[v] !== -1 || pos[v - 1] === -1 || pos[v + 1] === -1) continue;
    const hits = adj[pos[v - 1]].filter((c) => good[c] === 0 && areAdjacent(size, c, pos[v + 1]));
    if (hits.length === 1 && solution[hits[0]] === v) return { cell: hits[0], value: v, reason: { kind: 'between', prev: v - 1, next: v + 1 } };
  }
  for (let u = 1; u <= n; u++) {
    if (pos[u] === -1) continue;
    const empty = adj[pos[u]].filter((c) => good[c] === 0);
    if (empty.length !== 1) continue;
    if (u < n && pos[u + 1] === -1 && solution[empty[0]] === u + 1) {
      return { cell: empty[0], value: u + 1, reason: { kind: 'only-neighbour', from: u, value: u + 1 } };
    }
    if (u > 1 && pos[u - 1] === -1 && solution[empty[0]] === u - 1) {
      return { cell: empty[0], value: u - 1, reason: { kind: 'only-neighbour', from: u, value: u - 1 } };
    }
  }
  const can = (c: number, v: number) => {
    if (v > 1 && pos[v - 1] !== -1 && dist[c * m + pos[v - 1]] !== 1) return false;
    if (v < n && pos[v + 1] !== -1 && dist[c * m + pos[v + 1]] !== 1) return false;
    for (let lo = v - 1; lo >= 1; lo--) if (pos[lo] !== -1) { if (dist[pos[lo] * m + c] > v - lo) return false; break; }
    for (let hi = v + 1; hi <= n; hi++) if (pos[hi] !== -1) { if (dist[c * m + pos[hi]] > hi - v) return false; break; }
    return true;
  };
  for (let v = 1; v <= n; v++) {
    if (pos[v] !== -1) continue;
    const cands = [];
    for (let c = 0; c < m; c++) if (good[c] === 0 && can(c, v)) cands.push(c);
    if (cands.length === 1 && solution[cands[0]] === v) return { cell: cands[0], value: v, reason: { kind: 'only-spot', value: v } };
  }
  for (let c = 0; c < m; c++) {
    if (good[c] !== 0) continue;
    const cands = [];
    for (let v = 1; v <= n; v++) if (pos[v] === -1 && can(c, v)) cands.push(v);
    if (cands.length === 1 && solution[c] === cands[0]) return { cell: c, value: cands[0], reason: { kind: 'only-value', value: cands[0] } };
  }
  const bad = findWrongCells(board, cells);
  if (bad.length > 0) return { cell: bad[0], value: solution[bad[0]], reason: { kind: 'fix', value: solution[bad[0]] } };
  for (let v = 1; v <= n; v++) {
    if (pos[v] === -1 && ((v > 1 && pos[v - 1] !== -1) || (v < n && pos[v + 1] !== -1))) {
      return { cell: solPos[v], value: v, reason: { kind: 'next-step', value: v } };
    }
  }
  return { cell: solPos[1], value: 1, reason: { kind: 'next-step', value: 1 } };
}

export const scoreFor = (level: LevelId, elapsedMs: number, checksUsed: number, hintsUsed: number): number =>
  Math.max(50, LEVELS[level].baseScore - Math.floor(elapsedMs / 1000) - checksUsed * 40 - hintsUsed * 80);

export interface SavedRound {
  readonly level: LevelId;
  readonly seed: number;
  readonly elapsedMs: number;
  readonly checksUsed: number;
  readonly hintsUsed: number;
  readonly cells: number[];
}

export function encodeSave(s: SavedRound): string {
  const str = s.cells.map((v) => (v < 0 ? '-' : ALPHABET[v] ?? '0')).join('');
  return ['1', LEVELS[s.level].code, s.seed.toString(36), Math.max(0, Math.round(s.elapsedMs)).toString(36),
    String(s.checksUsed), String(s.hintsUsed), str].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; board: Board } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 7 || parts[0] !== '1') return null;
  const level = CODE_TO_LEVEL[parts[1]];
  if (!level || !/^[0-9a-z]+$/.test(parts[2]) || !/^[0-9a-z]+$/.test(parts[3])) return null;
  if (!/^\d+$/.test(parts[4]) || !/^\d+$/.test(parts[5])) return null;
  const seed = parseInt(parts[2], 36), elapsedMs = parseInt(parts[3], 36);
  const checksUsed = Number(parts[4]), hintsUsed = Number(parts[5]);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff || !Number.isSafeInteger(elapsedMs)) return null;
  if (checksUsed > 999 || hintsUsed > 999) return null;
  const board = generateBoard(level, seed);
  const raw = parts[6];
  if (raw.length !== board.size * board.size) return null;
  const cells: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (board.holes[i]) { if (ch !== '-') return null; cells.push(-1); continue; }
    const v = ALPHABET.indexOf(ch);
    if (v < 0 || v > board.stones) return null;
    if (board.givens[i] > 0 && v !== board.givens[i]) return null;
    if (v > 0) { if (seen.has(v)) return null; seen.add(v); }
    cells.push(v);
  }
  return { saved: { level, seed, elapsedMs, checksUsed, hintsUsed, cells }, board };
}
