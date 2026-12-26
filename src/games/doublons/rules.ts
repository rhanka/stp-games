/** Pure rules of Doublons: no DOM, no renderer, no clock. */

export const DIRS = ['up', 'down', 'left', 'right'] as const;
export type Dir = (typeof DIRS)[number];
export const MAX_RANK = 11;
export const MAX_HISTORY = 3;

export const LEVELS = {
  facile: { size: 5, target: 8, undos: 3 },
  moyen: { size: 4, target: 9, undos: 3 },
  difficile: { size: 4, target: 10, undos: 0 },
} as const;
export type LevelId = keyof typeof LEVELS;

export interface RoundState {
  readonly level: LevelId;
  readonly size: number;
  readonly target: number;
  readonly cells: readonly number[];
  readonly score: number;
  readonly undosLeft: number;
  readonly reached: boolean;
  readonly rng: number;
}

export interface TileAnim {
  readonly fromRow: number;
  readonly fromCol: number;
  readonly toRow: number;
  readonly toCol: number;
  readonly rank: number;
  readonly kind: 'move' | 'merge' | 'absorbed' | 'spawn';
}

export interface StepResult {
  readonly state: RoundState;
  readonly merges: readonly number[];
  readonly gained: number;
  readonly anims: readonly TileAnim[];
  readonly newlyReached: boolean;
  readonly stuck: boolean;
}

/** Pure mulberry32 step so the RNG state travels inside every saved round. */
export function nextRandom(rng: number): readonly [value: number, state: number] {
  const state = (rng + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, state];
}

/** Slides one line right (toward its last index), merging equal pairs at most once. */
export function slideLineRight(line: readonly number[]): {
  line: number[];
  gained: number;
  merges: number[];
  moves: { from: number; to: number; rank: number; kind: 'move' | 'merge' | 'absorbed' }[];
} {
  const n = line.length;
  const out = Array<number>(n).fill(0);
  const merges: number[] = [];
  const moves: { from: number; to: number; rank: number; kind: 'move' | 'merge' | 'absorbed' }[] = [];
  let gained = 0;
  let write = n - 1;
  for (let i = n - 1; i >= 0; i--) {
    const rank = line[i];
    if (rank === 0) continue;
    if (out[write] === 0) {
      out[write] = rank;
      moves.push({ from: i, to: write, rank, kind: 'move' });
    } else if (out[write] === rank && rank < MAX_RANK) {
      const next = rank + 1;
      out[write] = next;
      gained += 1 << next;
      merges.push(next);
      // Mark the stationary merge input so the pop phase draws only the upgraded stone.
      const prev = moves[moves.length - 1];
      if (prev) prev.kind = 'absorbed';
      moves.push({ from: i, to: write, rank, kind: 'merge' });
      write--;
    } else {
      write--;
      out[write] = rank;
      moves.push({ from: i, to: write, rank, kind: 'move' });
    }
  }
  return { line: out, gained, merges, moves };
}

const cellAt = (size: number, dir: Dir, line: number, pos: number): readonly [row: number, col: number] => (
  dir === 'right' ? [line, pos]
    : dir === 'left' ? [line, size - 1 - pos]
      : dir === 'down' ? [pos, line]
        : [size - 1 - pos, line]
);

export function applySlide(cells: readonly number[], size: number, dir: Dir): { cells: number[]; changed: boolean; gained: number; merges: number[]; anims: TileAnim[] } {
  const next = Array<number>(size * size).fill(0);
  const merges: number[] = [];
  const anims: TileAnim[] = [];
  let gained = 0;
  let changed = false;
  for (let line = 0; line < size; line++) {
    const values = Array.from({ length: size }, (_, pos) => {
      const [r, c] = cellAt(size, dir, line, pos);
      return cells[r * size + c];
    });
    const res = slideLineRight(values);
    gained += res.gained;
    merges.push(...res.merges);
    for (let pos = 0; pos < size; pos++) {
      const [r, c] = cellAt(size, dir, line, pos);
      const index = r * size + c;
      next[index] = res.line[pos];
      if (next[index] !== cells[index]) changed = true;
    }
    for (const move of res.moves) {
      const [fromRow, fromCol] = cellAt(size, dir, line, move.from);
      const [toRow, toCol] = cellAt(size, dir, line, move.to);
      anims.push({ fromRow, fromCol, toRow, toCol, rank: move.rank, kind: move.kind });
    }
  }
  return { cells: next, changed, gained, merges, anims };
}

export function hasMoves(cells: readonly number[], size: number): boolean {
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const v = cells[r * size + c];
      if (v === 0) return true;
      if (v < MAX_RANK && ((c + 1 < size && cells[r * size + c + 1] === v) || (r + 1 < size && cells[(r + 1) * size + c] === v))) return true;
    }
  }
  return false;
}

