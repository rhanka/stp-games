import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { ANSWER, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** The whole story: on the bank with the finger, with a stop at the oven, then on board with the keys, with a stop at the stern. */
const play: PlayFullRound = async ({ page, start }) => {
  test.setTimeout(TEST_LIMIT);
  const panel = page.locator('.n-panel');
  const named = (name: string) => panel.getByRole('button', { name, exact: false }).first();
  const tap = (name: string) => named(name).tap({ timeout: ANSWER });
  const go = (name: string) => panel.locator('.n-place', { hasText: name }).tap({ timeout: ANSWER });
  const look = async (name: string) => {
    await tap(name);
    await tap('Continuer');
  };
  /** Closes the page and opens the round again: what the next question needs has to come at once. */
  const again = async (place: string) => {
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await page.reload();
    const resume = page.getByRole('button', { name: 'Reprendre' });
    await resume.waitFor({ timeout: ANSWER });
    await settled(page);
    await resume.tap({ timeout: ANSWER });
    await expect(panel.locator('.n-place[aria-current]')).toHaveText(place, { timeout: ANSWER });
    // The page gives the focus to the board one frame later: a key pressed before that would go to the board.
    await expect(page.locator('.play-body canvas')).toBeFocused({ timeout: ANSWER });
  };
  await start();
  await tap('Courir au ponton');
  await tap('La bâche verte');
  await look('Les canards');
  await look('Les marches');
  await go('Sous le saule');
  await tap('Le tronc gravé');
  await panel.locator('.n-guide').focus();
  // From the middle of the picture to the sun, then to the bird.
  for (const [key, count] of [['ArrowUp', 2], ['ArrowLeft', 6], ['ArrowDown', 2], ['ArrowRight', 10]] as const) for (let i = 0; i < count; i++) await page.keyboard.press(key);
  await tap('Continuer');
  await go('La cabane du treuil');
  await look('La fenêtre');
  await look('L’affiche');
  await go('Le vieux four');
  await tap('Les gants du boulanger');

  await again('Le vieux four');

  for (const thing of [/manivelle/i, /cheville/i]) await panel.locator('.n-thing', { hasText: thing }).tap();
  await tap('Le mât');
  for (const flag of ['le soleil', 'l’oiseau', 'l’oiseau']) await tap(`${flag} : Monter`);
  await tap('Essayer');
  await go('La cabane du treuil');
  await panel.locator('.n-thing').first().tap();
  await tap('Le treuil');
  for (let i = 0; i < 12; i++) await tap('Tourner');
  await go('Le ponton');
  await tap('Le cadenas');
  for (const [dial, turns] of [['Canards', 3], ['Nénuphars', 2], ['Marches', 4]] as const) for (let i = 0; i < turns; i++) await tap(`${dial} : Suivant`);
  await tap('Essayer');

  const press = async (name: string) => {
    await named(name).focus();
    await page.keyboard.press('Enter');
  };
  await press('Faire monter la fanfare');
  await press('Gus et Lili');
  await press('La cloche peinte');
  await press('Continuer');
  await press('L’arrière du bac');
  await press('Rosa et Omar');
  await press('L’avant du bac');
  await press('Les bancs');
  await press('Lili et sa flûte');
  await press('Essayer');
  await press('L’arrière du bac');
  await again('L’arrière du bac');
  await press('La cloche');
  for (const stroke of ['DOOONG', 'ding', 'ding', 'DOOONG']) await press(stroke);
  await press('Essayer');
  await press('Voir mon résultat');
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.locator('#end-message')).toContainText('Rang');
};

export default play;
