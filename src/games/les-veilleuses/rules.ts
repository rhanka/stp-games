export type LevelId = 'facile' | 'moyen' | 'difficile';
export type MotifId = 'whale' | 'comet' | 'fig';
export type CellMark = 0 | 1 | 2; // 0 empty, 1 lamp, 2 cross

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly size: number;
  readonly motif: MotifId;
  readonly minWalls: number;
  readonly maxWalls: number;
  readonly maxClueRatio: number;
}
export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', size: 6, motif: 'whale', minWalls: 7, maxWalls: 9, maxClueRatio: 1.0 },
  moyen: { code: 'm', size: 7, motif: 'comet', minWalls: 10, maxWalls: 13, maxClueRatio: 0.72 },
  difficile: { code: 'd', size: 8, motif: 'fig', minWalls: 13, maxWalls: 16, maxClueRatio: 0.56 },
};
const DIRS4: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export interface BoardMeta {
  readonly adj: readonly (readonly number[])[];
  readonly sight: readonly (readonly number[])[];
  readonly peers: readonly (readonly number[])[];
}
export interface Board extends BoardMeta {
  readonly level: LevelId;
  readonly seed: number;
  readonly size: number;
  readonly motif: MotifId;
  readonly walls: readonly boolean[];
  readonly clues: readonly number[]; // -1 free or unnumbered wall, 0..4 clue
  readonly solution: readonly CellMark[];
}
export type HintReason =
  | { readonly kind: 'remove-lamp' | 'need-lamp' | 'already-lit' | 'only-self' | 'only-light' | 'wall-conflict' | 'deduce-lamp' }
  | { readonly kind: 'wall-zero' | 'wall-full' }
  | { readonly kind: 'wall-exact'; readonly clue: number; readonly open: number };
export interface Hint { readonly cell: number; readonly mark: CellMark; readonly reason: HintReason }
export interface SolveResult { readonly count: number; readonly aborted: boolean; readonly solution: CellMark[] | null }
export const MAX_UNDO_GROUPS = 64;
export const MAX_UNDO_EDITS = 256;
export interface SavedEdit { readonly cell: number; readonly prev: CellMark }
export interface SavedRound {
  readonly level: LevelId;
  readonly seed: number;
  readonly elapsedMs: number;
  readonly hintsUsed: number;
  readonly marks: CellMark[];
  readonly history: SavedEdit[][];
}
export type BestTimes = Partial<Record<LevelId, number>>;

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBoardMeta(size: number, walls: readonly boolean[]): BoardMeta {
  const m = size * size;
  const adj: number[][] = Array.from({ length: m }, () => []);
  const sight: number[][] = Array.from({ length: m }, () => []);
  const peers: number[][] = Array.from({ length: m }, () => []);
  for (let i = 0; i < m; i++) {
    const r = Math.floor(i / size), c = i % size;
    for (const [dx, dy] of DIRS4) {
      const nr = r + dy, nc = c + dx;
      if (nr >= 0 && nr < size && nc >= 0 && nc < size && !walls[nr * size + nc]) adj[i].push(nr * size + nc);
    }
    if (walls[i]) continue;
    sight[i].push(i);
    for (const [dx, dy] of DIRS4) {
      let nr = r + dy, nc = c + dx;
      while (nr >= 0 && nr < size && nc >= 0 && nc < size && !walls[nr * size + nc]) {
        const j = nr * size + nc;
        sight[i].push(j); peers[i].push(j);
        nr += dy; nc += dx;
      }
    }
  }
  return { adj, sight, peers };
}

