import { test } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Seconds of play, in milliseconds: one lap at the highest speed lasts about 65 s with these gestures, with the count before it and the podium after it. */
const ROUND = 100_000;
/** Game updates between two gestures. */
const EVERY = 54;

/** The short race, that a player can choose too: taps on both sides and on the two buttons, until the podium is over. The fingers race on the beach, the keys in Paris. */
const play: PlayFullRound = async (round) => {
  const { choose, tap, swipe } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('La plage À découvrir');
  await choose('Un tour');
  await choose('Folle');
  const moves = [() => tap(0.62, 0.8), () => swipe('left'), () => tap(0.88, 0.9), () => swipe('right'), () => tap(0.3, 0.7)];
  await playByFrames(round, { timeout: ROUND, between: EVERY }, (turn) => moves[turn % moves.length]());
};

export const byKeyboard: PlayFullRound = async (round) => {
  const { choose, page } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('Un tour');
  await choose('Folle');
  await playByFrames(round, { timeout: ROUND, between: EVERY }, async (turn, advance) => {
    const key = ['ArrowLeft', 'Space', 'ArrowRight', 'KeyX'][turn % 4];
    await page.keyboard.down(key);
    try {
      await advance(4);
    } finally {
      await page.keyboard.up(key);
    }
  });
};

export default play;
