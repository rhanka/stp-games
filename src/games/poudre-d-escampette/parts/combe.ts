import type { GameContext, GameInstance, GameMeta, TutorialStep } from '../../../core/contract';
import { COMBE_COURSE } from '../descent/course';
import { createAlpineRun } from '../descent/run';
import { downhill } from '../stories/combe';

const STEPS: readonly (readonly [string, string?])[] = [
  ['lesson:steer', 'turned'],
  ['lesson:jump', 'jumped'],
  ['lesson:trick', 'tricked'],
  ['lesson:steer'],
];

const tutorial: TutorialStep[] = downhill.lesson.map((step, i) => ({
  ...step,
  ...(STEPS[i]?.[0] && { start: { prepared: STEPS[i][0] } }),
  ...(STEPS[i]?.[1] && { action: STEPS[i][1] }),
}));

function createCombe(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: COMBE_COURSE,
    texts: downhill,
  });
}

createCombe.meta = {
  summary: downhill.summary,
  rules: downhill.rules,
  tutorial,
} satisfies Partial<GameMeta>;

export default createCombe;
