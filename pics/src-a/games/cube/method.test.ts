import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { ideaOf, progressOf, solutionOf, STEPS } from './method';
import { type Cube, isSolved, isWhole, movesOf, placesOf, read, scramble, SOLVED, turnedBy, written } from './rules';

const SEEDS = 2000;
const cubeOf = (seed: number): Cube => turnedBy(SOLVED, scramble(createRandom(seed), 25));

describe('the method', () => {
  it(`solves ${SEEDS} cubes, one step after the other, and never goes back to an earlier one`, () => {
    let most = 0;
    let sum = 0;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const solution = solutionOf(cubeOf(seed));
      if (!solution) throw new Error(`seed ${seed} is not solved`);
      expect(isSolved(solution.cube)).toBe(true);
      let step = 0;
      let turns = 0;
      for (const idea of solution.ideas) {
        kinds.add(idea.kind);
        const at = STEPS.indexOf(idea.step);
        if (at < step) throw new Error(`seed ${seed}: ${idea.kind} goes back`);
        step = at;
        turns += idea.moves.filter((move) => !isWhole(move)).length;
      }
      most = Math.max(most, turns);
      sum += turns;
    }
    console.log(`turns: ${Math.round(sum / SEEDS)} on average, ${most} at most`);
    expect(most).toBeLessThan(260);
    expect([...kinds].sort()).toEqual([
      'align', 'bring', 'cornerDown', 'cornerOver', 'cornerTwisted', 'cornerWrong', 'dot', 'edgeFace', 'edgeFlipped', 'edgeLeft', 'edgeOver', 'edgeRight', 'edgeWrong', 'face',
      'flippedBelow', 'hook', 'hookHold', 'last', 'liftMiddle', 'line', 'lineHold', 'lower', 'lowerFlipped', 'nextCorner', 'noCorner', 'oneCorner', 'oneHold',
      'over', 'slot', 'twist', 'twoFacing', 'twoHold', 'twoSide', 'wrongBelow',
    ]);
  });

  it('starts by bringing ivory below, however the cube is held', () => {
    for (const way of ['x', 'x\'', 'x2', 'z', 'z\'', 'z2']) {
      const cube = turnedBy(cubeOf(7), movesOf(way));
      expect(ideaOf(cube)!.kind).toBe('hold');
      expect(isSolved(solutionOf(cube)!.cube)).toBe(true);
    }
  });

  it('still knows the last step in the middle of it, when the low layers look broken', () => {
    let met = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { cube } = solutionOf(cubeOf(seed), (now) => ['turn', 'done'].includes(progressOf(now).step))!;
      if (isSolved(cube)) continue;
      const half = turnedBy(cube, movesOf('R\' D\' R D'));
      expect(progressOf(half).step).toBe('turn');
      expect(isSolved(solutionOf(half)!.cube)).toBe(true);
      met++;
    }
    expect(met).toBeGreaterThan(30);
  });

  it('refuses a cube that no turn can solve', () => {
    const [a, b] = placesOf([0, 1, 1]);
    const flipped = Uint8Array.from(SOLVED);
    [flipped[a], flipped[b]] = [flipped[b], flipped[a]];
    expect(read(written(flipped))).not.toBeNull();
    expect(solutionOf(flipped)).toBeNull();
    const [c, d, e] = placesOf([1, 1, 1]);
    const twisted = Uint8Array.from(SOLVED);
    [twisted[c], twisted[d], twisted[e]] = [twisted[d], twisted[e], twisted[c]];
    expect(solutionOf(twisted)).toBeNull();
  });
});
