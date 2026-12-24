import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { ANSWER, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** The whole chapter with the finger and the keys, closed once on the way: each object is turned, opened, and gives a part to another one. */
const play: PlayFullRound = async ({ page, start }) => {
  test.setTimeout(TEST_LIMIT);
  const panel = page.locator('.n-panel');
  const tap = async (...names: string[]) => {
    for (const name of names) await panel.locator('.g-bench-turn, .n-steps, .n-spots, .n-sheet').getByRole('button', { name, exact: false }).last().tap({ timeout: ANSWER });
  };
  const thing = (name: string) => panel.locator('.g-bench-things button', { hasText: name }).tap({ timeout: ANSWER });
  const go = (name: string) => panel.locator('.n-place', { hasText: name }).tap({ timeout: ANSWER });
  const hold = (name: string) => panel.locator('.n-thing', { hasText: name }).tap({ timeout: ANSWER });
  /** The object itself has the keyboard. */
  const turn = async (key: string, times = 1) => {
    await panel.locator('.g-bench-view').focus();
    for (let i = 0; i < times; i++) await page.keyboard.press(key);
  };
  await start();
  await tap('Entrer');
  await turn('ArrowRight', 2);
  await tap('L’étiquette');
  for (const name of ['Le testeur', 'Le téléphone', 'La magnéto', 'Le voyant']) {
    await thing(name);
    await turn('ArrowLeft', 2);
    await tap('La gravure');
  }
  await thing('La boîte à outils');
  await tap('Les quatre roulettes');
  for (const [wheel, times] of [1, 9, 2, 7].entries()) for (let i = 0; i < times; i++) await panel.locator('.n-dials > *').nth(wheel).getByRole('button').first().tap({ timeout: ANSWER });
  await tap('Essayer');
  await thing('Le testeur');
  await turn('ArrowRight', 2);
  await tap('La vis de gauche', 'La vis de droite', 'Le couvercle');

  await page.getByRole('button', { name: 'Pause', exact: true }).tap();
  await page.reload();
  const resume = page.getByRole('button', { name: 'Reprendre' });
  await resume.waitFor({ timeout: ANSWER });
  await settled(page);
  await resume.tap({ timeout: ANSWER });
  await expect(panel.locator('.n-place[aria-current]')).toHaveText('L’établi', { timeout: ANSWER });

  await thing('Le testeur');
  await turn('ArrowRight', 2);
  await tap('Le tube de verre');
  await turn('ArrowRight');
  await tap('La petite plaque');
  await turn('ArrowRight');
  await tap('La plaque');
  await thing('Le téléphone');
  await turn('ArrowRight');
  await hold('La pince');
  await tap('La goupille', 'La manivelle');
  await thing('La magnéto');
  await turn('ArrowLeft');
  await tap('La trappe');
  await hold('Le fusible');
  await tap('Les deux pinces');
  await turn('ArrowRight', 2);
  await hold('La manivelle');
  await tap('L’axe carré', 'Tourner la manivelle', 'Reprendre la manivelle');
  await thing('Le voyant');
  await tap('Le globe rouge', 'La petite ampoule');
  await go('Le hall');
  await tap('La règle', 'Le registre');
  await hold('L’ampoule');
  await tap('Le trou sans lampe', 'Les câbles');
  for (const name of ['K2', 'E4']) await panel.locator('.n-options').getByRole('button', { name, exact: true }).tap({ timeout: ANSWER });
  await tap('Essayer');
  await go('L’établi');
  await thing('Le téléphone');
  await turn('ArrowRight');
  await hold('La manivelle');
  await tap('L’axe du téléphone');
  await turn('ArrowLeft');
  await tap('Le combiné');
  await panel.getByRole('button', { name: 'Voir mon résultat' }).tap({ timeout: ANSWER });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
};

export default play;