export function countSolutions(
  size: number, walls: readonly boolean[], clues: readonly number[], limit = 2, maxSteps = 1200, pre?: BoardMeta,
): SolveResult {
  const m = size * size;
  const { adj, sight, peers } = pre ?? buildBoardMeta(size, walls);
  const state = new Int8Array(m);
  const lit = new Int8Array(m);
  const trail: number[] = [];
  for (let i = 0; i < m; i++) if (walls[i]) state[i] = -1;
  const placeLamp = (c: number): boolean => {
    if (state[c] === 1) return true;
    if (state[c] !== 0 || lit[c] > 0) return false;
    state[c] = 1; trail.push(c);
    for (const s of sight[c]) lit[s]++;
    for (const p of peers[c]) if (state[p] === 0) { state[p] = 2; trail.push(p); }
    return true;
  };
  const placeCross = (c: number): boolean => {
    if (state[c] === 1) return false;
    if (state[c] === 0) { state[c] = 2; trail.push(c); }
    return true;
  };
  const undoTo = (mark: number) => {
    while (trail.length > mark) {
      const c = trail.pop()!;
      if (state[c] === 1) for (const s of sight[c]) lit[s]--;
      state[c] = 0;
    }
  };
  const propagate = (): boolean => {
    let changed = true;
    while (changed) {
      changed = false;
      for (let w = 0; w < m; w++) {
        const k = clues[w];
        if (k < 0) continue;
        let lamps = 0, open = 0;
        for (const n of adj[w]) {
          if (state[n] === 1) lamps++;
          else if (state[n] === 0 && lit[n] === 0) open++;
        }
        if (lamps > k || lamps + open < k) return false;
        if (lamps === k) {
          for (const n of adj[w]) if (state[n] === 0) { placeCross(n); changed = true; }
        } else if (lamps + open === k) {
          for (const n of adj[w]) if (state[n] === 0 && lit[n] === 0) { if (!placeLamp(n)) return false; changed = true; }
        }
      }
      for (let t = 0; t < m; t++) {
        if (walls[t] || lit[t] > 0) continue;
        let cnt = 0, only = -1;
        for (const s of sight[t]) if (state[s] === 0 && lit[s] === 0) { only = s; if (++cnt > 1) break; }
        if (cnt === 0) return false;
        if (cnt === 1) { if (!placeLamp(only)) return false; changed = true; }
      }
    }
    return true;
  };
  let count = 0, steps = 0, aborted = false;
  let solution: CellMark[] | null = null;
  const search = () => {
    if (count >= limit || aborted) return;
    if (++steps > maxSteps) { aborted = true; return; }
    const mark = trail.length;
    if (!propagate()) { undoTo(mark); return; }
    let pick = -1, bestDeg = m + 1;
    for (let t = 0; t < m; t++) {
      if (walls[t] || lit[t] > 0) continue;
      let deg = 0, first = -1;
      for (const s of sight[t]) if (state[s] === 0 && lit[s] === 0) { if (first < 0) first = s; deg++; }
      if (deg === 0) { undoTo(mark); return; }
      if (deg < bestDeg) { bestDeg = deg; pick = first; if (deg === 2) break; }
    }
    if (pick < 0) {
      for (let w = 0; w < m; w++) {
        if (clues[w] < 0) continue;
        let lamps = 0;
        for (const n of adj[w]) if (state[n] === 1) lamps++;
        if (lamps !== clues[w]) { undoTo(mark); return; }
      }
      count++;
      if (!solution) solution = Array.from(state, (v) => (v === 1 ? 1 : v === -1 ? 0 : 2));
      undoTo(mark);
      return;
    }
    const m1 = trail.length;
    if (placeLamp(pick)) search();
    undoTo(m1);
    if (count < limit && !aborted) {
      const m2 = trail.length;
      if (placeCross(pick)) search();
      undoTo(m2);
    }
    undoTo(mark);
  };
  search();
  return { count, aborted, solution };
}

export function solvedBySimpleRules(size: number, walls: readonly boolean[], clues: readonly number[], pre?: BoardMeta): boolean {
  const m = size * size;
  const { adj, sight, peers } = pre ?? buildBoardMeta(size, walls);
  const state = new Int8Array(m);
  const lit = new Int8Array(m);
  const setLamp = (c: number) => {
    state[c] = 1;
    for (const s of sight[c]) lit[s]++;
    for (const p of peers[c]) if (state[p] === 0) state[p] = 2;
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (let w = 0; w < m; w++) {
      const k = clues[w];
      if (k < 0) continue;
      let lamps = 0, open = 0;
      for (const n of adj[w]) { if (state[n] === 1) lamps++; else if (state[n] === 0 && lit[n] === 0) open++; }
      if (lamps === k) {
        for (const n of adj[w]) if (state[n] === 0) { state[n] = 2; changed = true; }
      } else if (lamps + open === k) {
        for (const n of adj[w]) if (state[n] === 0 && lit[n] === 0) { setLamp(n); changed = true; }
      }
    }
    for (let t = 0; t < m; t++) {
      if (walls[t] || lit[t] > 0) continue;
      let cnt = 0, only = -1;
      for (const s of sight[t]) if (state[s] === 0 && lit[s] === 0) { only = s; if (++cnt > 1) break; }
      if (cnt === 1) { setLamp(only); changed = true; }
    }
  }
  for (let i = 0; i < m; i++) {
    if (!walls[i] && lit[i] === 0) return false;
    if (clues[i] >= 0) {
      let lamps = 0;
      for (const n of adj[i]) if (state[n] === 1) lamps++;
      if (lamps !== clues[i]) return false;
    }
  }
  return true;
}

