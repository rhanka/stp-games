export type LevelId = 'facile' | 'moyen' | 'difficile';
export type Dir = 0 | 1 | 2 | 3; // 0 up, 1 right, 2 down, 3 left
export type MirrorVal = 0 | 1 | 2; // 0 empty, 1 slash '/', 2 backslash '\'
// 0 empty, 1 brass base, 2 fixed '/', 3 fixed '\', 4 stone, 5 white flower, 6 blue flower, 7 prism, 8 blue pane
export type CellKind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type BeamColor = 0 | 1; // 0 moonlight, 1 blue
export type HintReason = 'remove' | 'turn' | 'place-blue' | 'place-prism' | 'place';

export const BOARDS_PER_ROUND = 5;
export const MAX_UNDO = 200;
export const DR = [-1, 0, 1, 0] as const;
export const DC = [0, 1, 0, -1] as const;
export const SLASH_TURN: readonly Dir[] = [1, 0, 3, 2];
export const BACK_TURN: readonly Dir[] = [3, 2, 1, 0];

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly size: number;
  readonly mirrors: number;
  readonly bases: number;
  readonly fixed: number;
  readonly prism: boolean;
  readonly blue: boolean;
}
export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', size: 5, mirrors: 3, bases: 6, fixed: 0, prism: false, blue: false },
  moyen: { code: 'm', size: 6, mirrors: 4, bases: 8, fixed: 1, prism: true, blue: false },
  difficile: { code: 'd', size: 7, mirrors: 6, bases: 12, fixed: 2, prism: true, blue: true },
};
const STONES: Readonly<Record<LevelId, number>> = { facile: 3, moyen: 5, difficile: 7 };
const H_BIT = 1;
const V_BIT = 2;
const P_BIT = 4;

export interface Board {
  readonly level: LevelId;
  readonly seed: number;
  readonly boardIndex: number;
  readonly size: number;
  readonly mirrorsTotal: number;
  readonly entryRow: number;
  readonly entryCol: number;
  readonly entryDir: Dir;
  readonly prismDir: Dir;
  readonly cells: readonly CellKind[];
  readonly bases: readonly number[];
  readonly flowers: readonly number[];
  readonly solutions: readonly (readonly MirrorVal[])[];
}
export interface RaySeg {
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  readonly dir: Dir; readonly color: BeamColor; readonly t0: number; readonly len: number;
}
export interface RayStar { readonly x: number; readonly y: number; readonly t0: number; readonly color: BeamColor }
export interface TraceResult {
  readonly segments: RaySeg[];
  readonly stars: RayStar[];
  readonly flowerTime: Float32Array;
  readonly woken: number;
  readonly maxDist: number;
}
export interface SavedEdit { readonly cell: number; readonly prev: MirrorVal }
export interface SavedRound {
  readonly level: LevelId;
  readonly seed: number;
  readonly boardIndex: number;
  readonly elapsedMs: number;
  readonly hintsUsed: number;
  readonly mirrors: MirrorVal[];
  readonly history: SavedEdit[][];
}
export type BestTimes = Partial<Record<LevelId, number>>;
export interface SolveOut { readonly solutions: MirrorVal[][]; readonly tooFew: boolean; readonly aborted: boolean }
export interface Hint { readonly cell: number; readonly val: MirrorVal; readonly reason: HintReason }

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function traceLight(board: Board, mirrors: readonly MirrorVal[], record = true): TraceResult {
  const { size, cells, entryRow, entryCol, entryDir, prismDir } = board;
  const m = size * size;
  const seen = new Uint8Array(m);
  const flowerTime = new Float32Array(m).fill(-1);
  const segments: RaySeg[] = [];
  const stars: RayStar[] = [];
  const qCell: number[] = [entryRow * size + entryCol];
  const qDir: Dir[] = [entryDir];
  const qCol: BeamColor[] = [0];
  const qT: number[] = [0.5];
  if (record) {
    const x1 = entryCol + 0.5, y1 = entryRow + 0.5;
    segments.push({ x0: x1 - DC[entryDir] * 0.5, y0: y1 - DR[entryDir] * 0.5, x1, y1, dir: entryDir, color: 0, t0: 0, len: 0.5 });
  }
  let head = 0, woken = 0, maxDist = 0.5;
  const stepOut = (r: number, c: number, d: Dir, col: BeamColor, t: number) => {
    const nr = r + DR[d], nc = c + DC[d];
    const x0 = c + 0.5, y0 = r + 0.5;
    if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
      if (record) segments.push({ x0, y0, x1: x0 + DC[d] * 0.5, y1: y0 + DR[d] * 0.5, dir: d, color: col, t0: t, len: 0.5 });
      if (t + 0.5 > maxDist) maxDist = t + 0.5;
      return;
    }
    if (record) segments.push({ x0, y0, x1: nc + 0.5, y1: nr + 0.5, dir: d, color: col, t0: t, len: 1 });
    if (t + 1 > maxDist) maxDist = t + 1;
    qCell.push(nr * size + nc); qDir.push(d); qCol.push(col); qT.push(t + 1);
  };
  while (head < qCell.length) {
    const idx = qCell[head], dir = qDir[head], col = qCol[head], t = qT[head++];
    const bit = 1 << (col * 4 + dir);
    if (seen[idx] & bit) continue;
    seen[idx] |= bit;
    const kind = cells[idx];
    if (kind === 4) continue;
    const r = (idx / size) | 0, c = idx % size;
    if (kind === 5 || (kind === 6 && col === 1)) {
      if (flowerTime[idx] < 0) { flowerTime[idx] = t; woken++; }
      stepOut(r, c, dir, col, t);
    } else if (kind === 8) {
      if (record) stars.push({ x: c + 0.5, y: r + 0.5, t0: t, color: 1 });
      stepOut(r, c, dir, 1, t);
    } else if (kind === 7) {
      if (record) stars.push({ x: c + 0.5, y: r + 0.5, t0: t, color: col });
      stepOut(r, c, dir, col, t);
      if (prismDir !== (dir ^ 2) && prismDir !== dir) stepOut(r, c, prismDir, col, t);
    } else {
      const mv: MirrorVal = kind === 2 ? 1 : kind === 3 ? 2 : kind === 1 ? mirrors[idx] : 0;
      if (mv === 1) {
        if (record) stars.push({ x: c + 0.5, y: r + 0.5, t0: t, color: col });
        stepOut(r, c, SLASH_TURN[dir], col, t);
      } else if (mv === 2) {
        if (record) stars.push({ x: c + 0.5, y: r + 0.5, t0: t, color: col });
        stepOut(r, c, BACK_TURN[dir], col, t);
      } else {
        stepOut(r, c, dir, col, t);
      }
    }
  }
  return { segments, stars, flowerTime, woken, maxDist };
}

