import type { PlayFullRound } from '../../../e2e/play';
import { keyRect, VIEW } from './view';

/**
 * Taps the on-screen keyboard letters in alphabetical order until the round ends:
 * after at most eight wrong letters a petal falls for the last time (finished round), and a
 * word found before that ends the round won. Either way the end panel appears.
 */
const play: PlayFullRound = async ({ start, tap, untilEnd }) => {
  await start();
  await untilEnd(async (index) => {
    const rect = keyRect(index);
    await tap((rect.x + rect.width / 2) / VIEW.width, (rect.y + rect.height / 2) / VIEW.height);
  }, { timeout: 60_000, interval: 200 });
};

export default play;
