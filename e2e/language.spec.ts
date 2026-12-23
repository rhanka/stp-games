// Both languages on the smallest screen: the language of the browser, the choice in the settings, and the places of every title and button.
import type { Page } from '@playwright/test';
import type { Language } from '../src/core/i18n';
import { SAME_TITLES } from '../src/shell/sameTitles';
import { ids, inRun } from './catalogue';
import { settled } from './driver';
import { expect, test } from './fixtures';

test.use({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

const SITE = {
  fr: { locale: 'fr-CA', title: 'Jeux en famille', play: 'Jouer', settings: 'Réglages des parents' },
  en: { locale: 'en-CA', title: 'Family games', play: 'Play', settings: 'Parent settings' },
} as const;

/** The name of a game in both languages, from its own texts. */
const titlesOf = async (id: string) => {
  const { fr, en } = (await import(`../src/games/${id}/texts.ts`)) as Record<Language, { title: string }>;
  return { fr: fr.title, en: en.title };
};

/** The words that go past the screen or past their own place, sideways or behind an edge that hides them. */
const cut = (page: Page) => page.evaluate(() => {
  const wrong = new Set<string>();
  const wide = document.documentElement.scrollWidth;
  if (wide > window.innerWidth) wrong.add(`the page is ${wide} px wide`);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const own = node.parentElement!;
    // For screen readers only.
    if (!node.textContent!.trim() || !own.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || own.closest('.visually-hidden, script, style') || own.getBoundingClientRect().width === 1) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rows = [...range.getClientRects()].filter(({ width }) => width > 0);
    const say = (what: string) => wrong.add(`${node!.textContent!.trim()}: ${what}`);
    let near = true; // until the first ancestor with a box of its own
    for (let around: Element | null = own; around && around !== document.documentElement; around = around.parentElement) {
      const { display, overflowX, overflowY } = getComputedStyle(around);
      if (display === 'inline' || display === 'contents') continue;
      const box = around.getBoundingClientRect();
      if ((near || overflowX !== 'visible') && rows.some(({ left, right }) => left < box.left - 1 || right > box.right + 1)) {
        // A row that slides under the finger.
        if (!/auto|scroll/.test(overflowX)) say(`sticks out of its ${around.className || around.tagName}`);
        break;
      }
      if (/hidden|clip/.test(overflowY) && rows.some(({ top, bottom }) => top < box.top - 3 || bottom > box.bottom + 3)) say(`hidden by its ${around.className || around.tagName}`);
      near = false;
    }
  }
  return [...wrong];
});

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

    // Two halves, so that each one ends well within its time on a slow runner.
    for (const half of [0, 1]) test(`holds the first words of a round of the games of this run, half ${half + 1}`, async ({ page }) => {
      const wrong: string[] = [];
      for (const id of inRun.filter((_, i) => i % 2 === half)) {
        await page.goto(`./#/jeu/${id}`);
        const start = page.getByRole('button', { name: play, exact: true });
        await expect(start).toBeEnabled();
        await settled(page); // a press that comes too soon after the page is not one
        await start.tap();
        await expect(page.locator('canvas').first()).toBeVisible();
        await settled(page);
        wrong.push(...(await cut(page)).map((what) => `${id}: ${what}`));
        await page.goto('./#/');
        await expect(page.locator('a.card h3').first()).toBeVisible();
      }
      expect(wrong).toEqual([]);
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
    await page.getByRole('radio', { name: 'Anglais', exact: true }).tap();
    await expect(html).toHaveAttribute('lang', 'fr');
    await page.close();
  });
});
