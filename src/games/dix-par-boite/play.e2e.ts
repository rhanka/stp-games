import { expect, test } from '@playwright/test';
import { allowed, ANSWER, follow, gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { tied } from '../../core/words';
import { CUSTOMERS_A_DAY, fullRound, SECONDS } from './fullRound';

/** A whole day at the first level. A tap that does not do its work leaves another number on the counter: "Donner" says so. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, '20');
  await start();
  // Counted in the time of the game: a slow browser plays more slowly, and is given the time it needs.
  const look = limitPlay(await gameClock(page), allowed(SECONDS));
  const until = (come: () => Promise<boolean>) => follow(look, come, (milliseconds) => page.waitForTimeout(milliseconds));
  const says = (text: string) => until(async () => tied((await status.textContent())?.trim() ?? '') === tied(text));
  for (const [turn, next] of taps.entries()) {
    await tap(next.x, next.y);
    if (turn === taps.length - 1) break; // the end itself tells about the last touch
    await says(next.says);
    if (next.then) await says(next.then);
  }
  await until(() => page.locator('.end').isVisible());
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.locator('#end-message')).toContainText(`Tout le monde est servi : ${CUSTOMERS_A_DAY['20']} étoiles sur ${CUSTOMERS_A_DAY['20']}.`);
};

export default play;
