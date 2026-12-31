import type { GameContext, GameInstance } from '../../../core/contract';
import { MOGULS_COURSE } from './mogulsCourse';
import { createAlpineRun } from './run';
import { mogulsTexts } from '../stories/bosses';

export default function createBosses(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: MOGULS_COURSE,
    texts: mogulsTexts,
  });
}
