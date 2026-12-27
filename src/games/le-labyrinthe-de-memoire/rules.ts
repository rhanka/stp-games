/** Pure rules, curated 4x4 observatory vaults, BFS solver and strict persistence. No DOM, no GL. */
import { shuffled } from '../../core/random';

export const GRID = 4;
export const CELL_COUNT = GRID * GRID;
export const WALL_COUNT = GRID * (GRID - 1);
export const MAX_CELL_MASK = (1 << CELL_COUNT) - 1;
export const MAX_WALL_MASK = (1 << WALL_COUNT) - 1;
export const ROUND_STAGES = 3;
export const MAX_FLINTS = 2;
export const MAX_CHALKS = 2;
export const MAX_UNDO = 64;
export const RELIGHT_SECONDS = 2.4;

export type LevelId = 'facile' | 'moyen' | 'difficile';
export type RoundPhase = 'flash' | 'walk';

export interface SentryDef {
  /** Cells swept by this beam (indices y * GRID + x). */
  readonly cells: readonly number[];
  /** Active step-beat parity (0 = phase I, 1 = phase II). */
  readonly phase: 0 | 1;
}

export interface VaultDef {
  readonly index: number;
  readonly nameIndex: number;
  readonly level: LevelId;
  readonly start: number;
  readonly exit: number;
  /** Ordered switch cells (1-based sequence: switches[0] is plate 1, switches[1] is plate 2). */
  readonly switches: readonly number[];
  readonly sentries: readonly SentryDef[];
  /** `GRID` rows, `GRID - 1` chars each: '#' = wall between (x, y) and (x+1, y). */
  readonly vWalls: readonly string[];
  /** `GRID - 1` rows, `GRID` chars each: '#' = wall between (x, y) and (x, y+1). */
  readonly hWalls: readonly string[];
  readonly flashSeconds: number;
}

export const cellIdx = (x: number, y: number): number => y * GRID + x;
export const cellX = (idx: number): number => idx % GRID;
export const cellY = (idx: number): number => (idx - (idx % GRID)) / GRID;
export const cellBit = (idx: number): number => 1 << idx;

/** Wall bit index: 0..11 for vertical walls (row * (GRID - 1) + col), 12..23 for horizontal walls (12 + row * GRID + col). */
export const vWallBit = (x: number, y: number): number => y * (GRID - 1) + x;
export const hWallBit = (x: number, y: number): number => WALL_COUNT + y * GRID + x;

