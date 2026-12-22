import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { digGrid, makeGrids } from './generate';
import { GRIDS, drawPuzzle, levelsOf } from './grids';
import { findHint } from './hints';
import {
  SIZES, boxPlace, candidateMask, conflictsOf, geometryOf, isSolved, solutionsOf, uniqueSolution, valuesOf, type Size,
} from './rules';
import { gradeOf, nextStep } from './techniques';

const SOLUTION_4 = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
const parse = (text: string) => [...text].map(Number);
const none = (size: Size) => Array<number>(size * size).fill(0);
/** One solution, but out of reach of the techniques of the game. */
const TOO_HARD = parse('800000000003600000070090200050007000000045700000100030001000068008500010090000400');

function gridWith(size: Size, values: Record<number, number>) {
  return none(size).map((_, cell) => values[cell] ?? 0);
}

const drawings = SIZES.flatMap((size) => levelsOf(size).map((level) => ({ size, level })));

describe('board', () => {
  it('has the right units and peers at every size', () => {
    for (const [size, peers] of [[4, 7], [6, 12], [9, 20]] as const) {
      const geometry = geometryOf(size);
      expect(geometry.units).toHaveLength(3 * size);
      for (const unit of geometry.units) expect(new Set(unit.cells).size).toBe(size);
      for (const list of geometry.peers) expect(list).toHaveLength(peers);
    }
    expect(geometryOf(6).units[12].cells).toEqual([0, 1, 2, 6, 7, 8]);
  });

  it('says where a box is, with the right number of boxes in a row', () => {
    const places = (size: Size) => Array.from({ length: size }, (_, box) => {
      const { vertical, horizontal } = boxPlace(size, box);
      return `${vertical} ${horizontal}`;
    });
    expect(places(4)).toEqual(['top left', 'top right', 'bottom left', 'bottom right']);
    expect(places(6)).toEqual(['top left', 'top right', 'middle left', 'middle right', 'bottom left', 'bottom right']);
    expect(places(9)).toEqual([
      'top left', 'top centre', 'top right', 'middle left', 'middle centre', 'middle right', 'bottom left', 'bottom centre', 'bottom right',
    ]);
  });

  it('finds candidates, conflicts and the solved grid', () => {
    const holed = SOLUTION_4.map((value, cell) => (cell === 5 ? 0 : value));
    expect(valuesOf(candidateMask(holed, 4, 5))).toEqual([4]);
    expect(candidateMask(holed, 4, 0)).toBe(0);
    expect(isSolved(holed, 4)).toBe(false);
    expect(isSolved(SOLUTION_4, 4)).toBe(true);
    const broken = SOLUTION_4.map((value, cell) => (cell === 1 ? 1 : value));
    expect(isSolved(broken, 4)).toBe(false);
    expect(conflictsOf(broken, 4).map(({ unit, value, cells }) => [unit.kind, value, cells])).toEqual([
      ['row', 1, [0, 1]], ['column', 1, [1, 9]], ['box', 1, [0, 1]],
    ]);
  });

  it('counts solutions up to a limit', () => {
    expect(solutionsOf(none(4), 4, 2)).toHaveLength(2);
    expect(solutionsOf(none(4), 4, 999)).toHaveLength(288);
    expect(uniqueSolution(gridWith(4, { 0: 1, 1: 1 }), 4)).toBeNull();
    expect(uniqueSolution(none(4), 4)).toBeNull();
  });
});

describe('ready grids', () => {
  it('offers only levels that exist, each with at least sixteen grids', () => {
    expect(levelsOf(4)).toEqual(['easy']);
    expect(levelsOf(6)).toEqual(['easy', 'medium', 'hard']);
    expect(levelsOf(9)).toEqual(['easy', 'medium', 'hard']);
    for (const { size, level } of drawings) expect(new Set(GRIDS[size][level]).size).toBeGreaterThanOrEqual(16);
  });

  it.each(drawings)('has one solution and the announced level: $size $level', ({ size, level }) => {
    for (const text of GRIDS[size][level]!) {
      const grid = parse(text);
      expect(grid).toHaveLength(size * size);
      expect(uniqueSolution(grid, size), text).not.toBeNull();
      expect(gradeOf(grid, size), text).toBe(level);
    }
  });

  it.each(drawings)('keeps the solution and the level once shuffled: $size $level', ({ size, level }) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const { givens, solution } = drawPuzzle(createRandom(seed), size, level);
      seen.add(givens.join(''));
      expect(uniqueSolution(givens, size)).toEqual(solution);
      expect(isSolved(solution, size)).toBe(true);
      expect(gradeOf(givens, size)).toBe(level);
      givens.forEach((value, cell) => value && expect(value).toBe(solution[cell]));
    }
    expect(seen.size).toBeGreaterThan(35);
  });

  it('comes from the generator of the workshop', () => {
    expect(makeGrids(4, 'easy', 2)).toEqual(GRIDS[4].easy!.slice(0, 2));
    expect(makeGrids(9, 'medium', 2)).toEqual(GRIDS[9].medium!.slice(0, 2));
    expect(makeGrids(9, 'hard', 1)).toEqual(GRIDS[9].hard!.slice(0, 1));
    // No 4x4 grid is harder than easy.
    for (let seed = 1; seed <= 50; seed++) expect(digGrid(createRandom(seed), 4, 'medium')).toBeNull();
  });

  it('does not grade a grid that the techniques cannot finish', () => {
    expect(uniqueSolution(TOO_HARD, 9)).not.toBeNull();
    expect(gradeOf(TOO_HARD, 9)).toBeNull();
    expect(gradeOf(none(4), 4)).toBeNull();
  });
});

