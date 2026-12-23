import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { fullRound } from './fullRound';
import { BANDS } from './rules';
import { texts } from './texts';

/** Every crossing of the first level, stone by stone. A tap that does not do its work leaves another status, and stops the round. */
const play: PlayFullRound = async ({ page, status, start, tap, untilEnd }) => {
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'a');
  await start();
  await untilEnd(async (turn) => {
    const next = taps[turn];
    if (!next) return; // all is played: the end comes by itself
    await tap(next.x, next.y);
    // The end itself tells about the last touch.
    if (turn < taps.length - 1) await expect(status).toHaveText(next.says);
  }, { timeout: 60_000, interval: 50 });
  await expect(page.getByRole('heading', { name: 'Gagné', exact: true })).toBeVisible();
  await expect(page.locator('#end-message')).toHaveText(texts.won(BANDS.a.length));
};

export default play;
