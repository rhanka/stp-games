import { expect, type Page, test } from '@playwright/test';
import { allowed, ANSWER, follow, gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { keyboardPlanOf, planOf, type PlannedRound } from './fullRound';

/** Seed of the next round. e2e/fixtures.ts gives the seeds one after the other, so the one drawn here comes just before it. */
const nextSeed = async (page: Page) => ((await page.evaluate(() => crypto.getRandomValues(new Uint32Array(1))[0])) + 1) >>> 0;

/** One launch, then the whole drift: the round must end where the rules say, with as many crystals. */
async function drift({ page, status, choose, start }: FullRound, plan: PlannedRound, launch: () => Promise<void>) {
  // Slowness alone never makes this script fail: see limitPlay.
  test.setTimeout(TEST_LIMIT);
  for (const label of plan.choices) await choose(label);
  await start();
  await expect(status).toHaveText(plan.ready, { timeout: ANSWER });
  await launch();
  const look = limitPlay(await gameClock(page), allowed(plan.seconds));
  await expect(status).not.toHaveText(plan.ready, { timeout: ANSWER });
  await follow(look, () => page.locator('.end').isVisible(), (milliseconds) => page.waitForTimeout(milliseconds));
  await expect(page.getByRole('heading', { name: 'Pas cette fois', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.getByText(plan.outcome)).toBeVisible({ timeout: ANSWER });
}

const play: PlayFullRound = async (round) => {
  const plan = planOf(await nextSeed(round.page));
  await drift(round, plan, () => round.tap(plan.x, plan.y));
};

export const byKeyboard: PlayFullRound = async (round) => {
  await drift(round, keyboardPlanOf(await nextSeed(round.page)), () => round.page.keyboard.press('Enter'));
};

export default play;
