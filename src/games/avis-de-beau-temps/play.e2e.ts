import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { ANSWER, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import type { Scenario, Step } from '../../narrative/format';
import data from './scenario.json' with { type: 'json' };

const scenario = data as unknown as Scenario;
const nameOf = (id: string) => scenario.facts[id].name!.fr;
const placeOf = (id: string) => scenario.scenes.find((scene) => scene.steps?.some((step) => step.id === id))!;

/** What is done, in order. Two things joined by `+` are put together. The weather of a step is opened before it. */
const PATH = [
  'lire-consigne', 'lire-faire-part', 'voir-bocaux', 'lire-registre', 'voir-affiche', 'bocaux', 'soulever-etiquettes',
  'ecouter-girouettes', 'parler-barnabe', 'voir-porte-toit', 'voir-bottes', 'voir-vitre', 'porte-froide',
  'prendre-moufles', 'frotter-plaque', 'fouiller-caisse', 'demi-calque-gauche+demi-calque-droite', 'prendre-gel', 'monter-sur-la-glace', 'prendre-averse', 'compter-fleurs', 'porte-cartes',
  'voir-carte', 'soulever-cartes', 'lire-bulletin', 'lire-releve', 'poser-calque', 'aligner-calque', 'mot-juste', 'comprendre', 'promettre',
  'porte-toit', 'prendre-bocal', 'prendre-lunettes', 'regarder-nord', 'regarder-sud', 'prendre-soleil', 'chauffer-faire-part', 'sortir-orage',
  'charger-orage', 'viser', 'programme', 'lancer',
];

/** The whole watch, with a stop once the story has turned: the page has to find its second part again. */
const play: PlayFullRound = async ({ page, start }) => {
  test.setTimeout(TEST_LIMIT * 2);
  const panel = page.locator('.n-panel');
  const sheet = panel.locator('.n-sheet');
  const named = (name: string) => sheet.getByRole('button', { name, exact: true });
  const goOn = () => named('Continuer').tap({ timeout: ANSWER * 2 });

  const answer = async ({ look, slots, answer: right, words, at }: NonNullable<Step['ask']>) => {
    const told = (option: string) => words?.[option]?.fr ?? option;
    if (look === 'dials') {
      for (const [index, slot] of slots.entries()) {
        const face = sheet.getByRole('spinbutton').nth(index);
        for (let i = 0; i < 12 && (await face.getAttribute('aria-valuetext')) !== told(right[slot.id]); i++) await face.press('ArrowUp');
      }
    } else if (look === 'beats') for (const slot of slots) await sheet.locator('.n-ring', { hasText: told(right[slot.id]) }).tap();
    else if (look === 'trace') {
      // In one movement, as a finger does it.
      const { x, y, width } = (await sheet.locator('.n-points').boundingBox())!;
      for (const [index, slot] of slots.entries()) {
        const [dx, dy] = at![right[slot.id]];
        await page.mouse.move(x + (width * dx) / 100, y + (width * dy) / 100, { steps: index ? 6 : 1 });
        if (!index) await page.mouse.down();
      }
      await page.mouse.up();
    } else if (look === 'overlay') {
      for (const [slot, name] of [['glisse', 'Vers la droite'], ['monte', 'Vers le bas'], ['tourne', 'Tourner la feuille']] as const) {
        for (let i = slots.find(({ id }) => id === slot)!.options!.indexOf(right[slot]); i > 0; i--) await named(name).tap();
      }
    } else {
      for (const [index, slot] of slots.entries()) {
        if (slots.length > 1) await sheet.locator('.n-piece').nth(index).tap();
        await sheet.locator('.n-option').getByText(told(right[slot.id]), { exact: true }).tap();
      }
    }
    await named('Essayer').tap();
  };

  await start();
  await panel.getByRole('button', { name: 'Courir voir' }).tap({ timeout: ANSWER });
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
    if (step.air) {
      const air = panel.getByRole('button', { name: nameOf(step.air), exact: true });
      if ((await air.getAttribute('aria-pressed')) !== 'true') await air.tap({ timeout: ANSWER });
      await expect(air).toHaveAttribute('aria-pressed', 'true');
    }
    if (step.uses) await panel.locator('.n-thing', { hasText: nameOf(step.uses[0]) }).tap({ timeout: ANSWER });
    await panel.locator(`.n-step[data-id="${id}"]`).tap({ timeout: ANSWER });
    if (move?.kind === 'look') await goOn();
    else if (move?.kind === 'listen') {
      await sheet.locator('.n-options .n-main').tap();
      await goOn();
    } else if (move?.kind === 'move') {
      await sheet.locator('.n-guide').focus();
      for (const [key, count] of [['ArrowLeft', 9], ['ArrowRight', 18]] as const) for (let i = 0; i < count; i++) await page.keyboard.press(key);
      await goOn();
    } else if (typeof move?.right === 'object') for (let i = 0; i < (move.right as { turns: number }).turns * 4; i++) await named('Tourner').tap();
    if (step.ask) await answer(step.ask);
    await expect(sheet).toHaveCount(0, { timeout: ANSWER });
    if (id !== 'promettre') continue;
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    await page.reload();
    const resume = page.getByRole('button', { name: 'Reprendre' });
    await resume.waitFor({ timeout: ANSWER });
    await settled(page);
    await resume.tap({ timeout: ANSWER });
    await expect(panel.locator('.n-place[aria-current]')).toHaveText('La verrière', { timeout: ANSWER });
  }
  await panel.getByRole('button', { name: 'Voir mon résultat' }).tap({ timeout: ANSWER });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
};

export default play;
