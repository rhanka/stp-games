export type LevelId = 'facile' | 'moyen' | 'difficile';
export type ModeId = 'libre' | 'jour';
export type EdgeState = 0 | 1 | 2; // 0 empty, 1 fence, 2 cross (player note)
export type Difficulty = 0 | 1 | 2; // 0 simple, 1 no early loop, 2 depth-1 supposition
export type HintReason =
  | 'error-fence'
  | 'error-cross'
  | 'clue-full'
  | 'clue-need'
  | 'post-full'
  | 'post-continue'
  | 'post-deadend'
  | 'corner-3'
  | 'corner-1'
  | 'no-loop'
  | 'suppose-on'
  | 'suppose-off';

export const PUZZLES_PER_ROUND = 3;
export const MAX_UNDO = 120;
export const MAX_HINTS = 3;
export const MAX_SAVE_EDITS = 600;

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly size: number;
  readonly diff: Difficulty;
  readonly minRegion: number;
  readonly maxRegion: number;
  readonly minLoop: number;
  readonly maxAttempts: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', size: 5, diff: 0, minRegion: 9, maxRegion: 17, minLoop: 14, maxAttempts: 48 },
  moyen: { code: 'm', size: 6, diff: 1, minRegion: 13, maxRegion: 24, minLoop: 18, maxAttempts: 64 },
  difficile: { code: 'd', size: 7, diff: 2, minRegion: 17, maxRegion: 33, minLoop: 22, maxAttempts: 48 },
};

export const LEVEL_IDS: readonly LevelId[] = ['facile', 'moyen', 'difficile'];

export interface EdgeInfo {
  readonly horiz: boolean;
  readonly r: number;
  readonly c: number;
}

export interface GridTopo {
  readonly size: number;
  readonly numCells: number;
  readonly numPosts: number;
  readonly hCount: number;
  readonly numEdges: number;
  readonly cellEdges: readonly (readonly [number, number, number, number])[];
  readonly postEdges: readonly (readonly number[])[];
  readonly edgePosts: readonly (readonly [number, number])[];
  readonly edgeCells: readonly (readonly number[])[];
  readonly edgeInfo: readonly EdgeInfo[];
}

export interface Puzzle {
  readonly level: LevelId;
  readonly seed: number;
  readonly puzzleIndex: number;
  readonly size: number;
  readonly diff: Difficulty;
  readonly clues: readonly number[]; // -1 = empty, 0..3 = clue
  readonly solution: readonly (0 | 1)[];
  readonly fallback: boolean;
}

export interface SolverStep {
  readonly edge: number;
  readonly value: 0 | 1;
  readonly reason: HintReason;
  readonly clue?: number;
}

export interface Hint {
  readonly edge: number;
  readonly value: 0 | 1;
  readonly isError: boolean;
  readonly reason: HintReason;
  readonly clue?: number;
}

export interface LoopOrder {
  readonly edges: number[];
  readonly posts: number[];
}

export interface SavedEdit {
  readonly edge: number;
  readonly prev: EdgeState;
}

export interface SavedRound {
  readonly level: LevelId;
  readonly mode: ModeId;
  readonly seed: number;
  readonly puzzleIndex: number;
  readonly elapsedMs: number;
  readonly hintsUsed: number;
  readonly starsSum: number;
  readonly edges: EdgeState[];
  readonly history: SavedEdit[][];
  readonly shownErrors?: readonly number[];
}

export interface BestEntry {
  readonly stars: number;
  readonly ms: number;
}

export type BestMap = Partial<Record<LevelId, BestEntry>>;

const TOPO_CACHE: Record<number, GridTopo> = {};

export function hEdgeIndex(size: number, r: number, c: number): number {
  return r * size + c;
}

export function vEdgeIndex(size: number, r: number, c: number): number {
  return (size + 1) * size + r * (size + 1) + c;
}

export function gridTopo(size: number): GridTopo {
  if (TOPO_CACHE[size]) return TOPO_CACHE[size];
  const numCells = size * size;
  const postsPerRow = size + 1;
  const numPosts = postsPerRow * postsPerRow;
  const hCount = (size + 1) * size;
  const vCount = size * (size + 1);
  const numEdges = hCount + vCount;
  const cellEdges: [number, number, number, number][] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      cellEdges.push([
        hEdgeIndex(size, r, c),
        vEdgeIndex(size, r, c + 1),
        hEdgeIndex(size, r + 1, c),
        vEdgeIndex(size, r, c),
      ]);
    }
  }
  const postEdges: number[][] = Array.from({ length: numPosts }, () => []);
  const edgePosts: [number, number][] = new Array(numEdges);
  const edgeCells: number[][] = Array.from({ length: numEdges }, () => []);
  const edgeInfo: EdgeInfo[] = new Array(numEdges);
  for (let r = 0; r <= size; r++) {
    for (let c = 0; c < size; c++) {
      const e = hEdgeIndex(size, r, c);
      const u = r * postsPerRow + c;
      const v = u + 1;
      edgePosts[e] = [u, v];
      postEdges[u].push(e);
      postEdges[v].push(e);
      if (r > 0) edgeCells[e].push((r - 1) * size + c);
      if (r < size) edgeCells[e].push(r * size + c);
      edgeInfo[e] = { horiz: true, r, c };
    }
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size; c++) {
      const e = vEdgeIndex(size, r, c);
      const u = r * postsPerRow + c;
      const v = u + postsPerRow;
      edgePosts[e] = [u, v];
      postEdges[u].push(e);
      postEdges[v].push(e);
      if (c > 0) edgeCells[e].push(r * size + (c - 1));
      if (c < size) edgeCells[e].push(r * size + c);
      edgeInfo[e] = { horiz: false, r, c };
    }
  }
  const topo: GridTopo = { size, numCells, numPosts, hCount, numEdges, cellEdges, postEdges, edgePosts, edgeCells, edgeInfo };
  TOPO_CACHE[size] = topo;
  return topo;
}