describe('techniques', () => {
  it('finds a naked single, with one framed cell for each other value', () => {
    const grid = SOLUTION_4.map((value, cell) => (cell === 0 ? 0 : value));
    const step = nextStep(grid, none(4), 4);
    expect(step).toMatchObject({ technique: 'nakedSingle', cell: 0, value: 1, direct: true });
    expect(step!.because.map((cell) => grid[cell]).sort()).toEqual([2, 3, 4]);
  });

  it('tells when a naked single also rests on earlier exclusions', () => {
    const grid = gridWith(4, { 4: 4, 5: 3 });
    const excluded = none(4);
    excluded[0] = 1 << 2;
    expect(nextStep(grid, excluded, 4)).toMatchObject({ technique: 'nakedSingle', cell: 0, value: 1, direct: false });
  });

  it('finds a hidden single and the cells that block the others', () => {
    const grid = gridWith(4, { 5: 1, 11: 1 });
    expect(nextStep(grid, none(4), 4)).toMatchObject({
      technique: 'hiddenSingle', cell: 2, value: 1, unit: { kind: 'row', index: 0 }, because: [5, 11], direct: true,
    });
  });

  it('finds locked candidates and every cell they clean', () => {
    // In the top left box of a 6x6 grid, 1 only fits in column 1.
    const grid = gridWith(6, { 25: 1, 32: 1 });
    expect(nextStep(grid, none(6), 6)).toMatchObject({
      technique: 'lockedCandidates',
      values: [1],
      unit: { kind: 'box', index: 0 },
      cleaned: { kind: 'column', index: 0 },
      because: [0, 6],
      removals: [{ cell: 12, mask: 2 }, { cell: 18, mask: 2 }],
    });
  });

  it('finds a naked pair, both of its cells and every cell it cleans', () => {
    // On an empty grid, the first two cells of row 1 have already lost all but 1 and 2.
    const excluded = none(9);
    excluded[0] = excluded[1] = 0b1111111000;
    expect(nextStep(none(9), excluded, 9)).toMatchObject({
      technique: 'nakedPair',
      values: [1, 2],
      unit: { kind: 'row', index: 0 },
      because: [0, 1],
      removals: [2, 3, 4, 5, 6, 7, 8].map((cell) => ({ cell, mask: 0b110 })),
    });
  });

  it.each(drawings)('never contradicts the solution: $size $level', ({ size, level }) => {
    for (let seed = 1; seed <= 12; seed++) {
      const { givens, solution } = drawPuzzle(createRandom(seed), size, level);
      const grid = [...givens];
      const excluded = none(size);
      for (let step = nextStep(grid, excluded, size); step; step = nextStep(grid, excluded, size)) {
        if (step.kind === 'place') {
          expect(step.value).toBe(solution[step.cell]);
          grid[step.cell] = step.value;
        } else {
          for (const { cell, mask } of step.removals) {
            expect(mask & (1 << solution[cell])).toBe(0);
            excluded[cell] |= mask;
          }
        }
      }
      expect(grid).toEqual(solution);
    }
  });
});

describe('choice of a hint', () => {
  it('shows a mistake first, the selected one if there are several', () => {
    const { givens, solution } = drawPuzzle(createRandom(2), 9, 'easy');
    const [a, b] = givens.flatMap((value, cell) => (value ? [] : [cell]));
    const grid = [...givens];
    grid[a] = (solution[a] % 9) + 1;
    grid[b] = (solution[b] % 9) + 1;
    expect(findHint(grid, solution, none(9), 9, null)).toEqual({ kind: 'mistake', cell: a, value: grid[a] });
    expect(findHint(grid, solution, none(9), 9, b)).toEqual({ kind: 'mistake', cell: b, value: grid[b] });
  });

  it('offers to reveal a cell when no technique applies', () => {
    const solution = uniqueSolution(TOO_HARD, 9)!;
    expect(nextStep(TOO_HARD, none(9), 9)).toBeNull();
    const free = findHint(TOO_HARD, solution, none(9), 9, null);
    expect(free).toMatchObject({ kind: 'reveal' });
    if (free.kind === 'reveal') expect(free.value).toBe(solution[free.cell]);
    expect(findHint(TOO_HARD, solution, none(9), 9, 80)).toEqual({ kind: 'reveal', cell: 80, value: solution[80] });
    expect(findHint(TOO_HARD, solution, none(9), 9, 0)).toEqual(free);
  });
});
