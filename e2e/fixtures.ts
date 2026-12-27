import { appendFileSync } from 'node:fs';
import { followDocuments } from './documents';
import { endLeft } from './driver';
import { seedOf } from './seed';
import { test as base, expect } from '@playwright/test';

declare global {
  interface Window {
    /** Main-thread tasks above 50 ms, in milliseconds; the browser does not report shorter ones. */
    longTasks: { start: number; duration: number }[];
  }
}

/**
 * Every test fails on a console error, on a request to another origin and on a page that loads itself again. It records its longest
 * main-thread task.
 */
export const test = base.extend<{ seed: void; watch: void; networkErrors: boolean | RegExp }>({
  /** For a test that cuts the connection: the browser then writes its failed requests in the console. With an expression, only those for an address that it matches. */
  networkErrors: [false, { option: true }],

  /** The rounds of a test always get the same seeds: `seed`, then `seed + 1` after a restart, and so on. */
  seed: [
    async ({ page }, use, testInfo) => {
      const seed = seedOf(testInfo.titlePath.slice(1).join(' › '), process.env.E2E_SEED);
      testInfo.annotations.push({ type: 'seed', description: String(seed) });
      await page.addInitScript((first) => {
        const original = crypto.getRandomValues.bind(crypto);
        let rounds = 0;
        // The shell draws the seed of a round as one 32-bit number (src/core/session.ts); other uses stay random.
        crypto.getRandomValues = (array) => {
          if (!(array instanceof Uint32Array) || array.length !== 1) return original(array);
          array[0] = first + rounds++;
          return array;
        };
      }, seed);
      await use();
    },
    { auto: true },
  ],

  watch: [
    async ({ page, context, baseURL, networkErrors }, use, testInfo) => {
      const errors: string[] = [];
      const foreign: string[] = [];
      const { host } = new URL(baseURL!);
      const visit = (address: string) => {
        const url = new URL(address);
        if (!['data:', 'blob:'].includes(url.protocol) && url.host !== host) foreign.push(address);
      };
      context.on('console', (message) => {
        if (message.type() !== 'error') return;
        const expected = networkErrors instanceof RegExp ? networkErrors.test(`${message.text()} ${message.location().url}`) : networkErrors;
        if (expected && /net::ERR_|Failed to fetch|fetching the script/.test(message.text())) return;
        // A missing recording only: a 404 of any other file stays an error.
        if (expected && /\/assets\/voice\/[^ ]+\.mp3$/.test(message.location().url) && /Failed to load resource:.*404/.test(message.text())) return;
        errors.push(message.text());
      });
      context.on('weberror', (failure) => errors.push(String(failure.error())));
      context.on('request', (request) => visit(request.url()));
      page.on('websocket', (socket) => visit(socket.url()));
      // The trial server has no account service: a static host answers this probe with a page, not with a 404.
      await context.route('**/api/games/v1/me', (route) => (route.request().method() === 'GET' ? route.fulfill({ status: 204 }) : route.fallback()));
      const documents = followDocuments(page);
      await page.addInitScript(() => {
        window.longTasks = [];
        new PerformanceObserver((list) => {
          for (const { startTime, duration } of list.getEntries()) window.longTasks.push({ start: startTime, duration });
        }).observe({ type: 'longtask', buffered: true });
      });

      await use();
      await Promise.all([endLeft(page), documents.end()]);

      expect.soft(errors, 'console errors').toEqual([]);
      expect.soft(foreign, 'requests to another origin').toEqual([]);

      // The test opens nothing any more: only the page itself can cut this measure, and that is then the failure to show.
      const tasks = await page.evaluate(() => window.longTasks ?? []).catch(async (error: unknown) => {
        if (await documents.cut()) return [];
        throw error;
      });
      await documents.settled();
      expect.soft(documents.alone, 'the page was loaded again by itself, without the test').toEqual([]);
      const longest = tasks.sort((a, b) => b.duration - a.duration)[0];
      const description = longest
        ? `${Math.round(longest.duration)} ms, ${(longest.start / 1000).toFixed(1)} s after the page opened`
        : 'none above 50 ms';
      testInfo.annotations.push({ type: 'longest main-thread task', description });
      const line = `${testInfo.titlePath.slice(1).join(' › ')}: longest main-thread task ${description}`;
      console.log(line);
      if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `- ${line}\n`);
    },
    { auto: true },
  ],
});

export { expect };
