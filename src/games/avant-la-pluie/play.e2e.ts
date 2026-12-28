import { expect } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import type { PlayFullRound } from '../../../e2e/play';
import { VIEW, centreOf, placeOf } from './scene';

/** Everything is touched, one after the other: the round is won or it rains, and both are an end. */
const playRound: PlayFullRound = async (round) => {
  const { page, status, choose, tap } = round;
  await choose('2 enfants');
  await choose('Une averse');
  await choose('2D');
  let touch: (place: number) => Promise<void>;
  const start = async () => {
    await round.start();
    await expect(status).toContainText('Le lapin : choisis une chose à rentrer.');
    const box = (await page.locator('.stage .board').boundingBox())!;
    const wide = box.width > box.height;
    const shape = wide ? { width: (VIEW.height * box.width) / box.height, height: VIEW.height } : VIEW;
    const { layout } = placeOf({ ...shape, wide, over: { left: 0, right: 0 } });
    touch = (place) => {
      const { x, y } = centreOf(layout, place % 4, 1 + Math.floor(place / 4));
      return tap(x / shape.width, y / shape.height);
    };
  };
  await playByFrames({ page, start }, { timeout: 60_000, between: 42 }, (turn) => touch(turn % 12));
};
export default playRound;
