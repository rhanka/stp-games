import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { VIEW, centreOf, placeOf } from './scene';

/** Everything is touched, one after the other: the round is won or it rains, and both are an end. */
const playRound: PlayFullRound = async ({ page, status, choose, start, tap, untilEnd }) => {
  await choose('2 enfants');
  await choose('Une averse');
  await choose('2D');
  await start();
  await expect(status).toContainText('Le lapin : choisis une chose à rentrer.');
  const box = (await page.locator('.stage .board').boundingBox())!;
  const wide = box.width > box.height;
  const shape = wide ? { width: (VIEW.height * box.width) / box.height, height: VIEW.height } : VIEW;
  const { layout } = placeOf({ ...shape, wide, over: { left: 0, right: 0 } });
  await untilEnd(async (turn) => {
    const place = turn % 12;
    const { x, y } = centreOf(layout, place % 4, 1 + Math.floor(place / 4));
    await tap(x / shape.width, y / shape.height);
  }, { timeout: 60_000, interval: 700 });
};
export default playRound;
