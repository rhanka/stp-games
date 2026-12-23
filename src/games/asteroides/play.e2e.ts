import { expect, type Page } from '@playwright/test';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { keyboardPlanOf, planOf, type PlannedRound } from './fullRound';

/** Milliseconds: a drift lasts 25 s at most, and a slow browser shows it more slowly. */
const DRIFT = 45_000;

/** Seed of the next round. e2e/fixtures.ts gives the seeds one after the other, so the one drawn here comes just before it. */
const nextSeed = async (page: Page) => ((await page.evaluate(() => crypto.getRandomValues(new Uint32Array(1))[0])) + 1) >>> 0;

/** One launch, then the whole drift: the round must end where the rules say, with as many crystals. */
async function drift({ page, status, choose, start }: FullRound, plan: PlannedRound, launch: () => Promise<void>) {
  for (const label of plan.choices) await choose(label);
  await start();
  await expect(status).toHaveText(plan.ready);
  await launch();
  await expect(status).not.toHaveText(plan.ready);
  await expect(page.getByRole('heading', { name: 'Perdu', exact: true })).toBeVisible({ timeout: DRIFT });
  await expect(page.getByText(plan.outcome)).toBeVisible();
}

const play: PlayFullRound = async (round) => {
  const plan = planOf(await nextSeed(round.page));
  await drift(round, plan, () => round.tap(plan.x, plan.y));
};

export const byKeyboard: PlayFullRound = async (round) => {
  await drift(round, keyboardPlanOf(await nextSeed(round.page)), () => round.page.keyboard.press('Enter'));
};

export default play;
