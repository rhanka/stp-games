// The catalogue itself: pictures, pins, order, search, sort and what stays on the device.
import type { Page } from '@playwright/test';
import { ids } from './catalogue';
import { expect, test } from './fixtures';
import { decodePng, drawnShare } from './pixels';
import { FIXED, requested } from './selection';

const played = requested(process.env.E2E_GAMES, ids) ?? ids;
test.skip(!played.includes(FIXED[0]), 'Needed once: the job that plays this game runs it.');

const titles = (page: Page) => page.locator('a.card h3');
const pin = (page: Page, title: string) => page.getByRole('button', { name: `Épingler ${title}`, exact: true });

test.describe('catalogue on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('shows the first game without scrolling, and draws the pictures on demand', async ({ page }) => {
    await page.goto('./');
    const first = page.locator('a.card').first();
    await expect(first).toBeInViewport({ ratio: 1 });
    const before = await first.boundingBox();
    const covers = page.locator('.cover canvas');
    for (const cover of await covers.all()) {
      await cover.scrollIntoViewIfNeeded();
      await expect(cover).toHaveClass(/cover-drawn/);
      await expect.poll(async () => drawnShare(decodePng(await cover.screenshot({ animations: 'disabled' })))).toBeGreaterThan(0.02);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    expect(await first.boundingBox(), 'the pictures moved the page').toEqual(before);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-light.png', fullPage: true });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-dark.png' });

    await first.tap();
    await expect(page.locator('.cover-large .cover-drawn')).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'e2e-output/screenshots/game-page-phone-dark.png' });
  });

  test('pins by touch, on a card and on the page of a game, then erases', async ({ page }) => {
    await page.goto('./');
    await pin(page, 'Serpent').tap();
    await expect(pin(page, 'Serpent')).toHaveAttribute('aria-pressed', 'true');
    await expect(titles(page).first()).toHaveText('Serpent');
    await page.goto('./#/jeu/briques');
    await pin(page, 'Briques du jardin').tap();
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(titles(page).nth(1)).toHaveText('Briques du jardin');

    await page.getByRole('button', { name: 'Changer l’ordre' }).tap();
    await page.getByRole('button', { name: 'Monter Briques du jardin' }).tap();
    await page.getByRole('button', { name: 'Terminé' }).tap();
    await expect(titles(page).first()).toHaveText('Briques du jardin');
    await page.reload();
    await expect(titles(page).first()).toHaveText('Briques du jardin');

    await page.getByText('Vos choix restent sur cet appareil').tap();
    await page.getByRole('button', { name: 'Effacer mes choix' }).tap();
    await expect(page.locator('.pin[aria-pressed="true"]')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.length)).toBe(0);
  });
});

test.describe('catalogue on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('searches without accents, sorts, and orders the pins with the keyboard', async ({ page }) => {
    await page.goto('./');
    const search = page.getByRole('searchbox', { name: 'Rechercher' });
    await search.fill('MEMOIRE');
    await expect(titles(page)).toHaveText(['Paires']);
    await expect(page.locator('.count')).toHaveText('1 jeu');
    await search.fill('zzz');
    await expect(page.locator('.count')).toHaveText('Aucun jeu trouvé');
    await page.getByRole('button', { name: 'Voir tous les jeux' }).press('Enter');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');

    await page.getByLabel('Trier par').selectOption({ label: 'Catégorie' });
    await expect(page.getByRole('heading', { level: 2, name: 'Mémoire' })).toBeVisible();

    await page.getByLabel('Trier par').selectOption({ label: 'Nom' });
    await pin(page, 'Reversi').press('Enter');
    await expect(pin(page, 'Reversi')).toBeFocused();
    await pin(page, 'Serpent').press('Enter');
    await page.getByRole('button', { name: 'Changer l’ordre' }).press('Enter');
    const up = page.getByRole('button', { name: 'Monter Serpent' });
    await up.press('Enter');
    await expect(up).toBeFocused();
    await expect(page.locator('.pin-order li')).toHaveText(['Serpent', 'Reversi']);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-desktop-order.png' });
  });
});
