import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { applySlide, encodeBest, encodeSave, isSolved, isSolvable, LEVEL_SPEC, LEVELS, manhattan, nextHint, parseBest, parseSave, shuffle, slideByDir, starsFor } from './rules';

describe('taquin rules', () => {
  it('deals solvable boards meeting minimum distances and parity for 30 seeds per level', () => {
    for (const level of LEVELS) {
      const { n, minDist } = LEVEL_SPEC[level];
      for (let seed = 1; seed <= 30; seed++) {
        const b = shuffle(createRandom(seed), level);
        expect(isSolved(b, n)).toBe(false);
        expect(isSolvable(b, n)).toBe(true);
        expect(manhattan(b, n)).toBeGreaterThanOrEqual(minDist);
      }
    }
  });

  it('allows only aligned slides and moves whole runs in one gesture', () => {
    const b = [1, 2, 3, 4, 5, 6, 0, 7, 8];
    expect(applySlide(b, 3, 6)).toBeNull();
    expect(applySlide(b, 3, 4)).toBeNull();
    expect(applySlide(b, 3, 9)).toBeNull();
    const multi = applySlide(b, 3, 8)!;
    expect(multi.board).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0]);
    expect(multi.moved).toEqual([7, 8]);
    expect(slideByDir(b, 3, 'left')!.board).toEqual([1, 2, 3, 4, 5, 6, 7, 0, 8]);
    expect(slideByDir(b, 3, 'right')).toBeNull();
  });

  it('solves 30 deals per level with hints alone under 20 ms each, even after stray moves', () => {
    for (const level of LEVELS) {
      const { n } = LEVEL_SPEC[level];
      for (let seed = 1; seed <= 30; seed++) {
        const rand = createRandom(seed + 100);
        let b = shuffle(rand, level);
        const seen = new Set<string>();
        let steps = 0;
        while (!isSolved(b, n)) {
          if (steps === 5) {
            const stray = slideByDir(b, n, 'up') ?? slideByDir(b, n, 'down') ?? slideByDir(b, n, 'left') ?? slideByDir(b, n, 'right');
            if (stray) { b = stray.board; seen.clear(); }
          }
          const t0 = performance.now();
          const h = nextHint(b, n);
          expect(performance.now() - t0).toBeLessThan(20);
          expect(h).toBeGreaterThanOrEqual(0);
          b = applySlide(b, n, h)!.board;
          const key = b.join(',');
          expect(seen.has(key)).toBe(false);
          seen.add(key);
          expect(++steps).toBeLessThan(600);
        }
      }
    }
  });

  it('round-trips valid saves, rejects damaged ones and enforces best-moves format', () => {
    const sample = { level: 'moyen' as const, mode: 'image' as const, pic: 'phare' as const,
      board: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 0, 15], moves: 1, tenths: 42, undosUsed: 0, undo: [15] };
    expect(parseSave(encodeSave(sample))).toEqual(sample);
    const hardBoard = shuffle(createRandom(1), 'difficile').join(',');
    const bad = ['', 'facile|image|phare|1,2,3,4,5,6,7,8,0|0|0|0|', 'facile|image|phare|2,1,3,4,5,6,7,8,0|0|0|0|',
      'facile|image|phare|1,2,3,4,5,6,0,7,8|0|0|0|4', `difficile|image|phare|${hardBoard}|4|0|0|0123`,
      `difficile|image|phare|${hardBoard}|4|0|2|01`, `difficile|image|phare|${hardBoard}|4|0|4|`];
    for (const s of bad) expect(parseSave(s)).toBeNull();
    expect(parseBest(encodeBest({ facile: 24, difficile: 180 }))).toEqual({ facile: 24, difficile: 180 });
    expect(starsFor('difficile', 200)).toBe(3);
    expect(starsFor('difficile', 400)).toBe(1);
  });
});
