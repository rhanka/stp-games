import { expect } from '@playwright/test';
import type { Direction, PlayFullRound } from '../../../e2e/play';

/** Pad zones across the bottom of the canvas, left to right. */
const PAD_X: Record<Direction, number> = { left: 0.125, down: 0.375, up: 0.625, right: 0.875 };
const TURNS: readonly Direction[] = ['right', 'up', 'left', 'down', 'right', 'down', 'left', 'up'];

/**
 * Runs the firefly round and round the maze on the easiest level:
 * the moths always find it in the end, through three tries.
 */
const play: PlayFullRound = async ({ page, choose, start, tap, swipe }) => {
  await choose('Facile');
  await start();
  const won = page.getByRole('heading', { name: 'Gagné', exact: true });
  const lost = page.getByRole('heading', { name: 'Perdu', exact: true });
  let turn = 0;
  await expect(async () => {
    if ((await won.isVisible()) || (await lost.isVisible())) return;
    const direction = TURNS[turn++ % TURNS.length];
    if (turn % 2 === 0) await swipe(direction);
    else await tap(PAD_X[direction], 0.93);
    await page.waitForTimeout(220);
    expect((await won.isVisible()) || (await lost.isVisible())).toBe(true);
  }).toPass({ timeout: 75_000, intervals: [300] });
};

export default play;