// Searches only bases reached by the light (try '/', '\', or empty), bounded by maxSteps.
function solveInternal(board: Board, limit = 4, maxSteps = 2200): SolveOut & { steps: number } {
  const { size, cells, entryRow, entryCol, entryDir, prismDir, mirrorsTotal, flowers } = board;
  const m = size * size;
  const assign = new Int8Array(m);
  for (let i = 0; i < m; i++) assign[i] = cells[i] === 1 ? -1 : 0;
  const solutions: MirrorVal[][] = [];
  let tooFew = false, aborted = false, steps = 0;
  const seen = new Uint8Array(m), woken = new Uint8Array(m);
  const qCell = new Int16Array(m * 8 + 8), qDir = new Uint8Array(m * 8 + 8), qCol = new Uint8Array(m * 8 + 8);
  const startIdx = entryRow * size + entryCol;
  const search = (used: number): void => {
    if (aborted || tooFew || solutions.length >= limit) return;
    if (++steps > maxSteps) { aborted = true; return; }
    seen.fill(0); woken.fill(0);
    let head = 0, tail = 0, wokeCount = 0, first = -1;
    seen[startIdx] = 1 << entryDir;
    qCell[tail] = startIdx; qDir[tail] = entryDir; qCol[tail++] = 0;
    const push = (r: number, c: number, d: Dir, col: BeamColor) => {
      const nr = r + DR[d], nc = c + DC[d];
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) return;
      const ni = nr * size + nc;
      const bit = 1 << (col * 4 + d);
      if (seen[ni] & bit) return;
      seen[ni] |= bit;
      qCell[tail] = ni; qDir[tail] = d; qCol[tail++] = col;
    };
    while (head < tail) {
      const idx = qCell[head], d = qDir[head] as Dir, col = qCol[head++] as BeamColor;
      const k = cells[idx];
      if (k === 4) continue;
      const r = (idx / size) | 0, c = idx % size;
      if (k === 5 || (k === 6 && col === 1)) {
        if (!woken[idx]) { woken[idx] = 1; wokeCount++; }
        push(r, c, d, col);
      } else if (k === 8) push(r, c, d, 1);
      else if (k === 7) { push(r, c, d, col); if (prismDir !== (d ^ 2) && prismDir !== d) push(r, c, prismDir, col); }
      else if (k === 2) push(r, c, SLASH_TURN[d], col);
      else if (k === 3) push(r, c, BACK_TURN[d], col);
      else if (k === 1) {
        const a = assign[idx];
        if (a < 0 && first < 0) first = idx;
        push(r, c, a === 1 ? SLASH_TURN[d] : a === 2 ? BACK_TURN[d] : d, col);
      } else push(r, c, d, col);
    }
    if (wokeCount === flowers.length) {
      if (used < mirrorsTotal) { tooFew = true; return; }
      solutions.push(Array.from(assign, (v) => (v > 0 ? (v as MirrorVal) : 0)));
      return;
    }
    if (used >= mirrorsTotal || first < 0) return;
    assign[first] = 1; search(used + 1);
    if (!aborted && !tooFew && solutions.length < limit) { assign[first] = 2; search(used + 1); }
    if (!aborted && !tooFew && solutions.length < limit) { assign[first] = 0; search(used); }
    assign[first] = -1;
  };
  search(0);
  return { solutions, tooFew, aborted, steps };
}

