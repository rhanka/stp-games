/**
 * Pure 3D orthographic-projection puzzle rules for Vu d'en haut / Seen from Above.
 * Grid is N = 3 (3x3x3 = 27 voxels), encoded in a single positive 27-bit integer mask:
 * bit index = y * 9 + z * 3 + x  (x in 0..2 left-right, y in 0..2 bottom-top, z in 0..2 back-front).
 */

export const N = 3;
export const VOXELS = N * N * N; // 27
export const ROUND_STAGES = 3;
export const MAX_UNDO = 48;
export const MAX_HINTS = 3;
export const MAX_SAVE_LENGTH = 512;

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type ToolMode = 'place' | 'remove';

export const LEVEL_CODES: Record<LevelId, string> = {
  facile: 'f',
  moyen: 'm',
  difficile: 'd',
};

export function isLevelId(value: string | undefined): value is LevelId {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

function decodeLevelCode(code: string): LevelId | null {
  if (code === 'f') return 'facile';
  if (code === 'm') return 'moyen';
  if (code === 'd') return 'difficile';
  return null;
}

export const MASK_ALL = (1 << VOXELS) - 1;
const MASK_Y0 = 0x1ff; // y = 0 (bits 0..8)
const repeatLayers = (layer: number): number => layer | (layer << 9) | (layer << 18);
const MASK_X_NOT0 = repeatLayers(0x1b6); // 110 110 110
const MASK_X_NOT2 = repeatLayers(0x0db); // 011 011 011
const MASK_Z_NOT0 = repeatLayers(0x1f8); // 111 111 000
const MASK_Z_NOT2 = repeatLayers(0x03f); // 000 111 111

export function vIdx(x: number, y: number, z: number): number {
  return y * 9 + z * 3 + x;
}

export function vBit(x: number, y: number, z: number): number {
  return 1 << (y * 9 + z * 3 + x);
}

export function hasBlock(mask: number, x: number, y: number, z: number): boolean {
  if (x < 0 || x >= N || y < 0 || y >= N || z < 0 || z >= N) return false;
  return (mask & vBit(x, y, z)) !== 0;
}

export function popCount(mask: number): number {
  let m = mask & MASK_ALL;
  let count = 0;
  while (m !== 0) {
    m &= m - 1;
    count++;
  }
  return count;
}

export function topEmptyY(mask: number, x: number, z: number): number {
  for (let y = 0; y < N; y++) {
    if ((mask & vBit(x, y, z)) === 0) return y;
  }
  return -1;
}

export function topFilledY(mask: number, x: number, z: number): number {
  for (let y = N - 1; y >= 0; y--) {
    if ((mask & vBit(x, y, z)) !== 0) return y;
  }
  return -1;
}

export function hasOrthogonalNeighbour(mask: number, x: number, y: number, z: number): boolean {
  if (y === 0) return true;
  if (hasBlock(mask, x, y - 1, z)) return true;
  if (hasBlock(mask, x, y + 1, z)) return true;
  if (hasBlock(mask, x - 1, y, z)) return true;
  if (hasBlock(mask, x + 1, y, z)) return true;
  if (hasBlock(mask, x, y, z - 1)) return true;
  if (hasBlock(mask, x, y, z + 1)) return true;
  return false;
}

/** True when every block above y = 0 rests directly on a block below it. */
export function isGrounded(mask: number): boolean {
  const m = mask & MASK_ALL;
  return ((m >> 9) & ~m) === 0;
}

/** Bitmask of all blocks connected orthogonally to the plinth (y = 0). */
export function connectedMask(mask: number): number {
  const m = mask & MASK_ALL;
  let seen = m & MASK_Y0;
  if (seen === 0) return 0;
  while (true) {
    const expanded =
      seen |
      ((seen & MASK_X_NOT0) >> 1) |
      ((seen & MASK_X_NOT2) << 1) |
      ((seen & MASK_Z_NOT0) >> 3) |
      ((seen & MASK_Z_NOT2) << 3) |
      (seen >> 9) |
      ((seen << 9) & MASK_ALL);
    const next = expanded & m;
    if (next === seen) return seen;
    seen = next;
  }
}

export function isConnected(mask: number): boolean {
  const m = mask & MASK_ALL;
  return m !== 0 && connectedMask(m) === m;
}

export function floatingMask(mask: number): number {
  const m = mask & MASK_ALL;
  return m & ~connectedMask(m);
}

export interface Projections {
  top: number;           // 9-bit mask, bit = z * 3 + x
  front: number;         // 9-bit mask, bit = y * 3 + x
  right: number;         // 9-bit mask, bit = y * 3 + z
  topCounts: number[];   // length 9, indexed z * 3 + x
  frontCounts: number[]; // length 9, indexed y * 3 + x
  rightCounts: number[]; // length 9, indexed y * 3 + z
}

export function createProjections(): Projections {
  return {
    top: 0,
    front: 0,
    right: 0,
    topCounts: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    frontCounts: [0, 0, 0, 0, 0, 0, 0, 0, 0],
    rightCounts: [0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

/** Zero-allocation projection writer for render & solver loops. */
export function writeProjections(mask: number, out: Projections): Projections {
  let top = 0;
  let front = 0;
  let right = 0;
  const tc = out.topCounts;
  const fc = out.frontCounts;
  const rc = out.rightCounts;
  for (let i = 0; i < 9; i++) {
    tc[i] = 0;
    fc[i] = 0;
    rc[i] = 0;
  }
  const m = mask & MASK_ALL;
  for (let y = 0; y < N; y++) {
    const yBase = y * 9;
    const fy = y * 3;
    for (let z = 0; z < N; z++) {
      const zBase = yBase + z * 3;
      const tz = z * 3;
      const rz = fy + z;
      for (let x = 0; x < N; x++) {
        if ((m & (1 << (zBase + x))) === 0) continue;
        const ti = tz + x;
        const fi = fy + x;
        top |= 1 << ti;
        front |= 1 << fi;
        right |= 1 << rz;
        tc[ti]++;
        fc[fi]++;
        rc[rz]++;
      }
    }
  }
  out.top = top;
  out.front = front;
  out.right = right;
  return out;
}

export function projectMask(mask: number): Projections {
  return writeProjections(mask, createProjections());
}

export interface StageDef {
  readonly index: number;      // 0..35
  readonly level: LevelId;
  readonly localIndex: number; // 0..11
  readonly nameIndex: number;  // 0..11
  readonly budget: number;
  readonly overhangs: boolean;
  readonly top: number;
  readonly front: number;
  readonly right: number;
  readonly topCounts: readonly number[];   // -1 = unstamped, 1..3 = exact ray count
  readonly frontCounts: readonly number[];
  readonly rightCounts: readonly number[];
  readonly witnessMask: number;
  readonly hull: number;
}

export function hullOfProjections(top: number, front: number, right: number): number {
  let h = 0;
  for (let y = 0; y < N; y++) {
    for (let z = 0; z < N; z++) {
      const r = (right >> (y * 3 + z)) & 1;
      if (!r) continue;
      for (let x = 0; x < N; x++) {
        if (((top >> (z * 3 + x)) & 1) && ((front >> (y * 3 + x)) & 1)) {
          h |= vBit(x, y, z);
        }
      }
    }
  }
  return h;
}

const checkProj = createProjections();

export function isDone(stage: StageDef, mask: number): boolean {
  const m = mask & MASK_ALL;
  if (popCount(m) !== stage.budget) return false;
  const p = writeProjections(m, checkProj);
  if (p.top !== stage.top || p.front !== stage.front || p.right !== stage.right) return false;
  for (let i = 0; i < 9; i++) {
    if (stage.topCounts[i] >= 0 && p.topCounts[i] !== stage.topCounts[i]) return false;
    if (stage.frontCounts[i] >= 0 && p.frontCounts[i] !== stage.frontCounts[i]) return false;
    if (stage.rightCounts[i] >= 0 && p.rightCounts[i] !== stage.rightCounts[i]) return false;
  }
  return stage.overhangs ? isConnected(m) : isGrounded(m);
}

/** True when any voxel in `mask` hits a blank cell or exceeds a stamped ray count. */
export function offendingMask(stage: StageDef, mask: number): number {
  const m = mask & MASK_ALL;
  const p = writeProjections(m, checkProj);
  let bad = m & ~stage.hull;
  for (let i = 0; i < 9; i++) {
    if (stage.topCounts[i] >= 0 && p.topCounts[i] > stage.topCounts[i]) {
      const x = i % 3;
      const z = (i - x) / 3;
      for (let y = 0; y < N; y++) bad |= m & vBit(x, y, z);
    }
    if (stage.frontCounts[i] >= 0 && p.frontCounts[i] > stage.frontCounts[i]) {
      const x = i % 3;
      const y = (i - x) / 3;
      for (let z = 0; z < N; z++) bad |= m & vBit(x, y, z);
    }
    if (stage.rightCounts[i] >= 0 && p.rightCounts[i] > stage.rightCounts[i]) {
      const z = i % 3;
      const y = (i - z) / 3;
      for (let x = 0; x < N; x++) bad |= m & vBit(x, y, z);
    }
  }
  return bad;
}

/** Bitmask of allowed grounded voxels for non-overhang stages. */
function allowedMaskOf(stage: StageDef): number {
  if (stage.overhangs) return stage.hull;
  let allowed = stage.hull & MASK_Y0;
  for (let y = 1; y < N; y++) {
    allowed |= stage.hull & ((allowed << 9) & MASK_ALL);
  }
  return allowed;
}

const RAY_TOP_MASKS: number[] = [];
const RAY_FRONT_MASKS: number[] = [];
const RAY_RIGHT_MASKS: number[] = [];
for (let i = 0; i < 9; i++) {
  const a = i % 3;
  const b = (i - a) / 3;
  let tm = 0;
  let fm = 0;
  let rm = 0;
  for (let k = 0; k < 3; k++) {
    tm |= vBit(a, k, b);
    fm |= vBit(a, b, k);
    rm |= vBit(k, b, a);
  }
  RAY_TOP_MASKS.push(tm);
  RAY_FRONT_MASKS.push(fm);
  RAY_RIGHT_MASKS.push(rm);
}

export interface SolveResult {
  solved: boolean;
  mask: number;
}

/**
 * Exact bitmask backtracking solver with ray-constraint pruning.
 * Returns a valid connected/grounded completion of `initialMask` using exactly `budget` blocks.
 */
export function solveFrom(
  stage: StageDef,
  initialMask: number,
  budgetOverride?: number,
  maxNodes = 25000,
): SolveResult {
  const targetBudget = budgetOverride ?? stage.budget;
  const start = initialMask & MASK_ALL;
  const allowed = allowedMaskOf(stage);
  if ((start & ~allowed) !== 0) return { solved: false, mask: 0 };
  if (popCount(start) > targetBudget) return { solved: false, mask: 0 };

  const rayMasks: number[] = [];
  const rayTargets: number[] = [];
  const rayExact: boolean[] = [];
  for (let i = 0; i < 9; i++) {
    if ((stage.top >> i) & 1) {
      rayMasks.push(RAY_TOP_MASKS[i]);
      rayTargets.push(stage.topCounts[i] >= 0 ? stage.topCounts[i] : 1);
      rayExact.push(stage.topCounts[i] >= 0);
    }
    if ((stage.front >> i) & 1) {
      rayMasks.push(RAY_FRONT_MASKS[i]);
      rayTargets.push(stage.frontCounts[i] >= 0 ? stage.frontCounts[i] : 1);
      rayExact.push(stage.frontCounts[i] >= 0);
    }
    if ((stage.right >> i) & 1) {
      rayMasks.push(RAY_RIGHT_MASKS[i]);
      rayTargets.push(stage.rightCounts[i] >= 0 ? stage.rightCounts[i] : 1);
      rayExact.push(stage.rightCounts[i] >= 0);
    }
  }

  let nodes = 0;
  let found = 0;

  const rayCount = rayMasks.length;

  function dfs(placed: number, avail: number, count: number): boolean {
    if (++nodes > maxNodes) return false;
    const rem = targetBudget - count;
    if (rem < 0) return false;

    // Prune unsatisfied / violated rays and find the most constrained ray.
    let bestRay = -1;
    let bestOpts = 99;
    let bestCands = 0;
    for (let r = 0; r < rayCount; r++) {
      const rm = rayMasks[r];
      const have = popCount(placed & rm);
      const need = rayTargets[r];
      if (rayExact[r] && have > need) return false;
      const deficit = need - have;
      if (deficit <= 0) continue;
      if (deficit > rem) return false;
      const cands = avail & rm;
      const optCount = popCount(cands);
      if (optCount < deficit) return false;
      if (optCount < bestOpts) {
        bestOpts = optCount;
        bestRay = r;
        bestCands = cands;
      }
    }

    if (bestRay < 0) {
      if (rem === 0) {
        const ok = stage.overhangs ? isConnected(placed) : isGrounded(placed);
        if (ok) {
          found = placed;
          return true;
        }
        return false;
      }
      // All rays satisfied, fill remaining budget from remaining compatible allowed cells.
      let fillPool = avail;
      for (let r = 0; r < rayCount; r++) {
        if (rayExact[r] && popCount(placed & rayMasks[r]) >= rayTargets[r]) {
          fillPool &= ~rayMasks[r];
        }
      }
      if (popCount(fillPool) < rem) return false;
      if (!stage.overhangs) {
        // Only cells sitting on y=0 or on an already placed block can be placed now.
        const placeable = fillPool & (MASK_Y0 | ((placed << 9) & MASK_ALL));
        if (placeable === 0) return false;
        let bits = placeable;
        let nextAvail = avail;
        while (bits !== 0) {
          const lsb = bits & -bits;
          bits ^= lsb;
          nextAvail &= ~lsb;
          if (dfs(placed | lsb, nextAvail, count + 1)) return true;
        }
        return false;
      }
      let bits = fillPool;
      let nextAvail = avail;
      while (bits !== 0) {
        const lsb = bits & -bits;
        bits ^= lsb;
        nextAvail &= ~lsb;
        if (dfs(placed | lsb, nextAvail, count + 1)) return true;
      }
      return false;
    }

    // Choose candidates for the most constrained ray.
    let candMask = bestCands;
    if (!stage.overhangs) {
      // Pick the lowest empty voxel in a column among candidates; force support chain implicitly.
      let ordered = 0;
      let b = candMask;
      while (b !== 0) {
        const lsb = b & -b;
        b ^= lsb;
        const below = lsb >> 9;
        if (below === 0 || (placed & below) !== 0) {
          ordered |= lsb;
        } else {
          // Can only place this voxel by placing its missing support(s) first.
          ordered |= avail & (below | (below >> 9));
        }
      }
      candMask = ordered !== 0 ? ordered : candMask;
    }

    let nextAvail = avail;
    let bits = candMask;
    while (bits !== 0) {
      const lsb = bits & -bits;
      bits ^= lsb;
      nextAvail &= ~lsb;
      if (!stage.overhangs && lsb >= (1 << 9) && (placed & (lsb >> 9)) === 0) continue;
      if (dfs(placed | lsb, nextAvail, count + 1)) return true;
    }
    return false;
  }

  const ok = dfs(start, allowed & ~start, popCount(start));
  return { solved: ok, mask: found };
}

/** Finds the minimum grounded block count matching the stage projections. */
export function findMinBlocks(stage: StageDef): number {
  const maxB = popCount(stage.hull);
  for (let b = 1; b <= maxB; b++) {
    if (solveFrom(stage, 0, b, 30000).solved) return b;
  }
  return maxB;
}

export type HintAction =
  | { kind: 'add'; x: number; y: number; z: number }
  | { kind: 'remove'; x: number; y: number; z: number }
  | { kind: 'none' };

function firstBitCoord(mask: number): { x: number; y: number; z: number } {
  let idx = 0;
  let m = mask;
  while ((m & 1) === 0 && idx < VOXELS) {
    m >>= 1;
    idx++;
  }
  const x = idx % 3;
  const z = ((idx - x) / 3) % 3;
  const y = Math.floor(idx / 9);
  return { x, y, z };
}

export function hintFor(stage: StageDef, currentMask: number): HintAction {
  const cur = currentMask & MASK_ALL;
  if (isDone(stage, cur)) return { kind: 'none' };

  const bad = offendingMask(stage, cur);
  if (bad !== 0) {
    // Prefer removing a top-most offending block for grounded stages.
    let pick = bad;
    if (!stage.overhangs) {
      const highest = bad & (0x1ff << 18) || bad & (0x1ff << 9) || bad;
      pick = highest;
    }
    return { kind: 'remove', ...firstBitCoord(pick) };
  }

  const res = solveFrom(stage, cur, stage.budget, 12000);
  if (res.solved) {
    const diff = res.mask & ~cur;
    if (diff !== 0) {
      // Pick lowest placeable block (or adjacent to current mask in overhang mode).
      let pick = diff;
      if (!stage.overhangs) {
        const placeable = diff & (MASK_Y0 | ((cur << 9) & MASK_ALL));
        if (placeable !== 0) pick = placeable;
      } else {
        let adj = diff & MASK_Y0;
        for (let y = 0; y < N; y++) {
          for (let z = 0; z < N; z++) {
            for (let x = 0; x < N; x++) {
              const bit = vBit(x, y, z);
              if ((diff & bit) !== 0 && hasOrthogonalNeighbour(cur, x, y, z)) adj |= bit;
            }
          }
        }
        if (adj !== 0) pick = adj;
      }
      return { kind: 'add', ...firstBitCoord(pick) };
    }
  }

  // Current partial build cannot be completed within budget: suggest removing a block outside witness or highest block.
  const floats = floatingMask(cur);
  if (floats !== 0) return { kind: 'remove', ...firstBitCoord(floats) };
  if (cur !== 0) {
    const extra = cur & ~stage.witnessMask;
    const pool = extra !== 0 ? extra : cur;
    const highest = pool & (0x1ff << 18) || pool & (0x1ff << 9) || pool;
    return { kind: 'remove', ...firstBitCoord(highest) };
  }
  return { kind: 'none' };
}

// ---------------------------------------------------------------------------
// Deterministic stage generator (heightmaps + connected cantilever archetypes)
// ---------------------------------------------------------------------------

function maskFromHeights(grid: readonly (readonly number[])[]): number {
  let mask = 0;
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const h = grid[z][x];
      for (let y = 0; y < h; y++) mask |= vBit(x, y, z);
    }
  }
  return mask;
}

function maskFromCoords(coords: readonly (readonly [number, number, number])[]): number {
  let mask = 0;
  for (let i = 0; i < coords.length; i++) {
    const [x, y, z] = coords[i];
    mask |= vBit(x, y, z);
  }
  return mask;
}

function transformMask(mask: number, rot: number, flipX: boolean): number {
  let out = 0;
  for (let y = 0; y < N; y++) {
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        if ((mask & vBit(x, y, z)) === 0) continue;
        let tx = flipX ? N - 1 - x : x;
        let tz = z;
        for (let r = 0; r < rot; r++) {
          const nx = N - 1 - tz;
          const nz = tx;
          tx = nx;
          tz = nz;
        }
        out |= vBit(tx, y, tz);
      }
    }
  }
  return out;
}

