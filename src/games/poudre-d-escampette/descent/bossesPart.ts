import type { GameContext, GameInstance, GameMeta, TutorialStep } from '../../../core/contract';
import { MOGULS_COURSE } from './mogulsCourse';
import { createAlpineRun } from './run';
import { mogulsTexts } from '../stories/bosses';

const STEPS: readonly (readonly [string, string?])[] = [
  ['lesson:absorb', 'absorbed'],
  ['lesson:steer', 'turned'],
  ['lesson:trick', 'tricked'],
  ['lesson:absorb'],
];

const tutorial: TutorialStep[] = mogulsTexts.lesson.map((step, i) => ({
  ...step,
  ...(STEPS[i]?.[0] && { start: { prepared: STEPS[i][0] } }),
  ...(STEPS[i]?.[1] && { action: STEPS[i][1] }),
}));

function createBosses(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: MOGULS_COURSE,
    texts: mogulsTexts,
  });
}

createBosses.meta = {
  summary: mogulsTexts.summary,
  rules: mogulsTexts.rules,
  tutorial,
} satisfies Partial<GameMeta>;

export default createBosses;