export function solveBoard(board: Board, limit = 4, maxSteps = 2200): SolveOut {
  const { solutions, tooFew, aborted } = solveInternal(board, limit, maxSteps);
  return { solutions, tooFew, aborted };
}

function makeBoard(level: LevelId, seed: number, boardIndex: number, cells: CellKind[], er: number, ec: number, ed: Dir, pd: Dir): Board {
  const cfg = LEVELS[level];
  return {
    level, seed, boardIndex, size: cfg.size, mirrorsTotal: cfg.mirrors, entryRow: er, entryCol: ec, entryDir: ed, prismDir: pd,
    cells, bases: cells.map((k, i) => (k === 1 ? i : -1)).filter((i) => i >= 0),
    flowers: cells.map((k, i) => (k === 5 || k === 6 ? i : -1)).filter((i) => i >= 0), solutions: [],
  };
}

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
}

const orientOf = (d: Dir): number => (d === 1 || d === 3 ? H_BIT : V_BIT);
interface WalkStep { readonly idx: number; readonly dir: Dir; readonly leg: number }
interface WalkOut { readonly steps: WalkStep[]; readonly mirrors: number[]; readonly mirrorVals: MirrorVal[] }

// Walks straight segments of 1 to size-1 free squares; crossings are allowed only straight at right angles on empty squares.
function walkBranch(
  size: number, used: Uint8Array, startR: number, startC: number, startD: Dir, includeStart: boolean, numMirrors: number, rng: () => number,
): WalkOut | null {
  let r = startR, c = startC, d = startD;
  const steps: WalkStep[] = [], mirrors: number[] = [], mirrorVals: MirrorVal[] = [];
  if (includeStart) {
    const sIdx = r * size + c;
    used[sIdx] |= orientOf(d);
    steps.push({ idx: sIdx, dir: d, leg: 0 });
  }
  for (let leg = 0; leg <= numMirrors; leg++) {
    const orient = orientOf(d);
    const needMirror = leg < numMirrors;
    const opts: number[] = [];
    for (let len = 1; len < size; len++) {
      const nr = r + DR[d] * len, nc = c + DC[d] * len;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) break;
      const ni = nr * size + nc;
      if (used[ni] & (P_BIT | orient)) break;
      if (!needMirror || used[ni] === 0) opts.push(len);
    }
    if (!opts.length) return null;
    let chosen: number;
    if (!needMirror) {
      const good = opts.filter((len) => {
        for (let k = 1; k <= len; k++) if (used[(r + DR[d] * k) * size + (c + DC[d] * k)] === 0) return true;
        return false;
      });
      if (!good.length) return null;
      chosen = good[Math.floor(rng() * good.length)];
    } else chosen = opts[Math.floor(rng() * opts.length)];
    for (let k = 1; k < chosen; k++) {
      const ni = (r + DR[d] * k) * size + (c + DC[d] * k);
      used[ni] |= orient;
      steps.push({ idx: ni, dir: d, leg });
    }
    const endR = r + DR[d] * chosen, endC = c + DC[d] * chosen;
    const endIdx = endR * size + endC;
    if (needMirror) {
      const leftD = ((d + 3) % 4) as Dir, rightD = ((d + 1) % 4) as Dir;
      const canGo = (td: Dir): boolean => {
        const nr = endR + DR[td], nc = endC + DC[td];
        return nr >= 0 && nr < size && nc >= 0 && nc < size && (used[nr * size + nc] & (P_BIT | orientOf(td))) === 0;
      };
      const turns: Dir[] = [];
      if (canGo(leftD)) turns.push(leftD);
      if (canGo(rightD)) turns.push(rightD);
      if (!turns.length) return null;
      const nd = turns[Math.floor(rng() * turns.length)];
      used[endIdx] |= P_BIT;
      mirrors.push(endIdx);
      mirrorVals.push(SLASH_TURN[d] === nd ? 1 : 2);
      r = endR; c = endC; d = nd;
    } else {
      used[endIdx] |= orient;
      steps.push({ idx: endIdx, dir: d, leg });
    }
  }
  return { steps, mirrors, mirrorVals };
}

