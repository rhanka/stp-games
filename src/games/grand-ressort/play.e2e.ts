import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play: a blind hand that always runs needs up to 95 s for the clock, a fall being never far from a lamp. */
const ROUND = 150_000;

/** One level, to the right all the time, with jumps of several lengths. */
const play: PlayFullRound = async ({ start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  // By its value: its name is not the same in every language.
  const level = page.locator('input[name="niveau"][value="horloge"]');
  await settled(page);
  await level.check({ force: true });
  await expect(level).toBeChecked();
  await start();
  await page.keyboard.down('ArrowRight');
  await untilEnd((turn) => page.keyboard.press('Space', { delay: [420, 240, 520, 330, 460][turn % 5] }), { timeout: ROUND, interval: 120 });
  await page.keyboard.up('ArrowRight');
};

export default play;