export function edgeBetweenPosts(size: number, a: number, b: number): number {
  const w = size + 1;
  const ar = (a / w) | 0;
  const ac = a % w;
  const br = (b / w) | 0;
  const bc = b % w;
  if (ar === br && Math.abs(ac - bc) === 1) return hEdgeIndex(size, ar, Math.min(ac, bc));
  if (ac === bc && Math.abs(ar - br) === 1) return vEdgeIndex(size, Math.min(ar, br), ac);
  return -1;
}

/** Orthogonal post steps from post `a` to post `b` (excluding `a`): straight line when aligned, cell-crossing segment on a diagonal. */
export function postPathBetween(size: number, a: number, b: number): number[] {
  if (a === b) return [];
  const rev = a > b;
  const start = rev ? b : a;
  const end = rev ? a : b;
  const w = size + 1;
  let r = (start / w) | 0;
  let c = start % w;
  const br = (end / w) | 0;
  const bc = end % w;
  const dr = br - r;
  const dc = bc - c;
  const sr = Math.sign(dr);
  const sc = Math.sign(dc);
  const absR = Math.abs(dr);
  const absC = Math.abs(dc);
  const path: number[] = [];
  if (rev) path.push(start);
  if (dr === 0 || dc === 0) {
    const steps = absR + absC;
    for (let i = 1; i <= steps; i++) {
      r += sr;
      c += sc;
      path.push(r * w + c);
    }
  } else {
    let k = 1;
    let m = 1;
    while (k <= absC || m <= absR) {
      const lhs = k * absR;
      const rhs = m * absC;
      if (k <= absC && (m > absR || lhs < rhs)) {
        c += sc;
        k++;
        path.push(r * w + c);
      } else if (m <= absR && (k > absC || rhs < lhs)) {
        r += sr;
        m++;
        path.push(r * w + c);
      } else {
        c += sc;
        k++;
        path.push(r * w + c);
        r += sr;
        m++;
        path.push(r * w + c);
      }
    }
  }
  if (rev) {
    path.pop();
    path.reverse();
  }
  return path;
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

export function dailySeed(date: Date = new Date()): number {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  const key = y * 10000 + m * 100 + d;
  return (Math.imul(key, 0x9e3779b1) >>> 0) % 0x7ffffffd + 1;
}

export function starsForHints(hintsUsed: number): number {
  if (hintsUsed <= 0) return 3;
  if (hintsUsed === 1) return 2;
  return 1;
}

export function parseClues(text: string): number[] {
  const out: number[] = new Array(text.length);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out[i] = ch === '.' ? -1 : Number(ch);
  }
  return out;
}

export function cellFenceCount(topo: GridTopo, edges: readonly EdgeState[], cell: number): number {
  const es = topo.cellEdges[cell];
  let n = 0;
  for (let i = 0; i < 4; i++) if (edges[es[i]] === 1) n++;
  return n;
}

export function isSolved(puzzle: Pick<Puzzle, 'size' | 'clues'>, edges: readonly (EdgeState | 0 | 1)[]): boolean {
  const topo = gridTopo(puzzle.size);
  for (let c = 0; c < topo.numCells; c++) {
    const clue = puzzle.clues[c];
    if (clue < 0) continue;
    const es = topo.cellEdges[c];
    let cnt = 0;
    for (let i = 0; i < 4; i++) if (edges[es[i]] === 1) cnt++;
    if (cnt !== clue) return false;
  }
  let totalOn = 0;
  let startPost = -1;
  for (let e = 0; e < topo.numEdges; e++) {
    if (edges[e] === 1) {
      totalOn++;
      if (startPost < 0) startPost = topo.edgePosts[e][0];
    }
  }
  if (totalOn === 0 || startPost < 0) return false;
  for (let p = 0; p < topo.numPosts; p++) {
    const es = topo.postEdges[p];
    let deg = 0;
    for (let i = 0; i < es.length; i++) if (edges[es[i]] === 1) deg++;
    if (deg !== 0 && deg !== 2) return false;
  }
  let prevEdge = -1;
  let cur = startPost;
  let walked = 0;
  while (walked <= totalOn) {
    const es = topo.postEdges[cur];
    let nextEdge = -1;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e !== prevEdge && edges[e] === 1) { nextEdge = e; break; }
    }
    if (nextEdge < 0) return false;
    walked++;
    const [u, v] = topo.edgePosts[nextEdge];
    cur = u === cur ? v : u;
    prevEdge = nextEdge;
    if (cur === startPost) return walked === totalOn;
  }
  return false;
}

export function computeLoopOrder(size: number, edges: readonly (EdgeState | 0 | 1)[], startEdge = -1): LoopOrder {
  const topo = gridTopo(size);
  let first = startEdge >= 0 && edges[startEdge] === 1 ? startEdge : -1;
  if (first < 0) {
    for (let e = 0; e < topo.numEdges; e++) if (edges[e] === 1) { first = e; break; }
  }
  if (first < 0) return { edges: [], posts: [] };
  const orderEdges: number[] = [first];
  const [p0, p1] = topo.edgePosts[first];
  const orderPosts: number[] = [p0];
  let prevEdge = first;
  let cur = p1;
  const max = topo.numEdges;
  while (cur !== p0 && orderEdges.length < max) {
    orderPosts.push(cur);
    const es = topo.postEdges[cur];
    let nextEdge = -1;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e !== prevEdge && edges[e] === 1) { nextEdge = e; break; }
    }
    if (nextEdge < 0) break;
    orderEdges.push(nextEdge);
    const [u, v] = topo.edgePosts[nextEdge];
    cur = u === cur ? v : u;
    prevEdge = nextEdge;
  }
  return { edges: orderEdges, posts: orderPosts };
}

