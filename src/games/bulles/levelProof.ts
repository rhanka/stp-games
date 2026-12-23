/**
 * Shared by the two test files of the levels: the careful robot empties every reef with the basket of the hardest level, without a new try,
 * whatever the bubbles drawn. When its usual look at five places fails, it looks at more of them.
 */
import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { type LevelPlan, LEVELS } from './levels';
import { planShot } from './robot';
import { BASKET, createGame, lastRow, looseOf, readBoard, readKinds, RISE, shoot, step, swap } from './rules';
import { en, fr } from './texts';

const SEEDS = 8;
const LOOKS = [{ width: 5, step: 2 }, { width: 14, step: 2 }, { width: 3, step: 1 }, { width: 24, step: 1 }];

/** Shots that empty the reef, or Infinity. */
function solve(plan: LevelPlan, seed: number, look: (typeof LOOKS)[number]): number {
  const state = createGame({ difficulty: 'difficile', plan, random: createRandom(seed) });
  while (state.phase !== 'cleared' && state.phase !== 'failed') {
    if (state.phase === 'aim') {
      const shot = planShot(state, look);
      if (shot.swap) swap(state);
      state.angle = shot.angle;
      shoot(state);
    }
    step(state, 1 / 20);
  }
  return state.phase === 'cleared' ? state.shots : Infinity;
}

export function proveLevels(half: number): void {
  describe('reefs', () => {
    it('are thirty, each with a lesson in both languages', () => {
      expect(LEVELS).toHaveLength(30);
      for (const { tips } of [fr, en]) {
        expect(tips).toHaveLength(LEVELS.length);
        expect(new Set(tips).size).toBe(LEVELS.length);
      }
      expect(new Set(LEVELS.map(({ rows }) => rows.join())).size).toBe(LEVELS.length);
    });

    it.each(LEVELS.map((plan, i) => [i + 1, plan] as const).filter(([number]) => number % 2 === half))('%i can be finished', (_, plan) => {
      const board = readBoard(plan.rows);
      expect(looseOf(board)).toEqual([]);
      expect(plan.rows[0]).not.toContain('#');
      expect(plan.rows.length - 1).toBeLessThanOrEqual(lastRow(plan.tide ? RISE : 0));
      for (const kind of readKinds(plan.first ?? '')) expect(board.cells).toContain(kind);
      const shots = Array.from({ length: SEEDS }, (__, i) => {
        for (const look of LOOKS) {
          const count = solve(plan, i + 1, look);
          if (count < Infinity) return count;
        }
        return Infinity;
      });
      expect(Math.max(...shots), `shots: ${shots}`).toBeLessThanOrEqual(BASKET.difficile(plan.par));
    });
  });
}
