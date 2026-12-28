import type { Page } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import type { PlayFullRound } from '../../../e2e/play';
import { STEP } from '../../core/loop';
import { roundByHand } from './robot';
import { fr } from './texts';

/** Milliseconds of play. The way to the flame takes about 8 s, and three falls into the sea end the round; a hand that misses begins again. */
const ROUND = 60_000;

/** Hold each direction for its intended game updates, including the approach to the jump. */
async function follow(page: Page, turnTo: (x: number, y: number) => Promise<void>, advance: (frames: number) => Promise<void>) {
  const flame = await page.evaluate((text) => (document.body.textContent ?? '').includes(text), fr.teach.light);
  for (const [x, y, seconds] of roundByHand(flame)) {
    await turnTo(x, y);
    await advance(Math.round(seconds / STEP));
  }
}

const play: PlayFullRound = async (round) => {
  const { choose, page } = round;
  await choose('2D');
  const devtools = await page.context().newCDPSession(page);
  try {
    await playByFrames(round, { timeout: ROUND, between: 12 }, async (_turn, advance) => {
      const box = await page.locator('.stage canvas').boundingBox();
      if (!box) throw new Error('The game canvas is missing');
      // One thumb that stays down on the pad born under it.
      const [left, top] = [box.x + box.width * 0.25, box.y + box.height * 0.82];
      const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
        await devtools.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: left + x * 36, y: top + y * 36 }] });
      };
      await touch('touchStart');
      try {
        await follow(page, (x, y) => touch('touchMove', x, y), advance);
      } finally {
        await touch('touchEnd');
      }
    });
  } finally {
    await devtools.detach();
  }
};

export const byKeyboard: PlayFullRound = async (round) => {
  const { choose, page } = round;
  await choose('2D');
  await playByFrames(round, { timeout: ROUND, between: 12 }, async (_turn, advance) => {
    let held: string[] = [];
    const press = async (keys: string[]) => {
      for (const key of held.filter((one) => !keys.includes(one))) await page.keyboard.up(key);
      for (const key of keys.filter((one) => !held.includes(one))) await page.keyboard.down(key);
      held = keys;
    };
    try {
      await follow(page, (x, y) => press([...(x ? [x > 0 ? 'ArrowRight' : 'ArrowLeft'] : []), ...(y ? ['ArrowUp'] : [])]), advance);
    } finally {
      await press([]);
    }
  });
};

export default play;
