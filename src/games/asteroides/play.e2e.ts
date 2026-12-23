import { expect, type Page, test } from '@playwright/test';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { followDrift, keyboardPlanOf, LAST_LIMIT, LONGEST_FRAME, planOf, type PlannedRound } from './fullRound';

/** Milliseconds for one answer of the page, even drawn in software by a busy runner. */
const ANSWER = 60_000;

/** Seed of the next round. e2e/fixtures.ts gives the seeds one after the other, so the one drawn here comes just before it. */
const nextSeed = async (page: Page) => ((await page.evaluate(() => crypto.getRandomValues(new Uint32Array(1))[0])) + 1) >>> 0;

/** Adds up the time of the frames as the loop of the shell does. */
const countFrames = (page: Page) => page.evaluateHandle((longest) => {
  const count = { seconds: 0 };
  let last = performance.now();
  requestAnimationFrame(function tick(now) {
    count.seconds += Math.min(Math.max(0, now - last) / 1000, longest);
    last = now;
    requestAnimationFrame(tick);
  });
  return count;
}, LONGEST_FRAME);

/** One launch, then the whole drift: the round must end where the rules say, with as many crystals. */
async function drift({ page, status, choose, start }: FullRound, plan: PlannedRound, launch: () => Promise<void>) {
  // Slowness alone never makes this script fail: see followDrift.
  test.setTimeout(LAST_LIMIT + 2 * ANSWER);
  for (const label of plan.choices) await choose(label);
  await start();
  await expect(status).toHaveText(plan.ready, { timeout: ANSWER });
  await launch();
  const frames = await countFrames(page);
  await expect(status).not.toHaveText(plan.ready, { timeout: ANSWER });
  await followDrift({
    played: () => frames.evaluate(({ seconds }) => seconds),
    ended: () => page.locator('.end').isVisible(),
    wait: (milliseconds) => page.waitForTimeout(milliseconds),
    now: Date.now,
  }, plan.seconds);
  await expect(page.getByRole('heading', { name: 'Perdu', exact: true })).toBeVisible({ timeout: ANSWER });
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
