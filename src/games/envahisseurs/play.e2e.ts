import { expect, test } from '@playwright/test';
import { allowed, ANSWER, follow, gameClock, limitPlay, standstill, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { CHOICES, planOf } from './fullRound';

/** In 3D, one tap for each wave, during its announcement. The first wave has to be cleared, and the score is known in advance. */
const play: PlayFullRound = async ({ page, choose, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const plan = planOf(Number(seed));
  for (const label of CHOICES) await choose(label);
  // The tap has to come during the announcement, which lasts 2.4 s: the page holds the game there, however slow the runner is.
  const time = await standstill(page);
  await time.next(plan.taps[0].status);
  await start();
  // A frame longer than 0.1 s slows the game down, so the whole round is limited in the time of the game.
  const look = limitPlay(await gameClock(page), allowed(plan.seconds));
  const until = (come: () => Promise<boolean>) => follow(look, come, (milliseconds) => page.waitForTimeout(milliseconds));
  for (const [index, { x, y }] of plan.taps.entries()) {
    await until(time.stands);
    await tap(x, y);
    await time.next(plan.taps[index + 1]?.status);
  }
  await until(() => page.locator('.end').isVisible());
  await expect(page.getByRole('heading', { name: plan.won ? 'Gagné !' : 'Pas cette fois', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.getByText(plan.message)).toBeVisible();
  await expect(page.locator('.end')).toContainText(`Score : ${plan.score}.`);
};

export default play;
