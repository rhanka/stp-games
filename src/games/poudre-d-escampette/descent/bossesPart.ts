import type { GameContext, GameInstance } from '../../../core/contract';
import { MOGULS_COURSE } from './mogulsCourse';
import { prepareBosses, scoreBosses, stepMoguls } from './mogulsRules';
import { alpinePartMeta, createAlpineRun } from './run';
import { mogulsTexts } from '../stories/bosses';

function createBosses(ctx: GameContext): GameInstance {
  return createAlpineRun(ctx, {
    course: MOGULS_COURSE,
    texts: mogulsTexts,
    ext: {
      step: stepMoguls,
      score: scoreBosses,
      prepare: prepareBosses,
      onStep(ride, prev, _speed, c) {
        if ((ride.mogulsAbsorbed ?? 0) > (prev.mogulsAbsorbed ?? 0)) c.did?.('absorbed');
        return undefined;
      },
    },
  });
}

createBosses.meta = alpinePartMeta(mogulsTexts, [
  ['lesson:absorb', 'absorbed'],
  ['lesson:steer', 'turned'],
  ['lesson:trick', 'tricked'],
  ['lesson:absorb'],
]);

export default createBosses;