function tryBuildBoard(
  level: LevelId, seed: number, boardIndex: number, rng: () => number, budget: { left: number }, addDecoys: boolean,
): Board | null {
  const cfg = LEVELS[level];
  const { size } = cfg;
  const m = size * size;
  const used = new Uint8Array(m);
  const entryDir = Math.floor(rng() * 4) as Dir;
  const edgePos = Math.floor(rng() * size);
  const entryRow = entryDir === 2 ? 0 : entryDir === 0 ? size - 1 : edgePos;
  const entryCol = entryDir === 1 ? 0 : entryDir === 3 ? size - 1 : edgePos;
  const entryIdx = entryRow * size + entryCol;
  const sideMirrors = cfg.prism ? (rng() < 0.5 ? 1 : 2) : 0;
  const mainTurns = (cfg.mirrors - sideMirrors) + cfg.fixed;
  const main = walkBranch(size, used, entryRow, entryCol, entryDir, true, mainTurns, rng);
  if (!main) return null;
  let prismIdx = -1, prismPos = -1, prismDir: Dir = 1;
  let side: WalkOut | null = null;
  if (cfg.prism) {
    const pCands: number[] = [];
    for (let i = 1; i < main.steps.length; i++) {
      const u = used[main.steps[i].idx];
      if (u === H_BIT || u === V_BIT) pCands.push(i);
    }
    shuffle(pCands, rng);
    const savedBefore = used.slice();
    for (let k = 0; k < Math.min(4, pCands.length) && !side; k++) {
      const pi = pCands[k];
      const st = main.steps[pi];
      const pr = (st.idx / size) | 0, pc = st.idx % size;
      used[st.idx] |= P_BIT;
      const dirs: Dir[] = rng() < 0.5 ? [((st.dir + 1) % 4) as Dir, ((st.dir + 3) % 4) as Dir] : [((st.dir + 3) % 4) as Dir, ((st.dir + 1) % 4) as Dir];
      const savedPrism = used.slice();
      for (const cd of dirs) {
        const out = walkBranch(size, used, pr, pc, cd, false, sideMirrors, rng);
        const mainOk = out && main.steps.some((x) => x.leg === mainTurns && (used[x.idx] === H_BIT || used[x.idx] === V_BIT));
        const sideOk = out && out.steps.some((x) => x.leg === sideMirrors && (used[x.idx] === H_BIT || used[x.idx] === V_BIT));
        if (out && mainOk && sideOk) { side = out; prismIdx = st.idx; prismPos = pi; prismDir = cd; break; }
        used.set(savedPrism);
      }
      if (!side) used.set(savedBefore);
    }
    if (!side) return null;
  }
  const cells = Array<CellKind>(m).fill(0);
  const fixedSet = new Set<number>();
  if (cfg.fixed > 0) {
    const pickFrom = main.mirrors.slice();
    shuffle(pickFrom, rng);
    for (let i = 0; i < Math.min(cfg.fixed, pickFrom.length); i++) fixedSet.add(pickFrom[i]);
  }
  for (let i = 0; i < main.mirrors.length; i++) {
    const idx = main.mirrors[i];
    cells[idx] = fixedSet.has(idx) ? (main.mirrorVals[i] === 1 ? 2 : 3) : 1;
  }
  if (side) for (const idx of side.mirrors) cells[idx] = 1;
  if (prismIdx >= 0) cells[prismIdx] = 7;
  const isClean = (idx: number): boolean => cells[idx] === 0 && (used[idx] === H_BIT || used[idx] === V_BIT);
  const mainFree = main.steps.filter((st, i) => i > 0 && isClean(st.idx));
  const sideFree = side ? side.steps.filter((st) => isClean(st.idx)) : [];
  const mainFinal = mainFree.filter((st) => st.leg === mainTurns);
  const sideFinal = side ? sideFree.filter((st) => st.leg === sideMirrors) : [];
  if (!mainFinal.length || (side && !sideFinal.length)) return null;
  if (cfg.blue && side) {
    interface PaneCand { readonly idx: number; readonly finals: number[]; readonly extras: number[]; readonly afterPrism: boolean }
    const cands: PaneCand[] = [];
    for (let p = 0; p < mainFree.length; p++) {
      const st = mainFree[p];
      const afterPrism = main.steps.indexOf(st) > prismPos;
      const downMain = mainFree.slice(p + 1);
      const downSide = afterPrism ? [] : sideFree;
      const finals = downMain.filter((x) => x.leg === mainTurns).map((x) => x.idx);
      if (!afterPrism) for (const x of sideFinal) finals.push(x.idx);
      if (finals.length) cands.push({ idx: st.idx, finals, extras: downMain.concat(downSide).map((x) => x.idx), afterPrism });
    }
    for (let p = 0; p < sideFree.length; p++) {
      const st = sideFree[p];
      const downSide = sideFree.slice(p + 1);
      const finals = downSide.filter((x) => x.leg === sideMirrors).map((x) => x.idx);
      if (finals.length) cands.push({ idx: st.idx, finals, extras: downSide.map((x) => x.idx), afterPrism: true });
    }
    if (!cands.length) return null;
    const pref = cands.filter((c) => c.afterPrism);
    const pool = pref.length ? pref : cands;
    const pc = pool[Math.floor(rng() * pool.length)];
    cells[pc.idx] = 8;
    cells[pc.finals[Math.floor(rng() * pc.finals.length)]] = 6;
    const extraBlue = pc.extras.filter((i) => cells[i] === 0);
    if (extraBlue.length && rng() < 0.55) cells[extraBlue[Math.floor(rng() * extraBlue.length)]] = 6;
    if (!mainFinal.some((x) => cells[x.idx] === 5 || cells[x.idx] === 6)) {
      const mf = mainFinal.filter((x) => cells[x.idx] === 0);
      if (!mf.length) return null;
      cells[mf[Math.floor(rng() * mf.length)].idx] = 5;
    }
    if (!sideFinal.some((x) => cells[x.idx] === 5 || cells[x.idx] === 6)) {
      const sf = sideFinal.filter((x) => cells[x.idx] === 0);
      if (!sf.length) return null;
      cells[sf[Math.floor(rng() * sf.length)].idx] = 5;
    }
  } else {
    cells[mainFinal[Math.floor(rng() * mainFinal.length)].idx] = 5;
    if (sideFinal.length) cells[sideFinal[Math.floor(rng() * sideFinal.length)].idx] = 5;
  }
  const rest = mainFree.concat(sideFree).map((x) => x.idx).filter((i) => cells[i] === 0);
  shuffle(rest, rng);
  const wantExtra = Math.min(rest.length, 1 + Math.floor(rng() * 2));
  for (let i = 0; i < wantExtra; i++) cells[rest[i]] = 5;
  // Place stones off the path, then try false bases off or crossed by the path one at a time.
  const offPath: number[] = [], onPathEmpty: number[] = [];
  for (let i = 0; i < m; i++) {
    if (cells[i] !== 0 || i === entryIdx) continue;
    if (used[i] === 0) offPath.push(i);
    else onPathEmpty.push(i);
  }
  const wantStones = STONES[level];
  if (offPath.length < wantStones) return null;
  shuffle(offPath, rng);
  for (let i = 0; i < wantStones; i++) cells[offPath[i]] = 4;
  const initMax = level === 'facile' ? 900 : level === 'moyen' ? 1200 : 1500;
  let cur = makeBoard(level, seed, boardIndex, cells, entryRow, entryCol, entryDir, prismDir);
  const s0 = solveInternal(cur, 4, Math.min(initMax, budget.left));
  budget.left -= s0.steps;
  if (s0.aborted || s0.tooFew || s0.solutions.length < 1 || s0.solutions.length > 3) return null;
  let curSols = s0.solutions;
  if (addDecoys) {
    const decoyPool = offPath.slice(wantStones).concat(onPathEmpty);
    shuffle(decoyPool, rng);
    const decoyMax = level === 'facile' ? 1100 : level === 'moyen' ? 1400 : 1700;
    let attemptLeft = cfg.blue ? 7000 : cfg.prism ? 4500 : 3000;
    for (const idx of decoyPool) {
      if (cur.bases.length >= cfg.bases || budget.left <= 200 || attemptLeft <= 200) break;
      const nextCells = cur.cells.slice();
      nextCells[idx] = 1;
      const cand = makeBoard(level, seed, boardIndex, nextCells, entryRow, entryCol, entryDir, prismDir);
      const res = solveInternal(cand, 4, Math.min(decoyMax, budget.left, attemptLeft));
      budget.left -= res.steps;
      attemptLeft -= res.steps;
      if (!res.aborted && !res.tooFew && res.solutions.length >= 1 && res.solutions.length <= 3) { cur = cand; curSols = res.solutions; }
    }
  }
  return { ...cur, solutions: curSols };
}