export function isLevelId(value: string | undefined): value is LevelId {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

export const VAULTS: readonly VaultDef[] = [
  // Facile (4 vaults)
  {
    index: 0,
    nameIndex: 0,
    level: 'facile',
    start: cellIdx(0, 0),
    exit: cellIdx(3, 3),
    switches: [cellIdx(1, 1)],
    sentries: [],
    vWalls: ['..#', '.#.', '...', '#..'],
    hWalls: ['..#.', '#...', '..#.'],
    flashSeconds: 3.6,
  },
  {
    index: 1,
    nameIndex: 1,
    level: 'facile',
    start: cellIdx(0, 3),
    exit: cellIdx(3, 3),
    switches: [cellIdx(2, 0)],
    sentries: [{ cells: [8, 9], phase: 1 }],
    vWalls: ['...', '#..', '..#', '.#.'],
    hWalls: ['.#..', '...#', '....'],
    flashSeconds: 3.6,
  },
  {
    index: 2,
    nameIndex: 2,
    level: 'facile',
    start: cellIdx(2, 3),
    exit: cellIdx(0, 0),
    switches: [cellIdx(3, 1)],
    sentries: [{ cells: [5, 6], phase: 1 }],
    vWalls: ['...', '.#.', '...', '#..'],
    hWalls: ['..#.', '#...', '.#..'],
    flashSeconds: 3.5,
  },
  {
    index: 3,
    nameIndex: 3,
    level: 'facile',
    start: cellIdx(3, 0),
    exit: cellIdx(3, 3),
    switches: [cellIdx(0, 1)],
    sentries: [{ cells: [9, 10], phase: 1 }],
    vWalls: ['.#.', '...', '..#', '...'],
    hWalls: ['..#.', '..#.', '#...'],
    flashSeconds: 3.5,
  },
  // Moyen (4 vaults)
  {
    index: 4,
    nameIndex: 4,
    level: 'moyen',
    start: cellIdx(0, 0),
    exit: cellIdx(3, 3),
    switches: [cellIdx(3, 0), cellIdx(0, 3)],
    sentries: [{ cells: [4, 5, 6], phase: 0 }],
    vWalls: ['...', '#..', '.#.', '...'],
    hWalls: ['.#..', '..#.', '...#'],
    flashSeconds: 3.1,
  },
  {
    index: 5,
    nameIndex: 5,
    level: 'moyen',
    start: cellIdx(1, 1),
    exit: cellIdx(1, 3),
    switches: [cellIdx(0, 0), cellIdx(3, 0)],
    sentries: [{ cells: [1, 2], phase: 1 }],
    vWalls: ['...', '...', '#..', '..#'],
    hWalls: ['.#..', '..#.', '....'],
    flashSeconds: 3.0,
  },
  {
    index: 6,
    nameIndex: 6,
    level: 'moyen',
    start: cellIdx(0, 3),
    exit: cellIdx(3, 0),
    switches: [cellIdx(0, 0), cellIdx(2, 3)],
    sentries: [{ cells: [9, 10], phase: 1 }],
    vWalls: ['.#.', '...', '.#.', '...'],
    hWalls: ['..#.', '#...', '..#.'],
    flashSeconds: 3.0,
  },
  {
    index: 7,
    nameIndex: 7,
    level: 'moyen',
    start: cellIdx(3, 3),
    exit: cellIdx(0, 0),
    switches: [cellIdx(0, 3), cellIdx(3, 0)],
    sentries: [{ cells: [5, 9], phase: 0 }],
    vWalls: ['...', '..#', '...', '.#.'],
    hWalls: ['#...', '.#..', '..#.'],
    flashSeconds: 2.9,
  },
  // Difficile (4 vaults)
  {
    index: 8,
    nameIndex: 8,
    level: 'difficile',
    start: cellIdx(0, 0),
    exit: cellIdx(3, 3),
    switches: [cellIdx(3, 1), cellIdx(0, 3)],
    sentries: [
      { cells: [5, 6], phase: 1 },
      { cells: [10, 14], phase: 0 },
    ],
    vWalls: ['...', '.#.', '...', '#..'],
    hWalls: ['.#..', '..#.', '....'],
    flashSeconds: 2.6,
  },
  {
    index: 9,
    nameIndex: 9,
    level: 'difficile',
    start: cellIdx(2, 3),
    exit: cellIdx(2, 0),
    switches: [cellIdx(0, 1), cellIdx(3, 1)],
    sentries: [
      { cells: [8, 9], phase: 0 },
      { cells: [10, 11], phase: 1 },
    ],
    vWalls: ['...', '#..', '...', '.#.'],
    hWalls: ['..#.', '.#..', '..#.'],
    flashSeconds: 2.5,
  },
  {
    index: 10,
    nameIndex: 10,
    level: 'difficile',
    start: cellIdx(3, 0),
    exit: cellIdx(0, 3),
    switches: [cellIdx(0, 0), cellIdx(3, 3)],
    sentries: [
      { cells: [5, 6], phase: 1 },
      { cells: [9, 10], phase: 0 },
    ],
    vWalls: ['...', '.#.', '..#', '...'],
    hWalls: ['.#..', '..#.', '.#..'],
    flashSeconds: 2.5,
  },
  {
    index: 11,
    nameIndex: 11,
    level: 'difficile',
    start: cellIdx(0, 3),
    exit: cellIdx(0, 0),
    switches: [cellIdx(1, 1), cellIdx(3, 0)],
    sentries: [
      { cells: [1, 4], phase: 0 },
      { cells: [10, 14], phase: 1 },
    ],
    vWalls: ['...', '#..', '..#', '...'],
    hWalls: ['..#.', '....', '.#..'],
    flashSeconds: 2.4,
  },
];

export function vaultsOfLevel(level: LevelId): readonly VaultDef[] {
  return VAULTS.filter((v) => v.level === level);
}

export function pickRoundVaults(level: LevelId, random: () => number): readonly [number, number, number] {
  const pool = vaultsOfLevel(level).map((v) => v.index);
  const chosen = shuffled(random, pool);
  return [chosen[0], chosen[1], chosen[2]];
}

/** Checks whether the edge between two adjacent cells is blocked by an interior or outer wall. */
export function isWallBetween(vault: VaultDef, fromIdx: number, toIdx: number): boolean {
  const x1 = cellX(fromIdx);
  const y1 = cellY(fromIdx);
  const x2 = cellX(toIdx);
  const y2 = cellY(toIdx);
  if (x2 < 0 || x2 >= GRID || y2 < 0 || y2 >= GRID) return true;
  if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1) return true;
  if (x2 === x1 + 1) return vault.vWalls[y1][x1] === '#';
  if (x2 === x1 - 1) return vault.vWalls[y1][x2] === '#';
  if (y2 === y1 + 1) return vault.hWalls[y1][x1] === '#';
  return vault.hWalls[y2][x1] === '#';
}

