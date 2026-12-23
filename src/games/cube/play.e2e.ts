import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { VIEW } from './layout';

/** A light mix, finished with the big button alone: it shows a turn, then plays it. It needs neither the seed nor the place of the cube. */
const play: PlayFullRound = async ({ page, start, tap, untilEnd }) => {
  await start();
  await untilEnd(async () => {
    await tap(0.7, 1 - 31 / VIEW.height);
    await page.waitForTimeout(150);
  }, { timeout: 15_000, interval: 300 });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};

export default play;
