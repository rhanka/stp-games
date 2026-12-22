/**
 * Rules of Le Verger: pure seeded board logic, no DOM and no drawing.
 *
 * Swap two neighbouring fruits to line up three or more of a kind. The lined-up
 * fruits are gathered, the ones above fall, and new chains can follow. A line
 * of four leaves an arrow fruit (row or column clearer); a line of five
 * leaves a basket that harvests a whole kind of fruit. Swapping two special
 * fruits together combines them instead of lining anything up.
 */
import { createRandom, randomInt } from '../../core/random';
import type { LevelDef } from './levels';

export type SpecialKind = 'none' | 'row' | 'col' | 'basket';

export interface Fruit {
  id: number;
  /** 0..5, or -1 for a basket. */
  type: number;
  special: SpecialKind;
}

export interface RunState {
  readonly level: LevelDef;
  readonly cols: number;
  readonly rows: number;
  readonly playable: readonly boolean[];
  fruit: (Fruit | null)[];
  /** Crate layers left on each cell, 0..2. */
  readonly crate: number[];
  readonly moss: boolean[];
  /** Golden leaves, by carrier fruit id: how many leaves that fruit carries. */
  readonly leaves: Map<number, number>;
  nextId: number;
  movesLeft: number;
  score: number;
  gathered: number;
  readonly cratesTotal: number;
  cratesFreed: number;
  readonly mossTotal: number;
  mossLeft: number;
  leavesGot: number;
  leavesTotal: number;
}

export interface Swap {
  readonly a: number;
  readonly b: number;
}

export interface MatchRun {
  readonly cells: readonly number[];
  readonly dir: 'h' | 'v';
  readonly type: number;
}

export interface Placement {
  readonly id: number;
  readonly cell: number;
  readonly type: number;
  readonly special: SpecialKind;
}

export interface CreatedSpecial {
  readonly cell: number;
  readonly id: number;
  readonly kind: SpecialKind;
}

export interface Stage {
  /** Cells whose fruit is gathered in this stage. */
  readonly cleared: readonly number[];
  readonly created: readonly CreatedSpecial[];
  /** Every fruit still on the board at the start of the stage (for animation). */
  readonly placementBefore: readonly Placement[];
  /** Every fruit after gravity and refills (for animation). */
  readonly placementAfter: readonly Placement[];
  readonly cratesBrokenAt: readonly number[];
  readonly mossClearedAt: readonly number[];
  /** Special kinds that fired in this stage (not merely created). */
  readonly fired: readonly SpecialKind[];
  readonly leavesDown: number;
  readonly cascade: number;
}

export type PlanKind = 'match' | 'basket' | 'combo' | 'basketCombo';

export interface Plan {
  readonly kind: PlanKind;
  readonly stages: readonly Stage[];
  readonly clearedCells: readonly number[];
  readonly created: readonly CreatedSpecial[];
  readonly gatheredDelta: number;
  readonly cratesDelta: number;
  readonly mossDelta: number;
  readonly leavesDelta: number;
  readonly scoreDelta: number;
  readonly chain: number;
}

export const colOf = (state: { cols: number }, cell: number) => cell % state.cols;
export const rowOf = (state: { cols: number }, cell: number) => Math.floor(cell / state.cols);
const idx = (cols: number, c: number, r: number) => r * cols + c;

export function neighbours(state: RunState, cell: number): number[] {
  const c = colOf(state, cell);
  const r = rowOf(state, cell);
  const out: number[] = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nc = c + dc;
    const nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= state.cols || nr >= state.rows) continue;
    const n = idx(state.cols, nc, nr);
    if (state.playable[n]) out.push(n);
  }
  return out;
}

export const adjacent = (state: RunState, a: number, b: number) =>
  Math.abs(colOf(state, a) - colOf(state, b)) + Math.abs(rowOf(state, a) - rowOf(state, b)) === 1;

/** Contiguous playable segments of one column, top to bottom. */
function columnSegments(state: RunState, col: number): number[][] {
  const segments: number[][] = [];
  let current: number[] = [];
  for (let r = 0; r < state.rows; r++) {
    const cell = idx(state.cols, col, r);
    if (state.playable[cell]) current.push(cell);
    else if (current.length) {
      segments.push(current);
      current = [];
    }
  }
  if (current.length) segments.push(current);
  return segments;
}

