// Takes a picture of every game on a tablet held flat and upright, and measures what the stage gives to it. See docs/WIDE_SCREENS.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ids, viewsOf } from '../catalogue';
import { Driver } from '../driver';
import { test } from '../fixtures';

const OUTPUT = join('.h2a/shots/wide', process.env.WIDE_NAME ?? 'now');
/** The three flat sizes, then the tablet held upright. */
const SIZES = [[1280, 800], [1280, 720], [1024, 768], [800, 1280]] as const;

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });

for (const id of ids) {
  for (const view of viewsOf(id)) {
    const name = view ? `${id}-${view.toLowerCase()}` : id;
    test(name, async ({ page }) => {
      const driver = new Driver(page, 'phone', id, view);
      await page.goto(`./#/jeu/${id}`); // by its address: the list costs seconds
      if (view) await driver.choose(view);
      await driver.start();
      await driver.playFor(0.3);
      mkdirSync(OUTPUT, { recursive: true });
      const measures = [];
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height });
        await driver.replayIfEnded();
        await page.waitForTimeout(350);
        await page.screenshot({ path: join(OUTPUT, `${name}-${width}x${height}.jpg`), type: 'jpeg', quality: 80 });
        measures.push(await page.evaluate(() => {
          const sizeOf = (selector: string) => {
            const { left, top, width, height } = document.querySelector(selector)!.getBoundingClientRect();
            return { left, top, width, height };
          };
          return { screen: { width: innerWidth, height: innerHeight }, stage: sizeOf('.stage'), board: sizeOf('.stage .board') };
        }));
      }
      writeFileSync(join(OUTPUT, `${name}.json`), JSON.stringify(measures, null, 1));
    });
  }
}
