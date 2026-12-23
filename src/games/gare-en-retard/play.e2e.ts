import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { ANSWER, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import type { Scenario, Step } from '../../narrative/format';
import data from './scenario.json' with { type: 'json' };

const scenario = data as unknown as Scenario;
const nameOf = (id: string) => scenario.facts[id].name!.fr;
const placeOf = (id: string) => scenario.scenes.find((scene) => scene.steps?.some((step) => step.id === id))!;

/** What is done, in order. Two things joined by `+` are put together. */
const PATH = [
  'parler-ozanne', 'voir-barometre', 'ouvrir-boite', 'ecouter-radiateur', 'pousser-porte', 'lire-horaires',
  'prendre-aimant', 'prendre-avis', 'lire-ardoise', 'laine+aimant', 'grille', 'tasses',
  'voir-chevre', 'casiers', 'voir-autocollants', 'valise', 'telephone', 'voir-poinconneuse', 'bouton-annonce', 'escalier',
  'voir-portraits', 'lire-carnet', 'noms', 'volets', 'se-retourner', 'lire-reglement',
  'relire-barometre', 'demander-echarpe', 'trappe', 'collier', 'cle-voisine+echarpe',
  'lire-jauge', 'suivre-tuyaux', 'compteur', 'parler-yael', 'lire-signaux', 'lancer', 'vannes', 'guetter', 'signal',
  'rappel', 'voir-plan', 'tourner', 'mouchard', 'micro', 'sortir',
];
/** From where the thing hangs to where it goes, 12 units at a time; and how far to pull before the throw. */
const KEYS: Readonly<Record<string, readonly (readonly [string, number])[]>> = { grille: [['ArrowRight', 11], ['ArrowDown', 9]], lancer: [['ArrowLeft', 1], ['ArrowDown', 2]] };

/** The whole night, with a stop once the story has turned: the page has to find its second part again. */
const play: PlayFullRound = async ({ page, start }) => {
  test.setTimeout(TEST_LIMIT * 2);
  const panel = page.locator('.n-panel');
  const sheet = panel.locator('.n-sheet');
  const named = (name: string) => sheet.getByRole('button', { name, exact: true });
  const goOn = () => named('Continuer').tap({ timeout: ANSWER * 2 });

  const answer = async ({ ask, id }: Step) => {
    const { look, slots, answer: right, words, options } = ask!;
    const control = scenario.play!.moves?.[id]?.control;
    const told = (option: string) => words?.[option]?.fr ?? scenario.facts[option]?.name?.fr ?? option;
    if (look === 'dials') {
      for (const [at, slot] of slots.entries()) {
        const face = sheet.getByRole('spinbutton').nth(at);
        for (let i = 0; i < 12 && (await face.getAttribute('aria-valuetext')) !== told(right[slot.id]); i++) {
          if (control === 'taps') await face.tap();
          else await face.press('ArrowDown');
        }
        await expect(face).toHaveAttribute('aria-valuetext', told(right[slot.id]));
      }
    } else if (look === 'order') {
      for (const [at, slot] of slots.entries()) {
        const up = sheet.getByRole('button', { name: `${told(right[slot.id])} : Monter` });
        for (let i = 0; i < options!.length && !(await sheet.locator('.n-order li').nth(at).textContent())!.includes(told(right[slot.id])); i++) await up.tap();
      }
    } else if (look === 'beats') for (const slot of slots) await sheet.locator('.n-ring', { hasText: told(right[slot.id]) }).tap();
    else {
      for (const [at, slot] of slots.entries()) {
        await sheet.locator('.n-piece').nth(at).tap();
        await sheet.locator('.n-option').getByText(told(right[slot.id]), { exact: true }).tap();
      }
    }
    await named('Essayer').tap();
  };

  await start();
  await panel.getByRole('button', { name: 'Courir au quai' }).tap({ timeout: ANSWER });
  for (const id of PATH) {
    if (id.includes('+')) {
      for (const thing of id.split('+')) await panel.locator('.n-thing', { hasText: nameOf(thing) }).tap({ timeout: ANSWER });
      continue;
    }
    const place = placeOf(id);
    const step = place.steps!.find((one) => one.id === id)!;
    const move = scenario.play!.moves?.[id];
    const here = panel.locator('.n-place', { hasText: place.name!.fr });
    if ((await here.count()) && !(await here.getAttribute('aria-current'))) await here.tap({ timeout: ANSWER });
    if (step.uses) await panel.locator('.n-thing', { hasText: nameOf(step.uses[0]) }).tap({ timeout: ANSWER });
    await panel.locator(`.n-step[data-id="${id}"]`).tap({ timeout: ANSWER });
    if (move?.kind === 'look') await goOn();
    else if (move?.kind === 'listen') {
      await sheet.locator('.n-options .n-main').tap();
      await goOn();
    } else if (move?.kind === 'move') {
      await sheet.locator('.n-guide').focus();
      for (const [key, count] of KEYS[id]) for (let i = 0; i < count; i++) await page.keyboard.press(key);
      if (move.how === 'throw') await named('Lancer').tap();
      await goOn();
    } else if (typeof move?.right === 'object') for (let i = 0; i < (move.right as { turns: number }).turns * 4; i++) await named('Tourner').tap();
    if (step.ask) await answer(step);
    await expect(sheet).toHaveCount(0, { timeout: ANSWER });
    if (id !== 'lire-reglement') continue;
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await page.reload();
    const resume = page.getByRole('button', { name: 'Reprendre' });
    await resume.waitFor({ timeout: ANSWER });
    await settled(page);
    await resume.tap({ timeout: ANSWER });
    await expect(panel.locator('.n-place[aria-current]')).toHaveText(place.name!.fr, { timeout: ANSWER });
  }
  await panel.getByRole('button', { name: 'Voir mon résultat' }).tap({ timeout: ANSWER });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
};

export default play;