const typeAt = (fruit: readonly (Fruit | null)[], cell: number) => fruit[cell]?.type ?? -2;

export function findRuns(
  fruit: readonly (Fruit | null)[],
  playable: readonly boolean[],
  cols: number,
  rows: number,
): MatchRun[] {
  const runs: MatchRun[] = [];
  for (let r = 0; r < rows; r++) {
    let start = -1;
    let type = -2;
    for (let c = 0; c <= cols; c++) {
      const cell = idx(cols, c, r);
      const t = c < cols && playable[cell] ? typeAt(fruit, cell) : -2;
      if (t >= 0 && t === type) continue;
      if (type >= 0 && start >= 0 && c - start >= 3) {
        runs.push({ cells: Array.from({ length: c - start }, (_, i) => idx(cols, start + i, r)), dir: 'h', type });
      }
      start = c < cols && playable[cell] ? c : -1;
      type = t;
    }
  }
  for (let c = 0; c < cols; c++) {
    let start = -1;
    let type = -2;
    for (let r = 0; r <= rows; r++) {
      const cell = idx(cols, c, r);
      const t = r < rows && playable[cell] ? typeAt(fruit, cell) : -2;
      if (t >= 0 && t === type) continue;
      if (type >= 0 && start >= 0 && r - start >= 3) {
        runs.push({ cells: Array.from({ length: r - start }, (_, i) => idx(cols, c, start + i)), dir: 'v', type });
      }
      start = r < rows && playable[cell] ? r : -1;
      type = t;
    }
  }
  return runs;
}

/** Run length through one cell for its own fruit type, in the given direction. */
function runThrough(
  fruit: readonly (Fruit | null)[],
  playable: readonly boolean[],
  cols: number,
  rows: number,
  cell: number,
  dc: number,
  dr: number,
): number {
  const type = typeAt(fruit, cell);
  if (type < 0) return 0;
  let length = 1;
  let c = colOf({ cols }, cell) + dc;
  let r = rowOf({ cols }, cell) + dr;
  while (c >= 0 && r >= 0 && c < cols && r < rows && playable[idx(cols, c, r)] && typeAt(fruit, idx(cols, c, r)) === type) {
    length++;
    c += dc;
    r += dr;
  }
  c = colOf({ cols }, cell) - dc;
  r = rowOf({ cols }, cell) - dr;
  while (c >= 0 && r >= 0 && c < cols && r < rows && playable[idx(cols, c, r)] && typeAt(fruit, idx(cols, c, r)) === type) {
    length++;
    c -= dc;
    r -= dr;
  }
  return length;
}

const matchesThrough = (
  fruit: readonly (Fruit | null)[],
  playable: readonly boolean[],
  cols: number,
  rows: number,
  cell: number,
) => runThrough(fruit, playable, cols, rows, cell, 1, 0) >= 3 || runThrough(fruit, playable, cols, rows, cell, 0, 1) >= 3;

function swapKind(fa: Fruit, fb: Fruit): PlanKind | null {
  const a = fa.special === 'basket';
  const b = fb.special === 'basket';
  if (a && b) return 'combo';
  if (a || b) {
    const other = a ? fb : fa;
    return other.special === 'none' ? 'basket' : 'basketCombo';
  }
  if (fa.special !== 'none' && fb.special !== 'none') return 'combo';
  return null;
}

export function possibleMovesOn(
  fruit: readonly (Fruit | null)[],
  playable: readonly boolean[],
  cols: number,
  rows: number,
): Swap[] {
  const moves: Swap[] = [];
  const board = [...fruit] as (Fruit | null)[];
  const tryPair = (a: number, b: number) => {
    const fa = board[a];
    const fb = board[b];
    if (!fa || !fb) return;
    if (swapKind(fa, fb) !== null) {
      moves.push({ a, b });
      return;
    }
    if (fa.type === fb.type) return;
    board[a] = fb;
    board[b] = fa;
    const ok = matchesThrough(board, playable, cols, rows, a) || matchesThrough(board, playable, cols, rows, b);
    board[a] = fa;
    board[b] = fb;
    if (ok) moves.push({ a, b });
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = idx(cols, c, r);
      if (!playable[a]) continue;
      if (c + 1 < cols && playable[a + 1]) tryPair(a, a + 1);
      if (r + 1 < rows && playable[a + cols]) tryPair(a, a + cols);
    }
  }
  return moves;
}

