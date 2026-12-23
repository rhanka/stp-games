import { test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Seconds of play, in milliseconds: one lap at the highest speed lasts about 65 s with these gestures, with the count before it and the podium after it. */
const ROUND = 100_000;
/** Between two gestures. */
const EVERY = 900;

/** The short race, that a player can choose too: taps on both sides and on the two buttons, until the podium is over. The fingers race on the beach, the keys in Paris. */
const play: PlayFullRound = async ({ choose, start, tap, swipe, untilEnd, page }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('La plage À découvrir');
  await choose('Un tour');
  await choose('Folle');
  await start();
  const moves = [() => tap(0.62, 0.8), () => swipe('left'), () => tap(0.88, 0.9), () => swipe('right'), () => tap(0.3, 0.7)];
  // For a trial only: the beach all along its lap, tall, then wide.
  const shot = async (turn: number) => {
    if (turn === 34) await page.setViewportSize({ width: 1180, height: 740 });
    if (turn % 3 === 2) await page.screenshot({ path: `e2e-output/screenshots/beach-${String(turn).padStart(2, '0')}.png` });
  };
  await untilEnd(async (turn) => { await shot(turn); await moves[turn % moves.length](); }, { timeout: ROUND, interval: EVERY });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('Un tour');
  await choose('Folle');
  await start();
  await untilEnd((turn) => page.keyboard.press(['ArrowLeft', 'Space', 'ArrowRight', 'KeyX'][turn % 4], { delay: 60 }), { timeout: ROUND, interval: EVERY });
};

export default play;
