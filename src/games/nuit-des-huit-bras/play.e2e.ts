import type { Page } from '@playwright/test';
import { test } from '@playwright/test';
import { gameClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play. The way to the flame takes about 8 s, and three falls into the sea end the round; a hand that misses begins again. */
const ROUND = 150_000;
/**
 * To the wall on the left, where every try begins the same; over the gap by a jump, to the ladder, up, back to the flame on the left; then to the right, off the ledge and into the sea, three times. In seconds of
 * the game, not of the clock: on a slow runner the game goes slower.
 */
const WAY: readonly (readonly [x: number, y: number, seconds: number])[] = [[-1, 0, 1.4], [1, 0, 1.05], [1, -1, 1.7], [0, -1, 2.4], [-1, 0, 1.3], [1, 0, 6], [-1, 0, 1.2], [1, 0, 4]];

/** Gives each part of the way for its time. */
async function follow(page: Page, turnTo: (x: number, y: number) => Promise<void>) {
  const { played } = await gameClock(page);
  let end = 0;
  for (const [x, y, seconds] of WAY) {
    await turnTo(x, y);
    end += seconds;
    while (await played() < end && !(await page.locator('.end').count())) await page.waitForTimeout(30);
  }
}

const play: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  const devtools = await page.context().newCDPSession(page);
  await untilEnd(async () => {
    const box = await page.locator('.stage canvas').boundingBox();
    if (!box) return;
    // One thumb that stays down on the pad born under it.
    const [left, top] = [box.x + box.width * 0.25, box.y + box.height * 0.82];
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
      await devtools.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: left + x * 36, y: top + y * 36 }] });
    };
    await touch('touchStart');
    await follow(page, (x, y) => touch('touchMove', x, y));
    await touch('touchEnd');
  }, { timeout: ROUND, interval: 200 });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  await untilEnd(async () => {
    let held: string[] = [];
    const press = async (keys: string[]) => {
      for (const key of held.filter((one) => !keys.includes(one))) await page.keyboard.up(key);
      for (const key of keys.filter((one) => !held.includes(one))) await page.keyboard.down(key);
      held = keys;
    };
    await follow(page, (x, y) => press([...(x ? [x > 0 ? 'ArrowRight' : 'ArrowLeft'] : []), ...(y ? ['ArrowUp'] : [])]));
    await press([]);
  }, { timeout: ROUND, interval: 200 });
};

export default play;
