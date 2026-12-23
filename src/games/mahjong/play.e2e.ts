import { expect, test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { CHOICES, OUTCOME, planOf } from './fullRound';

/** Empties the smallest board in 3D, two taps for each pair. Every tap must give the answer of the rules before the next one. */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  // Written by e2e/fixtures.ts, which gives this seed to the first round.
  const seed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!seed) throw new Error('The seed of the round is not known');
  for (const label of CHOICES) await choose(label);
  await start();
  for (const { x, y, status: answer } of planOf(Number(seed))) {
    await tap(x, y);
    await expect(status).toHaveText(answer);
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
  await expect(page.getByText(OUTCOME)).toBeVisible();
};

export default play;
