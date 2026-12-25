import type { Page } from '@playwright/test';
import { test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Milliseconds of play. The way to the flame takes about 8 s, and three falls into the sea end the round; a hand that misses begins again. */
const ROUND = 150_000;
/** Over the gap by a jump, to the ladder, up, back to the flame on the left; then to the right for good, off the ledge and into the sea. */
const WAY: readonly (readonly [x: number, y: number, time: number])[] = [[1, 0, 800], [1, -1, 1700], [0, -1, 2600], [-1, 0, 1300], [1, 0, 9000]];

/** One thumb that stays down on the pad born under it. */
async function thumb(page: Page) {
  const box = (await page.locator('.stage canvas').boundingBox())!;
  const devtools = await page.context().newCDPSession(page);
  const [x, y] = [box.x + box.width * 0.25, box.y + box.height * 0.82];
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', dx = 0, dy = 0) =>
    devtools.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * 36, y: y + dy * 36 }] });
  return { down: () => send('touchStart'), to: (dx: number, dy: number) => send('touchMove', dx, dy), up: () => send('touchEnd') };
}

const play: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  const { down, to, up } = await thumb(page);
  await untilEnd(async () => {
    await down();
    for (const [dx, dy, time] of WAY) {
      await to(dx, dy);
      await page.waitForTimeout(time);
    }
    await up();
  }, { timeout: ROUND, interval: 200 });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  await untilEnd(async () => {
    for (const [dx, dy, time] of WAY) {
      const keys = [...(dx ? [dx > 0 ? 'ArrowRight' : 'ArrowLeft'] : []), ...(dy ? ['ArrowUp'] : [])];
      for (const key of keys) await page.keyboard.down(key);
      await page.waitForTimeout(time);
      for (const key of keys) await page.keyboard.up(key);
    }
  }, { timeout: ROUND, interval: 200 });
};

export default play;
