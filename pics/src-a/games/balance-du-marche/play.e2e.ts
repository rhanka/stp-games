import { expect, test } from '@playwright/test';
import { ANSWER, answers, roundClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { fullRound } from './fullRound';
import { STALLS } from './rules';

/** A whole round at the first level: what is weighed is what the hints would weigh. */
const play: PlayFullRound = async ({ page, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'facile');
  await start();
  // Counted in the time of the game, for each answer: a slow browser or a slow script only makes the round longer.
  const until = answers(await roundClock(page), (milliseconds) => page.waitForTimeout(milliseconds));
  for (const [turn, next] of taps.entries()) {
    await until.touch(() => tap(next.x, next.y));
    if (turn === taps.length - 1) break; // the end itself tells about the last touch
    await until.says(next.says);
    if (next.then) await until.says(next.then);
  }
  await until.ends();
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.locator('#end-message')).toContainText(`${STALLS} étoiles sur ${STALLS}.`);
};

export default play;