function makeStage(
  index: number,
  level: LevelId,
  localIndex: number,
  witnessMask: number,
  overhangs: boolean,
  withStamps: boolean,
): StageDef {
  const proj = projectMask(witnessMask);
  const hull = hullOfProjections(proj.top, proj.front, proj.right);
  const topCounts = [-1, -1, -1, -1, -1, -1, -1, -1, -1];
  const frontCounts = [-1, -1, -1, -1, -1, -1, -1, -1, -1];
  const rightCounts = [-1, -1, -1, -1, -1, -1, -1, -1, -1];

  if (withStamps) {
    // Stamp up to 4 informative rays: prioritize rays with count >= 2, then one count == 1 ray.
    let stamped = 0;
    for (let i = 0; i < 9 && stamped < 2; i++) {
      if (proj.frontCounts[i] >= 2) {
        frontCounts[i] = proj.frontCounts[i];
        stamped++;
      }
    }
    for (let i = 0; i < 9 && stamped < 3; i++) {
      if (proj.rightCounts[i] >= 2) {
        rightCounts[i] = proj.rightCounts[i];
        stamped++;
      }
    }
    for (let i = 0; i < 9 && stamped < 4; i++) {
      if (proj.topCounts[i] === 1) {
        topCounts[i] = 1;
        stamped++;
      }
    }
  }

  return {
    index,
    level,
    localIndex,
    nameIndex: localIndex % 12,
    budget: popCount(witnessMask),
    overhangs,
    top: proj.top,
    front: proj.front,
    right: proj.right,
    topCounts,
    frontCounts,
    rightCounts,
    witnessMask,
    hull,
  };
}

