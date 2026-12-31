import { test } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play: at the easy level, the skier goes down the first run by itself in about 80 s; the thumb of this script brakes a little. */
const ROUND = 200_000;

/** The station first, then a tap here and there: a still thumb crouches. In 2D, the rules are the same and a browser without a graphics card keeps the pace. */
const play: PlayFullRound = async (round) => {
  test.setTimeout(TEST_LIMIT);
  const { choose, tap } = round;
  await choose('2D');
  await playByFrames(round, { timeout: ROUND, between: 54 }, async (turn) => {
    if (turn === 0) await tap(0.5, 0.925);
    await tap(0.5, 0.5);
  });
};

export const byKeyboard: PlayFullRound = async (round) => {
  test.setTimeout(TEST_LIMIT);
  const { choose, page } = round;
  await choose('2D');
  await playByFrames(round, { timeout: ROUND, between: 30 }, async (turn, advance) => {
    if (turn === 0) await page.keyboard.press('Space');
    await page.keyboard.down('ArrowUp');
    try {
      await advance(24);
    } finally {
      await page.keyboard.up('ArrowUp');
    }
  });
};

export default play;