// Verified unique fallback boards: [row, col, clue] (-1 = unnumbered wall), and lamp [row, col].
const FALLBACK_WALLS: Readonly<Record<LevelId, readonly (readonly [number, number, number])[]>> = {
  facile: [[0, 3, 3], [1, 1, 2], [1, 5, 1], [2, 4, 2], [3, 0, 1], [3, 2, 0], [4, 3, 0], [5, 1, 1]],
  moyen: [[0, 3, 3], [1, 1, 2], [1, 5, 2], [2, 4, 2], [3, 0, 1], [3, 2, 0], [3, 6, 1], [4, 3, 1], [5, 1, 1], [5, 5, 1], [6, 2, 1]],
  difficile: [[0, 3, 3], [1, 1, 2], [1, 5, 2], [2, 4, 2], [3, 0, 1], [3, 2, 0], [3, 6, 1], [3, 7, -1],
    [4, 3, 1], [5, 1, 1], [5, 5, 1], [6, 2, -1], [7, 6, 1]],
};
const FALLBACK_LAMPS: Readonly<Record<LevelId, readonly (readonly [number, number])[]>> = {
  facile: [[0, 2], [0, 4], [1, 0], [1, 3], [2, 1], [2, 5], [3, 4], [4, 0], [5, 2]],
  moyen: [[0, 2], [0, 4], [1, 0], [1, 3], [1, 6], [2, 1], [2, 5], [3, 4], [4, 0], [4, 6], [5, 3], [6, 1], [6, 5]],
  difficile: [[0, 2], [0, 4], [1, 0], [1, 3], [1, 6], [2, 1], [2, 5], [3, 4], [4, 0], [4, 6], [5, 3], [6, 1], [6, 5], [7, 2], [7, 7]],
};

function makeFallback(level: LevelId, seed: number, rng: (() => number) | null): Board {
  const { size, motif } = LEVELS[level];
  const m = size * size;
  const flip = rng ? rng() < 0.5 : false;
  const rot = rng ? Math.floor(rng() * 4) : 0;
  const xf = (r: number, c: number): number => {
    let nr = r, nc = flip ? size - 1 - c : c;
    for (let k = 0; k < rot; k++) { const t = nc; nc = size - 1 - nr; nr = t; }
    return nr * size + nc;
  };
  const walls = Array<boolean>(m).fill(false);
  const clues = Array<number>(m).fill(-1);
  const solution = Array<CellMark>(m).fill(2);
  for (const [r, c, k] of FALLBACK_WALLS[level]) { const i = xf(r, c); walls[i] = true; clues[i] = k; solution[i] = 0; }
  for (const [r, c] of FALLBACK_LAMPS[level]) solution[xf(r, c)] = 1;
  return { level, seed, size, motif, walls, clues, solution, ...buildBoardMeta(size, walls) };
}

export const tutorialBoard = (): Board => makeFallback('facile', 1, null);

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
}