export const possibleMoves = (state: RunState) =>
  possibleMovesOn(state.fruit, state.playable, state.cols, state.rows);

export const hasPossibleMove = (state: RunState) => possibleMoves(state).length > 0;

/** Whether a swap would be accepted, without changing anything. */
export function peekSwap(state: RunState, swap: Swap): boolean {
  const { a, b } = swap;
  if (a === b || !state.playable[a] || !state.playable[b] || !adjacent(state, a, b)) return false;
  const fa = state.fruit[a];
  const fb = state.fruit[b];
  if (!fa || !fb) return false;
  if (swapKind(fa, fb) !== null) return true;
  const board = [...state.fruit] as (Fruit | null)[];
  board[a] = fb;
  board[b] = fa;
  return (
    matchesThrough(board, state.playable, state.cols, state.rows, a) ||
    matchesThrough(board, state.playable, state.cols, state.rows, b)
  );
}

export function cloneRun(state: RunState): RunState {
  return {
    ...state,
    fruit: state.fruit.map((f) => (f ? { ...f } : null)),
    crate: [...state.crate],
    moss: [...state.moss],
    leaves: new Map(state.leaves),
  };
}

export function createRun(level: LevelDef, random: () => number): RunState {
  const { cols, rows } = level;
  const size = cols * rows;
  const playable = Array<boolean>(size).fill(false);
  const crate = Array<number>(size).fill(0);
  const moss = Array<boolean>(size).fill(false);
  const leafCells: number[] = [];
  level.shape.forEach((line, r) => {
    [...line].forEach((ch, c) => {
      const cell = idx(cols, c, r);
      if (ch === '.') return;
      playable[cell] = true;
      if (ch === 'm') moss[cell] = true;
      else if (ch === 'c') crate[cell] = 1;
      else if (ch === 'C') crate[cell] = 2;
      else if (ch === 'l') leafCells.push(cell);
    });
  });
  let nextId = 1;
  const deal = (): (Fruit | null)[] => {
    const fruit = Array<Fruit | null>(size).fill(null);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = idx(cols, c, r);
        if (!playable[cell]) continue;
        const blocked = new Set<number>();
        const sameAs = (cell2: number) => {
          const f = fruit[cell2];
          return f ? f.type : -2;
        };
        if (c >= 2 && playable[cell - 1] && playable[cell - 2] && sameAs(cell - 1) === sameAs(cell - 2)) {
          blocked.add(sameAs(cell - 1));
        }
        if (r >= 2 && playable[cell - cols] && playable[cell - 2 * cols] && sameAs(cell - cols) === sameAs(cell - 2 * cols)) {
          blocked.add(sameAs(cell - cols));
        }
        const choices = level.fruitTypes.filter((t) => !blocked.has(t));
        const type = choices[randomInt(random, choices.length)];
        fruit[cell] = { id: nextId++, type, special: 'none' };
      }
    }
    return fruit;
  };
  let fruit = deal();
  for (let attempt = 0; attempt < 200 && possibleMovesOn(fruit, playable, cols, rows).length === 0; attempt++) {
    fruit = deal();
  }
  const state: RunState = {
    level,
    cols,
    rows,
    playable,
    fruit,
    crate,
    moss,
    leaves: new Map(),
    nextId,
    movesLeft: level.moves > 0 ? level.moves : Number.POSITIVE_INFINITY,
    score: 0,
    gathered: 0,
    cratesTotal: crate.filter((n) => n > 0).length,
    cratesFreed: 0,
    mossTotal: moss.filter(Boolean).length,
    mossLeft: moss.filter(Boolean).length,
    leavesGot: 0,
    leavesTotal: 0,
  };
  // A leaf rides the fruit of its cell, unless that cell is the bottom of its segment.
  for (const cell of leafCells) {
    const col = colOf(state, cell);
    const segment = columnSegments(state, col).find((s) => s.includes(cell));
    const target = segment && cell === segment[segment.length - 1] ? segment[0] : cell;
    const f = state.fruit[target];
    if (f) state.leaves.set(f.id, (state.leaves.get(f.id) ?? 0) + 1);
  }
  state.leavesTotal = [...state.leaves.values()].reduce((sum, n) => sum + n, 0);
  return state;
}

