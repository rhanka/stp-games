// The ratings of the player: stars and comment on the page of a game, the invitation after a round, the catalogue.
import type { Page } from '@playwright/test';
import { Driver, settled } from './driver';
import { expect, test } from './fixtures';
import { fullRounds } from './games';
import { WITNESS } from './selection';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const star = (page: Page, count: number) => page.getByRole('radio', { name: `${count} ${count === 1 ? 'étoile' : 'étoiles'} sur 5`, exact: true });
const comment = (page: Page) => page.getByRole('textbox', { name: 'Commentaire (facultatif)' });
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('stp-games.ratings'));

test.describe('ratings on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

  test('rates by touch, keeps the text as text, and sorts the catalogue', async ({ page }) => {
    const driver = new Driver(page, 'phone', 'serpent');
    await page.goto('./#/jeu/serpent');
    await expect(button(page, 'Noter ce jeu')).toBeVisible();
    await settled(page);
    await button(page, 'Noter ce jeu').tap();
    for (const count of [1, 2, 3, 4, 5]) {
      const box = (await star(page, count).boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    }
    await star(page, 3).tap();
    await expect(star(page, 3)).toBeChecked();
    const text = `Un\n\nTrois <img src=x onerror=alert(1)> ${'long'.repeat(150)}`;
    await comment(page).fill(text.slice(0, 480));
    await comment(page).pressSequentially('x'.repeat(30));
    await expect(page.getByText('500 caractères sur 500')).toBeVisible();
    await driver.expectNoOverflow('rating editor');
    await page.screenshot({ path: 'e2e-output/screenshots/rating-editor-phone.png', fullPage: true });
    await button(page, 'Enregistrer').tap();

    const shown = page.locator('.rating-comment');
    expect(await shown.evaluate((element) => element.textContent)).toBe(text.slice(0, 480) + 'x'.repeat(20));
    await expect(shown.locator('img')).toHaveCount(0);
    await driver.expectNoOverflow('rating with a long word');
    await page.screenshot({ path: 'e2e-output/screenshots/rating-phone.png', fullPage: true });

    await page.reload();
    await expect(shown).toBeVisible();
    await page.goto('./');
    await expect(page.locator('a.card[href="#/jeu/serpent"]').first()).toContainText('Ma note : 3 étoiles sur 5');
    await page.getByRole('link', { name: 'Rechercher' }).tap();
    await settled(page);
    await page.getByRole('radio', { name: 'Mes notes', exact: true }).check();
    await expect(page.locator('a.card h3').first()).toHaveText('Serpent');
    await driver.expectNoOverflow('catalogue with a rating');
  });

  test('invites after a round, and never again after a refusal', async ({ page }) => {
    // Two or three full rounds.
    test.setTimeout(180_000);
    const driver = new Driver(page, 'phone', WITNESS);
    const invitation = page.locator('.rating-invitation');
    const play = () => fullRounds.get(WITNESS)!({
      page,
      status: driver.status,
      choose: (label) => driver.choose(label),
      start: async () => {
        await driver.start();
        await expect(invitation).toHaveCount(0);
      },
      tap: (x, y) => driver.tap(x, y),
      swipe: (direction) => driver.swipe(direction),
      untilEnd: (move, times) => driver.untilEnd(move, times),
    });
    await driver.openFromCatalogue();
    await play();
    await expect(page.locator('.end')).toBeFocused();
    await expect(button(page, 'Non merci')).toBeVisible();
    await expect(button(page, 'Rejouer')).toBeInViewport({ ratio: 1 });
    await driver.expectEnded();
    await page.screenshot({ path: 'e2e-output/screenshots/rating-invitation-phone.png' });

    // The dialog keeps what is typed when it is closed, and closes with Escape.
    await expect(button(page, 'Noter ce jeu')).toBeVisible();
    await settled(page);
    await button(page, 'Noter ce jeu').tap();
    const dialog = page.getByRole('dialog', { name: 'Noter Paires' });
    await settled(page);
    await star(page, 2).tap();
    await driver.expectNoOverflow('rating dialog');
    await page.screenshot({ path: 'e2e-output/screenshots/rating-dialog-phone.png' });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(button(page, 'Noter ce jeu')).toBeFocused();
    expect(JSON.parse((await stored(page)) ?? '{}').ratings ?? {}).toEqual({});

    await settled(page);
    await button(page, 'Non merci').tap();
    await expect(button(page, 'Non merci')).toHaveCount(0);
    await page.reload();
    await play();
    await expect(page.locator('.end')).toBeVisible();
    await expect(invitation).toHaveCount(0);
  });
});

test.describe('ratings on a desktop', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('rates with the keyboard, changes, deletes and undoes', async ({ page }) => {
    await page.goto('./#/jeu/reversi');
    await button(page, 'Noter ce jeu').press('Enter');
    await expect(star(page, 1)).toBeFocused();
    await page.keyboard.press('Space');
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
    await expect(star(page, 4)).toBeChecked();
    await page.keyboard.press('Tab');
    await expect(comment(page)).toBeFocused();
    await page.keyboard.type('Bien');
    await button(page, 'Enregistrer').press('Enter');
    const section = page.getByRole('region', { name: 'Ma note' });
    await expect(section).toBeFocused();
    await expect(section).toContainText('4 étoiles sur 5');

    await button(page, 'Modifier').press('Enter');
    await expect(star(page, 4)).toBeFocused();
    await page.keyboard.press('ArrowLeft');
    await button(page, 'Enregistrer').press('Enter');
    await expect(section).toContainText('3 étoiles sur 5');
    await button(page, 'Annuler ce changement').press('Enter');
    await expect(section).toContainText('4 étoiles sur 5');

    await button(page, 'Supprimer').press('Enter');
    await expect(section).toContainText('Note supprimée.');
    expect(await stored(page)).not.toContain('Bien');
    await button(page, 'Annuler ce changement').press('Enter');
    await expect(section).toContainText('Bien');
  });

  test('follows another tab', async ({ page, context }) => {
    await page.goto('./#/jeu/reversi');
    await expect(button(page, 'Noter ce jeu')).toBeVisible();
    const other = await context.newPage();
    await other.goto('./#/jeu/reversi');
    await expect(button(other, 'Noter ce jeu')).toBeVisible();
    await settled(other);
    await button(other, 'Noter ce jeu').click();
    await star(other, 5).check();
    await button(other, 'Enregistrer').click();
    await expect(page.getByRole('region', { name: 'Ma note' })).toContainText('5 étoiles sur 5');
  });

  test('works for the visit without storage, and says so', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('denied', 'SecurityError'); } });
    });
    await page.goto('./#/jeu/reversi');
    await expect(button(page, 'Noter ce jeu')).toBeVisible();
    await settled(page);
    await button(page, 'Noter ce jeu').click();
    await star(page, 5).check();
    await button(page, 'Enregistrer').click();
    await expect(page.getByText('il sera perdu à la fermeture de la page')).toBeVisible();
    await page.getByRole('link', { name: 'Tous les jeux', exact: true }).click();
    await expect(page.locator('a.card[href="#/jeu/reversi"]').first()).toContainText('5 étoiles sur 5');
  });
});
