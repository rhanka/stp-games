import { expect } from '@playwright/test';
import { frameClock } from '../../../e2e/frameClock';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { FullRound } from '../../../e2e/play';
import { STEP } from '../../core/loop';
import { buildChart } from './charts';
import { UPRIGHT_LAYOUT, VIEW } from './layout';
import { CADENCE_SEC } from './rules';

const STEPS_PER_FRAME = Math.round(LONGEST_FRAME / STEP);

/** Plays a complete atelier/facile round by tapping the left and right resonators on every cue beat. */
export default async function playFullRound(round: FullRound): Promise<void> {
  await round.choose('2D');

  const chart = buildChart('atelier', 'facile');
  const tap = ({ cx, cy }: typeof UPRIGHT_LAYOUT.left) => round.tap(cx / VIEW.width, cy / VIEW.height);
  const clock = await round.page.evaluateHandle(frameClock);
  let played = 0;
  const advanceTo = async (seconds: number) => {
    const target = Math.round(seconds / STEP);
    await clock.evaluate((held, { steps, perFrame, stepMs }) => {
      // Keep every frame within the shell's backlog limit so no simulation steps are dropped.
      for (let left = steps; left > 0; left -= perFrame) held.advance(Math.min(left, perFrame) * stepMs);
    }, { steps: target - played, perFrame: STEPS_PER_FRAME, stepMs: STEP * 1000 });
    played = target;
  };

  try {
    await round.start();
    await clock.evaluate((held) => held.advance(0)); // Establish the first frame at beat zero.
    for (const cue of chart.cues) {
      await advanceTo(cue.beat * 60 / chart.tempo);
      if (cue.lane !== 1) await tap(UPRIGHT_LAYOUT.left);
      if (cue.lane !== 0) await tap(UPRIGHT_LAYOUT.right);
    }
    await advanceTo(chart.durationSec + CADENCE_SEC);
  } finally {
    await clock.evaluate((held) => held.restore());
    await clock.dispose();
  }

  await expect(round.page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
  await expect(round.status).toContainText('100 % de justesse');
}