export function computeInsideRegion(size: number, edges: readonly (EdgeState | 0 | 1)[]): Uint8Array {
  const inside = new Uint8Array(size * size);
  for (let r = 0; r < size; r++) {
    let crossings = 0;
    for (let c = 0; c < size; c++) {
      if (edges[vEdgeIndex(size, r, c)] === 1) crossings++;
      if ((crossings & 1) === 1) inside[r * size + c] = 1;
    }
  }
  return inside;
}

function cellHasEdge(topo: GridTopo, cell: number, edge: number): boolean {
  const es = topo.cellEdges[cell];
  return es[0] === edge || es[1] === edge || es[2] === edge || es[3] === edge;
}

function checkNoPrematureLoop(topo: GridTopo, clues: readonly number[], state: Int8Array, edge: number, totalOn: number): boolean {
  const [u, v] = topo.edgePosts[edge];
  let prevEdge = -1;
  let cur = u;
  let steps = 0;
  const limit = topo.numEdges;
  while (steps <= limit) {
    const es = topo.postEdges[cur];
    let nextEdge = -1;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e !== prevEdge && state[e] === 1) { nextEdge = e; break; }
    }
    if (nextEdge < 0) return false;
    steps++;
    const [a, b] = topo.edgePosts[nextEdge];
    cur = a === cur ? b : a;
    prevEdge = nextEdge;
    if (cur === v) break;
    if (cur === u) return false;
  }
  if (cur !== v) return false;
  if (totalOn > steps) return true;
  for (let c = 0; c < topo.numCells; c++) {
    const clue = clues[c];
    if (clue < 0) continue;
    const es = topo.cellEdges[c];
    let on = 0;
    for (let i = 0; i < 4; i++) if (state[es[i]] === 1) on++;
    if (cellHasEdge(topo, c, edge)) on++;
    if (on < clue) return true;
  }
  return false;
}

function hasIllegalClosedLoop(topo: GridTopo, clues: readonly number[], state: Int8Array, startPost: number, totalOn: number): boolean {
  let prevEdge = -1;
  let cur = startPost;
  let walked = 0;
  const limit = topo.numEdges;
  while (walked <= limit) {
    const es = topo.postEdges[cur];
    let nextEdge = -1;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e !== prevEdge && state[e] === 1) { nextEdge = e; break; }
    }
    if (nextEdge < 0) return false;
    walked++;
    const [a, b] = topo.edgePosts[nextEdge];
    cur = a === cur ? b : a;
    prevEdge = nextEdge;
    if (cur === startPost) {
      if (walked < totalOn) return true;
      for (let c = 0; c < topo.numCells; c++) {
        const clue = clues[c];
        if (clue < 0) continue;
        const es2 = topo.cellEdges[c];
        let on = 0;
        for (let i = 0; i < 4; i++) if (state[es2[i]] === 1) on++;
        if (on !== clue) return true;
      }
      return false;
    }
  }
  return false;
}

function countOnEdges(state: Int8Array): number {
  let n = 0;
  for (let i = 0; i < state.length; i++) if (state[i] === 1) n++;
  return n;
}

function allDecided(state: Int8Array): boolean {
  for (let i = 0; i < state.length; i++) if (state[i] === -1) return false;
  return true;
}

function stateValidFinal(topo: GridTopo, clues: readonly number[], state: Int8Array): boolean {
  for (let c = 0; c < topo.numCells; c++) {
    const clue = clues[c];
    if (clue < 0) continue;
    const es = topo.cellEdges[c];
    let on = 0;
    for (let i = 0; i < 4; i++) if (state[es[i]] === 1) on++;
    if (on !== clue) return false;
  }
  let totalOn = 0;
  let startPost = -1;
  for (let e = 0; e < topo.numEdges; e++) {
    if (state[e] === 1) {
      totalOn++;
      if (startPost < 0) startPost = topo.edgePosts[e][0];
    }
  }
  if (totalOn === 0 || startPost < 0) return false;
  for (let p = 0; p < topo.numPosts; p++) {
    const es = topo.postEdges[p];
    let deg = 0;
    for (let i = 0; i < es.length; i++) if (state[es[i]] === 1) deg++;
    if (deg !== 0 && deg !== 2) return false;
  }
  return !hasIllegalClosedLoop(topo, clues, state, startPost, totalOn);
}

