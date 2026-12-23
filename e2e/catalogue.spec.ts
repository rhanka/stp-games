// The catalogue itself: pictures, pins, order, search, sort and what stays on the device.
import type { Page } from '@playwright/test';
import { settled } from './driver';
import { expect, test } from './fixtures';
import { decodePng, drawnShare } from './pixels';

const titles = (page: Page) => page.locator('a.card h3');
/** One button only: on the page of a game, or in the search, where each game has one box. */
const pin = (page: Page, title: string) => page.getByRole('button', { name: `Épingler ${title}`, exact: true });

test.describe('catalogue on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('shows the first game without scrolling, and its pictures on demand', async ({ page }) => {
    await page.goto('./');
    const first = page.locator('a.card').first();
    await expect(first).toBeInViewport({ ratio: 1 });
    const before = await first.boundingBox();
    const covers = page.locator('.cover :is(img, canvas)');
    await expect(covers.first()).toBeVisible();
    for (const cover of await covers.all()) {
      await cover.scrollIntoViewIfNeeded();
      await expect(cover).toHaveClass(/cover-drawn/);
      await expect.poll(async () => drawnShare(decodePng(await cover.screenshot({ animations: 'disabled' })))).toBeGreaterThan(0.02);
    }
    await page.evaluate(() => {
      window.scrollTo(0, 0);
      for (const row of document.querySelectorAll('.g-row')) row.scrollLeft = 0;
    });
    expect(await first.boundingBox(), 'the pictures moved the page').toEqual(before);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-light.png', fullPage: true });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-phone-dark.png' });

    await first.tap();
    // Its place is there, with the three characters and their shadows, in the light of the evening.
    const place = page.locator('.g-place');
    for (const [variable, name] of [['--g-picture', 'place'], ['--g-shade', 'shade']]) {
      await expect.poll(() => place.evaluate((element, key) => getComputedStyle(element).getPropertyValue(key), variable)).toMatch(new RegExp(`/${name}-table-[^/]*dark-[\\w-]{8}\\.webp"\\)$`));
    }
    await expect.poll(() => page.locator('.g-level img').evaluateAll((images) => images.map((image) => (image as HTMLImageElement).naturalWidth > 0))).toEqual([true, true, true]);
    await page.waitForTimeout(300);
    await page.screenshot({ path: 'e2e-output/screenshots/game-page-phone-dark.png' });
  });

  test('pins by touch, on a card and on the page of a game, then erases', async ({ page }) => {
    await page.goto('./');
    // On a shelf below: the shelf of the pins comes above it, and nothing moves under the finger.
    const button = page.getByRole('region', { name: 'Adresse', exact: true }).getByRole('button', { name: 'Épingler Serpent' });
    await button.scrollIntoViewIfNeeded();
    const before = (await button.boundingBox())!;
    expect(Math.min(before.width, before.height)).toBeGreaterThanOrEqual(44);
    await button.tap();
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    await expect(titles(page).first()).toHaveText('Serpent');
    expect(Math.abs((await button.boundingBox())!.y - before.y)).toBeLessThan(2);
    // A near miss does nothing: neither the pin nor the game.
    await page.touchscreen.tap(before.x - 3, before.y + before.height + 3);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(new URL(page.url()).hash).toBe('');
    await page.goto('./#/jeu/briques');
    await expect(page.getByRole('heading', { level: 1, name: 'Briques du jardin' })).toBeVisible();
    await settled(page);
    await pin(page, 'Briques du jardin').tap();
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(titles(page).nth(1)).toHaveText('Briques du jardin');
    await settled(page);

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

test.describe('without a worker', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'block' });

  test('a game without a painted box shows what it draws itself', async ({ page }) => {
    // Every game has a box today: this one loses its own, and brings a drawing.
    const drawing = { view: { width: 100, height: 100 }, area: { x: 0, y: 0, size: 100 }, colors: [['204060ff', '204060ff'], ['ffd040ff', 'ffd040ff']], marks: [['c', 0], ['o', 50, 50, 30, 1]] };
    await page.route(/\/assets\/_virtual_pictures-[\w-]+\.js$/, (route) => route.fulfill({ contentType: 'text/javascript', body: `export default ${JSON.stringify({ briques: drawing })}` }));
    await page.route(/\/assets\/pictures-[\w-]+\.js$/, async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      expect(body).toContain('/box-briques.webp"');
      await route.fulfill({ response, body: body.replace('/box-briques.webp"', '/box-nobody.webp"') });
    });
    await page.goto('./');
    const row = page.getByRole('region', { name: 'Adresse', exact: true });
    const canvas = row.locator('a.card[href="#/jeu/briques"] .cover canvas');
    await canvas.scrollIntoViewIfNeeded();
    await expect(canvas).toHaveClass(/cover-drawn/);
    // Its disc, a little over a quarter of the square.
    await expect.poll(async () => drawnShare(decodePng(await canvas.screenshot({ animations: 'disabled' })))).toBeGreaterThan(0.15);
    await expect(row.locator('a.card[href="#/jeu/serpent"] .cover img')).toHaveCount(1);
  });
});

test.describe('catalogue on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('searches without accents, sorts, and orders the pins with the keyboard', async ({ page }) => {
    await page.goto('./');
    await page.getByRole('link', { name: 'Rechercher' }).press('Enter');
    const search = page.getByRole('searchbox', { name: 'Rechercher' });
    await expect(search).toBeFocused();
    await search.fill('MEMOIRE');
    await expect(titles(page)).toHaveText(['Paires']);
    await expect(page.locator('.count')).toHaveText('1 jeu');
    await search.fill('zzz');
    await expect(page.locator('.count')).toHaveText('Aucun jeu trouvé');
    await page.getByRole('button', { name: 'Voir tous les jeux' }).press('Enter');
    await expect(search).toBeFocused();
    await expect(search).toHaveValue('');

    const sort = (name: string) => page.getByRole('radio', { name, exact: true });
    await settled(page);
    await sort('Catégorie').check();
    await expect(page.getByRole('heading', { level: 2, name: 'Mémoire' })).toBeVisible();

    await sort('Nom').check();
    await pin(page, 'Reversi').press('Enter');
    await expect(pin(page, 'Reversi')).toBeFocused();
    await pin(page, 'Serpent').press('Enter');
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Changer l’ordre' }).press('Enter');
    const up = page.getByRole('button', { name: 'Monter Serpent' });
    await up.press('Enter');
    await expect(up).toBeFocused();
    await expect(page.locator('.pin-order li')).toHaveText(['Serpent', 'Reversi']);
    await page.screenshot({ path: 'e2e-output/screenshots/catalogue-desktop-order.png' });
  });
});