export function generateBoard(level: LevelId, seed: number, boardIndex = 0): Board {
  const cfg = LEVELS[level];
  const mixed = (Math.imul(seed | 0, 0x85ebca6b) ^ Math.imul((boardIndex + 1) | 0, 0xc2b2ae35)) | 0;
  const rng = mulberry32(mixed || 1);
  const budget = { left: 36000 };
  const maxAttempts = level === 'facile' ? 120 : level === 'moyen' ? 150 : 180;
  let best: Board | null = null;
  for (let attempt = 0; attempt < maxAttempts && budget.left > 400; attempt++) {
    const b = tryBuildBoard(level, seed, boardIndex, rng, budget, true);
    if (!b) continue;
    if (b.bases.length >= cfg.bases) return b;
    if (!best || b.bases.length > best.bases.length) best = b;
  }
  if (best) return best;
  // Last-resort pass: keep trying with a fresh budget without false bases, never a fixed board.
  const safety = { left: 40000 };
  for (let attempt = 0; attempt < 400 && safety.left > 200; attempt++) {
    const b = tryBuildBoard(level, seed, boardIndex, rng, safety, false);
    if (b) return b;
  }
  throw new Error(`Could not generate ${level} board for seed ${seed}`);
}

export function tutorialBoard(): Board {
  const cells = Array<CellKind>(25).fill(0);
  cells[12] = 1; cells[2] = 1; cells[22] = 1; cells[4] = 5; cells[14] = 4;
  const sol = Array<MirrorVal>(25).fill(0);
  sol[12] = 1; sol[2] = 1;
  return {
    level: 'facile', seed: 1, boardIndex: 0, size: 5, mirrorsTotal: 2, entryRow: 2, entryCol: 0, entryDir: 1, prismDir: 1,
    cells, bases: [2, 12, 22], flowers: [4], solutions: [sol],
  };
}

