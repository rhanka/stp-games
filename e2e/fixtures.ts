import { appendFileSync } from 'node:fs';
import { test as base, expect } from '@playwright/test';

declare global {
  interface Window {
    /** Main-thread tasks above 50 ms, in milliseconds; the browser does not report shorter ones. */
    longTasks: { start: number; duration: number }[];
  }
}

/** Every test fails on a console error or on a request to another origin, and records its longest main-thread task. */
export const test = base.extend<{ watch: void }>({
  watch: [
    async ({ page, context, baseURL }, use, testInfo) => {
      const errors: string[] = [];
      const foreign: string[] = [];
      const { host } = new URL(baseURL!);
      const visit = (address: string) => {
        const url = new URL(address);
        if (!['data:', 'blob:'].includes(url.protocol) && url.host !== host) foreign.push(address);
      };
      context.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      context.on('weberror', (failure) => errors.push(String(failure.error())));
      context.on('request', (request) => visit(request.url()));
      page.on('websocket', (socket) => visit(socket.url()));
      await page.addInitScript(() => {
        window.longTasks = [];
        new PerformanceObserver((list) => {
          for (const { startTime, duration } of list.getEntries()) window.longTasks.push({ start: startTime, duration });
        }).observe({ type: 'longtask', buffered: true });
      });

      await use();

      expect.soft(errors, 'console errors').toEqual([]);
      expect.soft(foreign, 'requests to another origin').toEqual([]);

      const tasks = await page.evaluate(() => window.longTasks ?? []);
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
