export type LevelId = 'facile' | 'moyen' | 'difficile';

/**
 * Hand-drawn block pattern only: '#' is solid (wall or clue keystone), '.' is an open white cell.
 * No digits or clue sums are stored here; rules.ts fills digits by seeded backtracking and computes
 * every clue sum from the fill, keeping only grids proven unique by the zero-guess solver.
 * Every 4x4 pattern keeps cell (1,1) open so the tutorial target is always playable.
 */
export interface ShapeDef {
  readonly level: LevelId;
  readonly nameIndex: number;
  readonly size: 4 | 5;
  readonly rows: readonly string[];
}

export const SHAPE_COUNT = 12;

export const SHAPES: readonly ShapeDef[] = [
  // Facile (4x4, 7..8 white cells, 6 runs each)
  { level: 'facile', nameIndex: 0, size: 4, rows: ['####', '#..#', '#...', '##..'] },
  { level: 'facile', nameIndex: 1, size: 4, rows: ['####', '#...', '#...', '##..'] },
  { level: 'facile', nameIndex: 2, size: 4, rows: ['####', '#..#', '#...', '#...'] },
  { level: 'facile', nameIndex: 3, size: 4, rows: ['####', '#...', '#...', '#..#'] },
  // Moyen (5x5, 10..12 white cells, 8 runs each)
  { level: 'moyen', nameIndex: 4, size: 5, rows: ['#####', '#..##', '#...#', '##...', '###..'] },
  { level: 'moyen', nameIndex: 5, size: 5, rows: ['#####', '###..', '##...', '#...#', '#..##'] },
  { level: 'moyen', nameIndex: 6, size: 5, rows: ['#####', '##..#', '#....', '#....', '##..#'] },
  { level: 'moyen', nameIndex: 7, size: 5, rows: ['#####', '#..##', '#....', '#....', '###..'] },
  // Difficile (5x5, 12 white cells, 8 runs each)
  { level: 'difficile', nameIndex: 8, size: 5, rows: ['#####', '#...#', '#....', '##...', '###..'] },
  { level: 'difficile', nameIndex: 9, size: 5, rows: ['#####', '#..##', '#....', '#....', '#..##'] },
  { level: 'difficile', nameIndex: 10, size: 5, rows: ['#####', '#...#', '#...#', '##...', '##...'] },
  { level: 'difficile', nameIndex: 11, size: 5, rows: ['#####', '#..##', '#...#', '#....', '##...'] },
];

/**
 * Fallback solved grids (one per shape index), verified by both the full backtracking
 * counter and the zero-guess deduction solver in rules.test.ts.
 */
export const FALLBACK_GRIDS: readonly (readonly string[])[] = [
  ['####', '#98#', '#798', '##79'],
  ['####', '#986', '#712', '##98'],
  ['####', '#97#', '#819', '#628'],
  ['####', '#689', '#217', '#89#'],
  ['#####', '#12##', '#312#', '##312', '###31'],
  ['#####', '###31', '##312', '#312#', '#12##'],
  ['#####', '##12#', '#7985', '#6879', '##31#'],
  ['#####', '#97##', '#8579', '#4123', '###98'],
  ['#####', '#123#', '#6798', '##124', '###79'],
  ['#####', '#12##', '#9875', '#8769', '#31##'],
  ['#####', '#978#', '#312#', '##896', '##241'],
  ['#####', '#21##', '#978#', '#4231', '##896'],
];

export function shapesOfLevel(level: LevelId): readonly ShapeDef[] {
  return SHAPES.filter((s) => s.level === level);
}

export function sizeForLevel(level: LevelId): 4 | 5 {
  return level === 'facile' ? 4 : 5;
}
