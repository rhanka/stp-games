// The driver looks at a page of a real browser. Here a small stand-in gives the pictures, each after the time that a test chooses.
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DRAWN_LIMIT, Driver, endLeft, LAST_CALL, within } from './driver';

/** A picture of 40 x 40 pixels, of one colour or with a square in it, as Chromium writes them. */
function png(drawn: boolean): Buffer {
  const size = 40;
  const chunk = (type: string, body: Buffer) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(body.length);
    return Buffer.concat([length, Buffer.from(type, 'latin1'), body, Buffer.alloc(4)]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2], 8);
  const raw = Buffer.alloc((size * 3 + 1) * size);
  if (drawn) for (let y = 15; y < 25; y++) raw.fill(200, y * (size * 3 + 1) + 1 + 45, y * (size * 3 + 1) + 1 + 75);
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const after = <T>(milliseconds: number, value: T) => new Promise<T>((resolve) => { setTimeout(() => resolve(value), milliseconds); });

/** What expectDrawn says, or 'drawn', and when: the look number `n` takes `picture(n)[0]` milliseconds. */
async function check(picture: (n: number) => readonly [milliseconds: number, drawn: boolean]) {
  let looks = 0;
  const locator = {
    evaluate: async () => '',
    screenshot: ({ timeout }: { timeout?: number } = {}) => {
      const [milliseconds, drawn] = picture(looks++);
      // What the configuration of Playwright does to a slow action, unless it is told otherwise.
      const limit = timeout ?? 10_000;
      if (limit > 0 && milliseconds > limit) return after(limit, null).then(() => { throw new Error('locator.screenshot: Timeout'); });
      return after(milliseconds, png(drawn));
    },
  };
  const page = { locator: () => locator, getByRole: () => locator, waitForTimeout: (milliseconds: number) => after(milliseconds, undefined) };
  const driver = new Driver(page as unknown as Page, 'phone', 'any');
  const said = driver.expectDrawn().then(() => 'drawn', (error: Error) => error.message);
  await vi.runAllTimersAsync();
  return { said: await said, looks };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test('a canvas that is drawn passes, even when its first look is slow and comes too early', async () => {
  expect((await check(() => [200, true])).said).toBe('drawn');
  // The release of 0.8.0: 6.2 s for the first look, and no time for a second one within 10 s.
  expect(await check((n) => [6200, n > 0])).toMatchObject({ said: 'drawn', looks: 2 });
  expect((await check(() => [20_000, true])).said).toBe('drawn');
});

test('a look that is too slow is told as such, with its time, not as a blank canvas', async () => {
  expect(DRAWN_LIMIT).toBeGreaterThan(3 * 6200 + 2 * 250);
  expect((await check(() => [600_000, true])).said).toBe('the look at the canvas is too slow: not done after 24.0 s, with 0 done before it');
  expect((await check((n) => [n === 0 ? 200 : 60_000, n > 0])).said).toBe('the look at the canvas is too slow: not done after 23.6 s, with 1 done before it');
  // Stuck in the second half of the time, after looks that were quicker.
  expect((await check((n) => [n < 6 ? 2000 : 60_000, false])).said).toBe('the look at the canvas is too slow: not done after 10.5 s, with 6 done before it');
});

test('a slow look at a canvas that passes is written in the log, once, with its time', async () => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  await check((n) => [6200, n > 0]);
  expect(log.mock.calls).toEqual([]);
  await check(() => [12_300, true]);
  await check((n) => [n === 0 ? 11_000 : 200, n > 0]); // the slow look is not the one that passes
  expect(log.mock.calls).toEqual([['phone › any: slow look at the canvas 12.3 s'], ['phone › any: slow look at the canvas 11.0 s']]);
  log.mockRestore();
});

test('a canvas that stays blank fails, and is told as blank, on a slow runner too', async () => {
  for (const milliseconds of [200, 3000, 6200, 14_000]) expect((await check(() => [milliseconds, false])).said, `${milliseconds} ms a look`).toMatch(/^the canvas is blank: seen \d+ times in \d+\.\d s$/);
});

/** A page whose pictures take 500 ms, and a script that takes them again and again, as the one of labyrinthe. */
function endless(rest: (page: ReturnType<typeof standIn>) => Promise<unknown>) {
  const page = standIn();
  const seen = { asked: 0, answered: 0 };
  const script = async () => {
    for (;;) {
      seen.asked++;
      await after(500, null);
      seen.answered++;
      await rest(page);
    }
  };
  return { page, seen, script };
}

const standIn = () => ({
  evaluate: vi.fn(async () => 'answer'),
  waitForTimeout: (milliseconds: number) => after(milliseconds, undefined),
  touchscreen: { tap: async () => {} },
  keyboard: { press: async () => {} },
});
const ending = (page: ReturnType<typeof standIn>) => endLeft(page as unknown as Page);

test('what a time limit has cut ends before the page closes: its picture is waited for, and it asks nothing more', async () => {
  for (const rest of [
    (page: ReturnType<typeof standIn>) => page.waitForTimeout(100),
    (page: ReturnType<typeof standIn>) => page.evaluate(),
    (page: ReturnType<typeof standIn>) => page.touchscreen.tap(),
    (page: ReturnType<typeof standIn>) => page.keyboard.press(),
  ]) {
    const { page, seen, script } = endless(rest);
    const cut = within(1300, script(), () => 'cut').catch((error: Error) => error.message);
    await vi.advanceTimersByTimeAsync(1300);
    expect(await cut).toBe('cut');
    expect(seen.asked, 'a picture is being taken').toBe(seen.answered + 1);

    const closed = ending(page).then(() => ({ ...seen }));
    await vi.advanceTimersByTimeAsync(500);
    const { asked, answered } = await closed;
    expect(answered).toBe(asked);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(seen).toEqual({ asked, answered });
    // The last measures of the test come after.
    page.evaluate.mockClear();
    expect(await page.evaluate()).toBe('answer');
  }
});

test('a test that left nothing does not wait, and a page that is frozen holds its end for LAST_CALL only', async () => {
  const page = standIn();
  const { evaluate } = page;
  expect(await Promise.race([ending(page).then(() => 'at once'), after(1, 'late')])).toBe('at once');

  let thaw = () => {};
  const frozen = new Promise<void>((resolve) => { thaw = resolve; });
  const cut = within(1000, frozen, () => 'cut').catch((error: Error) => error.message);
  await vi.advanceTimersByTimeAsync(1000);
  expect(await cut).toBe('cut');
  let closed = false;
  void ending(page).then(() => { closed = true; });
  await vi.advanceTimersByTimeAsync(LAST_CALL - 1);
  expect(closed).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(closed).toBe(true);
  expect(page.evaluate).toBe(evaluate);
  thaw();
});