function propagateAll(topo: GridTopo, clues: readonly number[], state: Int8Array, allowNoLoop: boolean): boolean {
  let totalOn = countOnEdges(state);
  const postOn = new Uint8Array(topo.numPosts);
  const postUnk = new Uint8Array(topo.numPosts);
  for (let e = 0; e < topo.numEdges; e++) {
    const [u, v] = topo.edgePosts[e];
    if (state[e] === 1) { postOn[u]++; postOn[v]++; }
    else if (state[e] === -1) { postUnk[u]++; postUnk[v]++; }
  }
  const setEdge = (e: number, val: 0 | 1): boolean => {
    if (state[e] === val) return true;
    if (state[e] !== -1) return false;
    state[e] = val;
    const [u, v] = topo.edgePosts[e];
    postUnk[u]--; postUnk[v]--;
    if (val === 1) {
      postOn[u]++; postOn[v]++;
      totalOn++;
      if (postOn[u] > 2 || postOn[v] > 2) return false;
      if (postOn[u] === 2 && hasIllegalClosedLoop(topo, clues, state, u, totalOn)) return false;
      if (postOn[v] === 2 && postOn[u] !== 2 && hasIllegalClosedLoop(topo, clues, state, v, totalOn)) return false;
    }
    return true;
  };
  let changed = true;
  while (changed) {
    changed = false;
    for (let c = 0; c < topo.numCells; c++) {
      const clue = clues[c];
      if (clue < 0) continue;
      const es = topo.cellEdges[c];
      let on = 0;
      let unk = 0;
      for (let i = 0; i < 4; i++) {
        const s = state[es[i]];
        if (s === 1) on++;
        else if (s === -1) unk++;
      }
      if (on > clue || on + unk < clue) return false;
      if (unk > 0 && on === clue) {
        for (let i = 0; i < 4; i++) {
          if (state[es[i]] === -1) { if (!setEdge(es[i], 0)) return false; changed = true; }
        }
      } else if (unk > 0 && on + unk === clue) {
        for (let i = 0; i < 4; i++) {
          if (state[es[i]] === -1) { if (!setEdge(es[i], 1)) return false; changed = true; }
        }
      }
    }
    for (let p = 0; p < topo.numPosts; p++) {
      const on = postOn[p];
      const unk = postUnk[p];
      if (on > 2 || (on === 1 && unk === 0)) return false;
      if (unk === 0) continue;
      const es = topo.postEdges[p];
      if (on === 2) {
        for (let i = 0; i < es.length; i++) {
          if (state[es[i]] === -1) { if (!setEdge(es[i], 0)) return false; changed = true; }
        }
      } else if (on === 1 && unk === 1) {
        for (let i = 0; i < es.length; i++) {
          if (state[es[i]] === -1) { if (!setEdge(es[i], 1)) return false; changed = true; break; }
        }
      } else if (on === 0 && unk === 1) {
        for (let i = 0; i < es.length; i++) {
          if (state[es[i]] === -1) { if (!setEdge(es[i], 0)) return false; changed = true; break; }
        }
      } else if (on === 0 && unk === 2) {
        let e1 = -1;
        let e2 = -1;
        for (let i = 0; i < es.length; i++) {
          if (state[es[i]] === -1) { if (e1 < 0) e1 = es[i]; else { e2 = es[i]; break; } }
        }
        const c1 = topo.edgeCells[e1];
        const c2 = topo.edgeCells[e2];
        for (let i = 0; i < c1.length; i++) {
          const cell = c1[i];
          if (c2.includes(cell)) {
            const clue = clues[cell];
            if (clue === 3) {
              if (!setEdge(e1, 1) || !setEdge(e2, 1)) return false;
              changed = true;
            } else if (clue === 1) {
              if (!setEdge(e1, 0) || !setEdge(e2, 0)) return false;
              changed = true;
            }
          }
        }
      }
    }
    if (!changed && allowNoLoop) {
      for (let e = 0; e < topo.numEdges; e++) {
        if (state[e] !== -1) continue;
        const [u, v] = topo.edgePosts[e];
        if (postOn[u] === 1 && postOn[v] === 1 && checkNoPrematureLoop(topo, clues, state, e, totalOn)) {
          if (!setEdge(e, 0)) return false;
          changed = true;
          break;
        }
      }
    }
  }
  return true;
}

function findSimpleStep(topo: GridTopo, clues: readonly number[], state: Int8Array): SolverStep | null {
  for (let c = 0; c < topo.numCells; c++) {
    const clue = clues[c];
    if (clue < 0) continue;
    const es = topo.cellEdges[c];
    let on = 0;
    let unk = 0;
    let firstUnk = -1;
    for (let i = 0; i < 4; i++) {
      const s = state[es[i]];
      if (s === 1) on++;
      else if (s === -1) { unk++; if (firstUnk < 0) firstUnk = es[i]; }
    }
    if (unk > 0 && on === clue) return { edge: firstUnk, value: 0, reason: 'clue-full', clue };
    if (unk > 0 && on + unk === clue) return { edge: firstUnk, value: 1, reason: 'clue-need', clue };
  }
  for (let p = 0; p < topo.numPosts; p++) {
    const es = topo.postEdges[p];
    let on = 0;
    let unk = 0;
    let e1 = -1;
    let e2 = -1;
    for (let i = 0; i < es.length; i++) {
      const s = state[es[i]];
      if (s === 1) on++;
      else if (s === -1) { unk++; if (e1 < 0) e1 = es[i]; else if (e2 < 0) e2 = es[i]; }
    }
    if (unk === 0) continue;
    if (on === 2) return { edge: e1, value: 0, reason: 'post-full' };
    if (on === 1 && unk === 1) return { edge: e1, value: 1, reason: 'post-continue' };
    if (on === 0 && unk === 1) return { edge: e1, value: 0, reason: 'post-deadend' };
    if (on === 0 && unk === 2 && e2 >= 0) {
      const c1 = topo.edgeCells[e1];
      const c2 = topo.edgeCells[e2];
      for (let i = 0; i < c1.length; i++) {
        const cell = c1[i];
        if (c2.includes(cell)) {
          if (clues[cell] === 3) return { edge: e1, value: 1, reason: 'corner-3', clue: 3 };
          if (clues[cell] === 1) return { edge: e1, value: 0, reason: 'corner-1', clue: 1 };
        }
      }
    }
  }
  return null;
}

