// The first words of a round of each game, in both languages, on the smallest screen. Every job runs it for the games that it plays, whole or by the short
// check: together they are all those of the run. Then, for a story, what its foot leaves free on a small phone on its side.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { directory, played } from './catalogue';
import { settled } from './driver';
import { expect, test } from './fixtures';
import { fullBags } from './fullBag';
import { TEST_LIMIT } from './pace';
import { cut, smallest } from './places';

test.use(smallest);

for (const [language, locale, play] of [['fr', 'fr-CA', 'Jouer'], ['en', 'en-CA', 'Play']] as const) {
  test.describe(language, () => {
    test.use({ locale });
    for (const id of [...played.games, ...played.short]) test(`holds the first words of a round of ${id}`, async ({ page }) => {
      await page.goto(`./#/jeu/${id}`);
      const start = page.getByRole('button', { name: play, exact: true });
      await expect(start).toBeEnabled();
      await settled(page); // a press that comes too soon after the page is not one
      await start.tap();
      await expect(page.locator('canvas').first()).toBeVisible();
      await settled(page);
      expect(await cut(page)).toEqual([]);
    });
  });
}

/** A story keeps its places and its bag at the foot of its picture. On a small phone on its side, they once lay over what has to be touched. */
for (const [width, height] of [[740, 360], [568, 320]]) {
  test.describe(`${width} x ${height}`, () => {
    test.use({ viewport: { width, height }, locale: 'fr-CA', contextOptions: { reducedMotion: 'reduce' } });
    for (const id of [...played.games, ...played.short].filter((one) => existsSync(join(directory, one, 'scenario.json')))) test(`leaves every spot of ${id} free with a full bag`, async ({ page }) => {
      test.setTimeout(2 * TEST_LIMIT);
      const covered: string[] = [];
      for (const { position } of fullBags(id)) {
        await page.goto('./');
        await page.evaluate(([game, at]) => localStorage.setItem('stp-games.saved', JSON.stringify({ version: 1, games: { [game]: { round: { position: at, options: { chrono: 'non', niveau: 'moyen' }, at: Date.now() } } } })), [id, position]);
        await page.goto('about:blank'); // the pages of the site keep what they have read
        await page.goto(`./#/jeu/${id}`);
        const resume = page.getByRole('button', { name: 'Reprendre', exact: true }).last();
        await expect(resume).toBeEnabled();
        await settled(page);
        await resume.tap();
        await expect(page.locator('.n-tool').last()).toBeVisible();
        await settled(page);
        covered.push(...await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.n-spots .n-step:not(.n-done)')].flatMap((step) => {
          const { left, top, width: wide, height: high } = step.getBoundingClientRect();
          const [x, y] = [left + wide / 2, top + high / 2];
          // The middle is its own. A finger beside it, within the 44 px of a target, meets a step too: never the foot, the texts or the bar.
          const wrong = [-20, 0, 20].flatMap((dx) => [-20, 0, 20].map((dy) => ({ dx, dy, met: document.elementFromPoint(x + dx, y + dy) })))
            .find(({ dx, dy, met }) => (dx || dy ? met?.closest('.n-foot, .n-body > :not(.n-spots), .play-bar') : !met || !step.contains(met)));
          return wrong ? [`${step.dataset.id}: ${wrong.met?.closest('[class]')?.className ?? 'nothing'} at ${wrong.dx}, ${wrong.dy}`] : [];
        })));
      }
      expect([...new Set(covered)]).toEqual([]);
    });
  });
}