const FACILE_GRIDS: readonly (readonly (readonly number[])[])[] = [
  [[2, 1, 0], [1, 2, 0], [0, 0, 0]],
  [[3, 1, 0], [1, 2, 0], [0, 0, 0]],
  [[2, 1, 0], [0, 2, 1], [0, 0, 0]],
  [[3, 1, 0], [1, 3, 0], [0, 0, 0]],
  [[2, 1, 0], [0, 2, 1], [0, 0, 2]],
  [[3, 1, 0], [1, 2, 0], [0, 0, 1]],
  [[2, 2, 1], [1, 0, 0], [2, 1, 0]],
  [[3, 1, 0], [0, 3, 1], [1, 0, 0]],
  [[2, 1, 0], [1, 2, 1], [0, 1, 2]],
  [[2, 1, 1], [1, 2, 0], [1, 0, 2]],
  [[3, 1, 1], [0, 3, 0], [1, 0, 2]],
  [[3, 1, 0], [1, 3, 1], [0, 1, 3]],
];

const MOYEN_GRIDS: readonly (readonly (readonly number[])[])[] = [
  [[2, 1, 0], [1, 2, 0], [0, 0, 0]],
  [[3, 1, 0], [1, 2, 0], [0, 0, 0]],
  [[3, 1, 0], [1, 3, 0], [0, 0, 0]],
  [[2, 1, 0], [0, 2, 1], [0, 0, 2]],
  [[3, 1, 0], [1, 2, 0], [0, 0, 1]],
  [[3, 1, 0], [0, 3, 1], [1, 0, 0]],
  [[2, 1, 0], [1, 2, 1], [0, 1, 2]],
  [[2, 1, 1], [1, 2, 0], [1, 0, 2]],
  [[3, 0, 1], [0, 3, 0], [1, 0, 2]],
  [[3, 1, 1], [0, 3, 0], [1, 0, 2]],
  [[3, 1, 0], [1, 3, 0], [0, 1, 2]],
  [[3, 1, 0], [1, 3, 1], [0, 1, 3]],
];

