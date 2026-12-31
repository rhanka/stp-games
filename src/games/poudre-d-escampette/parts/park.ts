import type { GameContext, GameInstance } from '../../../core/contract';
import { PARK_COURSE } from '../descent/parkCourse';
import { decoratePark } from '../descent/parkDecor';
import { createAlpineRun } from '../descent/run';
import { parkTexts } from '../stories/park';

export default function createPark(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: PARK_COURSE,
    texts: parkTexts,
    decorate: decoratePark,
  });
}