function findNoLoopStep(topo: GridTopo, clues: readonly number[], state: Int8Array): SolverStep | null {
  const totalOn = countOnEdges(state);
  if (totalOn < 2) return null;
  const postOn = new Uint8Array(topo.numPosts);
  for (let e = 0; e < topo.numEdges; e++) {
    if (state[e] === 1) {
      const [u, v] = topo.edgePosts[e];
      postOn[u]++; postOn[v]++;
    }
  }
  for (let e = 0; e < topo.numEdges; e++) {
    if (state[e] !== -1) continue;
    const [u, v] = topo.edgePosts[e];
    if (postOn[u] === 1 && postOn[v] === 1 && checkNoPrematureLoop(topo, clues, state, e, totalOn)) {
      return { edge: e, value: 0, reason: 'no-loop' };
    }
  }
  return null;
}

function findDepth1Step(topo: GridTopo, clues: readonly number[], state: Int8Array): SolverStep | null {
  const work = new Int8Array(topo.numEdges);
  const priority: number[] = [];
  const rest: number[] = [];
  for (let e = 0; e < topo.numEdges; e++) {
    if (state[e] !== -1) continue;
    let hot = false;
    const cs = topo.edgeCells[e];
    for (let i = 0; i < cs.length; i++) if (clues[cs[i]] >= 0) { hot = true; break; }
    if (!hot) {
      const [u, v] = topo.edgePosts[e];
      const ue = topo.postEdges[u];
      const ve = topo.postEdges[v];
      for (let i = 0; i < ue.length && !hot; i++) if (state[ue[i]] === 1) hot = true;
      for (let i = 0; i < ve.length && !hot; i++) if (state[ve[i]] === 1) hot = true;
    }
    if (hot) priority.push(e);
    else rest.push(e);
  }
  for (let pass = 0; pass < 2; pass++) {
    const list = pass === 0 ? priority : rest;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      work.set(state);
      work[e] = 1;
      if (!propagateAll(topo, clues, work, true)) return { edge: e, value: 0, reason: 'suppose-on' };
      work.set(state);
      work[e] = 0;
      if (!propagateAll(topo, clues, work, true)) return { edge: e, value: 1, reason: 'suppose-off' };
    }
  }
  return null;
}

function solveDepth1State(topo: GridTopo, clues: readonly number[], state: Int8Array): boolean {
  if (!propagateAll(topo, clues, state, true)) return false;
  while (!allDecided(state)) {
    const step = findDepth1Step(topo, clues, state);
    if (!step) return false;
    state[step.edge] = step.value;
    if (!propagateAll(topo, clues, state, true)) return false;
  }
  return stateValidFinal(topo, clues, state);
}

export function measureDifficulty(size: number, clues: readonly number[]): Difficulty | -1 {
  const topo = gridTopo(size);
  const s0 = new Int8Array(topo.numEdges).fill(-1);
  if (propagateAll(topo, clues, s0, false) && allDecided(s0) && stateValidFinal(topo, clues, s0)) return 0;
  const s1 = new Int8Array(topo.numEdges).fill(-1);
  if (propagateAll(topo, clues, s1, true) && allDecided(s1) && stateValidFinal(topo, clues, s1)) return 1;
  if (solveDepth1State(topo, clues, s1)) return 2;
  return -1;
}

export interface CountResult {
  readonly count: number;
  readonly solution: (0 | 1)[] | null;
  readonly aborted: boolean;
}

export function countSolutions(size: number, clues: readonly number[], limit = 2, maxNodes = 4000): CountResult {
  const topo = gridTopo(size);
  let count = 0;
  let nodes = 0;
  let aborted = false;
  let solution: (0 | 1)[] | null = null;
  const search = (cur: Int8Array): void => {
    if (count >= limit || aborted) return;
    if (++nodes > maxNodes) { aborted = true; return; }
    if (!propagateAll(topo, clues, cur, true)) return;
    let pick = -1;
    let bestScore = -1;
    for (let e = 0; e < topo.numEdges; e++) {
      if (cur[e] !== -1) continue;
      let sc = 0;
      const [u, v] = topo.edgePosts[e];
      const ue = topo.postEdges[u];
      const ve = topo.postEdges[v];
      for (let i = 0; i < ue.length; i++) if (cur[ue[i]] === 1) sc += 4;
      for (let i = 0; i < ve.length; i++) if (cur[ve[i]] === 1) sc += 4;
      const cs = topo.edgeCells[e];
      for (let i = 0; i < cs.length; i++) {
        const clue = clues[cs[i]];
        if (clue >= 0) sc += clue === 3 || clue === 1 ? 3 : 2;
      }
      if (sc > bestScore) { bestScore = sc; pick = e; }
    }
    if (pick < 0) {
      if (stateValidFinal(topo, clues, cur)) {
        count++;
        if (!solution) solution = Array.from(cur, (x) => (x === 1 ? 1 : 0));
      }
      return;
    }
    const left = cur.slice();
    left[pick] = 1;
    search(left);
    if (count >= limit || aborted) return;
    const right = cur.slice();
    right[pick] = 0;
    search(right);
  };
  const init = new Int8Array(topo.numEdges).fill(-1);
  search(init);
  return { count, solution, aborted };
}

export function solvePuzzle(puzzle: Pick<Puzzle, 'size' | 'clues'>): (0 | 1)[] | null {
  const res = countSolutions(puzzle.size, puzzle.clues, 2, 6000);
  return res.count === 1 ? res.solution : null;
}

