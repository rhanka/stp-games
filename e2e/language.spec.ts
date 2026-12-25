// Both languages on the smallest screen: the language of the browser, the choice in the settings, and the places of every title and button. The first words of
// each round are in words.spec.ts.
import type { Language } from '../src/core/i18n';
import { SAME_TITLES } from '../src/shell/sameTitles';
import { ids } from './catalogue';
import { settled } from './driver';
import { expect, test } from './fixtures';
import { cut, smallest } from './places';
import { titlesOf } from './titles';

test.use(smallest);

const SITE = {
  fr: { locale: 'fr-CA', title: 'Jeux en famille', play: 'Jouer', settings: 'Réglages des parents' },
  en: { locale: 'en-CA', title: 'Family games', play: 'Play', settings: 'Parent settings' },
} as const;

for (const language of ['fr', 'en'] as const satisfies readonly Language[]) {
  test.describe(language, () => {
    const { locale, title, play, settings } = SITE[language];
    test.use({ locale });

    test('takes the language of the browser, and holds every card, title and button of the site', async ({ page }) => {
      await page.goto('./');
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      await expect(page).toHaveTitle(title);
      await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', language === 'fr' ? /\/manifest\.webmanifest$/ : /\/manifest\.en\.webmanifest$/);
      // What the browser itself reads: the name of this language, and an identity at the root of the host, which is the first page of the published site.
      const { url, manifest } = await (await page.context().newCDPSession(page)).send('Page.getAppManifest');
      expect([url, manifest?.name, manifest?.id]).toEqual([
        new URL(language === 'fr' ? 'manifest.webmanifest' : 'manifest.en.webmanifest', page.url()).href, title, new URL('/', page.url()).href,
      ]);
      await expect(page.locator('a.card h3').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const wrong = (await cut(page)).map((what) => `catalogue: ${what}`);
      // Beside two pawns, a title keeps to two lines, the place kept for the boxes to come. Two titles without pawns have always had three.
      wrong.push(...await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.g-box h3')].filter((title) => title.querySelector('.g-two') && title.offsetHeight > 40).map((title) => `${title.textContent}: more than two lines on its box`)));

      await page.getByRole('link', { name: settings }).tap();
      await expect(page.getByRole('group', { name: 'Langue · Language' })).toBeVisible();
      wrong.push(...(await cut(page)).map((what) => `settings: ${what}`));

      for (const id of ids) {
        const titles = await titlesOf(id);
        expect(titles.fr === titles.en, `${titles.fr}: the same title in both languages`).toBe(SAME_TITLES.includes(titles.fr));
        await page.evaluate((hash) => { location.hash = hash; }, `#/jeu/${id}`);
        await expect(page.locator('h1'), `the page of ${id}`).toContainText(titles[language]);
        await expect(page.getByRole('button', { name: play, exact: true })).toBeEnabled();
        wrong.push(...(await cut(page)).map((what) => `${id}: ${what}`));
      }
      expect(wrong).toEqual([]);
    });
  });
}

for (const locale of ['fr-FR', 'en-US']) {
  // The title with the widest word of this language.
  const longest = locale === 'fr-FR' ? 'poudre-d-escampette' : 'demineur';

  test.describe(`the first screen of a small phone, ${locale}`, () => {
    test.use({ locale, viewport: { width: 360, height: 640 } });

    test('has the whole first box, with each choice of age', async ({ page }) => {
      await page.goto('./');
      await expect(page.locator('.g-to-come')).toHaveCount(0); // with all the cards
      await page.evaluate(() => document.fonts.ready.then(() => {}));
      const ages = page.locator('.g-age input');
      const count = await ages.count();
      expect(count).toBeGreaterThan(1);
      for (let index = 0; index < count; index++) {
        await ages.nth(index).evaluate((input: HTMLInputElement) => input.click());
        await page.evaluate(() => scrollTo(0, 0));
        await expect(page.locator('.g-niche').first().locator('a.card').first()).toBeInViewport({ ratio: 1 });
      }
    });

    test('does not scroll sideways with a text twice as large, on a new device and on one with pins and a last game', async ({ page }) => {
      for (const hasPlayed of [false, true]) {
        await page.goto(hasPlayed ? './?again' : './');
        await expect(page.locator('.g-to-come')).toHaveCount(0);
        await expect(page.locator('.g-last')).toHaveCount(hasPlayed ? 1 : 0);
        await expect(page.locator('.g-head button.g-chip')).toHaveCount(hasPlayed ? 1 : 0); // the order of the pins
        await page.evaluate(() => document.fonts.ready.then(() => {}));
        await page.locator('html').evaluate((html) => html.style.setProperty('font-size', '32px'));
        for (const width of [360, 320]) {
          await page.setViewportSize({ width, height: 640 });
          expect(await page.evaluate(() => document.documentElement.scrollWidth), `${width} px`).toBeLessThanOrEqual(width);
          for (const place of await page.locator('.g-quick .g-chip, .g-last, .g-last strong, .g-head button.g-chip').all()) {
            const { x, width: wide, height } = (await place.boundingBox())!;
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x + wide).toBeLessThanOrEqual(width);
            expect(Math.min(wide, height)).toBeGreaterThanOrEqual(44);
          }
        }
        await page.evaluate((id) => localStorage.setItem('stp-games.catalogue', JSON.stringify({ version: 1, pinned: ['serpent', id], sort: 'name', played: { [id]: 1 } })), longest);
      }
    });
  });
}

test.describe('the choice in the settings', () => {
  test.use({ locale: 'de-DE' });

  test('replaces the language of the browser, and stays on this device', async ({ context }) => {
    // Its own page: a choice loads it again, and the page of the test must never do that by itself.
    const page = await context.newPage();
    const html = page.locator('html');
    await page.goto('./');
    // Neither French nor English.
    await expect(html).toHaveAttribute('lang', 'en');
    await page.getByRole('link', { name: SITE.en.settings }).tap();
    await settled(page);
    await page.getByRole('radio', { name: 'Français', exact: true }).tap();
    await expect(html).toHaveAttribute('lang', 'fr');
    // The same place, in the other language.
    await expect(page.getByRole('radio', { name: 'Français', exact: true })).toBeChecked();
    await expect(page).toHaveURL(/#\/parents$/);
    await page.goto('./#/jeu/mot-mystere');
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Le mot mystère/);
    // The words to find follow, and a language that the player chooses for them does not change the page.
    await expect(page.getByRole('radio', { name: 'Français', exact: true })).toBeChecked();
    await settled(page);
    await page.getByRole('radio', { name: 'Anglais', exact: true }).tap();
    await expect(page.getByRole('radio', { name: 'Anglais', exact: true })).toBeChecked();
    await expect(html).toHaveAttribute('lang', 'fr');
    await page.close();
  });
});
