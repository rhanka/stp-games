/**
 * The 44 orchard levels of Le Verger, as data: a board shape, how many fruit
 * kinds are on it, a move budget and one goal. Shapes are rows of cells:
 * `.` is a hole outside the board, `x` a plain cell, `m` moss, `c`/`C` a
 * crate (one or two layers), `l` a cell where a golden leaf starts its ride.
 * Fruits themselves are dealt by the seeded generator in rules.ts.
 */

export type GoalKind = 'gather' | 'free' | 'down' | 'moss';

export interface GoalDef {
  readonly kind: GoalKind;
  /** Fruit index for `gather`, -1 otherwise. */
  readonly fruit: number;
  /** Gathered fruits, crates to free, leaves to bring down, or moss cells (for `moss`, every moss cell). */
  readonly count: number;
}

export interface LevelDef {
  readonly id: number;
  readonly name: string;
  readonly cols: number;
  readonly rows: number;
  readonly shape: readonly string[];
  readonly fruitTypes: readonly number[];
  /** Successful swaps allowed. 0 means unlimited (free mode only). */
  readonly moves: number;
  readonly goal: GoalDef;
}

type ShapeKind = 'rect' | 'corners' | 'diamond' | 'hole' | 'bridge' | 'pillars' | 'steps' | 'ring';

interface Spec {
  readonly name: string;
  readonly shape: ShapeKind;
  readonly cols: number;
  readonly rows: number;
  readonly fruits: number;
  readonly goal: GoalKind;
  readonly goalCount: number;
  readonly moves: number;
}

const SPECS: readonly Spec[] = [
  { name: 'Premières pommes', shape: 'rect', cols: 6, rows: 7, fruits: 3, goal: 'gather', goalCount: 16, moves: 30 },
  { name: 'Sous les fraisiers', shape: 'rect', cols: 7, rows: 7, fruits: 3, goal: 'gather', goalCount: 20, moves: 30 },
  { name: 'La haie basse', shape: 'corners', cols: 7, rows: 7, fruits: 3, goal: 'free', goalCount: 6, moves: 28 },
  { name: 'Feuilles dorées', shape: 'rect', cols: 7, rows: 8, fruits: 4, goal: 'down', goalCount: 3, moves: 36 },
  { name: 'Le coin mousseux', shape: 'corners', cols: 7, rows: 8, fruits: 4, goal: 'moss', goalCount: 10, moves: 34 },
  { name: 'Prunes mûres', shape: 'diamond', cols: 7, rows: 8, fruits: 4, goal: 'gather', goalCount: 20, moves: 28 },
  { name: 'Caisses au soleil', shape: 'hole', cols: 7, rows: 8, fruits: 4, goal: 'free', goalCount: 8, moves: 34 },
  { name: 'Raisins en haut', shape: 'rect', cols: 7, rows: 8, fruits: 4, goal: 'gather', goalCount: 24, moves: 34 },
  { name: 'Le pont du verger', shape: 'bridge', cols: 7, rows: 8, fruits: 4, goal: 'moss', goalCount: 12, moves: 38 },
  { name: 'Descente douce', shape: 'pillars', cols: 7, rows: 8, fruits: 4, goal: 'down', goalCount: 3, moves: 38 },
  { name: 'Pommes serrées', shape: 'rect', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 18, moves: 26 },
  { name: "L'escalier des caisses", shape: 'steps', cols: 7, rows: 8, fruits: 5, goal: 'free', goalCount: 10, moves: 40 },
  { name: 'Anneau de prunes', shape: 'ring', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 22, moves: 40 },
  { name: 'Feuilles du haut', shape: 'corners', cols: 7, rows: 8, fruits: 5, goal: 'down', goalCount: 4, moves: 44 },
  { name: 'Mousse des vieux murs', shape: 'diamond', cols: 7, rows: 8, fruits: 5, goal: 'moss', goalCount: 14, moves: 44 },
  { name: 'Le trou du milieu', shape: 'hole', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 26, moves: 42 },
  { name: 'Caisses du pont', shape: 'bridge', cols: 7, rows: 8, fruits: 5, goal: 'free', goalCount: 12, moves: 46 },
  { name: 'Grande mousse', shape: 'rect', cols: 7, rows: 8, fruits: 5, goal: 'moss', goalCount: 16, moves: 46 },
  { name: 'Entre les piliers', shape: 'pillars', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 28, moves: 46 },
  { name: 'La longue descente', shape: 'steps', cols: 7, rows: 8, fruits: 5, goal: 'down', goalCount: 4, moves: 44 },
  { name: 'Petit verger, grands paniers', shape: 'corners', cols: 6, rows: 8, fruits: 5, goal: 'gather', goalCount: 24, moves: 36 },
  { name: 'Caisses serrées', shape: 'rect', cols: 6, rows: 8, fruits: 5, goal: 'free', goalCount: 10, moves: 28 },
  { name: 'Losange mousseux', shape: 'diamond', cols: 6, rows: 8, fruits: 5, goal: 'moss', goalCount: 12, moves: 40 },
  { name: 'Autour du trou', shape: 'hole', cols: 6, rows: 8, fruits: 5, goal: 'gather', goalCount: 24, moves: 38 },
  { name: 'Feuilles du pont', shape: 'rect', cols: 6, rows: 8, fruits: 5, goal: 'down', goalCount: 3, moves: 54 },
  { name: 'La grande récolte', shape: 'rect', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 32, moves: 44 },
  { name: "L'anneau des caisses", shape: 'ring', cols: 7, rows: 8, fruits: 5, goal: 'free', goalCount: 14, moves: 42 },
  { name: 'Mousse épaisse', shape: 'corners', cols: 7, rows: 8, fruits: 5, goal: 'moss', goalCount: 18, moves: 50 },
  { name: "Marches de l'escalier", shape: 'steps', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 30, moves: 32 },
  { name: 'Feuilles entre piliers', shape: 'pillars', cols: 7, rows: 8, fruits: 4, goal: 'down', goalCount: 3, moves: 64 },
  { name: 'Losange des récoltes', shape: 'diamond', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 34, moves: 50 },
  { name: 'Mousse autour du trou', shape: 'hole', cols: 7, rows: 8, fruits: 5, goal: 'moss', goalCount: 18, moves: 50 },
  { name: 'Dernier pont de caisses', shape: 'bridge', cols: 7, rows: 8, fruits: 5, goal: 'free', goalCount: 14, moves: 52 },
  { name: 'Verger plein', shape: 'rect', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 36, moves: 34 },
  { name: 'Cerises du bord', shape: 'corners', cols: 6, rows: 8, fruits: 5, goal: 'gather', goalCount: 30, moves: 38 },
  { name: 'Descente des marches', shape: 'steps', cols: 6, rows: 8, fruits: 5, goal: 'down', goalCount: 5, moves: 52 },
  { name: 'Anneau mousseux', shape: 'ring', cols: 6, rows: 8, fruits: 5, goal: 'moss', goalCount: 12, moves: 46 },
  { name: 'Piliers et caisses', shape: 'pillars', cols: 6, rows: 8, fruits: 4, goal: 'free', goalCount: 10, moves: 48 },
  { name: 'Losange tardif', shape: 'diamond', cols: 6, rows: 8, fruits: 5, goal: 'gather', goalCount: 32, moves: 38 },
  { name: 'Trous et feuilles', shape: 'hole', cols: 6, rows: 8, fruits: 4, goal: 'down', goalCount: 4, moves: 60 },
  { name: 'Récolte de fin de saison', shape: 'rect', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 38, moves: 48 },
  { name: 'Pont de mousse', shape: 'bridge', cols: 7, rows: 8, fruits: 5, goal: 'moss', goalCount: 16, moves: 50 },
  { name: 'Anneau des dernières prunes', shape: 'ring', cols: 7, rows: 8, fruits: 5, goal: 'gather', goalCount: 36, moves: 50 },
  { name: 'Les dernières caisses', shape: 'corners', cols: 7, rows: 8, fruits: 5, goal: 'free', goalCount: 16, moves: 38 },
];

