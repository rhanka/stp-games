import type { Page } from '@playwright/test';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { roundByHand } from './robot';
import { fr } from './texts';

/** Milliseconds of play. The way to the flame takes about 8 s, and three falls into the sea end the round; a hand that misses begins again. The longest of 1,600 simulated rounds took 35 s. */
const ROUND = 60_000;

/**
 * Waits for so many seconds of the game, or its end, inside the page: a look from outside takes a quarter of a second on a slow runner, and the jump
 * over the gap then always comes too late.
 */
const wait = (page: Page, seconds: number) => page.evaluate(([most, longest]) => new Promise<void>((done) => {
  let [played, last] = [0, performance.now()];
  requestAnimationFrame(function tick(now) {
    played += Math.min(Math.max(0, now - last) / 1000, longest);
    last = now;
    if (played >= most || document.querySelector('.end')) done();
    else requestAnimationFrame(tick);
  });
}), [seconds, LONGEST_FRAME]);

/** Gives each part of the way for its time, in seconds of the game, not of the clock: on a slow runner the game goes slower. Returns that time, in milliseconds. */
async function follow(page: Page, turnTo: (x: number, y: number) => Promise<void>) {
  const flame = await page.evaluate((text) => (document.body.textContent ?? '').includes(text), fr.teach.light);
  let asked = 0;
  for (const [x, y, seconds] of roundByHand(flame)) {
    await turnTo(x, y);
    await wait(page, seconds);
    asked += seconds * 1000;
  }
  return asked;
}

const play: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  await choose('2D');
  await start();
  const devtools = await page.context().newCDPSession(page);
  await untilEnd(async () => {
    const box = await page.locator('.stage canvas').boundingBox();
    if (!box) return 0;
    // One thumb that stays down on the pad born under it.
    const [left, top] = [box.x + box.width * 0.25, box.y + box.height * 0.82];
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
      await devtools.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: left + x * 36, y: top + y * 36 }] });
    };
    await touch('touchStart');
    const asked = await follow(page, (x, y) => touch('touchMove', x, y));
    await touch('touchEnd');
    return asked;
  }, { timeout: ROUND, interval: 200 });
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  await choose('2D');
  await start();
  await untilEnd(async () => {
    let held: string[] = [];
    const press = async (keys: string[]) => {
      for (const key of held.filter((one) => !keys.includes(one))) await page.keyboard.up(key);
      for (const key of keys.filter((one) => !held.includes(one))) await page.keyboard.down(key);
      held = keys;
    };
    const asked = await follow(page, (x, y) => press([...(x ? [x > 0 ? 'ArrowRight' : 'ArrowLeft'] : []), ...(y ? [y > 0 ? 'ArrowDown' : 'ArrowUp'] : [])]));
    await press([]);
    return asked;
  }, { timeout: ROUND, interval: 200 });
};

export default play;