function spawnTile(cells: readonly number[], rng: number): { cells: number[]; rng: number; row: number; col: number; rank: number } | null {
  const empties: number[] = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] === 0) empties.push(i);
  if (empties.length === 0) return null;
  const [pick, rng1] = nextRandom(rng);
  const [kind, rng2] = nextRandom(rng1);
  const index = empties[Math.floor(pick * empties.length)];
  const rank = kind < 0.9 ? 1 : 2;
  const next = cells.slice();
  next[index] = rank;
  const size = Math.round(Math.sqrt(cells.length));
  return { cells: next, rng: rng2, row: Math.floor(index / size), col: index % size, rank };
}

export function newRound(level: LevelId, seed: number): RoundState {
  const { size, target, undos } = LEVELS[level];
  let cells: number[] = Array<number>(size * size).fill(0);
  let rng = seed >>> 0;
  for (let i = 0; i < 2; i++) {
    const spawned = spawnTile(cells, rng);
    if (spawned) { cells = spawned.cells; rng = spawned.rng; }
  }
  return { level, size, target, cells, score: 0, undosLeft: undos, reached: false, rng };
}

export function stepRound(state: RoundState, dir: Dir): StepResult | null {
  const slid = applySlide(state.cells, state.size, dir);
  if (!slid.changed) return null;
  const spawned = spawnTile(slid.cells, state.rng);
  const cells = spawned ? spawned.cells : slid.cells;
  const rng = spawned ? spawned.rng : state.rng;
  const anims = spawned ? [...slid.anims, { fromRow: spawned.row, fromCol: spawned.col, toRow: spawned.row, toCol: spawned.col, rank: spawned.rank, kind: 'spawn' as const }] : slid.anims;
  const reached = state.reached || slid.merges.some((rank) => rank >= state.target);
  return {
    state: { ...state, cells, score: state.score + slid.gained, reached, rng },
    merges: slid.merges,
    gained: slid.gained,
    anims,
    newlyReached: !state.reached && reached,
    stuck: !hasMoves(cells, state.size),
  };
}

function encodeState(state: RoundState): string {
  const cells = state.cells.map((v) => v.toString(36)).join('');
  return `v1/${state.level}/${state.size}/${state.score}/${state.undosLeft}/${state.reached ? 1 : 0}/${state.rng >>> 0}/${cells}`;
}

/** Encodes a round with an explicit undo history section after a pipe separator (empty after `|` when none). */
export function encodeSave(state: RoundState, history: readonly RoundState[] = []): string {
  const base = encodeState(state);
  const limit = Math.min(MAX_HISTORY, LEVELS[state.level].undos, state.undosLeft);
  if (limit === 0 || history.length === 0) return `${base}|`;
  const recent = history.slice(-limit);
  return `${base}|${recent.map(encodeState).join('|')}`;
}

export function parseSave(text: string | undefined): RoundState | null {
  if (!text) return null;
  const parts = text.split('/');
  if (parts.length !== 8 || parts[0] !== 'v1') return null;
  const [, level, sizeStr, scoreStr, undoStr, reachedStr, rngStr, cellsStr] = parts;
  if (!(level in LEVELS)) return null;
  const cfg = LEVELS[level as LevelId];
  if (sizeStr !== String(cfg.size) || !/^\d+$/.test(scoreStr) || !/^\d+$/.test(undoStr) || (reachedStr !== '0' && reachedStr !== '1') || !/^\d+$/.test(rngStr)) return null;
  const score = Number(scoreStr), undosLeft = Number(undoStr), rng = Number(rngStr);
  if (!Number.isSafeInteger(score) || score > 1e7 || undosLeft < 0 || undosLeft > cfg.undos || rng > 0xffffffff) return null;
  if (cellsStr.length !== cfg.size * cfg.size || !/^[0-9ab]+$/.test(cellsStr)) return null;
  const cells = Array.from(cellsStr, (ch) => parseInt(ch, 36));
  const reached = reachedStr === '1';
  if (!cells.some((v) => v > 0) || (reached && !cells.some((v) => v >= cfg.target)) || !hasMoves(cells, cfg.size)) return null;
  return { level: level as LevelId, size: cfg.size, target: cfg.target, cells, score, undosLeft, reached, rng: rng >>> 0 };
}

