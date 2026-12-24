import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { ANSWER, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** The whole story with the finger and the keys, closed once on the way. Each wall is found by what a hand does there: turn, slide, choose, open. */
const play: PlayFullRound = async ({ page, start }) => {
  test.setTimeout(TEST_LIMIT);
  const panel = page.locator('.n-panel');
  const named = (name: string) => panel.getByRole('button', { name, exact: false }).first();
  const tap = async (...names: string[]) => {
    for (const name of names) await named(name).tap({ timeout: ANSWER });
  };
  const go = (name: string) => panel.locator('.n-place', { hasText: name }).tap({ timeout: ANSWER });
  /** With the keys: a thing that turns goes by one step, and a slide too. */
  const keys = async (name: string, key: string, times: number) => {
    await panel.getByRole('slider', { name }).focus();
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  const filled = () => expect(panel.locator('.g-shadow-says')).toContainText('La forme est remplie', { timeout: ANSWER });
  /** The names of a row, from the first one to the last one. */
  const inOrder = async (...names: string[]) => {
    const rows = panel.locator('.n-order li');
    for (const [above, name] of names.entries()) {
      for (let tries = 0; tries < names.length; tries++) {
        const at = (await rows.allTextContents()).findIndex((text) => text.toLowerCase().includes(name));
        if (at <= above) break;
        await rows.nth(at).getByRole('button').first().tap({ timeout: ANSWER });
      }
    }
    await tap('Essayer');
  };
  await start();
  await tap('La lampe', 'La toile');
  await keys('La théière', 'ArrowRight', 2);
  await keys('Le tabouret', 'ArrowRight', 2);
  await keys('La lampe', 'ArrowLeft', 1);
  await filled();
  await tap('Continuer', 'Le tuyau', 'Répondre dans le tuyau');
  for (const knock of ['Petit rond', 'Grand rond', 'Petit rond', 'Petit rond', 'Grand rond']) await tap(knock);
  await tap('Essayer');

  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await page.reload();
  const resume = page.getByRole('button', { name: 'Reprendre' });
  await resume.waitFor({ timeout: ANSWER });
  await settled(page);
  await resume.tap({ timeout: ANSWER });
  await expect(panel.locator('.n-place[aria-current]')).toHaveText('La scène', { timeout: ANSWER });

  await go('La réserve');
  await panel.locator('.n-thing', { hasText: 'La clé' }).tap();
  await tap('L’armoire', 'Les affiches par terre', 'Un coin de papier', 'L’étiquette du mur');
  await go('La scène');
  await tap('La deuxième toile');
  // The bag has the same names behind the sheet.
  for (const thing of ['La canne', 'La pancarte']) await panel.locator('.g-shadow-thing', { hasText: thing }).tap({ timeout: ANSWER });
  await filled();
  await tap('Continuer');
  await go('La réserve');
  await tap('Accrocher les affiches');
  await inOrder('vaubrume', 'montcaillou', 'sablefin', 'pré-long', 'toits-bleus');
  await go('Derrière l’écran');
  await tap('Les phrases au mur', 'Ranger les costumes');
  await inOrder('loup', 'lune', 'pirate', 'roi');
  await go('La scène');
  await tap('La troisième toile');
  // Held down, the lamp goes through its right place and nothing is found. It counts where it is let go: one step from the left.
  const lamp = panel.getByRole('slider', { name: 'La lampe' });
  await lamp.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await lamp.boundingBox())!;
  const to = (place: number) => page.mouse.move(x + 8 + ((width - 16) * place) / 4, y + height / 2, { steps: 6 });
  await to(0);
  await page.mouse.down();
  await to(3);
  await expect(lamp).toHaveValue('3', { timeout: ANSWER });
  await expect(panel.locator('.g-shadow-says')).not.toContainText('La forme est remplie');
  await to(1);
  await page.mouse.up();
  await expect(lamp).toHaveValue('1', { timeout: ANSWER });
  await keys('La lampe', 'ArrowRight', 2);
  await filled();
  await tap('Continuer', 'Le carnet tombé');
  await go('Derrière l’écran');
  await tap('L’écran, de ce côté');
  await go('La scène');
  await tap('L’ardoise');
  // Each letter turns until it is the right one.
  for (const [slot, letter] of ['T', 'O', 'I'].entries()) {
    const dial = panel.locator('.n-dials > *').nth(slot);
    for (let tries = 0; tries < 3 && !(await dial.locator('strong').textContent())?.includes(letter); tries++) await dial.getByRole('button').last().tap({ timeout: ANSWER });
  }
  await tap('Essayer');
  await go('La réserve');
  await tap('Soulever une affiche', 'Pré-Long', 'Essayer');
  await go('La cabine des lampes');
  // The bag is at its fullest: it scrolls, and the help stays in sight.
  await expect(panel.locator('.n-tool').last()).toBeInViewport({ ratio: 1, timeout: ANSWER });
  await tap('Le panneau', 'Les sacs');
  await panel.locator('.n-thing', { hasText: 'La manivelle' }).tap();
  await tap('La grande roue', 'Lâcher des cordes');
  for (const rope of ['Corde 2', 'Corde 3']) await panel.getByRole('spinbutton', { name: rope }).tap();
  await tap('Essayer', 'Les deux lampes');
  await keys('L’assiette', 'ArrowLeft', 2);
  await keys('L’éventail', 'ArrowLeft', 2);
  await filled();
  await tap('Continuer', 'Le cadran, dehors', 'L’affiche neuve', 'La boîte à aiguille');
  for (let i = 0; i < 6; i++) await tap('Suivant');
  await tap('Essayer');
  await go('Derrière l’écran');
  await tap('La grosse lampe', 'Ouvrir le parapluie', 'Le retourner');
  await filled();
  await tap('Continuer', 'Dire oui à Filoche', 'Celle qui fait rire', 'Le soleil', 'COUCOU', 'Voir mon résultat');
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
};

export default play;
