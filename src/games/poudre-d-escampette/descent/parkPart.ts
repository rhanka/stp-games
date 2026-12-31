import type { GameContext, GameInstance, GameMeta, TutorialStep } from '../../../core/contract';
import { PARK_COURSE } from './parkCourse';
import { decoratePark, parkNight } from './parkDecor';
import { createAlpineRun } from './run';
import { parkTexts } from '../stories/park';

const STEPS: readonly (readonly [string, string?])[] = [
  ['lesson:jump', 'jumped'],
  ['lesson:trick', 'tricked'],
  ['lesson:rail', 'railed'],
  ['lesson:jump'],
];

const tutorial: TutorialStep[] = parkTexts.lesson.map((step, i) => ({
  ...step,
  ...(STEPS[i]?.[0] && { start: { prepared: STEPS[i][0] } }),
  ...(STEPS[i]?.[1] && { action: STEPS[i][1] }),
}));

function createPark(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: PARK_COURSE,
    texts: parkTexts,
    decorate: decoratePark,
    night: parkNight,
  });
}

createPark.meta = {
  summary: parkTexts.summary,
  rules: parkTexts.rules,
  tutorial,
} satisfies Partial<GameMeta>;

export default createPark;
