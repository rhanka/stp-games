import type { GameContext, GameInstance, GameMeta, TutorialStep } from '../../../core/contract';
import { clamp } from '../maths';
import { PARK_COURSE } from './parkCourse';
import { drawRailMeter, formatParkTrick, parkMapExtra, ParkRenderer, parkViewExtras } from './parkDecor';
import { formatParkOutcome, preparePark, scorePark, stepPark } from './parkRules';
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
    ext: {
      step: stepPark,
      score: scorePark,
      formatOutcome: formatParkOutcome,
      prepare: preparePark,
      view: parkViewExtras,
      map: parkMapExtra,
      formatTrick: formatParkTrick,
      hud: drawRailMeter,
      sceneRenderer: ParkRenderer,
      liveScore: true,
      onStep(ride, _prev, speed, c) {
        if (ride.railId || ride.event === 'rail') c.did?.('railed');
        if (!ride.finished) c.hold?.('rail', ride.railId ? clamp(speed * .65, .18, .65) : 0, .9 + speed * .3);
        return ride.railId ? parkTexts.rail : undefined;
      },
      onSilence: (hold) => hold?.('rail', 0),
    },
  });
}

createPark.meta = {
  summary: parkTexts.summary,
  rules: parkTexts.rules,
  tutorial,
} satisfies Partial<GameMeta>;

export default createPark;
