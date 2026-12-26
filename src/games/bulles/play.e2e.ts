import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { CHOICES, planRound } from './fullRound';
import { BASKET, VIEW } from './layout';

/** Empties the first five reefs in 3D, one tap for each bubble. Every shot must be worth what the rules say before the next one. */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  for (const label of CHOICES) await choose(label);
  const { shots, message } = planRound(Number(seed));
  await start();
  for (const { x, y, swap, score, status: answer, next } of shots) {
    if (swap) await tap((BASKET.x + BASKET.width / 2) / VIEW.width, (BASKET.y + BASKET.height / 2) / VIEW.height);
    await tap(x, y);
    // The page writes numbers in groups of three, with a space of its own.
    await expect(page.locator('.score')).toHaveText(new RegExp(`Score\\s*:\\s*${String(score).replace(/\B(?=(\d{3})+$)/g, '\\s?')}$`));
    if (answer) await expect(status).toHaveText(answer);
    if (next) await expect(status).toHaveText(next);
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
  await expect(page.getByText(message)).toBeVisible();
};

export default play;