export function mirrorsUsed(mirrors: readonly MirrorVal[]): number {
  let n = 0;
  for (let i = 0; i < mirrors.length; i++) if (mirrors[i] !== 0) n++;
  return n;
}

export function isSolved(board: Board, mirrors: readonly MirrorVal[]): boolean {
  return mirrorsUsed(mirrors) <= board.mirrorsTotal && traceLight(board, mirrors, false).woken === board.flowers.length;
}

export function findHint(board: Board, mirrors: readonly MirrorVal[]): Hint {
  const sols = board.solutions;
  let bestSol = sols[0], bestDist = Infinity;
  for (const s of sols) {
    let d = 0;
    for (const b of board.bases) if (mirrors[b] !== s[b]) d++;
    if (d < bestDist) { bestDist = d; bestSol = s; }
  }
  const left = board.mirrorsTotal - mirrorsUsed(mirrors);
  const removeCell = board.bases.find((b) => mirrors[b] !== 0 && bestSol[b] === 0);
  if (removeCell !== undefined && left <= 0) return { cell: removeCell, val: 0, reason: 'remove' };
  const turnCell = board.bases.find((b) => mirrors[b] !== 0 && bestSol[b] !== 0 && mirrors[b] !== bestSol[b]);
  if (turnCell !== undefined) return { cell: turnCell, val: bestSol[turnCell], reason: 'turn' };
  const placeCell = board.bases.find((b) => mirrors[b] === 0 && bestSol[b] !== 0);
  if (placeCell !== undefined) {
    const hasBlue = board.cells.includes(8);
    const hasPrism = board.cells.includes(7);
    const reason: HintReason = hasBlue && mirrorsUsed(mirrors) >= 3 ? 'place-blue' : hasPrism && mirrorsUsed(mirrors) === 0 ? 'place-prism' : 'place';
    return { cell: placeCell, val: bestSol[placeCell], reason };
  }
  return { cell: removeCell ?? board.bases[0], val: 0, reason: 'remove' };
}

