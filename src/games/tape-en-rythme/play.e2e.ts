import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { buildChart } from './charts';
import { UPRIGHT_LAYOUT, VIEW } from './layout';

/** Plays a complete atelier/facile round by tapping the left and right resonators on every cue beat. */
export default async function playFullRound(round: FullRound): Promise<void> {
  await round.choose('2D');
  await round.start();

  const chart = buildChart('atelier', 'facile');
  const msPerBeat = 60_000 / chart.tempo;
  const leftX = UPRIGHT_LAYOUT.left.cx / VIEW.width;
  const leftY = UPRIGHT_LAYOUT.left.cy / VIEW.height;
  const rightX = UPRIGHT_LAYOUT.right.cx / VIEW.width;
  const rightY = UPRIGHT_LAYOUT.right.cy / VIEW.height;

  const startMs = Date.now();
  for (const cue of chart.cues) {
    const targetMs = cue.beat * msPerBeat;
    const waitMs = Math.max(0, Math.round(targetMs - (Date.now() - startMs)));
    if (waitMs > 0) {
      await round.page.waitForTimeout(waitMs);
    }
    if (cue.lane === 0) {
      await round.tap(leftX, leftY);
    } else if (cue.lane === 1) {
      await round.tap(rightX, rightY);
    } else {
      await round.tap(leftX, leftY);
      await round.tap(rightX, rightY);
    }
  }

  await round.page.waitForTimeout(2400);
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
}
