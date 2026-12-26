import { describe, expect, it } from 'vitest';
import {
  ALL_DIGITS,
  computeHint,
  countSolutions,
  decodeProgress,
  decodeSave,
  detectFault,
  encodeProgress,
  encodeSave,
  FALLBACK_GRIDS,
  fallbackPuzzleForShape,
  generatePuzzleForShape,
  generateStage,
  isDone,
  isRunSatisfied,
  masksFromState,
  MAX_GEN_ATTEMPTS,
  MAX_HINTS,
  MAX_UNIQUE_NODES,
  partitionsFor,
  pickRoundShapeIndices,
  remainingCombos,
  ROUND_STAGES,
  RULES,
  SHAPE_COUNT,
  SHAPES,
  shapesOfLevel,
  solveCross,
  TUTORIAL_F0,
} from './rules';
import { en, fr, texts } from './texts';

describe('Sommes croisées rules & seeded generator', () => {
  it('defines 4 distinct block patterns per level with valid runs and tutorial anchor', () => {
    expect(SHAPES.length).toBe(SHAPE_COUNT);
    for (const lvl of ['facile', 'moyen', 'difficile'] as const) {
      expect(shapesOfLevel(lvl).length).toBe(4);
    }
    for (const shape of SHAPES) {
      const p = generatePuzzleForShape(shape, 1);
      expect(p.whiteCells.length).toBeGreaterThanOrEqual(7);
      if (shape.level === 'facile') {
        expect(p.given[5], `facile shape #${shape.nameIndex} cell (1,1)`).toBe(0);
      }
      for (const run of p.runs) {
        expect(run.cells.length).toBeGreaterThanOrEqual(2);
        expect(isRunSatisfied(run, p.solution)).toBe(true);
      }
      for (const idx of p.whiteCells) {
        expect(p.acrossRunOf[idx]).toBeGreaterThanOrEqual(0);
        expect(p.downRunOf[idx]).toBeGreaterThanOrEqual(0);
        expect(p.solution[idx]).toBeGreaterThanOrEqual(0);
        expect(p.solution[idx]).toBeLessThanOrEqual(8);
      }
      expect(detectFault(p, p.solution)).toBeNull();
      expect(isDone(p, p.solution)).toBe(true);
    }
  });

  it('verifies every fallback grid matches its shape, solves without guessing, and is unique', () => {
    expect(FALLBACK_GRIDS.length).toBe(SHAPE_COUNT);
    for (const shape of SHAPES) {
      const p = fallbackPuzzleForShape(shape);
      if (shape.level === 'facile') expect(p.given[5]).toBe(0);
      for (const run of p.runs) expect(isRunSatisfied(run, p.solution)).toBe(true);
      expect(detectFault(p, p.solution)).toBeNull();
      expect(isDone(p, p.solution)).toBe(true);
      const start = masksFromState(p, new Int8Array(p.size * p.size).fill(-1));
      const res = solveCross(p, RULES, start, 2);
      expect(res.broken, `fallback #${shape.nameIndex}`).toBe(false);
      expect(res.done, `fallback #${shape.nameIndex}`).toBe(true);
      expect(countSolutions(p, 2), `fallback #${shape.nameIndex}`).toBe(1);
    }
  });

  it('proves generated puzzles have EXACTLY one solution and solve without guessing over many seeds', () => {
    for (const shape of SHAPES) {
      for (let seed = 1; seed <= 15; seed++) {
        const p = generatePuzzleForShape(shape, seed * 7919);
        const start = masksFromState(p, new Int8Array(p.size * p.size).fill(-1));
        const res = solveCross(p, RULES, start, 2);
        expect(res.broken, `shape #${shape.nameIndex} seed ${seed}`).toBe(false);
        expect(res.done, `shape #${shape.nameIndex} seed ${seed}`).toBe(true);
        expect(countSolutions(p, 2), `shape #${shape.nameIndex} (${p.level}) seed ${seed}`).toBe(1);
      }
    }
  });

  it('generates rounds deterministically with distinct shapes per stage', () => {
    for (const lvl of ['facile', 'moyen', 'difficile'] as const) {
      const a = pickRoundShapeIndices(lvl, 42);
      const b = pickRoundShapeIndices(lvl, 42);
      expect(a).toEqual(b);
      expect(a.length).toBe(ROUND_STAGES);
      expect(new Set(a).size).toBe(ROUND_STAGES);
      const p1 = generateStage(lvl, 42, 0);
      const p2 = generateStage(lvl, 42, 0);
      expect(p1.solution).toEqual(p2.solution);
      expect(p1.acrossClue).toEqual(p2.acrossClue);
      expect(p1.downClue).toEqual(p2.downClue);
    }
  });

  it('detects repeatInRun, runWrongSum, and runImpossible faults', () => {
    const p = generateStage('facile', 1, 0);
    const run2 = p.runs.find((r) => r.cells.length === 2)!;
    const run3 = p.runs.find((r) => r.cells.length === 3)!;

    // Repeat 9 in a 2-cell run
    const vRep = new Int8Array(p.size * p.size).fill(-1);
    vRep[run2.cells[0]] = 8;
    vRep[run2.cells[1]] = 8;
    expect(detectFault(p, vRep)?.kind).toBe('repeatInRun');

    // Wrong sum in a completed 2-cell run (1+2=3 or 8+9=17, guaranteed != run2.sum)
    const vWrong = new Int8Array(p.size * p.size).fill(-1);
    vWrong[run2.cells[0]] = run2.sum === 3 ? 7 : 0;
    vWrong[run2.cells[1]] = run2.sum === 3 ? 8 : 1;
    expect(detectFault(p, vWrong)?.kind).toBe('runWrongSum');

    // Impossible partial sum in a 3-cell run: for any sum in 6..24,
    // either 9+8 leaves max impossible (<18) or 1+2 leaves min impossible (>12).
    const vImp = new Int8Array(p.size * p.size).fill(-1);
    if (run3.sum <= 17) {
      vImp[run3.cells[0]] = 8; // 9
      vImp[run3.cells[1]] = 7; // 8
    } else {
      vImp[run3.cells[0]] = 0; // 1
      vImp[run3.cells[1]] = 1; // 2
    }
    expect(detectFault(p, vImp)?.kind).toBe('runImpossible');
  });

  it('filters remaining combinations for a clue keystone', () => {
    const p = generateStage('facile', 1, 0);
    const run2 = p.runs.find((r) => r.cells.length === 2)!;
    const expectedParts = partitionsFor(2, run2.sum);
    expect(expectedParts.length).toBeGreaterThanOrEqual(1);
    const values = new Int8Array(p.size * p.size).fill(-1);
    expect(remainingCombos(run2, values).length).toBe(expectedParts.length);

    let union = 0;
    for (const m of expectedParts) union |= m;
    for (let d = 0; d < 9; d++) {
      if ((union & (1 << d)) === 0) {
        values[run2.cells[0]] = d;
        expect(remainingCombos(run2, values)).toEqual([]);
        break;
      }
    }
  });

  it('computes a valid hint for an unsolved board and flags wrong cells', () => {
    const p = generateStage('facile', 1, 0);
    const values = new Int8Array(p.size * p.size).fill(-1);
    const without = new Uint16Array(p.size * p.size);
    const h = computeHint(p, values, without, MAX_HINTS - 1);
    expect(h.kind).toBe('place');
    expect(p.solution[h.cell]).toBe(h.digit);

    const target = p.whiteCells[0];
    values[target] = (p.solution[target] + 1) % 9;
    const err = computeHint(p, values, without, MAX_HINTS - 1);
    expect(err.kind).toBe('error');
    expect(err.cell).toBe(target);
  });

  it('round-trips saves strictly, resumes the same seeded grid, and rejects tampered codes', () => {
    const tut = decodeSave(TUTORIAL_F0);
    expect(tut).not.toBeNull();
    expect(generateStage(tut!.level, tut!.seed, tut!.stagePos).given[5]).toBe(0);

    const seed = 123456;
    const p = generateStage('moyen', seed, 1);
    const values = new Array<number>(p.size * p.size).fill(-1);
    const without = new Array<number>(p.size * p.size).fill(0);
    const cellA = p.whiteCells[0];
    const cellB = p.whiteCells[1];
    values[cellA] = p.solution[cellA];
    without[cellB] = 1 << 6;
    const raw = encodeSave({
      level: 'moyen',
      seed,
      stagePos: 1,
      values,
      without,
      hints: 2,
      helped: true,
      actions: 3,
      totalActions: 5,
      totalStars: 2,
      undo: [{ cell: cellA, prevVal: -1, prevMask: ALL_DIGITS }],
      hintPending: true,
    });
    const decoded = decodeSave(raw);
    expect(decoded).not.toBeNull();
    expect(decoded!.seed).toBe(seed);
    expect(decoded!.stagePos).toBe(1);
    expect(decoded!.hints).toBe(2);
    expect(decoded!.helped).toBe(true);
    expect(decoded!.values[cellA]).toBe(p.solution[cellA]);
    expect(decoded!.undo.length).toBe(1);
    expect(decoded!.undo[0].cell).toBe(cellA);
    expect(decoded!.hintPending).toBe(true);

    const resumed = generateStage(decoded!.level, decoded!.seed, decoded!.stagePos);
    expect(resumed.solution).toEqual(p.solution);
    expect(resumed.acrossClue).toEqual(p.acrossClue);
    expect(resumed.downClue).toEqual(p.downClue);

    // Reject prototype pollution / invalid level / bad seed / old sc1 prefix / overflowing hints
    expect(decodeSave('sc2|__proto__|1|0|................|00000000000000000000000000000000|0|0|0|0|0|-|0')).toBeNull();
    expect(decodeSave('sc2|constructor|1|0|................|00000000000000000000000000000000|0|0|0|0|0|-|0')).toBeNull();
    expect(decodeSave('sc2|facile|9999999999|0|................|00000000000000000000000000000000|0|0|0|0|0|-|0')).toBeNull();
    expect(decodeSave('sc1|facile|0,1,2|0|................|00000000000000000000000000000000|0|0|0|0|0|-|0')).toBeNull();
    expect(decodeSave(raw.replace('|2|1|', '|9|1|'))).toBeNull();

    // Decoded save carries the already-built puzzle so Resume does not regenerate it.
    expect(decoded!.puzzle.solution).toEqual(p.solution);
    expect(decoded!.puzzle.acrossClue).toEqual(p.acrossClue);
    expect(decoded!.puzzle.downClue).toEqual(p.downClue);

    // Progress round-trip
    const prog = decodeProgress(encodeProgress({ stars: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] }));
    expect(prog.stars[0]).toBe(3);
    expect(prog.stars[1]).toBe(2);
    expect(prog.stars[2]).toBe(1);
  });

  it('bounds generator attempts and uniqueness search nodes, falling back to the shipped proven grid', () => {
    expect(MAX_GEN_ATTEMPTS).toBeLessThanOrEqual(60);
    expect(MAX_UNIQUE_NODES).toBeGreaterThan(0);
    expect(MAX_UNIQUE_NODES).toBeLessThanOrEqual(50_000);
    for (const shape of SHAPES) {
      const fb = fallbackPuzzleForShape(shape);
      const bounded = generatePuzzleForShape(shape, 1, 0);
      expect(bounded.solution).toEqual(fb.solution);
      expect(bounded.acrossClue).toEqual(fb.acrossClue);
      expect(bounded.downClue).toEqual(fb.downClue);
      expect(countSolutions(fb, 2, 1), `over-budget #${shape.nameIndex}`).toBe(-1);
      expect(countSolutions(fb, 2, 0), `zero-budget #${shape.nameIndex}`).toBe(-1);
      expect(countSolutions(fb, 2), `default-budget #${shape.nameIndex}`).toBe(1);
    }
  });

  it('treats pencil marks as candidates, not exclusions, when computing hints', () => {
    for (const lvl of ['facile', 'moyen', 'difficile'] as const) {
      const p = generateStage(lvl, 7, 0);
      const values = new Int8Array(p.size * p.size).fill(-1);
      const clean = new Uint16Array(p.size * p.size);
      const base = computeHint(p, values, clean, MAX_HINTS - 1);
      expect(base.kind).toBe('place');

      const pencil = new Uint16Array(p.size * p.size);
      for (const idx of p.whiteCells) {
        pencil[idx] = 1 << p.solution[idx];
      }
      const withPencil = computeHint(p, values, pencil, MAX_HINTS - 1);
      expect(withPencil.kind).toBe('place');
      expect(withPencil.cell).toBe(base.cell);
      expect(withPencil.digit).toBe(p.solution[withPencil.cell]);
    }
  });

  it('uses « Grille terminée ! » for every French stage completion and caps clue combo text', () => {
    for (const name of fr.stageNames) {
      expect(fr.status.stageClear(name)).toBe('Grille terminée !');
    }
    const many = [
      '1+2+8+9', '1+3+7+9', '1+4+6+9', '1+4+7+8',
      '2+3+6+9', '2+3+7+8', '2+4+5+9', '2+4+6+8',
    ];
    const msg = texts.clueCombos(20, many, many.length);
    expect(msg.length).toBeLessThanOrEqual(42);
    expect(msg).toContain('(+5)');
  });

  it('directs keyboard players to Undo then Enter instead of X in tutorial step 5', () => {
    expect(fr.tutorial[4].keys).toContain('Annuler');
    expect(fr.tutorial[4].keys).toContain('Entrée');
    expect(fr.tutorial[4].keys).not.toContain('X');
    expect(en.tutorial[4].keys).toContain('Undo');
    expect(en.tutorial[4].keys).toContain('Enter');
    expect(en.tutorial[4].keys).not.toContain('X');
  });
});