const snapshot = (state: RunState): Placement[] =>
  state.fruit.flatMap((f, cell) => (f ? [{ id: f.id, cell, type: f.type, special: f.special }] : []));

/** Lowest playable cell of each column. */
function bottomCells(state: RunState): number[] {
  const bottom: number[] = [];
  for (let c = 0; c < state.cols; c++) {
    for (let r = state.rows - 1; r >= 0; r--) {
      const cell = idx(state.cols, c, r);
      if (state.playable[cell]) {
        bottom.push(cell);
        break;
      }
    }
  }
  return bottom;
}

interface ClearEffects {
  readonly cratesBrokenAt: number[];
  readonly mossClearedAt: number[];
  /** Leaves whose carrier was gathered: the cell they rode on, and how many there were. */
  readonly pendingLeaves: { readonly cell: number; readonly count: number }[];
}

/** Gathers the fruits of `clearSet`, breaks their crates, clears their moss. Creation cells keep their fruit but not their crate or moss. */
function applyClears(
  state: RunState,
  clearSet: ReadonlySet<number>,
  creations: ReadonlyMap<number, SpecialKind>,
  chain: number,
  effects: ClearEffects,
): void {
  const hitGround = (cell: number) => {
    if (state.crate[cell] > 0) {
      state.crate[cell]--;
      state.score += 30;
      effects.cratesBrokenAt.push(cell);
      if (state.crate[cell] === 0) state.cratesFreed++;
    }
    if (state.moss[cell]) {
      state.moss[cell] = false;
      state.mossLeft--;
      state.score += 20;
      effects.mossClearedAt.push(cell);
    }
  };
  for (const cell of clearSet) {
    const f = state.fruit[cell];
    if (!f) continue;
    if (f.type >= 0 && f.type === state.level.goal.fruit) state.gathered++;
    state.score += 10 * chain;
    hitGround(cell);
    const carriedLeaves = state.leaves.get(f.id) ?? 0;
    if (carriedLeaves > 0) {
      effects.pendingLeaves.push({ cell, count: carriedLeaves });
      state.leaves.delete(f.id);
    }
    state.fruit[cell] = null;
  }
  for (const [cell, kind] of creations) {
    const f = state.fruit[cell];
    if (!f) continue;
    hitGround(cell);
    f.special = kind;
    if (kind === 'basket') f.type = -1;
    state.score += 40 * chain;
  }
}

/**
 * Lets every column fall inside its segments and refills from the top.
 * Leaves whose carrier was gathered move to the fruit that lands in their cell.
 * A leaf arriving on the bottom cell of its column is brought down.
 */
function applyGravity(state: RunState, random: () => number, pendingLeaves: ClearEffects['pendingLeaves']): number {
  for (let c = 0; c < state.cols; c++) {
    for (const segment of columnSegments(state, c)) {
      const survivors: Fruit[] = [];
      for (let i = segment.length - 1; i >= 0; i--) {
        const f = state.fruit[segment[i]];
        if (f) survivors.push(f);
      }
      let slot = segment.length - 1;
      for (const f of survivors) {
        state.fruit[segment[slot]] = f;
        slot--;
      }
      // Refills never complete a vertical three by themselves: chains then come
      // from the fall, not from a lucky drip.
      while (slot >= 0) {
        const cell = segment[slot];
        const below = slot + 1 < segment.length ? segment[slot + 1] : -1;
        const belowTwo = slot + 2 < segment.length ? segment[slot + 2] : -1;
        const blockedType =
          below >= 0 && belowTwo >= 0 && state.fruit[below] && state.fruit[below].type === state.fruit[belowTwo]?.type
            ? (state.fruit[below] as Fruit).type
            : -2;
        const choices = state.level.fruitTypes.filter((t) => t !== blockedType);
        state.fruit[cell] = {
          id: state.nextId++,
          type: choices[randomInt(random, choices.length)],
          special: 'none',
        };
        slot--;
      }
    }
  }
  return takeLeavesDown(state, pendingLeaves);
}