export function findHint(puzzle: Puzzle, edges: readonly EdgeState[]): Hint {
  const topo = gridTopo(puzzle.size);
  for (let e = 0; e < topo.numEdges; e++) {
    if (edges[e] === 1 && puzzle.solution[e] === 0) {
      return { edge: e, value: 0, isError: true, reason: 'error-fence' };
    }
  }
  for (let e = 0; e < topo.numEdges; e++) {
    if (edges[e] === 2 && puzzle.solution[e] === 1) {
      return { edge: e, value: 1, isError: true, reason: 'error-cross' };
    }
  }
  const state = new Int8Array(topo.numEdges);
  for (let e = 0; e < topo.numEdges; e++) {
    state[e] = edges[e] === 1 ? 1 : edges[e] === 2 ? 0 : -1;
  }
  const simple = findSimpleStep(topo, puzzle.clues, state);
  if (simple) return { ...simple, isError: false };
  const noloop = findNoLoopStep(topo, puzzle.clues, state);
  if (noloop) return { ...noloop, isError: false };
  const depth1 = findDepth1Step(topo, puzzle.clues, state);
  if (depth1) return { ...depth1, isError: false };
  for (let e = 0; e < topo.numEdges; e++) {
    const cur = edges[e] === 1 ? 1 : edges[e] === 2 ? 0 : -1;
    if (cur !== puzzle.solution[e]) {
      return {
        edge: e,
        value: puzzle.solution[e],
        isError: false,
        reason: puzzle.solution[e] === 1 ? 'clue-need' : 'post-full',
      };
    }
  }
  return { edge: 0, value: puzzle.solution[0], isError: false, reason: 'post-full' };
}

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

function isRegionValidAdd(size: number, region: Uint8Array, cell: number, insideCount: number, q: Int16Array, seen: Uint8Array): boolean {
  const r0 = (cell / size) | 0;
  const c0 = cell % size;
  const at = (r: number, c: number): number => (r < 0 || r >= size || c < 0 || c >= size ? 0 : region[r * size + c]);
  region[cell] = 1;
  // Reject any pinched corner (checkerboard 2x2 around one of the 4 posts of this cell).
  for (let dr = 0; dr <= 1; dr++) {
    for (let dc = 0; dc <= 1; dc++) {
      const pr = r0 + dr;
      const pc = c0 + dc;
      const a = at(pr - 1, pc - 1);
      const b = at(pr - 1, pc);
      const c = at(pr, pc - 1);
      const d = at(pr, pc);
      if ((a === 1 && d === 1 && b === 0 && c === 0) || (b === 1 && c === 1 && a === 0 && d === 0)) {
        region[cell] = 0;
        return false;
      }
    }
  }
  // Ensure every outside cell stays connected to the outer border (no enclosed hole).
  const numCells = size * size;
  const targetZero = numCells - (insideCount + 1);
  if (targetZero === 0) { region[cell] = 0; return false; }
  seen.fill(0);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < size; i++) {
    const borders = [i, (size - 1) * size + i, i * size, i * size + (size - 1)];
    for (let k = 0; k < 4; k++) {
      const idx = borders[k];
      if (region[idx] === 0 && seen[idx] === 0) { seen[idx] = 1; q[tail++] = idx; }
    }
  }
  while (head < tail) {
    const u = q[head++];
    const ur = (u / size) | 0;
    const uc = u % size;
    if (ur > 0) { const n = u - size; if (region[n] === 0 && seen[n] === 0) { seen[n] = 1; q[tail++] = n; } }
    if (ur + 1 < size) { const n = u + size; if (region[n] === 0 && seen[n] === 0) { seen[n] = 1; q[tail++] = n; } }
    if (uc > 0) { const n = u - 1; if (region[n] === 0 && seen[n] === 0) { seen[n] = 1; q[tail++] = n; } }
    if (uc + 1 < size) { const n = u + 1; if (region[n] === 0 && seen[n] === 0) { seen[n] = 1; q[tail++] = n; } }
  }
  if (tail !== targetZero) {
    region[cell] = 0;
    return false;
  }
  return true;
}

function growRegion(size: number, target: number, rng: () => number): Uint8Array | null {
  const numCells = size * size;
  const region = new Uint8Array(numCells);
  const q = new Int16Array(numCells);
  const seen = new Uint8Array(numCells);
  const start = Math.floor(rng() * numCells);
  region[start] = 1;
  let count = 1;
  const inFrontier = new Uint8Array(numCells);
  const frontier: number[] = [];
  const pushNeighbors = (cell: number) => {
    const r = (cell / size) | 0;
    const c = cell % size;
    const ns: number[] = [];
    if (r > 0) ns.push(cell - size);
    if (r + 1 < size) ns.push(cell + size);
    if (c > 0) ns.push(cell - 1);
    if (c + 1 < size) ns.push(cell + 1);
    for (let i = 0; i < ns.length; i++) {
      const n = ns[i];
      if (region[n] === 0 && inFrontier[n] === 0) { inFrontier[n] = 1; frontier.push(n); }
    }
  };
  pushNeighbors(start);
  while (count < target && frontier.length > 0) {
    const idx = Math.floor(rng() * frontier.length);
    const cell = frontier[idx];
    frontier[idx] = frontier[frontier.length - 1];
    frontier.pop();
    inFrontier[cell] = 0;
    if (isRegionValidAdd(size, region, cell, count, q, seen)) {
      count++;
      pushNeighbors(cell);
    }
  }
  return count >= Math.max(4, target - 2) ? region : null;
}

function outlineOfRegion(topo: GridTopo, region: Uint8Array): (0 | 1)[] {
  const edges = new Array<0 | 1>(topo.numEdges).fill(0);
  for (let e = 0; e < topo.numEdges; e++) {
    const cs = topo.edgeCells[e];
    if (cs.length === 1) edges[e] = region[cs[0]] === 1 ? 1 : 0;
    else edges[e] = region[cs[0]] !== region[cs[1]] ? 1 : 0;
  }
  return edges;
}