/** Returns the wall bit index (0..23) for an interior wall between two adjacent cells, or -1 for border/none. */
export function wallBitBetween(fromIdx: number, toIdx: number): number {
  const x1 = cellX(fromIdx);
  const y1 = cellY(fromIdx);
  const x2 = cellX(toIdx);
  const y2 = cellY(toIdx);
  if (Math.abs(x1 - x2) + Math.abs(y1 - y2) !== 1) return -1;
  if (x2 === x1 + 1 && x1 < GRID - 1) return vWallBit(x1, y1);
  if (x2 === x1 - 1 && x2 < GRID - 1) return vWallBit(x2, y1);
  if (y2 === y1 + 1 && y1 < GRID - 1) return hWallBit(x1, y1);
  if (y2 === y1 - 1 && y2 < GRID - 1) return hWallBit(x1, y2);
  return -1;
}

/** Bitmask of cells swept by any sentry active on the given phase. */
export function activeBeamMask(vault: VaultDef, phase: 0 | 1): number {
  let mask = 0;
  for (let i = 0; i < vault.sentries.length; i++) {
    const s = vault.sentries[i];
    if (s.phase !== phase) continue;
    for (let j = 0; j < s.cells.length; j++) {
      mask |= cellBit(s.cells[j]);
    }
  }
  return mask;
}

/** Returns index of sentry sweeping `idx` during `phase`, or -1 if safe. */
export function sentryAt(vault: VaultDef, idx: number, phase: 0 | 1): number {
  for (let i = 0; i < vault.sentries.length; i++) {
    const s = vault.sentries[i];
    if (s.phase !== phase) continue;
    for (let j = 0; j < s.cells.length; j++) {
      if (s.cells[j] === idx) return i;
    }
  }
  return -1;
}

/** Stars granted for clearing a vault: 3 with 0 flints used, 2 with 1, 1 with 2. */
export function starsForVault(flintsUsed: number): number {
  if (flintsUsed <= 0) return 3;
  if (flintsUsed === 1) return 2;
  return 1;
}

export interface SolveResult {
  /** Sequence of target cell indices for each step (may repeat current cell to wait 1 beat). */
  readonly path: readonly number[];
  readonly length: number;
}

const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0, 0], // wait one beat
];

/** Exact BFS solver over (cell, nextSwitch, sentryPhase). Guaranteed shortest valid sequence. */
export function solveVault(
  vault: VaultDef,
  fromCell: number = vault.start,
  nextSwitch: number = 0,
  sentryPhase: 0 | 1 = 0,
): SolveResult | null {
  const swCount = vault.switches.length;
  const strideP = 2;
  const strideS = swCount + 1;
  const totalStates = CELL_COUNT * strideS * strideP;
  const stateKey = (c: number, s: number, p: number): number => (c * strideS + s) * strideP + p;

  const visited = new Uint8Array(totalStates);
  const parent = new Int32Array(totalStates);
  const parentCell = new Int8Array(totalStates);
  parent.fill(-1);
  parentCell.fill(-1);

  const startKey = stateKey(fromCell, nextSwitch, sentryPhase);
  if (nextSwitch >= swCount && fromCell === vault.exit) {
    return { path: [], length: 0 };
  }

  const queue = new Int32Array(totalStates);
  let head = 0;
  let tail = 0;
  queue[tail++] = startKey;
  visited[startKey] = 1;

  while (head < tail) {
    const cur = queue[head++];
    const curP = (cur % strideP) as 0 | 1;
    const tmp = (cur - curP) / strideP;
    const curS = tmp % strideS;
    const curC = (tmp - curS) / strideS;

    const nextP = (1 - curP) as 0 | 1;
    const beams = activeBeamMask(vault, nextP);
    const cx = cellX(curC);
    const cy = cellY(curC);

    for (let d = 0; d < DIRS.length; d++) {
      const nx = cx + DIRS[d][0];
      const ny = cy + DIRS[d][1];
      if (nx < 0 || nx >= GRID || ny < 0 || ny >= GRID) continue;
      const nextC = cellIdx(nx, ny);
      if (nextC !== curC) {
        if (isWallBetween(vault, curC, nextC)) continue;
        if ((beams & cellBit(nextC)) !== 0) continue;
      } else if ((beams & cellBit(curC)) !== 0) {
        continue;
      }

      let nextS = curS;
      if (nextS < swCount && vault.switches[nextS] === nextC) {
        nextS++;
      }

      const nk = stateKey(nextC, nextS, nextP);
      if (visited[nk]) continue;
      visited[nk] = 1;
      parent[nk] = cur;
      parentCell[nk] = nextC;

      if (nextS >= swCount && nextC === vault.exit) {
        const rev: number[] = [];
        let k = nk;
        while (k !== startKey) {
          rev.push(parentCell[k]);
          k = parent[k];
        }
        rev.reverse();
        return { path: rev, length: rev.length };
      }

      queue[tail++] = nk;
    }
  }
  return null;
}

