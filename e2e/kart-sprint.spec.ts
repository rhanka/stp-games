import { expect, test } from '@playwright/test';
import { downloadGame, settled } from './driver';
import { playByFrames } from './frameClock';
import { keepSmallGames } from './kept';
import { TEST_LIMIT } from './pace';

const id = 'degringolade';
const record = 'stp-games.degringolade';
const choices = record + '.choices';
const view = 'stp-games.view';
const previous = {
  [record]: ' { "version":1, "best":{"paris/nuit/1+aide":{"time":89,"kart":"lame","pilot":"nox","trace":"000111"}} } ',
  [choices]: ' { "version":1, "conduite":"expert", "aide":"non", "unknown":[1] } ',
  [view]: ' { "version":1, "views":{"degringolade/bolide":"comete","degringolade/pilote":"suie","degringolade/circuit":"plage"} } ',
};

for (const language of ['fr', 'en'] as const) {
  const words = language === 'fr'
    ? { locale: 'fr-CA', sprint: 'Paire express Paris · 1 tour · contre Bison', classic: 'Classique', again: 'Revanche', back: 'Retour', beach: 'La plage', pairs: 'Paires' }
    : { locale: 'en-CA', sprint: 'Spin Sprint Paris · 1 lap · vs Bison', classic: 'Classic', again: 'Rematch', back: 'Back', beach: 'The beach', pairs: 'Pairs' };

  test.describe(`Paris sock duel (${language})`, () => {
    test.use({ locale: words.locale, viewport: { width: 320, height: 640 }, hasTouch: true, reducedMotion: 'reduce' });

    test('starts in one touch, finishes offline, rematches by keyboard and returns to Classic', async ({ page, context }) => {
      test.setTimeout(TEST_LIMIT * 2);
      await page.goto('./');
      await keepSmallGames(page, language);
      await page.evaluate((entries) => {
        for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
      }, previous);
      await page.goto(`./#/jeu/${id}`);
      const button = (name: string) => page.getByRole('button', { name, exact: true });
      const target = button(words.sprint);
      const summary = page.locator('.kart-selection[data-step="summary"]');
      const result = page.locator('.end');
      const board = page.locator('main.play .stage canvas');
      const bytes = () => page.evaluate((keys) => keys.map(key => localStorage.getItem(key)), Object.keys(previous));
      const original = Object.values(previous);
      await expect(page.getByRole('button', { name: language === 'fr' ? /^(Télécharger|Reprendre) \(\d/ : /^(Download|Resume) \(\d/ })).toBeVisible();
      await downloadGame(page, summary);
      expect(await bytes()).toEqual(original);
      await expect(summary).toBeVisible();
      await expect(summary.getByText(words.beach, { exact: true })).toBeVisible();
      // Let the summary replace the download screen before holding the clock.
      await settled(page);
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);

      await playByFrames({ page, start: async () => {
        await target.tap();
        await expect(board).toBeVisible();
        await context.setOffline(true);
      } }, { timeout: 99_000, between: 300 }, async () => {});
      await expect(result).toContainText(new RegExp(`${words.pairs}\\s*:\\s*[0-3]/3`));
      expect(await bytes()).toEqual(original);
      await page.setViewportSize({ width: 640, height: 360 });
      const rematch = button(words.again);
      for (const action of [rematch, result.getByRole('button', { name: words.back, exact: true })]) {
        const bounds = (await action.boundingBox())!;
        expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(44);
      }
      await playByFrames({ page, start: async () => {
        await rematch.focus();
        await page.keyboard.press('Enter');
        await expect(result).toBeHidden();
      } }, { timeout: 99_000, between: 300 }, async (turn, advance) => {
        if (turn !== 2) return;
        await page.keyboard.down('ArrowRight');
        try { await advance(8); }
        finally { await page.keyboard.up('ArrowRight'); }
      });
      await settled(page);
      await result.getByRole('button', { name: words.back, exact: true }).tap();
      await expect(summary.getByText(words.beach, { exact: true })).toBeVisible();
      await expect(button(words.classic)).toBeEnabled();
      expect(await bytes()).toEqual(original);
      await page.reload();
      await expect(summary.getByText(words.beach, { exact: true })).toBeVisible();
      expect(await bytes()).toEqual(original);
    });
  });
}
