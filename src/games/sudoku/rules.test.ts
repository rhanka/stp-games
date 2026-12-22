import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  boxIndexOf,
  candidatesOf,
  conflictsOf,
  coordOf,
  countSolutions,
  createDigger,
  diggerPuzzle,
  diggerStep,
  findHint,
  generatePuzzle,
  generateSolution,
  gradeOf,
  indexOf,
  isCompleteNoConflict,
  parseConflictsVisible,
  parseLevel,
  parseSize,
  parseSymbolMode,
  peersOf,
  symbolName,
  unitsOf,
} from './rules';
import type { Size } from './rules';

/** A full valid 4x4 solution (2x2 boxes), row-major. */
const SOLUTION_4: readonly number[] = [
  1, 2, 3, 4,
  3, 4, 1, 2,
  2, 1, 4, 3,
  4, 3, 2, 1,
];

function gridWith(size: Size, givens: Record<string, number>): number[] {
  const grid: number[] = new Array(size * size).fill(0);
  for (const [key, value] of Object.entries(givens)) {
    const [row, col] = key.split(',').map(Number);
    grid[indexOf({ row, col }, size)] = value;
  }
  return grid;
}

describe('board geometry', () => {
  it('places boxes, peers and units for 4, 6 and 9', () => {
    expect(boxIndexOf({ row: 0, col: 0 }, 4)).toBe(0);
    expect(boxIndexOf({ row: 1, col: 3 }, 4)).toBe(1);
    expect(boxIndexOf({ row: 3, col: 0 }, 4)).toBe(2);
    expect(boxIndexOf({ row: 0, col: 5 }, 6)).toBe(1);
    expect(boxIndexOf({ row: 5, col: 0 }, 6)).toBe(4);
    expect(boxIndexOf({ row: 8, col: 8 }, 9)).toBe(8);
    expect(peersOf(9, { row: 4, col: 4 })).toHaveLength(20);
    expect(peersOf(6, { row: 0, col: 0 })).toHaveLength(12);
    expect(peersOf(4, { row: 0, col: 0 })).toHaveLength(7);
    for (const size of [4, 6, 9] as const) {
      const units = unitsOf(size);
      expect(units).toHaveLength(3 * size);
      for (const unit of units) expect(unit.cells).toHaveLength(size);
      expect(coordOf(indexOf({ row: 1, col: 2 }, size), size)).toEqual({ row: 1, col: 2 });
    }
  });

  it('parses options with safe defaults and names symbols in French', () => {
    expect(parseSize('9')).toBe(9);
    expect(parseSize('6')).toBe(6);
    expect(parseSize('bogus')).toBe(4);
    expect(parseSize(undefined)).toBe(4);
    expect(parseLevel('difficile')).toBe('difficile');
    expect(parseLevel('moyen')).toBe('moyen');
    expect(parseLevel('hard')).toBe('facile');
    expect(parseSymbolMode('digits')).toBe('digits');
    expect(parseSymbolMode('shapes')).toBe('shapes');
    expect(parseSymbolMode('x')).toBe('shapes');
    expect(parseConflictsVisible('off')).toBe(false);
    expect(parseConflictsVisible('on')).toBe(true);
    expect(symbolName(4, 'shapes', 1)).toBe('rond');
    expect(symbolName(4, 'shapes', 3)).toBe('triangle');
    expect(symbolName(4, 'digits', 3)).toBe('3');
    expect(symbolName(9, 'shapes', 3)).toBe('3');
  });
});

describe('candidates, conflicts and completion', () => {
  it('computes candidates from peers and hint exclusions', () => {
    const grid = gridWith(4, { '1,0': 4, '1,1': 3, '2,2': 4 });
    expect(candidatesOf(grid, 4, { row: 0, col: 0 })).toEqual([1, 2]);
    const excluded = new Array(16).fill(0) as number[];
    excluded[0] = 1 << 1;
    expect(candidatesOf(grid, 4, { row: 0, col: 0 }, excluded)).toEqual([2]);
    // A filled cell has no candidates.
    expect(candidatesOf(grid, 4, { row: 1, col: 0 })).toEqual([]);
  });

  it('finds row, column and box conflicts and rejects incomplete grids', () => {
    const broken = [...SOLUTION_4];
    broken[1] = 1;
    const conflicts = conflictsOf(broken, 4);
    expect(conflicts.some((c) => c.unit.kind === 'ligne' && c.value === 1)).toBe(true);
    expect(conflicts.some((c) => c.unit.kind === 'colonne' && c.value === 1)).toBe(true);
    expect(conflicts.some((c) => c.unit.kind === 'bloc' && c.value === 1)).toBe(true);
    expect(isCompleteNoConflict(broken, 4)).toBe(false);
    expect(isCompleteNoConflict(SOLUTION_4, 4)).toBe(true);
    const holed = [...SOLUTION_4];
    holed[5] = 0;
    expect(isCompleteNoConflict(holed, 4)).toBe(false);
    expect(conflictsOf(holed, 4)).toEqual([]);
  });
});