export interface UndoEntry {
  readonly pos: number;
  readonly nextSwitch: number;
  readonly sentryPhase: 0 | 1;
  readonly steps: number;
}

export interface SaveData {
  readonly level: LevelId;
  readonly roundVaults: readonly [number, number, number];
  readonly stagePos: number;
  readonly pos: number;
  readonly nextSwitch: number;
  readonly sentryPhase: 0 | 1;
  readonly flintsLeft: number;
  readonly chalksLeft: number;
  readonly steps: number;
  readonly totalSteps: number;
  readonly totalStars: number;
  readonly phase: RoundPhase;
  readonly flashLeft: number;
  readonly knownWallsLo: number; // bits 0..11 (vertical walls)
  readonly knownWallsHi: number; // bits 0..11 (horizontal walls, shifted by -WALL_COUNT from hWallBit)
  readonly knownSentries: number;
  readonly chalksMask: number;
  readonly visitedMask: number;
  readonly undo: readonly UndoEntry[];
}

export const TUTORIAL_EMPTY = ['m1', 'facile', '0,1,2', 0, 0, 0, 0, 2, 2, 0, 0, 0, 'w', 0, 0, 0, 0, 0, 1, ''].join('/');
export const TUTORIAL_STEP1 = ['m1', 'facile', '0,1,2', 0, 1, 0, 1, 2, 2, 1, 1, 0, 'w', 0, 0, 0, 0, 0, 3, '0.0.0.0'].join('/');

