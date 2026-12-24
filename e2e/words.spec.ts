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
for (const { width, height, locale, chrono } of [
  { width: 740, height: 360, locale: 'en-CA', chrono: 'non' }, { width: 568, height: 320, locale: 'fr-CA', chrono: 'oui' },
]) {
  test.describe(`${width} x ${height}, ${locale}`, () => {
    test.use({ viewport: { width, height }, locale, contextOptions: { reducedMotion: 'reduce' } });
    for (const id of [...played.games, ...played.short].filter((one) => existsSync(join(directory, one, 'scenario.json')))) test(`leaves every spot of ${id} free with a full bag`, async ({ page }) => {
      test.setTimeout(2 * TEST_LIMIT);
      // Keeps every touch for itself, and says what it has met: the story stays where it is.
      await page.addInitScript(() => document.addEventListener('click', (event) => {
        if (!document.querySelector('.n-panel')) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        const met = event.target as Element;
        document.documentElement.dataset.met = met.closest<HTMLElement>('.n-step')?.dataset.id ?? `nothing but ${met.closest('[class]')?.className}`;
      }, true));
      // The saved round is there before the page reads it.
      await page.addInitScript(([game, clock]) => {
        const position = new URLSearchParams(location.search).get('saved');
        if (position) localStorage.setItem('stp-games.saved', JSON.stringify({ version: 1, games: { [game]: { round: { position, options: { chrono: clock, niveau: 'moyen' }, at: Date.now() } } } }));
      }, [id, chrono]);
      const wrong = new Set<string>();
      for (const { position, steps } of await fullBags(id, chrono === 'oui')) {
        await page.goto(`./?saved=${encodeURIComponent(position)}#/jeu/${id}`); // another address each time: the page starts again
        const resume = page.locator('.g-play').last();
        await expect(resume).toBeEnabled();
        await settled(page);
        await resume.tap();
        await expect(page.locator('.n-panel .n-step').first()).toBeAttached();
        await settled(page);
        for (const step of steps.map((name) => name.split('/')[1])) {
          const button = page.locator(`.n-panel [data-id="${step}"]`);
          await expect(button, `${id}: ${step} is on the page`).toHaveCount(1);
          // The others are lines of text, which scroll.
          if (!await button.evaluate((one) => one.closest('.n-spots') !== null)) continue;
          const { x, y, width: wide, height: high } = (await button.boundingBox())!;
          await page.evaluate(() => { delete document.documentElement.dataset.met; });
          await page.touchscreen.tap(x + wide / 2, y + high / 2);
          const met = await page.waitForFunction(() => document.documentElement.dataset.met, undefined, { timeout: 5000 }).then((found) => found.jsonValue(), () => 'no touch');
          if (met !== step) wrong.add(`${step} (${position.length}): ${met}`);
        }
      }
      expect([...wrong]).toEqual([]);
    });
  });
}
