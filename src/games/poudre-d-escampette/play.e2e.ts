import { test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play: at the easy level, the skier goes down the first run by itself in about 80 s; the thumb of this script brakes a little. */
const ROUND = 200_000;

/** The station first, then a tap here and there: a still thumb crouches. In 2D, the rules are the same and a browser without a graphics card keeps the pace. */
const play: PlayFullRound = async ({ choose, start, tap, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  await tap(0.5, 0.925);
  await untilEnd(() => tap(0.5, 0.5), { timeout: ROUND, interval: 900 });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  await page.keyboard.press('Space');
  await untilEnd(() => page.keyboard.press('ArrowUp', { delay: 400 }), { timeout: ROUND, interval: 500 });
};

export default play;
