// The whole chapter by the buttons of the page, without its look: play.e2e.ts does it in a browser.
import { h, render } from 'preact';
import { expect, it, vi } from 'vitest';
import { tell } from '../../core/i18n';
import { createSession } from '../../core/session';
import { all, click, installPage, page } from '../../shell/testPage';

installPage();
vi.stubGlobal('matchMedia', () => ({ matches: true }));
vi.mock('../../bench/View', () => ({ View: () => null }));
const { default: module } = await import('./index');
const { default: more } = await import('./laterGestures');
const { default: later } = await import('./later');
const untied = (text: string) => text.replaceAll('\u00a0', ' ');
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));
const says = () => untied(page.root.textContent);
const press = async (...names: string[]) => {
  for (const name of names) {
    const found = all('button').filter((one) => untied(one.getAttribute('aria-label') ?? one.textContent).startsWith(name)).at(-1);
    if (!found) throw new Error(`No "${name}" in: ${says()}`);
    click(found);
    await settle();
  }
};

async function open(gestures: object, position?: string) {
  render(null, page.root as unknown as Element);
  const session = createSession({ ...module, later: async () => {
    tell('station-muette/gestures', gestures);
    return later;
  } });
  session.start({ chrono: 'non' }, position);
  const state = session.state.value;
  if (state.phase !== 'playing') throw new Error(state.phase);
  render(h(state.game.panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  return { session, round: state.game };
}
const [BACK, RIGHT, LEFT] = [['Tourner à droite', 'Tourner à droite'], ['Tourner à droite'], ['Tourner à gauche']];
const wheels = ['Première : Suivant', ...Array<string>(9).fill('Deuxième : Suivant'), 'Troisième : Suivant', 'Troisième : Suivant', ...Array<string>(7).fill('Quatrième : Suivant')];

it('goes through the chapter by turning the objects, and finds them again as they were', async () => {
  const first = await open(more);
  await press('Entrer', 'La boîte à outils', ...BACK, 'L’étiquette');
  for (const thing of ['Le testeur', 'Le téléphone', 'La magnéto', 'Le voyant']) await press(thing, ...BACK, 'La gravure');
  await press('La boîte à outils', 'Les quatre roulettes', ...wheels, 'Essayer');
  expect(says()).toContain('Il reste deux outils');
  await press('Le testeur', ...BACK, 'La vis de gauche', 'Le couvercle');
  expect(says()).toContain('Deux vis le tiennent');
  const { session } = await open(more, first.round.saves!.value);
  await press('Le testeur', ...BACK);
  expect(all('button').some((one) => untied(one.textContent).startsWith('La vis de gauche'))).toBe(false);
  await press('La vis de droite', 'Le couvercle', 'Le tube de verre', 'Tourner à droite', 'La petite plaque', 'Tourner à droite', 'La plaque');
  await press('Le téléphone', ...RIGHT, 'La pince', 'La goupille', 'La manivelle');
  await press('La magnéto', ...LEFT, 'La trappe', 'Le fusible', 'Les deux pinces', ...BACK, 'La manivelle', 'L’axe carré', 'Tourner la manivelle', 'Reprendre la manivelle');
  await press('Le voyant', 'Le globe rouge', 'La petite ampoule');
  await press('Le hall', 'La règle', 'Le registre', 'L’ampoule', 'Le trou sans lampe', 'Les câbles', 'K2', 'E4', 'Essayer');
  expect(says()).toContain('la ligne 4 est ouverte');
  await press('L’établi', 'Le téléphone', ...RIGHT, 'La manivelle', 'L’axe du téléphone', ...LEFT, 'Le combiné');
  expect(says()).toContain('Maud Kerrien');
  await press('Voir mon résultat');
  expect(session.state.value.phase).toBe('ended');
});

it('keeps the engraving of the cover to be read when the cover is taken away first', async () => {
  await open(more);
  await press('Entrer', 'La boîte à outils', 'Les quatre roulettes', ...wheels, 'Essayer');
  await press('Le testeur', ...BACK, 'La vis de gauche', 'La vis de droite', 'Le couvercle');
  expect(says()).toContain('Le couvercle s’enlève.');
  await press('La gravure');
  expect(says()).toContain('1961');
});

it('says all that can be done on the bench when its file has not come', async () => {
  await open({});
  await press('Entrer', 'L’étiquette');
  expect(says()).toContain('l’année du plus vieil appareil');
});
