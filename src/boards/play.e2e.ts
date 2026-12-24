/** Plays a whole round of a game of the family by touch, for two, in 2D: every move is known, so the end is too. */
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../e2e/play';
import type { BoardSize } from '../gl3d/board/board';
import { VIEW, WIDE_HEIGHT, centreOf, placeOf } from './view';

/** `moves`: the cells of each move joined by '-', the moves apart by spaces, as in `replay`. `ending`: what the end panel says. `names`: of the two sides. */
export const roundOfTwo = (size: BoardSize, moves: string, ending: string, names: readonly [string, string] = ['Noirs', 'Blancs']): PlayFullRound => async ({ page, status, choose, start, tap }) => {
  await choose('À deux sur cet appareil');
  await choose('2D');
  await start();
  await expect(status).toContainText(`${names[0]} :`);
  const box = (await page.locator('.stage .board').boundingBox())!;
  const wide = box.width > box.height;
  const shape = wide ? { width: (WIDE_HEIGHT * box.width) / box.height, height: WIDE_HEIGHT } : VIEW;
  const { layout } = placeOf(size, { ...shape, wide, over: { left: 0, right: 0 } });
  for (const [turn, move] of moves.split(' ').entries()) {
    await expect(status).toContainText(`${names[turn % 2]} :`);
    for (const cell of move.split('-')) {
      const { x, y } = centreOf(size, layout, Number(cell));
      await tap(x / shape.width, y / shape.height);
    }
  }
  await expect(page.getByText(ending).first()).toBeVisible();
};
