import { expect, test } from '@playwright/test';
import { gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { unlessEnded } from '../../../e2e/touch';

/**
 * Level 1 is a 6 x 7 rectangle with three kinds of fruit and a small harvest
 * to gather, so sweeping neighbouring pairs finds its swaps on any seed.
 * Geometry mirrors layout.ts for that board: cell 54, origin (18, 83), view 360 x 540.
 */
const COLS = 6;
const ROWS = 7;
const CELL = 54;
const ORIGIN_X = 18;
const ORIGIN_Y = 83;
const VIEW_W = 360;
const VIEW_H = 540;

const centre = (col: number, row: number): [number, number] => [
  (ORIGIN_X + (col + 0.5) * CELL) / VIEW_W,
  (ORIGIN_Y + (row + 0.5) * CELL) / VIEW_H,
];

const PAIRS: [number, number, number, number][] = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS - 1; c++) PAIRS.push([c, r, c + 1, r]);
  for (let c = 0; c < COLS; c++) PAIRS.push([c, r, c, Math.min(ROWS - 1, r + 1)]);
}
const uniquePairs = PAIRS.filter((pair, i) => {
  const [a, b, c, d] = pair;
  return !(a === c && b === d) && PAIRS.findIndex((p) => p[0] === a && p[1] === b && p[2] === c && p[3] === d) === i;
});

/** Seconds of play for the whole round: 60 simulated ones took 17 to 64 s with slow touches. */
const LIMIT = 75;

/** Two players' worth of patience: tap each neighbouring pair in turn until the orchard is gathered. */
const play: PlayFullRound = async ({ page, choose, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  const end = page.locator('.end');
  let attempts = 0;
  const look = limitPlay(await gameClock(page), LIMIT, { about: () => ` and ${attempts - 1} pairs` });
  for (let cycle = 0; cycle < 30 && attempts < 260; cycle++) {
    const offset = (cycle * 17) % uniquePairs.length;
    const ordered = [...uniquePairs.slice(offset), ...uniquePairs.slice(0, offset)];
    for (const [c1, r1, c2, r2] of ordered) {
      if (attempts++ >= 260) break;
      if (await look(() => end.isVisible())) break;
      const [x1, y1] = centre(c1, r1);
      const [x2, y2] = centre(c2, r2);
      // A long fall can end the round after the last look, and before either tap: the result is judged below.
      await unlessEnded(tap(x1, y1));
      await unlessEnded(tap(x2, y2));
      // Let the swap, the gathering and the fall finish before the next pair.
      await page.waitForTimeout(480);
      if (await end.isVisible()) break;
    }
    if (await end.isVisible()) break;
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true }), 'the round was not won').toBeVisible();
};

export default play;
