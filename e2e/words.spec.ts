// The first words of a round of each game, in both languages, on the smallest screen. Every job runs it for the games that it plays, whole or by the short
// check: together they are all those of the run.
import { played } from './catalogue';
import { settled } from './driver';
import { expect, test } from './fixtures';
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