const DIFFICILE_ARCHETYPES: readonly (readonly (readonly [number, number, number])[])[] = [
  // D0: L-Bridge + base foot
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [1, 2, 1], [2, 2, 1], [2, 1, 1], [2, 0, 1], [0, 0, 1]],
  // D1: Balcony + base foot
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [1, 2, 1], [0, 0, 1]],
  // D2: Corner Pergola
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0], [2, 2, 1], [2, 2, 2], [2, 1, 2], [2, 0, 2], [0, 0, 1]],
  // D3: Roman Arch + Side Tab
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0], [2, 1, 0], [2, 0, 0], [0, 0, 1], [1, 2, 1]],
  // D4: Courtyard Portal
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 2, 0], [1, 2, 1], [0, 2, 1], [0, 0, 1], [2, 0, 1], [2, 1, 1], [2, 2, 1]],
  // D5: Stepped Overhang
  [[0, 0, 0], [0, 1, 0], [0, 2, 0], [1, 1, 0], [2, 1, 0], [2, 0, 0], [1, 2, 0], [1, 2, 1], [0, 0, 1]],
];

function generateStages(): StageDef[] {
  const out: StageDef[] = [];
  for (let i = 0; i < 12; i++) {
    const raw = maskFromHeights(FACILE_GRIDS[i]);
    const w = transformMask(raw, i % 4, (i & 4) !== 0);
    out.push(makeStage(out.length, 'facile', i, w, false, false));
  }
  for (let i = 0; i < 12; i++) {
    const raw = maskFromHeights(MOYEN_GRIDS[i]);
    const w = transformMask(raw, (i + 1) % 4, (i & 2) !== 0);
    out.push(makeStage(out.length, 'moyen', i, w, false, false));
  }
  for (let i = 0; i < 12; i++) {
    const raw = maskFromCoords(DIFFICILE_ARCHETYPES[i % DIFFICILE_ARCHETYPES.length]);
    const rot = i < 6 ? i % 4 : (i + 2) % 4;
    const flip = i >= 6;
    const w = transformMask(raw, rot, flip);
    out.push(makeStage(out.length, 'difficile', i, w, true, true));
  }
  return out;
}

