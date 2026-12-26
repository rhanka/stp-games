import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { layoutOf, VIEW } from './layout';

const layout = layoutOf(VIEW, 1);
const squarePoint = (sq: number) => ({
  x: (layout.squares[sq].x + layout.squares[sq].width / 2) / VIEW.width,
  y: (layout.squares[sq].y + layout.squares[sq].height / 2) / VIEW.height,
});

/** Plays a full Easy round by tapping each of the 25 squares of the 5 x 5 grid. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let sq = 0;
  await round.untilEnd(async () => {
    if (sq < 25) {
      const pt = squarePoint(sq++);
      await round.tap(pt.x, pt.y);
    }
  }, { timeout: 90_000, interval: 180 });
  await expect(round.page.locator('.end')).toBeVisible();
}

/** Plays a full Easy round using arrow keys and Enter. */
export async function byKeyboard(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let row = 0;
  let col = 0;
  let step = 0;
  await round.untilEnd(async () => {
    if (step >= 25) return;
    const wantRow = Math.floor(step / 5);
    const wantCol = step % 5;
    while (col < wantCol) {
      await round.page.keyboard.press('ArrowRight');
      col++;
    }
    while (col > wantCol) {
      await round.page.keyboard.press('ArrowLeft');
      col--;
    }
    while (row < wantRow) {
      await round.page.keyboard.press('ArrowDown');
      row++;
    }
    await round.page.keyboard.press('Enter');
    step++;
  }, { timeout: 90_000, interval: 160 });
  await expect(round.page.locator('.end')).toBeVisible();
}