export function encodeSave(s: SavedRound): string {
  const kept: SavedEdit[][] = [];
  let total = 0;
  for (let i = s.history.length - 1; i >= 0; i--) {
    const g = s.history[i];
    if (!g.length || total + g.length > MAX_UNDO) break;
    kept.push(g); total += g.length;
  }
  kept.reverse();
  const hist = kept.map((g) => g.map((e) => `${e.cell}:${e.prev}`).join(',')).join(';');
  return [
    '1', LEVELS[s.level].code, s.seed.toString(36), String(s.boardIndex),
    Math.max(0, Math.round(s.elapsedMs)).toString(36), String(s.hintsUsed), s.mirrors.join(''), hist,
  ].join('|');
}

export function decodeSave(text: string | undefined): { saved: SavedRound; board: Board } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length !== 8 || parts[0] !== '1') return null;
  const level: LevelId | null = parts[1] === 'f' ? 'facile' : parts[1] === 'm' ? 'moyen' : parts[1] === 'd' ? 'difficile' : null;
  if (!level || !/^[0-9a-z]+$/.test(parts[2]) || !/^[0-4]$/.test(parts[3]) || !/^[0-9a-z]+$/.test(parts[4]) || !/^\d+$/.test(parts[5])) return null;
  const seed = parseInt(parts[2], 36), boardIndex = Number(parts[3]), elapsedMs = parseInt(parts[4], 36), hintsUsed = Number(parts[5]);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff || !Number.isSafeInteger(elapsedMs) || hintsUsed > 999) return null;
  const board = generateBoard(level, seed, boardIndex);
  const raw = parts[6];
  if (raw.length !== board.size * board.size) return null;
  const mirrors: MirrorVal[] = [];
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (board.cells[i] !== 1) { if (ch !== '0') return null; mirrors.push(0); continue; }
    if (ch !== '0' && ch !== '1' && ch !== '2') return null;
    mirrors.push(Number(ch) as MirrorVal);
  }
  if (mirrorsUsed(mirrors) > board.mirrorsTotal) return null;
  const history: SavedEdit[][] = [];
  if (parts[7] !== '') {
    const groups = parts[7].split(';');
    let total = 0;
    for (const grp of groups) {
      if (!grp) return null;
      const edits: SavedEdit[] = [];
      for (const tok of grp.split(',')) {
        const m = /^(\d{1,2}):([012])$/.exec(tok);
        if (!m) return null;
        const cell = Number(m[1]), prev = Number(m[2]) as MirrorVal;
        if (cell >= board.size * board.size || board.cells[cell] !== 1 || ++total > MAX_UNDO) return null;
        edits.push({ cell, prev });
      }
      history.push(edits);
    }
  }
  return { saved: { level, seed, boardIndex, elapsedMs, hintsUsed, mirrors, history }, board };
}

export function decodeProgress(text: string | undefined): BestTimes {
  const best: BestTimes = {};
  if (!text) return best;
  const parts = text.split('|');
  if (parts.length !== 4 || parts[0] !== '1') return best;
  (['facile', 'moyen', 'difficile'] as const).forEach((k, i) => {
    if (/^\d+$/.test(parts[i + 1])) { const ms = Number(parts[i + 1]); if (Number.isSafeInteger(ms) && ms > 0) best[k] = ms; }
  });
  return best;
}

export function recordBest(progress: string | undefined, level: LevelId, elapsedMs: number): string {
  const best = decodeProgress(progress);
  const ms = Math.max(1000, Math.round(elapsedMs));
  if (!best[level] || ms < best[level]!) best[level] = ms;
  return ['1', ...(['facile', 'moyen', 'difficile'] as const).map((k) => (best[k] ? String(Math.round(best[k]!)) : ''))].join('|');
}