type Grid = string[][];

function blankGrid(cols: number, rows: number): Grid {
  return Array.from({ length: rows }, () => Array<string>(cols).fill('x'));
}

function buildShape(kind: ShapeKind, cols: number, rows: number): Grid {
  const grid = blankGrid(cols, rows);
  const midC = (cols - 1) / 2;
  const midR = (rows - 1) / 2;
  if (kind === 'corners') {
    grid[0][0] = grid[0][cols - 1] = '.';
    grid[rows - 1][0] = grid[rows - 1][cols - 1] = '.';
  } else if (kind === 'diamond') {
    for (let r = 0; r < rows; r++) {
      const t = rows <= 1 ? 0 : Math.abs(r - midR) / midR;
      const inset = Math.round(t * Math.max(0, (cols - 3) / 2));
      for (let c = 0; c < inset; c++) grid[r][c] = '.';
      for (let c = cols - inset; c < cols; c++) grid[r][c] = '.';
    }
  } else if (kind === 'hole') {
    for (let r = Math.floor(midR); r <= Math.floor(midR) + 1 && r < rows; r++) {
      for (let c = Math.floor(midC); c <= Math.floor(midC) + 1 && c < cols; c++) grid[r][c] = '.';
    }
  } else if (kind === 'bridge') {
    const r = Math.floor(midR);
    for (let c = 0; c < cols; c++) grid[r][c] = '.';
    grid[r][1] = 'x';
    grid[r][cols - 2] = 'x';
  } else if (kind === 'pillars') {
    const c = Math.floor(midC);
    for (let r = 0; r < rows; r++) grid[r][c] = '.';
    grid[1][c] = 'x';
  } else if (kind === 'steps') {
    for (let r = 0; r < rows; r++) {
      const inset = Math.min(2, Math.floor((r * 3) / rows));
      for (let c = 0; c < inset; c++) grid[r][c] = '.';
    }
  } else if (kind === 'ring') {
    for (let r = 2; r < rows - 2; r++) {
      for (let c = 2; c < cols - 2; c++) grid[r][c] = '.';
    }
  }
  return grid;
}

