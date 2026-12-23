// The driver looks at a page of a real browser. Here a small stand-in gives the pictures, each after the time that a test chooses.
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { Driver } from './driver';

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
  return { said: await said, looks, limit: driver.effectLimit };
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
  const { said, limit } = await check(() => [600_000, true]);
  expect(limit).toBe(48_000);
  expect(said).toBe('the look at the canvas is too slow: not done after 48.0 s, with 0 done before it');
  expect((await check((n) => [n === 0 ? 200 : 60_000, n > 0])).said).toBe('the look at the canvas is too slow: not done after 47.5 s, with 1 done before it');
});

test('a canvas that stays blank fails, and is told as blank, on a slow runner too', async () => {
  for (const milliseconds of [200, 3000, 6200, 14_000]) expect((await check(() => [milliseconds, false])).said, `${milliseconds} ms a look`).toMatch(/^the canvas is blank: seen \d+ times in \d+\.\d s$/);
});
