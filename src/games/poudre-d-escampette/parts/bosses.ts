import type { GameContext, GameInstance } from '../../../core/contract';
import { MOGULS_COURSE } from '../descent/mogulsCourse';
import { createAlpineRun } from '../descent/run';
import { mogulsTexts } from '../stories/bosses';

export default function createBosses(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: MOGULS_COURSE,
    texts: mogulsTexts,
  });
}
