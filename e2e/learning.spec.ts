// The educational mode: the question for adults, the settings, a game that waits for minutes, and the warning in a round.
import type { Page } from '@playwright/test';
import { Driver, settled } from './driver';
import { expect, test } from './fixtures';

const ENTRY = 'stp-games.learning';

/** Solves the calculation shown on the page, as an adult would. */
async function solution(page: Page) {
  const text = await page.locator('.problem').innerText();
  const [first, second, third] = text.match(/\d+/g)!.map(Number);
  return String(first * second + (text.includes('ajoutez') ? third : -third));
}

const answer = (page: Page) => page.getByLabel('Votre réponse');

test.describe('educational mode on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('an adult turns it on, a game waits for minutes, and a warning comes before the end', async ({ page }) => {
    const driver = new Driver(page, 'phone', 'briques');
    const picture = (name: string) => page.screenshot({ path: `e2e-output/screenshots/learning-phone-${name}.png`, fullPage: true });

    await page.goto('./');
    await page.getByRole('link', { name: 'Réglages des parents' }).tap();
    await answer(page).fill('1');
    await settled(page);
    await page.getByRole('button', { name: 'Valider' }).tap();
    await expect(page.getByText('Nouvel essai dans 5 secondes')).toBeVisible();
    await driver.expectNoOverflow('question for adults');
    await expect(page.getByText('Vous pouvez essayer de nouveau.')).toBeVisible({ timeout: 10_000 });
    await answer(page).fill(await solution(page));
    await page.getByRole('button', { name: 'Valider' }).tap();
    await page.getByRole('checkbox', { name: 'Activer le mode éducatif' }).check();
    await driver.expectNoOverflow('settings');
    await picture('settings');

    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).tap();
    await expect(page.getByText('Mode éducatif :')).toBeVisible();
    await settled(page);
    await page.getByRole('link', { name: 'Rechercher' }).tap();
    await settled(page);
    const cards = page.locator('a.card');
    await expect(page.locator('.count')).toBeVisible();
    const everything = await cards.count();
    await page.getByRole('checkbox', { name: 'Jeux éducatifs' }).check();
    await expect.poll(() => cards.count()).toBeLessThan(everything);
    await expect(page.locator('a.card .educational-icon')).toHaveCount(await cards.count());
    await driver.expectNoOverflow('catalogue with the filter');
    await picture('filter');

    await page.goto('./#/jeu/briques');
    await expect(page.getByRole('heading', { level: 1, name: 'Plus de minutes pour le moment' })).toBeVisible();
    await expect(cards).toHaveCount(3);
    await driver.expectNoOverflow('no minutes left');
    await picture('no-minutes');
    await settled(page);
    await page.getByText('Je suis un adulte').tap();
    await answer(page).fill(await solution(page));
    await page.getByRole('button', { name: 'Valider' }).tap();
    await page.getByRole('button', { name: '10 minutes' }).tap();
    await expect(page.getByRole('button', { name: 'Jouer', exact: true })).toBeFocused();

    // Four seconds before the warning. The ball of this game waits for the player, so the round cannot end by itself.
    await page.evaluate((key) => {
      const entry = JSON.parse(localStorage.getItem(key)!);
      localStorage.setItem(key, JSON.stringify({ ...entry, gift: 124 }));
    }, ENTRY);
    await page.reload();
    await driver.start();
    const canvas = page.locator('.stage canvas');
    const before = await canvas.boundingBox();
    await expect(page.locator('.round-notice')).toHaveText('Tes minutes sont bientôt finies.', { timeout: 20_000 });
    expect(await canvas.boundingBox(), 'the warning moved the canvas').toEqual(before);
    await driver.expectNoOverflow('round with the warning');
    await picture('warning');
  });
});

test.describe('educational mode on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('opens the settings with the keyboard, and keeps them', async ({ page }) => {
    await page.goto('./#/parents');
    await answer(page).focus();
    await page.keyboard.type(await solution(page));
    await page.keyboard.press('Enter');
    const mode = page.getByRole('checkbox', { name: 'Activer le mode éducatif' });
    await expect(mode).toBeFocused();
    await page.keyboard.press('Space');
    await expect(mode).toBeChecked();
    await page.goto('./');
    await page.reload();
    await expect(page.getByText('Mode éducatif :')).toBeVisible();
  });
});
