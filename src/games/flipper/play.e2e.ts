import { test } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play. The round ends when the last ball drains. */
const ROUND = 230_000;
/** Game updates between two touches. */
const EVERY = 21;

/**
 * Both halves in turn, and a launch when a ball waits: play continues until the last ball drains. In 2D: the rules are the same,
 * and a browser that draws in software shows two or three frames a second of the table in 3D.
 */
const play: PlayFullRound = async (round) => {
  const { choose, tap, status } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await playByFrames(round, { timeout: ROUND, between: EVERY }, async (turn) => {
    if (turn < 120) await tap(turn % 2 ? 0.75 : 0.25, 0.7);
    else if ((await status.textContent())?.startsWith('Balle ')) await tap(0.88, 0.88);
  });
};

export const byKeyboard: PlayFullRound = async (round) => {
  const { choose, page } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await playByFrames(round, { timeout: ROUND, between: EVERY }, async (turn, advance) => {
    const key = turn < 120 ? ['ArrowLeft', 'Space', 'ArrowRight'][turn % 3] : 'ArrowDown';
    await page.keyboard.down(key);
    try {
      await advance(3);
    } finally {
      await page.keyboard.up(key);
    }
  });
};

export default play;
