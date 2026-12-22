// An English browser gets English, and the switch changes the language without losing the round.
import { expect, test } from './fixtures';

test.use({ locale: 'en-US', viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });

test('changes the language during a round, and remembers it', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const language = page.locator('html');
  const status = page.locator('.status');

  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Family games' })).toBeVisible();
  await expect(language).toHaveAttribute('lang', 'en');
  await page.locator('a.card[href="#/jeu/serpent"]').tap();
  await button('Play').tap();
  // The snake waits for a first input, so nothing else changes the status.
  await expect(status).toHaveText('Closed edges: press an arrow to go.');

  await button('Pause').tap();
  await button('Français').tap();
  await expect(language).toHaveAttribute('lang', 'fr');
  await expect(status).toHaveText('Bords fermés : flèche ou Entrée.');
  await button('Reprendre').tap();
  await expect(page.locator('.stage canvas')).toBeFocused();
  await expect(status).toHaveText('Bords fermés : flèche ou Entrée.');

  await page.reload();
  await expect(button('Jouer')).toBeVisible();
  await expect(button('Français')).toHaveAttribute('aria-pressed', 'true');
});