function cluesOfSolution(topo: GridTopo, solution: readonly (0 | 1)[]): number[] {
  const clues = new Array<number>(topo.numCells);
  for (let c = 0; c < topo.numCells; c++) {
    const es = topo.cellEdges[c];
    clues[c] = solution[es[0]] + solution[es[1]] + solution[es[2]] + solution[es[3]];
  }
  return clues;
}

const FALLBACK_STRINGS: Readonly<Record<LevelId, readonly [string, string, string]>> = {
  facile: [
    '222....22...3..231.0..0..',
    '3.11...3..1.0112.1..1.222',
    '.33....0...0..21.3.322.1.',
  ],
  moyen: [
    '.1...1..3.2.10..2....121.3..1..110.0',
    '....2.112.1131.011...1.1301....2211.',
    '.0..1.1...2...02.21.1..0..0..1.1...3',
  ],
  difficile: [
    '..1....12..100.10.1..200.22..2.1..1.3.1.1.3.11.2.',
    '.1.1112.10...2..101.....13...3.2..131..1...0..1.1',
    '..3..1.10..0.1...31....1...2..112....13..11.0.00.',
  ],
};

export function fallbackPuzzle(level: LevelId, index: number, seed = 1): Puzzle {
  const cfg = LEVELS[level];
  const slot = ((index % 3) + 3) % 3;
  const clues = parseClues(FALLBACK_STRINGS[level][slot]);
  const res = countSolutions(cfg.size, clues, 2, 8000);
  if (res.count !== 1 || !res.solution) {
    throw new Error(`Invalid fallback puzzle ${level}#${slot}`);
  }
  return {
    level,
    seed,
    puzzleIndex: index,
    size: cfg.size,
    diff: cfg.diff,
    clues,
    solution: res.solution,
    fallback: true,
  };
}

export interface PuzzleStepper {
  readonly done: boolean;
  readonly result: Puzzle | null;
  step(): Puzzle | null;
}