export function generateBoard(level: LevelId, seed: number): Board {
  const cfg = LEVELS[level];
  const { size, motif } = cfg;
  const m = size * size;
  const rng = mulberry32(seed);
  let budget = 8000;
  for (let attempt = 0; attempt < 18 && budget > 300; attempt++) {
    const walls = Array<boolean>(m).fill(false);
    const target = cfg.minWalls + Math.floor(rng() * (cfg.maxWalls - cfg.minWalls + 1));
    const order = Array.from({ length: m }, (_, i) => i);
    shuffle(order, rng);
    let placed = 0;
    for (const idx of order) {
      if (placed >= target) break;
      const r = Math.floor(idx / size), c = idx % size;
      const mir = (size - 1 - r) * size + (size - 1 - c);
      if (walls[idx] || (idx !== mir && walls[mir])) continue;
      let adjWalls = 0;
      for (const [dx, dy] of DIRS4) {
        const nr = r + dy, nc = c + dx;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && walls[nr * size + nc]) adjWalls++;
      }
      if (adjWalls > 1 && rng() < 0.7) continue;
      walls[idx] = true; placed++;
      if (idx !== mir && placed < target && rng() < 0.65) { walls[mir] = true; placed++; }
    }
    const meta = buildBoardMeta(size, walls);
    const free = Array.from({ length: m }, (_, i) => i).filter((i) => !walls[i]);
    if (free.some((i) => meta.adj[i].length === 0)) continue;
    shuffle(free, rng);
    const lit = new Uint8Array(m);
    const solution = Array<CellMark>(m).fill(0);
    for (const i of free) {
      if (lit[i]) { solution[i] = 2; continue; }
      solution[i] = 1;
      for (const s of meta.sight[i]) lit[s] = 1;
    }
    const wallCells = Array.from({ length: m }, (_, i) => i).filter((i) => walls[i]);
    const clues = Array<number>(m).fill(-1);
    for (const w of wallCells) {
      let n = 0;
      for (const nb of meta.adj[w]) if (solution[nb] === 1) n++;
      clues[w] = n;
    }
    const check = countSolutions(size, walls, clues, 2, Math.min(500, budget), meta);
    budget -= 160;
    if (check.count !== 1 || check.aborted) continue;
    if (level === 'facile' && !solvedBySimpleRules(size, walls, clues, meta)) continue;
    shuffle(wallCells, rng);
    const minClues = Math.floor(wallCells.length * (level === 'facile' ? 0.6 : level === 'moyen' ? 0.45 : 0.35));
    let kept = wallCells.length;
    for (const w of wallCells) {
      if (budget <= 150 || kept <= minClues) break;
      const prev = clues[w];
      clues[w] = -1;
      const res = countSolutions(size, walls, clues, 2, Math.min(350, budget), meta);
      budget -= 80;
      const ok = res.count === 1 && !res.aborted && (level !== 'facile' || solvedBySimpleRules(size, walls, clues, meta));
      if (ok) kept--; else clues[w] = prev;
    }
    if (kept <= Math.ceil(wallCells.length * cfg.maxClueRatio)) {
      return { level, seed, size, motif, walls, clues, solution, ...meta };
    }
  }
  return makeFallback(level, seed, rng);
}

export function computeLight(board: Board, marks: readonly CellMark[], out: Uint8Array): void {
  out.fill(0);
  for (let i = 0; i < board.size * board.size; i++) {
    if (marks[i] === 1) for (const s of board.sight[i]) out[s] = 1;
  }
}

export function findConflicts(board: Board, marks: readonly CellMark[]): { cells: Set<number>; pairs: [number, number][] } {
  const cells = new Set<number>();
  const pairs: [number, number][] = [];
  for (let i = 0; i < board.size * board.size; i++) {
    if (marks[i] !== 1) continue;
    for (const p of board.peers[i]) if (p > i && marks[p] === 1) { cells.add(i); cells.add(p); pairs.push([i, p]); }
  }
  return { cells, pairs };
}

export function wallStatus(board: Board, marks: readonly CellMark[], w: number): -1 | 0 | 1 {
  const clue = board.clues[w];
  if (clue < 0) return 0;
  let lamps = 0;
  for (const n of board.adj[w]) if (marks[n] === 1) lamps++;
  return lamps > clue ? -1 : lamps === clue ? 1 : 0;
}

export function isSolved(board: Board, marks: readonly CellMark[]): boolean {
  const m = board.size * board.size;
  const lit = new Uint8Array(m);
  computeLight(board, marks, lit);
  for (let i = 0; i < m; i++) {
    if (board.walls[i]) { if (board.clues[i] >= 0 && wallStatus(board, marks, i) !== 1) return false; continue; }
    if (!lit[i]) return false;
    if (marks[i] === 1) for (const p of board.peers[i]) if (marks[p] === 1) return false;
  }
  return true;
}