function parseIntStrict(raw: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

function parseHexStrict(raw: string, max: number): number | null {
  if (!/^[0-9a-f]+$/.test(raw)) return null;
  const n = Number.parseInt(raw, 16);
  if (!Number.isSafeInteger(n) || n < 0 || n > max) return null;
  return n;
}

export function encodeSave(data: SaveData): string {
  const undoStr = data.undo
    .map((u) => `${u.pos}.${u.nextSwitch}.${u.sentryPhase}.${u.steps}`)
    .join(',');
  const flashCs = Math.max(0, Math.round(data.flashLeft * 100));
  return [
    'm1',
    data.level,
    `${data.roundVaults[0]},${data.roundVaults[1]},${data.roundVaults[2]}`,
    String(data.stagePos),
    String(data.pos),
    String(data.nextSwitch),
    String(data.sentryPhase),
    String(data.flintsLeft),
    String(data.chalksLeft),
    String(data.steps),
    String(data.totalSteps),
    String(data.totalStars),
    data.phase === 'flash' ? 'f' : 'w',
    String(flashCs),
    data.knownWallsLo.toString(16),
    data.knownWallsHi.toString(16),
    data.knownSentries.toString(16),
    data.chalksMask.toString(16),
    data.visitedMask.toString(16),
    undoStr,
  ].join('/');
}

export function decodeSave(raw: string): SaveData | null {
  if (!raw || raw.length > 1800) return null;
  const parts = raw.split('/');
  if (parts.length !== 20 || parts[0] !== 'm1') return null;
  const levelRaw = parts[1];
  if (!isLevelId(levelRaw)) return null;

  const vaultParts = parts[2].split(',');
  if (vaultParts.length !== 3) return null;
  const v0 = parseIntStrict(vaultParts[0], 0, VAULTS.length - 1);
  const v1 = parseIntStrict(vaultParts[1], 0, VAULTS.length - 1);
  const v2 = parseIntStrict(vaultParts[2], 0, VAULTS.length - 1);
  if (v0 === null || v1 === null || v2 === null) return null;
  if (v0 === v1 || v0 === v2 || v1 === v2) return null;
  if (VAULTS[v0].level !== levelRaw || VAULTS[v1].level !== levelRaw || VAULTS[v2].level !== levelRaw) return null;

  const stagePos = parseIntStrict(parts[3], 0, ROUND_STAGES - 1);
  const pos = parseIntStrict(parts[4], 0, CELL_COUNT - 1);
  const vault = stagePos !== null ? VAULTS[[v0, v1, v2][stagePos]] : null;
  if (stagePos === null || pos === null || !vault) return null;

  const nextSwitch = parseIntStrict(parts[5], 0, vault.switches.length);
  const sentryRaw = parseIntStrict(parts[6], 0, 1);
  const flintsLeft = parseIntStrict(parts[7], 0, MAX_FLINTS);
  const chalksLeft = parseIntStrict(parts[8], 0, MAX_CHALKS);
  const steps = parseIntStrict(parts[9], 0, 999);
  const totalSteps = parseIntStrict(parts[10], 0, 3000);
  const totalStars = parseIntStrict(parts[11], 0, ROUND_STAGES * 3);
  const phaseRaw = parts[12];
  if (phaseRaw !== 'f' && phaseRaw !== 'w') return null;
  const flashCs = parseIntStrict(parts[13], 0, 600);
  const knownWallsLo = parseHexStrict(parts[14], MAX_WALL_MASK);
  const knownWallsHi = parseHexStrict(parts[15], MAX_WALL_MASK);
  const knownSentries = parseHexStrict(parts[16], 0xff);
  const chalksMask = parseHexStrict(parts[17], MAX_CELL_MASK);
  const visitedMask = parseHexStrict(parts[18], MAX_CELL_MASK);

  if (
    nextSwitch === null || sentryRaw === null || flintsLeft === null ||
    chalksLeft === null || steps === null || totalSteps === null ||
    totalStars === null || flashCs === null || knownWallsLo === null ||
    knownWallsHi === null || knownSentries === null || chalksMask === null ||
    visitedMask === null
  ) return null;

  const undo: UndoEntry[] = [];
  if (parts[19].length > 0) {
    const entries = parts[19].split(',');
    if (entries.length > MAX_UNDO) return null;
    for (let i = 0; i < entries.length; i++) {
      const f = entries[i].split('.');
      if (f.length !== 4) return null;
      const up = parseIntStrict(f[0], 0, CELL_COUNT - 1);
      const us = parseIntStrict(f[1], 0, vault.switches.length);
      const ur = parseIntStrict(f[2], 0, 1);
      const ut = parseIntStrict(f[3], 0, 999);
      if (up === null || us === null || ur === null || ut === null) return null;
      undo.push({ pos: up, nextSwitch: us, sentryPhase: ur as 0 | 1, steps: ut });
    }
  }

  return {
    level: levelRaw,
    roundVaults: [v0, v1, v2],
    stagePos,
    pos,
    nextSwitch,
    sentryPhase: sentryRaw as 0 | 1,
    flintsLeft,
    chalksLeft,
    steps,
    totalSteps,
    totalStars,
    phase: phaseRaw === 'f' ? 'flash' : 'walk',
    flashLeft: flashCs / 100,
    knownWallsLo,
    knownWallsHi,
    knownSentries,
    chalksMask,
    visitedMask,
    undo,
  };
}

export interface ProgressData {
  readonly bestFacile: number;
  readonly bestMoyen: number;
  readonly bestDifficile: number;
}

export function encodeProgress(p: ProgressData): string {
  return `mp1/${p.bestFacile}/${p.bestMoyen}/${p.bestDifficile}`;
}

export function decodeProgress(raw: string): ProgressData {
  const empty: ProgressData = { bestFacile: 0, bestMoyen: 0, bestDifficile: 0 };
  if (!raw || raw.length > 64) return empty;
  const parts = raw.split('/');
  if (parts.length !== 4 || parts[0] !== 'mp1') return empty;
  const f = parseIntStrict(parts[1], 0, ROUND_STAGES * 3);
  const m = parseIntStrict(parts[2], 0, ROUND_STAGES * 3);
  const d = parseIntStrict(parts[3], 0, ROUND_STAGES * 3);
  if (f === null || m === null || d === null) return empty;
  return { bestFacile: f, bestMoyen: m, bestDifficile: d };
}

export function bestStarsOf(p: ProgressData): number {
  return Math.max(p.bestFacile, p.bestMoyen, p.bestDifficile);
}

export function withBestStars(p: ProgressData, level: LevelId, stars: number): ProgressData {
  if (level === 'facile' && stars > p.bestFacile) return { ...p, bestFacile: stars };
  if (level === 'moyen' && stars > p.bestMoyen) return { ...p, bestMoyen: stars };
  if (level === 'difficile' && stars > p.bestDifficile) return { ...p, bestDifficile: stars };
  return p;
}
