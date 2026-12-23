import { test } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';

/** Three laps last about 80 s, then the podium: more than the time limit of the configuration. */
const ROUND = 200_000;

/** In 3D at the easy level: taps on both sides and on the bonus button until the podium. The kart follows the road. */
const play: PlayFullRound = async ({ choose, start, tap, swipe, untilEnd }) => {
  test.setTimeout(ROUND + 60_000);
  await choose('3D');
  await start();
  const moves = [() => tap(0.62, 0.92), () => tap(0.12, 0.92), () => tap(0.88, 0.6), () => swipe('right'), () => swipe('left')];
  await untilEnd((turn) => moves[turn % moves.length](), { timeout: ROUND, interval: 900 });
};

export default play;