/** Playable cells of the grid, centre rows first for overlays that want the middle of the board. */
function playableCells(grid: Grid): [number, number][] {
  const cells: [number, number][] = [];
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) if (grid[r][c] !== '.') cells.push([c, r]);
  }
  return cells;
}

function addMoss(grid: Grid, count: number): void {
  const rows = grid.length;
  const candidates = playableCells(grid).filter(([, r]) => r > 0 && r < rows - 1);
  const step = Math.max(1, Math.floor(candidates.length / Math.max(1, count)));
  let placed = 0;
  for (let i = step - 1; i < candidates.length && placed < count; i += step) {
    const [c, r] = candidates[i];
    grid[r][c] = 'm';
    placed++;
  }
  for (let i = 0; placed < count && i < candidates.length; i++) {
    const [c, r] = candidates[i];
    if (grid[r][c] === 'x') {
      grid[r][c] = 'm';
      placed++;
    }
  }
}

function addCrates(grid: Grid, count: number): void {
  const rows = grid.length;
  const cols = grid[0].length;
  const centre: [number, number] = [Math.floor((cols - 1) / 2), Math.floor((rows - 1) / 2)];
  const free = playableCells(grid).sort((a, b) => {
    const da = Math.abs(a[0] - centre[0]) + Math.abs(a[1] - centre[1]);
    const db = Math.abs(b[0] - centre[0]) + Math.abs(b[1] - centre[1]);
    return da - db || a[1] - b[1] || a[0] - b[0];
  });
  for (let i = 0; i < Math.min(count, free.length); i++) {
    const [c, r] = free[i];
    // The four cells nearest the centre carry a second layer.
    grid[r][c] = i < 4 && count > 4 ? 'C' : 'c';
  }
}

function addLeaves(grid: Grid, total: number): void {
  const cols = grid[0].length;
  const candidates: [number, number][] = [];
  for (let r = 0; r < Math.min(2, grid.length); r++) {
    for (let c = 0; c < cols; c++) if (grid[r][c] !== '.') candidates.push([c, r]);
  }
  const used = new Set<string>();
  for (let i = 0; i < total; i++) {
    const wanted = ((i + 0.5) * cols) / total - 0.5;
    let best: [number, number] | null = null;
    let bestCost = Infinity;
    for (const [c, r] of candidates) {
      if (used.has(`${c},${r}`)) continue;
      const cost = Math.abs(c - wanted) * 10 + r;
      if (cost < bestCost) {
        bestCost = cost;
        best = [c, r];
      }
    }
    if (!best) break;
    grid[best[1]][best[0]] = 'l';
    used.add(`${best[0]},${best[1]}`);
  }
}

function makeLevel(spec: Spec, id: number): LevelDef {
  const grid = buildShape(spec.shape, spec.cols, spec.rows);
  if (spec.goal === 'moss') addMoss(grid, spec.goalCount);
  else if (spec.goal === 'free') addCrates(grid, spec.goalCount);
  else if (spec.goal === 'down') addLeaves(grid, spec.goalCount + 2);
  const start = ((id - 1) * 2) % (7 - spec.fruits);
  const fruitTypes = Array.from({ length: spec.fruits }, (_, i) => start + i);
  return {
    id,
    name: spec.name,
    cols: spec.cols,
    rows: spec.rows,
    shape: grid.map((row) => row.join('')),
    fruitTypes,
    moves: spec.moves,
    goal: {
      kind: spec.goal,
      fruit: spec.goal === 'gather' ? fruitTypes[(id - 1) % fruitTypes.length] : -1,
      count: spec.goalCount,
    },
  };
}

export const LEVELS: readonly LevelDef[] = SPECS.map((spec, i) => makeLevel(spec, i + 1));

export function levelById(id: number): LevelDef {
  const clamped = Math.max(1, Math.min(LEVELS.length, Math.floor(id) || 1));
  return LEVELS[clamped - 1];
}

/** The endless board: a full rectangle, no goal, no move budget. */
export const FREE_LEVEL: LevelDef = (() => {
  const grid = buildShape('rect', 7, 8);
  return {
    id: 0,
    name: 'Libre',
    cols: 7,
    rows: 8,
    shape: grid.map((row) => row.join('')),
    fruitTypes: [0, 1, 2, 3, 4],
    moves: 0,
    goal: { kind: 'gather', fruit: -1, count: 0 },
  };
})();
