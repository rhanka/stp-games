import { test } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

const ROUND = 150_000;

export const shortHold = { x: .5, y: .68, before: 0 };

/** One thumb holds the tuck, then lifts for the jumps. The mountain continues downhill through a fall. */
const play: PlayFullRound = async (round) => {
  test.setTimeout(TEST_LIMIT);
  await playByFrames(round, { timeout: ROUND, between: 18 }, async (_, advance) => {
    await round.hold(.5, .68, () => advance(180));
  });
};

export const byKeyboard: PlayFullRound = async (round) => {
  test.setTimeout(TEST_LIMIT);
  await playByFrames(round, { timeout: ROUND, between: 18 }, async (_, advance) => {
    await round.page.keyboard.down('ArrowDown');
    try {
      await advance(180);
    } finally {
      await round.page.keyboard.up('ArrowDown');
    }
  });
};

export default play;
