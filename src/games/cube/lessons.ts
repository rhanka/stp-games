/** The path: what turns and what does not, then one lesson for each step of the method. Every position comes from a scramble, by the rules. */
import { createRandom, randomInt } from '../../core/random';
import { progressOf, type Progress, solutionOf, STEPS, type Step } from './method';
import { type Cube, CUBIES, isWhole, movesOf, scramble, sidesOf, SOLVED, turnedBy, type Vec } from './rules';

export const LESSONS = ['pieces', ...STEPS] as const;
export type LessonId = (typeof LESSONS)[number];
/** See it, do it with help, then alone three times. */
export const PARTS = ['watch', 'together', 'alone', 'alone', 'alone'] as const;

const rankOf = (step: Progress['step']) => (step === 'done' ? STEPS.length : STEPS.indexOf(step));
/** The step is behind the player. */
export const isPast = (cube: Cube, step: Step): boolean => {
  const { step: now, held } = progressOf(cube);
  return held && rankOf(now) > rankOf(step);
};

/** How many pieces are still to do in each part: few to look at, all of them at the end. The last steps are always whole. */
const MISSING = [2, 2, 1, 2, 4] as const;
/** Positions that are compared for the first two parts, to keep a short one. */
const CHOICE = 8;

/** Mixes that are tried, then the ones of a seed that is known to give every lesson. */
const TRIES = 400;
const SURE = 1;

/** A cube at this step, with ivory below, and with as many pieces to do as the part asks for. */
export function lessonCube(random: () => number, step: Step, part: number, isLast = false): Cube {
  const counted = step === 'cross' || step === 'corners' || step === 'middle';
  let best: { cube: Cube; turns: number } | null = null;
  for (let found = 0, tried = 0; found < (part < 2 ? CHOICE : 1) && tried < TRIES; tried++) {
    const stop = (cube: Cube) => {
      const { step: now, right, held } = progressOf(cube);
      return held && (rankOf(now) > rankOf(step) || (now === step && (!counted || right >= 4 - MISSING[part])));
    };
    const at = solutionOf(turnedBy(SOLVED, scramble(random, 25)), stop)?.cube;
    if (!at || progressOf(at).step !== step) continue;
    found++;
    const turns = solutionOf(at, (cube) => isPast(cube, step))!.ideas.reduce((sum, { moves }) => sum + moves.filter((move) => !isWhole(move)).length, 0);
    if (!best || turns < best.turns) best = { cube: at, turns };
  }
  return best?.cube ?? (isLast ? SOLVED : lessonCube(createRandom(SURE), step, part, true));
}

/** The first lesson shows a solved cube that turns. The centres stay. */
export const FIRST_TURNS = [movesOf('R U F\' R\''), movesOf('R U\' F U R\''), movesOf('F R U R\' U\' F\'')] as const;

/** A piece to find on a cube that is a little scrambled: an edge, a corner, then an edge again. Not one that can be seen at once, the last time. */
export function hidden(random: () => number, turn: number): { cube: Cube; at: Vec } {
  const cube = turnedBy(SOLVED, scramble(random, 6 + 3 * turn));
  const all = CUBIES.filter((at) => sidesOf(at) === (turn === 1 ? 3 : 2) && (at[0] === 1 || at[1] === 1 || at[2] === 1) !== (turn === 2));
  return { cube, at: all[randomInt(random, all.length)] };
}
