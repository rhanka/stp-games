import type { GameContext, GameInstance } from '../../../core/contract';
import { COMBE_COURSE } from '../descent/course';
import { alpinePartMeta, createAlpineRun } from '../descent/run';
import { downhill } from '../stories/combe';

function createCombe(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: COMBE_COURSE,
    texts: downhill,
  });
}

createCombe.meta = alpinePartMeta(downhill, [
  ['lesson:steer', 'turned'],
  ['lesson:jump', 'jumped'],
  ['lesson:trick', 'tricked'],
  ['lesson:steer'],
]);

export default createCombe;