export function createPuzzleStepper(level: LevelId, seed: number, puzzleIndex = 0): PuzzleStepper {
  const cfg = LEVELS[level];
  const topo = gridTopo(cfg.size);
  const mixed = (Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul((puzzleIndex + 1) | 0, 0xc2b2ae35) ^ (cfg.size * 97)) | 0;
  const rng = mulberry32(mixed || 1);
  let attempt = 0;
  let result: Puzzle | null = null;
  const work = new Int8Array(topo.numEdges);
  const order: number[] = Array.from({ length: topo.numCells }, (_, i) => i);

  const tryOneAttempt = (): Puzzle | null => {
    const growBias = Math.min(2, puzzleIndex);
    const lo = Math.min(cfg.maxRegion, cfg.minRegion + growBias);
    const target = lo + Math.floor(rng() * (cfg.maxRegion - lo + 1));
    const region = growRegion(cfg.size, target, rng);
    if (!region) return null;
    const solution = outlineOfRegion(topo, region);
    let loopLen = 0;
    for (let e = 0; e < topo.numEdges; e++) if (solution[e] === 1) loopLen++;
    if (loopLen < cfg.minLoop) return null;
    const clues = cluesOfSolution(topo, solution);
    if (!isSolved({ size: cfg.size, clues }, solution)) return null;

    shuffle(order, rng);
    if (cfg.diff === 0) {
      work.fill(-1);
      if (!propagateAll(topo, clues, work, false) || !allDecided(work)) return null;
      let removed = 0;
      for (let i = 0; i < order.length; i++) {
        const c = order[i];
        const keep = clues[c];
        clues[c] = -1;
        work.fill(-1);
        if (propagateAll(topo, clues, work, false) && allDecided(work) && stateValidFinal(topo, clues, work)) {
          removed++;
        } else {
          clues[c] = keep;
        }
      }
      if (removed < 5) return null;
      return { level, seed, puzzleIndex, size: cfg.size, diff: 0, clues, solution, fallback: false };
    }

    if (cfg.diff === 1) {
      for (let i = 0; i < order.length; i++) {
        const c = order[i];
        const keep = clues[c];
        clues[c] = -1;
        work.fill(-1);
        if (!(propagateAll(topo, clues, work, true) && allDecided(work) && stateValidFinal(topo, clues, work))) {
          clues[c] = keep;
        }
      }
      work.fill(-1);
      if (propagateAll(topo, clues, work, false) && allDecided(work)) return null;
      work.fill(-1);
      if (!(propagateAll(topo, clues, work, true) && allDecided(work) && stateValidFinal(topo, clues, work))) return null;
      return { level, seed, puzzleIndex, size: cfg.size, diff: 1, clues, solution, fallback: false };
    }

    // diff === 2: Phase A removes clues down to minimal no-loop boundary; Phase B tries removing remaining clues with depth-1.
    for (let i = 0; i < order.length; i++) {
      const c = order[i];
      const keep = clues[c];
      clues[c] = -1;
      work.fill(-1);
      if (!(propagateAll(topo, clues, work, true) && allDecided(work) && stateValidFinal(topo, clues, work))) {
        clues[c] = keep;
      }
    }
    const rem: number[] = [];
    for (let c = 0; c < topo.numCells; c++) if (clues[c] >= 0) rem.push(c);
    shuffle(rem, rng);
    let reachedDepth1 = false;
    const tests = Math.min(rem.length, 10);
    for (let i = 0; i < tests; i++) {
      const c = rem[i];
      const keep = clues[c];
      clues[c] = -1;
      work.fill(-1);
      if (solveDepth1State(topo, clues, work)) {
        reachedDepth1 = true;
        break;
      }
      clues[c] = keep;
    }
    if (!reachedDepth1) return null;
    // Double-check exact difficulty level.
    work.fill(-1);
    if (propagateAll(topo, clues, work, true) && allDecided(work)) return null;
    return { level, seed, puzzleIndex, size: cfg.size, diff: 2, clues, solution, fallback: false };
  };

  return {
    get done() { return result !== null; },
    get result() { return result; },
    step() {
      if (result) return result;
      if (attempt >= cfg.maxAttempts) {
        result = fallbackPuzzle(level, (Math.abs(seed) + puzzleIndex) % 3, seed);
        return result;
      }
      attempt++;
      const found = tryOneAttempt();
      if (found) {
        result = found;
        return result;
      }
      if (attempt >= cfg.maxAttempts) {
        result = fallbackPuzzle(level, (Math.abs(seed) + puzzleIndex) % 3, seed);
        return result;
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

export function tutorialPuzzle(step: number): Puzzle {
  const size = 5;
  const topo = gridTopo(size);
  // Simple corner meadow with a unique 2x1 loop around two adjacent 3s.
  const clues = parseClues(
    '33.00' +
    '11000' +
    '00000' +
    '00000' +
    '00000',
  );
  const solution = new Array<0 | 1>(topo.numEdges).fill(0);
  solution[hEdgeIndex(size, 0, 0)] = 1;
  solution[hEdgeIndex(size, 0, 1)] = 1;
  solution[vEdgeIndex(size, 0, 0)] = 1;
  solution[vEdgeIndex(size, 0, 2)] = 1;
  solution[hEdgeIndex(size, 1, 0)] = 1;
  solution[hEdgeIndex(size, 1, 1)] = 1;
  void step;
  return { level: 'facile', seed: 1, puzzleIndex: 0, size, diff: 0, clues, solution, fallback: true };
}

/** Drops oldest undo groups so history stays within both MAX_UNDO and MAX_SAVE_EDITS. */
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
  const hist = kept.map((g) => g.map((e) => `${e.edge}:${e.prev}`).join(',')).join(';');
  const shown = (s.shownErrors ?? []).join(',');
  const mCode = s.mode === 'jour' ? 'j' : 'l';
  return [
    '1',
    LEVELS[s.level].code,
    mCode,
    (s.seed >>> 0).toString(36),
    String(s.puzzleIndex),
    Math.max(0, Math.round(s.elapsedMs)).toString(36),
    String(s.hintsUsed),
    String(s.starsSum),
    s.edges.join(''),
    hist,
    shown,
  ].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; puzzle: Puzzle } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 11 || parts[0] !== '1') return null;
  const level: LevelId | null = parts[1] === 'f' ? 'facile' : parts[1] === 'm' ? 'moyen' : parts[1] === 'd' ? 'difficile' : null;
  const mode: ModeId | null = parts[2] === 'l' ? 'libre' : parts[2] === 'j' ? 'jour' : null;
  if (!level || !mode) return null;
  if (!/^[0-9a-z]+$/.test(parts[3]) || !/^[0-2]$/.test(parts[4]) || !/^[0-9a-z]+$/.test(parts[5])) return null;
  if (!/^\d+$/.test(parts[6]) || !/^\d+$/.test(parts[7])) return null;
  const seed = parseInt(parts[3], 36);
  const puzzleIndex = Number(parts[4]);
  const elapsedMs = parseInt(parts[5], 36);
  const hintsUsed = Number(parts[6]);
  const starsSum = Number(parts[7]);
  const maxPuzzles = PUZZLES_PER_ROUND;
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff) return null;
  if (!Number.isSafeInteger(elapsedMs) || elapsedMs < 0) return null;
  if (puzzleIndex >= maxPuzzles || hintsUsed > 99 || starsSum > maxPuzzles * 3) return null;
  const puzzle = generatePuzzle(level, seed, puzzleIndex);
  const topo = gridTopo(puzzle.size);
  const raw = parts[8];
  if (raw.length !== topo.numEdges) return null;
  const edges: EdgeState[] = new Array(topo.numEdges);
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '0' && ch !== '1' && ch !== '2') return null;
    edges[i] = ch === '0' ? 0 : ch === '1' ? 1 : 2;
  }
  const history: SavedEdit[][] = [];
  if (parts[9] !== '') {
    const groups = parts[9].split(';');
    if (groups.length > MAX_UNDO) return null;
    let totalEdits = 0;
    for (let gi = 0; gi < groups.length; gi++) {
      const grp = groups[gi];
      if (!grp) return null;
      const tokens = grp.split(',');
      const edits: SavedEdit[] = [];
      for (let ti = 0; ti < tokens.length; ti++) {
        const m = /^(\d{1,3}):([012])$/.exec(tokens[ti]);
        if (!m) return null;
        const edge = Number(m[1]);
        const prev: EdgeState = m[2] === '0' ? 0 : m[2] === '1' ? 1 : 2;
        if (edge >= topo.numEdges || ++totalEdits > MAX_SAVE_EDITS) return null;
        edits.push({ edge, prev });
      }
      history.push(edits);
    }
  }
  const shownErrors: number[] = [];
  if (parts[10] !== '') {
    const tokens = parts[10].split(',');
    if (tokens.length > topo.numEdges) return null;
    const seenShown = new Set<number>();
    for (let i = 0; i < tokens.length; i++) {
      if (!/^\d{1,3}$/.test(tokens[i])) return null;
      const edge = Number(tokens[i]);
      if (edge >= topo.numEdges || seenShown.has(edge)) return null;
      seenShown.add(edge);
      shownErrors.push(edge);
    }
  }
  return { saved: { level, mode, seed, puzzleIndex, elapsedMs, hintsUsed, starsSum, edges, history, shownErrors }, puzzle };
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
