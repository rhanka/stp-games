import type { Page } from '@playwright/test';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { frameOf, VIEW } from './frame';
import { roundByHand } from './robot';
import { STORM } from './storm';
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

/** What the hand has seen and asked: read only when a round has not ended. */
interface Told { flame: number; /** For each way begun: its second on the clock, "f" with the flame, or "-". */ readonly ways: string[]; readonly from: number }
const told = (): Told => ({ flame: 0, ways: [], from: Date.now() });

/** Where the keeper is, in columns and rows of the screen, by the yellow of his coat on a picture of the 2D view: nothing in the page says it. */
async function placeOf(page: Page): Promise<string> {
  const picture = (await page.locator('.stage .board').screenshot({ timeout: 4000 })).toString('base64');
  const [x, y, width, points] = await page.evaluate(async ([data, coat]) => {
    const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (one) => one.charCodeAt(0))]));
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, image.width, image.height).data;
    const wanted = [1, 3, 5].map((at) => parseInt(coat.slice(at, at + 2), 16));
    let [sumX, sumY, count] = [0, 0, 0];
    // Bright, or half bright while he blinks.
    for (let i = 0; i < pixels.length; i += 4) if ([1, 0.55].some((light) => wanted.every((one, k) => Math.abs(pixels[i + k] - one * light) < 7))) {
      sumX += (i / 4) % image.width;
      sumY += Math.floor(i / 4 / image.width);
      count++;
    }
    return [sumX / count, sumY / count, image.width, count];
  }, [picture, STORM.oilskin] as const);
  if (!points) return 'the keeper is not on the picture';
  const { unit, left, from } = frameOf({ ...VIEW, wide: false });
  const scale = VIEW.width / width;
  return `the keeper about column ${((x * scale - left) / unit).toFixed(1)}, row ${((y * scale) / unit + from).toFixed(1)} (${points} points of his coat)`;
}

/** Adds to the error of a round that has not ended where the keeper is and what the hand did: without them, a round that turns in circles is not explained. */
async function explained(page: Page, { flame, ways }: Told, round: Promise<void>): Promise<void> {
  try {
    await round;
  } catch (error) {
    const late = new Promise<string>((done) => setTimeout(done, 6000, 'the page does not answer'));
    const place = await Promise.race([placeOf(page).catch((why: unknown) => `no picture: ${String(why).slice(0, 120)}`), late]);
    const said = await Promise.race([page.locator('main').innerText({ timeout: 2000 }).catch(() => 'no text'), late]);
    if (!(error instanceof Error)) throw error;
    const { message, stack = message } = error;
    error.message += `\nHand: ${place}; ${flame} ways with the flame; ways, by second: ${ways.join(' ')}; the page says: ${said.replace(/\s+/g, ' ').slice(0, 300)}`;
    error.stack = stack.replace(message, () => error.message);
    throw error;
  }
}

/** Gives each part of the way for its time, in seconds of the game, not of the clock: on a slow runner the game goes slower. Returns that time, in milliseconds. */
async function follow(page: Page, tries: Told, turnTo: (x: number, y: number) => Promise<void>) {
  const flame = await page.evaluate((text) => (document.body.textContent ?? '').includes(text), fr.teach.light);
  tries.ways.push(`${Math.round((Date.now() - tries.from) / 1000)}${flame ? 'f' : '-'}`);
  if (flame) tries.flame++;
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
  const tries = told();
  await explained(page, tries, untilEnd(async () => {
    const box = await page.locator('.stage canvas').boundingBox();
    if (!box) return 0;
    // One thumb that stays down on the pad born under it.
    const [left, top] = [box.x + box.width * 0.25, box.y + box.height * 0.82];
    const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => {
      await devtools.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: left + x * 36, y: top + y * 36 }] });
    };
    await touch('touchStart');
    const asked = await follow(page, tries, (x, y) => touch('touchMove', x, y));
    await touch('touchEnd');
    return asked;
  }, { timeout: ROUND, interval: 200 }));
};

export const byKeyboard: PlayFullRound = async ({ choose, start, page, untilEnd }) => {
  await choose('2D');
  await start();
  const tries = told();
  await explained(page, tries, untilEnd(async () => {
    let held: string[] = [];
    const press = async (keys: string[]) => {
      for (const key of held.filter((one) => !keys.includes(one))) await page.keyboard.up(key);
      for (const key of keys.filter((one) => !held.includes(one))) await page.keyboard.down(key);
      held = keys;
    };
    const asked = await follow(page, tries, (x, y) => press([...(x ? [x > 0 ? 'ArrowRight' : 'ArrowLeft'] : []), ...(y ? [y > 0 ? 'ArrowDown' : 'ArrowUp'] : [])]));
    await press([]);
    return asked;
  }, { timeout: ROUND, interval: 200 }));
};

export default play;
