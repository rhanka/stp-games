import type { GameContext, GameInstance } from '../../../core/contract';
import { COMBE_COURSE } from '../descent/course';
import { createAlpineRun } from '../descent/run';
import { downhill } from '../stories/combe';

export default function createCombe(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: COMBE_COURSE,
    texts: downhill,
  });
}
