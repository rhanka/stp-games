import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { CHOICES, planOf } from './fullRound';

/** In 3D, one tap for each wave, during its announcement. The first wave has to be cleared, and the score is known in advance. */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  const plan = planOf(Number(seed));
  for (const label of CHOICES) await choose(label);
  await start();
  for (const { x, y, status: announcement } of plan.taps) {
    // A frame longer than 0.1 s slows the game down, so a slow runner needs more than the time of the rules.
    await expect(status).toHaveText(announcement, { timeout: 45_000 });
    await tap(x, y);
  }
  await expect(page.getByRole('heading', { name: plan.won ? 'Gagné' : 'Perdu', exact: true })).toBeVisible({ timeout: 45_000 });
  await expect(page.getByText(plan.message)).toBeVisible();
  await expect(page.locator('.end')).toContainText(`Score : ${plan.score}.`);
};

export default play;
