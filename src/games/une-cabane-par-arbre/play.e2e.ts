import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { cellRect, VIEW } from '../../grids/layout';
import { createSolidView } from '../../grids/solid';
import { PATH } from './levels';
import { read } from './rules';
import { boardFor } from './view';
import { solid } from './view3d';

const play: PlayFullRound = async ({ page, start, tap }) => {
  await start();
  await page.waitForTimeout(1100);
  const perspective = (await page.locator('.stage-controls button[aria-pressed="true"]').count()) > 0;
  const p = read(PATH.facile[0]);
  const board = boardFor(p);
  const view = createSolidView(solid, board);
  view.camera.update(0, true);
  for (const [i, hut] of p.solution.entries()) {
    if (!hut) continue;
    const cell = cellRect(board, i);
    const { x, y, width, height } = perspective ? view.seenRect(cell) : cell;
    await tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
export default play;
