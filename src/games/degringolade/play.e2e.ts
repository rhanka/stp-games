import { test } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { FullRound, PlayFullRound } from '../../../e2e/play';

/** Seconds of play, in milliseconds: one lap at the highest speed lasts about 65 s with these gestures, with the count before it and the podium after it. */
const ROUND = 100_000;
/** Game updates between two gestures. */
const EVERY = 54;

function fromCarousel(round: FullRound, beach = false): FullRound {
  const { page } = round;
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  return { ...round, async start() {
    await button('Jouer').click();
    await button('Choisir').click();
    await page.locator('[data-step="driver"]').waitFor();
    await button('Choisir').click();
    await page.locator('[data-step="race"]').waitFor();
    if (beach) {
      await button('Suivant').click();
      await page.locator('.kart-selection-info h2').getByText('La plage', { exact: true }).waitFor();
    }
    await button('C’est parti').click();
    await page.locator('main.play .stage canvas').waitFor();
  } };
}

/** The short race, that a player can choose too: taps on both sides and on the two buttons, until the podium is over. The fingers race on the beach, the keys in Paris. */
const play: PlayFullRound = async (round) => {
  const { choose, tap, swipe } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('Un tour');
  await choose('Folle');
  const moves = [() => tap(0.62, 0.8), () => swipe('left'), () => tap(0.88, 0.9), () => swipe('right'), () => tap(0.3, 0.7)];
  await playByFrames(fromCarousel(round, true), { timeout: ROUND, between: EVERY }, (turn) => moves[turn % moves.length]());
};

export const byKeyboard: PlayFullRound = async (round) => {
  const { choose, page } = round;
  test.setTimeout(TEST_LIMIT);
  await choose('Un tour');
  await choose('Folle');
  await playByFrames(fromCarousel(round), { timeout: ROUND, between: EVERY }, async (turn, advance) => {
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