export function findHint(board: Board, marks: readonly CellMark[]): Hint {
  const m = board.size * board.size;
  const { adj, sight, solution, clues, walls } = board;
  for (let i = 0; i < m; i++) {
    if (marks[i] === 1 && solution[i] !== 1) return { cell: i, mark: 2, reason: { kind: 'remove-lamp' } };
    if (marks[i] === 2 && solution[i] === 1) return { cell: i, mark: 1, reason: { kind: 'need-lamp' } };
  }
  const lit = new Uint8Array(m);
  computeLight(board, marks, lit);
  for (let w = 0; w < m; w++) {
    const k = clues[w];
    if (k < 0) continue;
    let lamps = 0, open = 0, first = -1;
    for (const n of adj[w]) {
      if (marks[n] === 1) lamps++;
      else if (marks[n] === 0 && !lit[n]) { if (first < 0) first = n; open++; }
    }
    if (open > 0 && lamps + open === k) return { cell: first, mark: 1, reason: { kind: 'wall-exact', clue: k, open } };
  }
  for (let t = 0; t < m; t++) {
    if (walls[t] || lit[t]) continue;
    let cnt = 0, only = -1;
    for (const s of sight[t]) if (marks[s] === 0 && !lit[s]) { only = s; if (++cnt > 1) break; }
    if (cnt === 1) return { cell: only, mark: 1, reason: { kind: only === t ? 'only-self' : 'only-light' } };
  }
  for (let w = 0; w < m; w++) {
    const k = clues[w];
    if (k < 0) continue;
    let lamps = 0, first = -1;
    for (const n of adj[w]) { if (marks[n] === 1) lamps++; else if (marks[n] === 0 && first < 0) first = n; }
    if (lamps === k && first >= 0) return { cell: first, mark: 2, reason: { kind: k === 0 ? 'wall-zero' : 'wall-full' } };
  }
  for (let u = 0; u < m; u++) {
    if (walls[u] || marks[u] !== 0 || lit[u]) continue;
    for (let w = 0; w < m; w++) {
      const k = clues[w];
      if (k <= 0 || adj[w].includes(u)) continue;
      let lamps = 0, open = 0, blocked = 0;
      for (const n of adj[w]) {
        if (marks[n] === 1) lamps++;
        else if (marks[n] === 0 && !lit[n]) { open++; if (sight[u].includes(n)) blocked++; }
      }
      if (blocked > 0 && lamps + open - blocked < k) return { cell: u, mark: 2, reason: { kind: 'wall-conflict' } };
    }
  }
  for (let i = 0; i < m; i++) {
    if (!walls[i] && marks[i] === 0 && lit[i]) return { cell: i, mark: 2, reason: { kind: 'already-lit' } };
  }
  for (let i = 0; i < m; i++) if (!walls[i] && marks[i] === 0 && solution[i] === 1) return { cell: i, mark: 1, reason: { kind: 'deduce-lamp' } };
  return { cell: walls.findIndex((v, i) => !v && marks[i] !== solution[i]), mark: 2, reason: { kind: 'already-lit' } };
}

// Returns a palette index (0..15) for the mosaic tile at (x, y) in [0, 1] x [0, 1].
export function sampleMotif(motif: MotifId, x: number, y: number): number {
  if (motif === 'whale') {
    if (y > 0.84) return Math.sin(x * 20) > 0.35 ? 2 : 0;
    const dx = (x - 0.43) / 0.30, dy = (y - 0.56) / 0.18, d = dx * dx + dy * dy;
    if (d <= 1) {
      if (Math.hypot(x - 0.26, y - 0.54) < 0.042) return 5;
      if (y < 0.59) return y < 0.45 ? 4 : 3;
      return 6;
    }
    if (x >= 0.70 && x <= 0.92 && Math.abs(y - 0.48) < 0.06 + (x - 0.70) * 0.85 && !(x > 0.83 && Math.abs(y - 0.48) < 0.055)) return 3;
    if (y < 0.34 && ((Math.hypot(x - 0.28, y - 0.27) < 0.055) || (Math.hypot(x - 0.21, y - 0.19) < 0.04)
      || (Math.hypot(x - 0.35, y - 0.19) < 0.04))) return 6;
    return Math.sin(x * 16 + y * 10) > 0.55 ? 2 : 1;
  }
  if (motif === 'comet') {
    if (y > 0.84) return 10;
    const r = Math.hypot(x - 0.73, y - 0.29);
    if (r < 0.075) return 9;
    if (r < 0.13) return 8;
    const tx = 0.73 - x, ty = y - 0.29;
    const u = tx * 0.76 + ty * 0.65, v = Math.abs(-tx * 0.65 + ty * 0.76);
    if (u > 0 && u < 0.85 && v < 0.03 + u * 0.16) return v < 0.025 + u * 0.055 ? 8 : v < 0.03 + u * 0.11 ? 11 : 10;
    const h = Math.sin(Math.floor(x * 13) * 12.9 + Math.floor(y * 13) * 78.2) * 43758.5;
    return h - Math.floor(h) > 0.91 ? 9 : 7;
  }
  if (y > 0.78 + Math.sin(x * 5) * 0.035) return 13;
  if (Math.abs(x - 0.50) < (y > 0.70 ? 0.095 : 0.062) && y >= 0.44 && y <= 0.83) return 12;
  const inCrown = ((x - 0.50) / 0.27) ** 2 + ((y - 0.30) / 0.19) ** 2 <= 1
    || ((x - 0.30) / 0.20) ** 2 + ((y - 0.42) / 0.17) ** 2 <= 1
    || ((x - 0.70) / 0.20) ** 2 + ((y - 0.42) / 0.17) ** 2 <= 1;
  if (inCrown) {
    if (Math.hypot(x - 0.34, y - 0.38) < 0.052 || Math.hypot(x - 0.62, y - 0.30) < 0.052
      || Math.hypot(x - 0.49, y - 0.45) < 0.052 || Math.hypot(x - 0.72, y - 0.46) < 0.052) return 14;
    return y < 0.30 ? 15 : 13;
  }
  return 6;
}

