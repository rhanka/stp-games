import { test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play. Without a player, three balls last about 40 s at the hard level; at the easy one, five balls last almost three minutes. */
const ROUND = 200_000;
/** Between two touches. */
const EVERY = 350;

/** Both halves in turn, and a launch when a ball waits: the story told or the last ball lost, both are an end. */
const play: PlayFullRound = async ({ choose, start, tap, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('Difficile');
  await start();
  await untilEnd((turn) => tap(turn % 2 ? 0.75 : 0.25, 0.7), { timeout: ROUND, interval: EVERY });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('Difficile');
  await start();
  await untilEnd((turn) => page.keyboard.press(['ArrowLeft', 'Space', 'ArrowRight'][turn % 3], { delay: 40 }), { timeout: ROUND, interval: EVERY });
};

export default play;
