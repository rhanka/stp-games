import type { GameContext, GameInstance } from '../../../core/contract';
import { PARK_COURSE } from './parkCourse';
import { decoratePark } from './parkDecor';
import { createAlpineRun } from './run';
import { parkTexts } from '../stories/park';

export default function createPark(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: PARK_COURSE,
    texts: parkTexts,
    decorate: decoratePark,
  });
}
