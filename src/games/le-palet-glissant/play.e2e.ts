import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';

const LANES = [0.5, 0.34, 0.66, 0.42, 0.58];

/** Plays an easy solo match to its end by touch sweeps across the lower half. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let step = 0;
  await round.untilEnd(async () => {
    const x = LANES[step++ % LANES.length];
    await round.page.mouse.move(x * 360, 0.84 * 640);
    await round.page.mouse.down();
    await round.page.mouse.move(x * 360, 0.56 * 640, { steps: 5 });
    await round.page.mouse.up();
  }, { timeout: 55_000, interval: 180 });
  await expect(round.page.locator('.end')).toBeVisible();
}