function takeLeavesDown(state: RunState, pendingLeaves: ClearEffects['pendingLeaves']): number {
  let down = 0;
  for (const { cell, count } of pendingLeaves) {
    const f = state.fruit[cell];
    if (f) state.leaves.set(f.id, (state.leaves.get(f.id) ?? 0) + count);
  }
  for (const cell of bottomCells(state)) {
    const f = state.fruit[cell];
    if (!f) continue;
    const carried = state.leaves.get(f.id) ?? 0;
    if (carried > 0) {
      state.leaves.delete(f.id);
      state.leavesGot += carried;
      down += carried;
      state.score += 100 * carried;
    }
  }
  return down;
}

function lineCells(state: RunState, cell: number, kind: 'row' | 'col'): number[] {
  const out: number[] = [];
  if (kind === 'row') {
    const r = rowOf(state, cell);
    for (let c = 0; c < state.cols; c++) {
      const at = idx(state.cols, c, r);
      if (state.playable[at]) out.push(at);
    }
  } else {
    const c = colOf(state, cell);
    for (let r = 0; r < state.rows; r++) {
      const at = idx(state.cols, c, r);
      if (state.playable[at]) out.push(at);
    }
  }
  return out;
}

function mostCommonType(state: RunState): number {
  const counts = new Map<number, number>();
  for (const f of state.fruit) if (f && f.type >= 0) counts.set(f.type, (counts.get(f.type) ?? 0) + 1);
  let best = -1;
  let bestCount = 0;
  for (const [type, count] of counts) {
    if (count > bestCount || (count === bestCount && type < best)) {
      best = type;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Special fruits caught in `clearSet` fire: an arrow fruit takes its row or
 * column, a basket takes the most gathered kind of fruit. Blasts can catch
 * further specials, which fire in turn. Creation cells are spared, and fruits
 * in `alreadyFired` (the swapped pair) do not fire a second time.
 */
function expandTriggers(
  state: RunState,
  clearSet: Set<number>,
  creations: ReadonlyMap<number, SpecialKind>,
  alreadyFired: ReadonlySet<number> = new Set(),
): SpecialKind[] {
  // Fruits swapped into their activation (a basket with its partner) have
  // already fired once: a basket then takes only its partner's kind, not the
  // most common kind on top of it.
  const fired = new Set<number>(alreadyFired);
  const firedKinds: SpecialKind[] = [];
  const queue = [...clearSet];
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    const f = state.fruit[cell];
    if (!f || f.special === 'none' || fired.has(f.id)) continue;
    fired.add(f.id);
    firedKinds.push(f.special);
    let added: number[] = [];
    if (f.special === 'row' || f.special === 'col') added = lineCells(state, cell, f.special);
    else if (f.special === 'basket') {
      const type = mostCommonType(state);
      added = state.fruit.flatMap((g, at) => (g && g.type === type ? [at] : []));
    }
    for (const at of added) {
      if (!clearSet.has(at)) {
        clearSet.add(at);
        queue.push(at);
      }
    }
  }
  for (const cell of creations.keys()) clearSet.delete(cell);
  return firedKinds;
}

function pickCreations(state: RunState, runs: readonly MatchRun[], preferred: number): Map<number, SpecialKind> {
  const creations = new Map<number, SpecialKind>();
  const sorted = [...runs].sort((a, b) => b.cells.length - a.cells.length);
  for (const run of sorted) {
    if (run.cells.length < 4) continue;
    const kind: SpecialKind = run.cells.length >= 5 ? 'basket' : run.dir === 'h' ? 'row' : 'col';
    const middle = (run.cells.length - 1) / 2;
    const ordered = [...run.cells].sort((x, y) => Math.abs(run.cells.indexOf(x) - middle) - Math.abs(run.cells.indexOf(y) - middle));
    const candidates = run.cells.includes(preferred) ? [preferred, ...ordered.filter((c) => c !== preferred)] : ordered;
    const chosen =
      candidates.find((c) => state.fruit[c]?.special === 'none') ?? candidates.find((c) => !creations.has(c)) ?? candidates[0];
    if (chosen !== undefined && !creations.has(chosen)) creations.set(chosen, kind);
  }
  return creations;
}

function executeStage(
  state: RunState,
  random: () => number,
  record: boolean,
  chain: number,
  clearSet: ReadonlySet<number>,
  creations: ReadonlyMap<number, SpecialKind>,
  fired: readonly SpecialKind[] = [],
): Stage {
  const placementBefore = record ? snapshot(state) : [];
  const effects: ClearEffects = { cratesBrokenAt: [], mossClearedAt: [], pendingLeaves: [] };
  applyClears(state, clearSet, creations, chain, effects);
  const created: CreatedSpecial[] = [...creations].flatMap(([cell, kind]) => {
    const f = state.fruit[cell];
    return f ? [{ cell, id: f.id, kind }] : [];
  });
  const leavesDown = applyGravity(state, random, effects.pendingLeaves);
  return {
    cleared: [...clearSet],
    created,
    placementBefore,
    placementAfter: record ? snapshot(state) : [],
    cratesBrokenAt: effects.cratesBrokenAt,
    mossClearedAt: effects.mossClearedAt,
    fired,
    leavesDown,
    cascade: chain,
  };
}

/** Cells gathered when two swapped fruits fire without a line-up. The swap itself is already applied. */
function activationCells(state: RunState, swap: Swap, kind: PlanKind): Set<number> {
  const fa = state.fruit[swap.a] as Fruit;
  const fb = state.fruit[swap.b] as Fruit;
  const cells = new Set<number>();
  const addType = (type: number) => {
    state.fruit.forEach((f, at) => {
      if (f && f.type === type) cells.add(at);
    });
  };
  if (fa.special === 'basket' && fb.special === 'basket') {
    state.playable.forEach((ok, at) => {
      if (ok) cells.add(at);
    });
    return cells;
  }
  if (kind === 'combo') {
    if (fa.special === 'row' || fa.special === 'col') lineCells(state, swap.a, fa.special).forEach((c) => cells.add(c));
    if (fb.special === 'row' || fb.special === 'col') lineCells(state, swap.b, fb.special).forEach((c) => cells.add(c));
    // Two clearers pointing the same way along the line they share would
    // otherwise clear exactly what one of them clears: each also takes the
    // perpendicular line through its own cell.
    if (fa.special === 'row' && fb.special === 'row' && rowOf(state, swap.a) === rowOf(state, swap.b)) {
      lineCells(state, swap.a, 'col').forEach((c) => cells.add(c));
      lineCells(state, swap.b, 'col').forEach((c) => cells.add(c));
    } else if (fa.special === 'col' && fb.special === 'col' && colOf(state, swap.a) === colOf(state, swap.b)) {
      lineCells(state, swap.a, 'row').forEach((c) => cells.add(c));
      lineCells(state, swap.b, 'row').forEach((c) => cells.add(c));
    }
    return cells;
  }
  const basketCell = fa.special === 'basket' ? swap.a : swap.b;
  const otherCell = fa.special === 'basket' ? swap.b : swap.a;
  const other = state.fruit[otherCell] as Fruit;
  cells.add(basketCell);
  if (other.type >= 0) addType(other.type);
  if (kind === 'basketCombo' && (other.special === 'row' || other.special === 'col')) {
    lineCells(state, otherCell, other.special).forEach((c) => cells.add(c));
  }
  return cells;
}

/**
 * Plays one swap on the state. Returns the whole plan (fruits gathered and
 * fallen, stage by stage) or null when the swap lines nothing up and fires no
 * special; in that case nothing has changed.
 */
export function planSwap(state: RunState, swap: Swap, random: () => number, record = true): Plan | null {
  const { a, b } = swap;
  if (a === b || !state.playable[a] || !state.playable[b] || !adjacent(state, a, b)) return null;
  const fa = state.fruit[a];
  const fb = state.fruit[b];
  if (!fa || !fb) return null;
  const kind = swapKind(fa, fb);
  if (kind === null) {
    const board = [...state.fruit] as (Fruit | null)[];
    board[a] = fb;
    board[b] = fa;
    if (
      !matchesThrough(board, state.playable, state.cols, state.rows, a) &&
      !matchesThrough(board, state.playable, state.cols, state.rows, b)
    ) {
      return null;
    }
  }
  const before = {
    gathered: state.gathered,
    cratesFreed: state.cratesFreed,
    mossLeft: state.mossLeft,
    leavesGot: state.leavesGot,
    score: state.score,
  };
  state.fruit[a] = fb;
  state.fruit[b] = fa;
  if (Number.isFinite(state.movesLeft)) state.movesLeft--;
  const stages: Stage[] = [];
  let chain = 1;
  if (kind !== null) {
    const clearSet = activationCells(state, swap, kind);
    const fired = expandTriggers(state, clearSet, new Map(), new Set([fa.id, fb.id]));
    stages.push(executeStage(state, random, record, chain, clearSet, new Map(), fired));
    chain++;
  }
  for (let guard = 0; guard < 60; guard++) {
    const runs = findRuns(state.fruit, state.playable, state.cols, state.rows);
    if (runs.length === 0) break;
    const creations = pickCreations(state, runs, b);
    const clearSet = new Set<number>(runs.flatMap((run) => [...run.cells]));
    const fired = expandTriggers(state, clearSet, creations);
    const stage = executeStage(state, random, record, chain, clearSet, creations, fired);
    stages.push(stage);
    chain++;
  }
  return {
    kind: kind ?? 'match',
    stages,
    clearedCells: stages.flatMap((s) => [...s.cleared]),
    created: stages.flatMap((s) => [...s.created]),
    gatheredDelta: state.gathered - before.gathered,
    cratesDelta: state.cratesFreed - before.cratesFreed,
    mossDelta: before.mossLeft - state.mossLeft,
    leavesDelta: state.leavesGot - before.leavesGot,
    scoreDelta: state.score - before.score,
    chain: stages.length,
  };
}

/** Shuffles the fruits gently: the same fruits, other cells, no line-up, at least one swap. Crates, moss and leaves stay with their fruit. */
export function shuffleBoard(state: RunState, random: () => number): boolean {
  const cells = state.fruit.flatMap((f, at) => (f && state.playable[at] ? [at] : []));
  const fruits = cells.map((at) => state.fruit[at]) as Fruit[];
  const original = [...state.fruit];
  for (let attempt = 0; attempt < 120; attempt++) {
    const shuffledFruits = [...fruits];
    for (let i = shuffledFruits.length - 1; i > 0; i--) {
      const j = randomInt(random, i + 1);
      [shuffledFruits[i], shuffledFruits[j]] = [shuffledFruits[j], shuffledFruits[i]];
    }
    cells.forEach((at, i) => {
      state.fruit[at] = shuffledFruits[i];
    });
    if (
      findRuns(state.fruit, state.playable, state.cols, state.rows).length === 0 &&
      possibleMovesOn(state.fruit, state.playable, state.cols, state.rows).length > 0
    ) {
      // A leaf shuffled onto a bottom cell is down at once, not next move.
      takeLeavesDown(state, []);
      return true;
    }
  }
  cells.forEach((at) => {
    state.fruit[at] = original[at] as Fruit;
  });
  return false;
}

/** A decent next swap, scored cheaply so it stays well inside one frame. */
export function hintMove(state: RunState): Swap | null {
  const moves = possibleMoves(state);
  if (moves.length === 0) return null;
  const board = [...state.fruit] as (Fruit | null)[];
  let best: Swap = moves[0];
  let bestScore = -Infinity;
  for (const move of moves) {
    const fa = board[move.a] as Fruit;
    const fb = board[move.b] as Fruit;
    const kind = swapKind(fa, fb);
    let score: number;
    if (kind !== null) {
      score = kind === 'basket' ? 80 : 120;
    } else {
      board[move.a] = fb;
      board[move.b] = fa;
      score =
        runThrough(board, state.playable, state.cols, state.rows, move.a, 1, 0) +
        runThrough(board, state.playable, state.cols, state.rows, move.a, 0, 1) +
        runThrough(board, state.playable, state.cols, state.rows, move.b, 1, 0) +
        runThrough(board, state.playable, state.cols, state.rows, move.b, 0, 1);
      if (fa.type === state.level.goal.fruit || fb.type === state.level.goal.fruit) score += 8;
      if (fa.special !== 'none' || fb.special !== 'none') score += 10;
      board[move.a] = fa;
      board[move.b] = fb;
    }
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best;
}

export function goalProgress(state: RunState): { have: number; need: number } {
  const goal = state.level.goal;
  switch (goal.kind) {
    case 'gather':
      return { have: state.gathered, need: goal.count };
    case 'free':
      return { have: state.cratesFreed, need: state.cratesTotal };
    case 'moss':
      return { have: state.mossTotal - state.mossLeft, need: state.mossTotal };
    case 'down':
      return { have: state.leavesGot, need: goal.count };
  }
}

export function goalDone(state: RunState): boolean {
  if (state.level.id === 0) return false;
  const { have, need } = goalProgress(state);
  return need > 0 && have >= need;
}

export type SolveMode = 'best' | 'worst' | 'first';

function moveValue(before: RunState, after: RunState, plan: Plan): number {
  const base = goalProgress(before).have;
  const prog = goalProgress(after);
  let score = (prog.have - base) * 1000 + plan.clearedCells.length * 10 + plan.created.length * 60 + plan.chain * 8;
  if (after.level.goal.kind === 'free') {
    // A first hit on a double crate frees nothing yet, but it is progress all the same.
    score += plan.stages.reduce((sum, s) => sum + s.cratesBrokenAt.length, 0) * 400;
  }
  if (after.level.goal.kind === 'down') {
    score += (plan.stages[0]?.leavesDown ?? 0) * 400;
    // Distance to the bottom tray through the board's own passages: a leaf above
    // a hole must travel sideways to a gap column before it can fall further.
    const dist = new Array<number>(after.cols * after.rows).fill(-1);
    const queue: number[] = [];
    for (let c = 0; c < after.cols; c++) {
      for (let r = after.rows - 1; r >= 0; r--) {
        const cell = r * after.cols + c;
        if (after.playable[cell]) {
          dist[cell] = 0;
          queue.push(cell);
          break;
        }
      }
    }
    for (let head = 0; head < queue.length; head++) {
      for (const next of neighbours(after, queue[head])) {
        if (dist[next] === -1) {
          dist[next] = dist[queue[head]] + 1;
          queue.push(next);
        }
      }
    }
    const cellById = new Map<number, number>();
    after.fruit.forEach((f, at) => {
      if (f) cellById.set(f.id, at);
    });
    for (const id of after.leaves.keys()) {
      const cell = cellById.get(id);
      if (cell !== undefined) score -= (dist[cell] ?? 99) * 180;
    }
  }
  if (goalDone(after)) score += 100_000;
  return score;
}

/**
 * The test player: greedy, it plays the swap whose whole cascade helps the goal
 * most (or the worst, or the first, when asked). It mutates `state` and returns
 * the swaps it played, so a view test can replay them by touch or keyboard.
 */
export function solveRun(
  state: RunState,
  random: () => number,
  mode: SolveMode = 'best',
): { won: boolean; swaps: Swap[] } {
  const swaps: Swap[] = [];
  for (let guard = 0; guard < 400; guard++) {
    if (goalDone(state)) return { won: true, swaps };
    if (Number.isFinite(state.movesLeft) && state.movesLeft <= 0) return { won: false, swaps };
    const moves = possibleMoves(state);
    if (moves.length === 0) {
      if (!shuffleBoard(state, random)) return { won: false, swaps };
      continue;
    }
    let chosen = moves[0];
    if (mode !== 'first') {
      let bestValue = mode === 'best' ? -Infinity : Infinity;
      moves.forEach((swap, i) => {
        // Two imagined refills per swap, averaged: cascades are luck, depth is not.
        let value = 0;
        let plans = 0;
        for (const seedSalt of [0, 7919]) {
          const simRandom = createRandom(1_234_567 + i * 97 + swaps.length * 13_107 + seedSalt);
          const clone = cloneRun(state);
          const plan = planSwap(clone, swap, simRandom, false);
          if (!plan) continue;
          value += moveValue(state, clone, plan);
          plans++;
        }
        if (plans === 0) return;
        value /= plans;
        if (mode === 'best' ? value > bestValue : value < bestValue) {
          bestValue = value;
          chosen = swap;
        }
      });
    }
    const plan = planSwap(state, chosen, random, false);
    if (!plan) return { won: false, swaps };
    swaps.push(chosen);
  }
  return { won: goalDone(state), swaps };
}
