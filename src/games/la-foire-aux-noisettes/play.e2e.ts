import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { layoutOf, VIEW } from './layout';
import { HAND_SIZE } from './rules';

const layout = layoutOf(VIEW, 1);
const cardPoint = (index: number) => ({
  x: (layout.handCards[index].x + layout.handCards[index].width / 2) / VIEW.width,
  y: (layout.handCards[index].y + layout.handCards[index].height / 2) / VIEW.height,
});

/** Plays a full 12-turn Easy round by tapping each unspent card twice (select, then play). */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let turn = 0;
  await round.untilEnd(async () => {
    if (turn < HAND_SIZE) {
      const pt = cardPoint(turn++);
      await round.tap(pt.x, pt.y);
      await round.tap(pt.x, pt.y);
    }
  }, { timeout: 60_000, interval: 1500 });
  await expect(round.page.locator('.end')).toBeVisible();
}