/** Parses a saved round along with its explicit undo history section (empty after `|` when none). */
export function parseRoundSave(text: string | undefined): { state: RoundState; history: RoundState[] } | null {
  if (!text) return null;
  const parts = text.split('|');
  if (parts.length < 2) return null;
  const state = parseSave(parts[0]);
  if (!state) return null;
  const limit = Math.min(MAX_HISTORY, LEVELS[state.level].undos);
  if (parts.length === 2 && parts[1] === '') return { state, history: [] };
  if (parts.length - 1 > limit) return null;
  const history: RoundState[] = [];
  for (let i = 1; i < parts.length; i++) {
    const prev = parseSave(parts[i]);
    if (!prev || prev.level !== state.level || prev.size !== state.size) return null;
    history.push(prev);
  }
  return { state, history };
}

const snakeCache = new Map<number, number[][]>();
function snakesOf(size: number): number[][] {
  const cached = snakeCache.get(size);
  if (cached) return cached;
  const n = size * size;
  const tables = [0, 1, 2, 3].map((corner) => {
    const w = Array<number>(n).fill(0);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const order = r * size + (r % 2 === 0 ? c : size - 1 - c);
        const rr = corner >= 2 ? size - 1 - r : r;
        const cc = corner % 2 === 1 ? size - 1 - c : c;
        w[rr * size + cc] = 1.7 ** (n - 1 - order);
      }
    }
    return w;
  });
  snakeCache.set(size, tables);
  return tables;
}

function evaluate(cells: readonly number[], size: number): number {
  const snakes = snakesOf(size);
  let empty = 0, maxRank = 0, maxAt = 0, merges = 0, smooth = 0;
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  for (let i = 0; i < cells.length; i++) {
    const v = cells[i];
    if (v === 0) { empty++; continue; }
    const val = 1 << v;
    if (v > maxRank) { maxRank = v; maxAt = i; }
    s0 += val * snakes[0][i]; s1 += val * snakes[1][i]; s2 += val * snakes[2][i]; s3 += val * snakes[3][i];
    const r = Math.floor(i / size), c = i % size;
    if (c + 1 < size && cells[i + 1] > 0) {
      if (cells[i + 1] === v && v < MAX_RANK) merges += val;
      smooth -= Math.abs(v - cells[i + 1]);
    }
    if (r + 1 < size && cells[i + size] > 0) {
      if (cells[i + size] === v && v < MAX_RANK) merges += val;
      smooth -= Math.abs(v - cells[i + size]);
    }
  }
  const last = size - 1;
  const atCorner = maxAt === 0 || maxAt === last || maxAt === last * size || maxAt === last * size + last;
  return Math.max(s0, s1, s2, s3) + empty * 320 + merges * 16 + smooth * 22 + (atCorner ? (1 << maxRank) * 6 : 0);
}

/** Small expectimax with memoization, bounded to finish well under 30 ms. */
export function bestDirection(cells: readonly number[], size: number): Dir | null {
  const legal = DIRS.map((dir) => ({ dir, res: applySlide(cells, size, dir) })).filter((entry) => entry.res.changed);
  if (legal.length === 0) return null;
  if (legal.length === 1) return legal[0].dir;
  const memo = new Map<string, number>();
  const deadline = Date.now() + 20;
  let nodes = 0;
  const search = (board: readonly number[], depth: number): number => {
    if (depth <= 0 || nodes > 480 || Date.now() > deadline) return evaluate(board, size);
    const key = `${depth}:${board.map((v) => v.toString(36)).join('')}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    nodes++;
    const empties: number[] = [];
    for (let i = 0; i < board.length; i++) if (board[i] === 0) empties.push(i);
    if (empties.length === 0) return evaluate(board, size);
    const count = Math.min(empties.length, depth > 1 ? 4 : 5);
    let total = 0;
    const trial = board.slice();
    for (let i = 0; i < count; i++) {
      const idx = empties[Math.floor((i * empties.length) / count)];
      const ranks = depth > 1 ? [1] : [1, 2];
      let cellVal = 0;
      for (const r of ranks) {
        trial[idx] = r;
        let best = -Infinity;
        for (const dir of DIRS) {
          const moved = applySlide(trial, size, dir);
          if (!moved.changed) continue;
          const score = moved.gained * 8 + search(moved.cells, depth - 1);
          if (score > best) best = score;
        }
        cellVal += (ranks.length === 1 ? 1 : r === 1 ? 0.9 : 0.1) * (best === -Infinity ? evaluate(trial, size) - 5000 : best);
      }
      trial[idx] = 0;
      total += cellVal;
    }
    const result = total / count;
    memo.set(key, result);
    return result;
  };
  let bestDir = legal[0].dir;
  let bestScore = -Infinity;
  for (const { dir, res } of legal) {
    const score = res.gained * 12 + search(res.cells, 1);
    if (score > bestScore) { bestScore = score; bestDir = dir; }
  }
  return bestDir;
}
