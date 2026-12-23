import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { CUSTOMERS_A_DAY, fullRound } from './fullRound';

/** A whole day at the first level. A tap that does not do its work leaves another number on the counter: "Donner" says so. */
const play: PlayFullRound = async ({ page, status, start, tap, untilEnd }) => {
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, '20');
  await start();
  await untilEnd(async (turn) => {
    const next = taps[turn];
    if (!next) return; // all is played: the end comes by itself
    await tap(next.x, next.y);
    if (turn === taps.length - 1) return; // the end itself tells about the last touch
    await expect(status).toHaveText(next.says);
    if (next.then) await expect(status).toHaveText(next.then);
  }, { timeout: 65_000, interval: 50 });
  await expect(page.getByRole('heading', { name: 'Gagné', exact: true })).toBeVisible();
  await expect(page.locator('#end-message')).toContainText(`Tout le monde est servi, ${CUSTOMERS_A_DAY['20']} fois du premier coup.`);
};

export default play;