export function encodeSave(s: SavedRound): string {
  const raw = s.marks.map(String).join('');
  const kept: SavedEdit[][] = [];
  let total = 0;
  for (let i = s.history.length - 1; i >= 0 && kept.length < MAX_UNDO_GROUPS; i--) {
    const g = s.history[i];
    if (!g.length || total + g.length > MAX_UNDO_EDITS) break;
    kept.push(g);
    total += g.length;
  }
  kept.reverse();
  const hist = kept.map((g) => g.map((e) => `${e.cell}:${e.prev}`).join(',')).join(';');
  return ['1', LEVELS[s.level].code, s.seed.toString(36), Math.max(0, Math.round(s.elapsedMs)).toString(36), String(s.hintsUsed), raw, hist].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; board: Board } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 7 || parts[0] !== '1') return null;
  const level: LevelId | null = parts[1] === 'f' ? 'facile' : parts[1] === 'm' ? 'moyen' : parts[1] === 'd' ? 'difficile' : null;
  if (!level || !/^[0-9a-z]+$/.test(parts[2]) || !/^[0-9a-z]+$/.test(parts[3]) || !/^\d+$/.test(parts[4])) return null;
  const seed = parseInt(parts[2], 36), elapsedMs = parseInt(parts[3], 36), hintsUsed = Number(parts[4]);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff || !Number.isSafeInteger(elapsedMs) || hintsUsed > 999) return null;
  const board = generateBoard(level, seed);
  const raw = parts[5];
  if (raw.length !== board.size * board.size) return null;
  const marks: CellMark[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (board.walls[i]) { if (ch !== '0') return null; marks.push(0); continue; }
    if (ch !== '0' && ch !== '1' && ch !== '2') return null;
    marks.push(Number(ch) as CellMark);
  }
  const history: SavedEdit[][] = [];
  if (parts[6] !== '') {
    const groups = parts[6].split(';');
    if (groups.length > MAX_UNDO_GROUPS) return null;
    let total = 0;
    for (const grp of groups) {
      if (!grp) return null;
      const edits: SavedEdit[] = [];
      for (const tok of grp.split(',')) {
        const m = /^(\d{1,2}):([012])$/.exec(tok);
        if (!m) return null;
        const cell = Number(m[1]), prev = Number(m[2]) as CellMark;
        if (cell >= board.size * board.size || board.walls[cell]) return null;
        if (++total > MAX_UNDO_EDITS) return null;
        edits.push({ cell, prev });
      }
      history.push(edits);
    }
  }
  return { saved: { level, seed, elapsedMs, hintsUsed, marks, history }, board };
}

export function decodeProgress(text: string | undefined): BestTimes {
  const best: BestTimes = {};
  if (!text) return best;
  const parts = text.split('|');
  if (parts.length !== 4 || parts[0] !== '1') return best;
  const keys: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  keys.forEach((k, i) => {
    const raw = parts[i + 1];
    if (/^\d+$/.test(raw)) { const ms = Number(raw); if (Number.isSafeInteger(ms) && ms > 0) best[k] = ms; }
  });
  return best;
}

export function encodeProgress(best: BestTimes): string {
  const keys: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  return ['1', ...keys.map((k) => (best[k] && best[k]! > 0 ? String(Math.round(best[k]!)) : ''))].join('|');
}

export function recordBest(progress: string | undefined, level: LevelId, elapsedMs: number): string {
  const best = decodeProgress(progress);
  const ms = Math.max(1000, Math.round(elapsedMs));
  if (!best[level] || ms < best[level]!) best[level] = ms;
  return encodeProgress(best);
}
