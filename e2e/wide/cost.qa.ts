// Times the frames of a round on a tablet held flat, at each level of quality of the 3D view. The browser draws in software: every pixel costs, as on a weak tablet.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { QUALITY_KEY } from '../../src/gl3d/quality';
import { ids, viewsOf } from '../catalogue';
import { Driver } from '../driver';
import { test } from '../fixtures';

const OUTPUT = join('.h2a/shots/wide', process.env.WIDE_NAME ?? 'now');
/** Few enough for the level not to change while they are counted: the size of the canvas tells it. */
const FRAMES = 45;

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });

for (const id of ids) {
  for (const view of viewsOf(id)) {
    const name = view ? `${id}-${view.toLowerCase()}` : id;
    for (const level of view?.toLowerCase() === '3d' ? ['plain', 'low', 'medium', 'high'] as const : ['plain'] as const) {
      test(`cost:${name}-${level}`, async ({ page }) => {
        await page.addInitScript(([key, value]) => localStorage.setItem(key, value),
          [QUALITY_KEY, JSON.stringify({ level, since: Date.now(), last: null, best: null, falls: 0, wait: 0, held: 0 })] as const);
        const driver = new Driver(page, 'phone', id, view);
        await page.goto(`./#/jeu/${id}`);
        if (view) await driver.choose(view);
        await driver.start();
        const found = await page.evaluate((frames) => new Promise<{ times: number[]; width: number; height: number }>((resolve) => {
          const times: number[] = [];
          let last = 0;
          requestAnimationFrame(function tick(now) {
            if (last) times.push(now - last);
            last = now;
            if (times.length < frames) return void requestAnimationFrame(tick);
            const { width, height } = document.querySelector('canvas')!;
            resolve({ times, width, height });
          });
        }), FRAMES);
        const sorted = found.times.slice(5).sort((a, b) => a - b);
        mkdirSync(OUTPUT, { recursive: true });
        writeFileSync(join(OUTPUT, `cost-${name}-${level}.json`), JSON.stringify({
          canvas: [found.width, found.height], median: +sorted[sorted.length >> 1].toFixed(1), slow: +sorted[Math.floor(sorted.length * 0.9)].toFixed(1),
        }));
      });
    }
  }
}
