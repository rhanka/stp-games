import { expect, test } from '@playwright/test';
import { allowed, ANSWER, follow, gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { tied } from '../../core/words';
import { fullRound, SECONDS } from './fullRound';
import { BANDS } from './rules';
import { texts } from './texts';

/** Every crossing of the first level, stone by stone. A tap that does not do its work leaves another status, and stops the round. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'a');
  await start();
  // Counted in the time of the game: a slow browser plays more slowly, and is given the time it needs.
  const look = limitPlay(await gameClock(page), allowed(SECONDS));
  const until = (come: () => Promise<boolean>) => follow(look, come, (milliseconds) => page.waitForTimeout(milliseconds));
  for (const [turn, { x, y, says }] of taps.entries()) {
    await tap(x, y);
    // The end itself tells about the last touch.
    if (turn < taps.length - 1) await until(async () => tied((await status.textContent())?.trim() ?? '') === tied(says));
  }
  await until(() => page.locator('.end').isVisible());
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.locator('#end-message')).toHaveText(texts.won(BANDS.a.length));
};

export default play;