export const STAGES: readonly StageDef[] = generateStages();

export function stagesOfLevel(level: LevelId): StageDef[] {
  return STAGES.filter((s) => s.level === level);
}

/** Deterministic PRNG (mulberry32) used solely for picking round stages. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRoundStages(level: LevelId, seed: number): number[] {
  const pool = stagesOfLevel(level).map((s) => s.index);
  const rand = mulberry32(seed);
  // Keep pool ordered gently: pick 3 distinct indices, biased earlier first.
  const first = pool.slice(0, 4);
  const middle = pool.slice(4, 8);
  const last = pool.slice(8, 12);
  return [
    first[Math.floor(rand() * first.length)],
    middle[Math.floor(rand() * middle.length)],
    last[Math.floor(rand() * last.length)],
  ];
}

export function starsForStage(stage: StageDef, actions: number, helped: boolean): number {
  if (!helped && actions <= stage.budget + 2) return 3;
  if (actions <= stage.budget * 2) return 2;
  return 1;
}

// ---------------------------------------------------------------------------
// Strict save & progress encoding / decoding (validated, zero dynamic lookup)
// ---------------------------------------------------------------------------

export interface SaveState {
  level: LevelId;
  roundStages: number[];
  stagePos: number;
  mask: number;
  tool: ToolMode;
  layer: number;
  actions: number;
  hints: number;
  helped: boolean;
  totalActions: number;
  totalStars: number;
  undo: number[];
  hintPending?: boolean;
}

export const SAVE_VERSION = '1';
export const PROGRESS_VERSION = '1';

export function encodeSave(s: SaveState): string {
  const undoStr = s.undo.length === 0 ? '-' : s.undo.slice(-MAX_UNDO).map((m) => (m & MASK_ALL).toString(16)).join(',');
  return [
    SAVE_VERSION,
    LEVEL_CODES[s.level],
    s.roundStages.join(','),
    String(s.stagePos),
    (s.mask & MASK_ALL).toString(16),
    s.tool === 'remove' ? 'r' : 'p',
    String(s.layer),
    String(s.actions),
    String(s.hints),
    s.helped ? '1' : '0',
    String(s.totalActions),
    String(s.totalStars),
    undoStr,
    s.hintPending ? '1' : '0',
  ].join('|');
}

const UINT_RE = /^\d+$/;
const HEX_MASK_RE = /^[0-9a-f]{1,7}$/;

function parseBoundedInt(raw: string, min: number, max: number): number | null {
  if (!UINT_RE.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

function parseMaskHex(raw: string): number | null {
  if (!HEX_MASK_RE.test(raw)) return null;
  const n = parseInt(raw, 16);
  if (!Number.isSafeInteger(n) || n < 0 || n > MASK_ALL) return null;
  return n;
}

export function decodeSave(raw: string): SaveState | null {
  if (!raw || raw.length > MAX_SAVE_LENGTH) return null;
  const parts = raw.split('|');
  if (parts.length !== 13 && parts.length !== 14) return null;
  if (parts[0] !== SAVE_VERSION) return null;
  const level = decodeLevelCode(parts[1]);
  if (!level) return null;

  const stageParts = parts[2].split(',');
  if (stageParts.length !== ROUND_STAGES) return null;
  const roundStages: number[] = [];
  for (let i = 0; i < ROUND_STAGES; i++) {
    const idx = parseBoundedInt(stageParts[i], 0, STAGES.length - 1);
    if (idx === null || STAGES[idx].level !== level) return null;
    roundStages.push(idx);
  }
  if (new Set(roundStages).size !== ROUND_STAGES) return null;

  const stagePos = parseBoundedInt(parts[3], 0, ROUND_STAGES - 1);
  if (stagePos === null) return null;

  const mask = parseMaskHex(parts[4]);
  if (mask === null) return null;
  if (!STAGES[roundStages[stagePos]].overhangs && !isGrounded(mask)) return null;

  const toolRaw = parts[5];
  if (toolRaw !== 'p' && toolRaw !== 'r') return null;
  const tool: ToolMode = toolRaw === 'r' ? 'remove' : 'place';

  const layer = parseBoundedInt(parts[6], 0, N - 1);
  if (layer === null) return null;

  const actions = parseBoundedInt(parts[7], 0, 9999);
  if (actions === null) return null;

  const hints = parseBoundedInt(parts[8], 0, MAX_HINTS);
  if (hints === null) return null;

  const helpedRaw = parts[9];
  if (helpedRaw !== '0' && helpedRaw !== '1') return null;
  const helped = helpedRaw === '1';

  const totalActions = parseBoundedInt(parts[10], 0, 99999);
  if (totalActions === null) return null;

  const totalStars = parseBoundedInt(parts[11], 0, ROUND_STAGES * 3);
  if (totalStars === null) return null;

  const undo: number[] = [];
  if (parts[12] !== '-') {
    const undoParts = parts[12].split(',');
    if (undoParts.length > MAX_UNDO) return null;
    for (let i = 0; i < undoParts.length; i++) {
      const m = parseMaskHex(undoParts[i]);
      if (m === null) return null;
      undo.push(m);
    }
  }

  let hintPending = false;
  if (parts.length === 14) {
    if (parts[13] !== '0' && parts[13] !== '1') return null;
    hintPending = parts[13] === '1';
    if (hintPending && (hints === 0 || !helped)) return null;
  }

  return {
    level,
    roundStages,
    stagePos,
    mask,
    tool,
    layer,
    actions,
    hints,
    helped,
    totalActions,
    totalStars,
    undo,
    hintPending,
  };
}

export interface ProgressData {
  stars: number[]; // length STAGES.length, values 0..3
}

export function encodeProgress(data: ProgressData): string {
  let digits = '';
  for (let i = 0; i < STAGES.length; i++) {
    const v = Math.max(0, Math.min(3, Math.floor(data.stars[i] ?? 0)));
    digits += String(v);
  }
  return `${PROGRESS_VERSION}|${digits}`;
}

export function decodeProgress(raw: string): ProgressData {
  const stars = new Array<number>(STAGES.length).fill(0);
  if (!raw || raw.length !== 2 + STAGES.length) return { stars };
  if (raw[0] !== PROGRESS_VERSION || raw[1] !== '|') return { stars };
  for (let i = 0; i < STAGES.length; i++) {
    const ch = raw[2 + i];
    if (ch !== '0' && ch !== '1' && ch !== '2' && ch !== '3') return { stars: new Array<number>(STAGES.length).fill(0) };
    stars[i] = Number(ch);
  }
  return { stars };
}

export function totalProgressStars(data: ProgressData): number {
  let sum = 0;
  for (let i = 0; i < data.stars.length; i++) sum += data.stars[i];
  return sum;
}

/** Fixed tutorial prepared saves (one empty board, one with a single corner block and undo entry). */
export const TUTORIAL_EMPTY = encodeSave({
  level: 'facile',
  roundStages: [0, 4, 8],
  stagePos: 0,
  mask: 0,
  tool: 'place',
  layer: 0,
  actions: 0,
  hints: 0,
  helped: false,
  totalActions: 0,
  totalStars: 0,
  undo: [],
});

export const TUTORIAL_ONE = encodeSave({
  level: 'facile',
  roundStages: [0, 4, 8],
  stagePos: 0,
  mask: vBit(0, 0, 0),
  tool: 'place',
  layer: 0,
  actions: 1,
  hints: 0,
  helped: false,
  totalActions: 0,
  totalStars: 0,
  undo: [0],
});