describe('generation', () => {
  it('builds a valid full solution at every size', () => {
    for (const size of [4, 6, 9] as const) {
      const solution = generateSolution(createRandom(11 + size), size);
      expect(solution).toHaveLength(size * size);
      expect(isCompleteNoConflict(solution, size)).toBe(true);
      for (const unit of unitsOf(size)) {
        const values = unit.cells.map((cell) => solution[indexOf(cell, size)]).sort();
        expect(values).toEqual(Array.from({ length: size }, (_, i) => i + 1));
      }
    }
  });

  it('digs in slices to a unique-solution Facile puzzle', () => {
    const digger = createDigger(createRandom(5), 4, 'facile');
    expect(diggerStep(digger)).toBe(false);
    let done = false;
    for (let steps = 0; steps < 500 && !done; steps++) done = diggerStep(digger);
    expect(done).toBe(true);
    const puzzle = diggerPuzzle(digger);
    expect(countSolutions(puzzle.givens, 4, 2)).toBe(1);
    expect(gradeOf(puzzle.givens, 4)).toBe('facile');
    puzzle.givens.forEach((value, index) => {
      if (value !== 0) expect(value).toBe(puzzle.solution[index]);
    });
  });

  it('generates unique puzzles graded by technique', () => {
    const cases: [Size, 'facile' | 'moyen' | 'difficile', number][] = [
      [4, 'facile', 3],
      [6, 'facile', 4],
      [6, 'moyen', 7],
      [9, 'facile', 8],
    ];
    for (const [size, level, seed] of cases) {
      const puzzle = generatePuzzle(createRandom(seed), size, level);
      expect(countSolutions(puzzle.givens, size, 2)).toBe(1);
      expect(gradeOf(puzzle.givens, size)).toBe(level);
      expect(isCompleteNoConflict(puzzle.solution, size)).toBe(true);
    }
  });

  it('counts two solutions on an almost empty board and zero on a conflict', () => {
    const sparse = new Array(16).fill(0) as number[];
    expect(countSolutions(sparse, 4, 2)).toBe(2);
    const conflicted = gridWith(4, { '0,0': 1, '0,1': 1 });
    expect(countSolutions(conflicted, 4, 2)).toBe(0);
  });
});

describe('grading by technique', () => {
  it('grades a naked-singles puzzle facile', () => {
    const grid = [...SOLUTION_4];
    grid[0] = 0;
    grid[1] = 0;
    expect(gradeOf(grid, 4)).toBe('facile');
  });

  it('grades a grid stuck without hidden singles as difficile', () => {
    // No naked single and no hidden single: both single rules stall.
    const grid = gridWith(4, { '1,0': 4, '1,1': 3, '2,2': 4 });
    expect(gradeOf(grid, 4)).toBe('difficile');
  });
});

describe('hints name their technique', () => {
  const digits = (value: number): string => String(value);
  const noExclusions = (size: Size): number[] => new Array(size * size).fill(0) as number[];

  it('places a naked single and says why', () => {
    const grid = [...SOLUTION_4];
    grid[0] = 0;
    const hint = findHint(grid, noExclusions(4), 4, digits);
    expect(hint).toMatchObject({ kind: 'place', technique: 'case-nue', index: 0, value: 1 });
    expect(hint?.reasonFr).toContain('Case nue');
    expect(hint?.reasonFr).toContain('ligne 1');
  });

  it('places a hidden single when no cell is forced', () => {
    // In row 1, value 1 fits only at column 3; every empty cell keeps
    // at least two candidates, so no naked single fires first.
    const grid = gridWith(4, { '1,1': 1, '2,3': 1 });
    const hint = findHint(grid, noExclusions(4), 4, digits);
    expect(hint).toMatchObject({ kind: 'place', technique: 'case-cachée', index: 2, value: 1 });
    expect(hint?.reasonFr).toContain('Case cachée');
    expect(hint?.reasonFr).toContain('ligne 1');
  });

  it('eliminates a naked pair from the rest of its row', () => {
    // Row 1 starts with candidates {1, 2} twice; earlier hints have
    // already excluded 4 from its last cell and 3 from two cells. The
    // other givens keep every single rule from firing first.
    const grid = gridWith(4, { '1,0': 4, '1,1': 3, '2,2': 4, '2,3': 3, '3,0': 4 });
    const excluded = noExclusions(4);
    excluded[3] = 1 << 4;
    excluded[2] = 1 << 3;
    excluded[14] = 1 << 3;
    const hint = findHint(grid, excluded, 4, digits);
    expect(hint?.kind).toBe('eliminate');
    expect(hint).toMatchObject({ technique: 'paire-nue', index: 0 });
    if (hint?.kind === 'eliminate') {
      expect(hint.removals).toContainEqual({ index: 2, values: [1, 2] });
      expect(hint.removals).toContainEqual({ index: 3, values: [1, 2] });
    }
    expect(hint?.reasonFr).toContain('Paire nue');
  });

  it('eliminates a pointing pair from the rest of its column', () => {
    // In the top-left 6x6 box, 1 can only sit in column 1 (two givens
    // below block columns 2 and 3 of the box), so it leaves the column.
    const grid = gridWith(6, { '4,1': 1, '5,2': 1 });
    const hint = findHint(grid, noExclusions(6), 6, digits);
    expect(hint?.kind).toBe('eliminate');
    expect(hint).toMatchObject({ technique: 'paire-pointante', index: 0 });
    if (hint?.kind === 'eliminate') {
      expect(hint.removals).toEqual([
        { index: 12, values: [1] },
        { index: 18, values: [1] },
      ]);
    }
    expect(hint?.reasonFr).toContain('Paire pointante');
    expect(hint?.reasonFr).toContain('colonne 1');
  });

  it('names shapes in shapes mode', () => {
    const grid = [...SOLUTION_4];
    grid[8] = 0; // value 2 at row 3, column 1
    const hint = findHint(grid, noExclusions(4), 4, (value) => symbolName(4, 'shapes', value));
    expect(hint).toMatchObject({ kind: 'place', value: 2 });
    expect(hint?.reasonFr).toContain('carré');
  });
});
