import type { PlayFullRound } from '../../../e2e/play';

/** One race is 56 to 90 s of play, the board at the finish included. */
const ROUND = 200_000;

/** The thumb comes and goes near the middle: each tap is a push, and the slope does the rest. */
const play: PlayFullRound = async ({ start, tap, untilEnd }) => {
  await start();
  await untilEnd((turn) => tap(turn % 2 ? 0.42 : 0.58, 0.75), { timeout: ROUND, interval: 700 });
};

export const byKeyboard: PlayFullRound = async ({ page, start, untilEnd }) => {
  await start();
  await untilEnd((turn) => page.keyboard.press(['Space', 'ArrowLeft', 'Space', 'ArrowRight', 'ArrowUp'][turn % 5], { delay: 240 }), { timeout: ROUND, interval: 500 });
};

export default play;
