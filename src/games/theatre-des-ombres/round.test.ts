// The whole story at both levels and in both languages, by the buttons of the page, without its look: play.e2e.ts does it in a browser.
// The names below are the French ones. In English, a name is what the story and the walls say beside it.
import { h, render } from 'preact';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { LANGUAGES, type Language } from '../../core/i18n';
import { all, click, installPage, page } from '../../shell/testPage';
import scenario from './scenario.json';
import { elephant as firstWall } from './stages';
import { walls } from './walls';

installPage();
vi.stubGlobal('matchMedia', () => ({ matches: true }));
/** The page keeps its language all its life: each one has its own modules. */
async function load(language: Language) {
  vi.resetModules();
  const { speak, tell } = await import('../../core/i18n');
  speak(language);
  const { createSession } = await import('../../core/session');
  const { default: module } = await import('./index');
  const { default: more } = await import('./laterGestures');
  const { default: later } = await import('./later');
  const made = { ...module, later: async () => {
    tell('theatre-des-ombres/gestures', more);
    return later;
  } };
  return () => createSession(made);
}
let spoken: Language = 'fr';
let newSession: Awaited<ReturnType<typeof load>>;

const CONTROLS: readonly (readonly [string, string])[] = [
  ['Essayer', 'Try'], ['Continuer', 'Continue'], ['Suivant', 'Next'], ['Voir mon résultat', 'See my result'], ['La forme est remplie.', 'The shape is filled.'],
];
const pairsOf = (value: unknown): (readonly [string, string])[] => {
  if (typeof value !== 'object' || value === null) return [];
  const { fr, en } = value as Record<string, unknown>;
  return typeof fr === 'string' && typeof en === 'string' ? [[fr, en]] : Object.values(value).flatMap(pairsOf);
};
const PAIRS = [...CONTROLS, ...pairsOf(scenario), ...pairsOf([firstWall, walls])];
/** What a French name may be on the page: the shortest text that begins with it comes first. */
const inPage = (name: string): string[] => {
  if (spoken === 'fr') return [name];
  const [thing, button] = name.split(' : ');
  if (button) return inPage(thing).flatMap((one) => inPage(button).map((two) => `${one} : ${two}`));
  const found = PAIRS.filter(([fr]) => untied(fr).startsWith(name)).sort(([one], [two]) => one.length - two.length).map(([, en]) => untied(en));
  if (!found.length) throw new Error(`No English for "${name}"`);
  return [...new Set(found)];
};
const untied = (text: string) => text.replaceAll('\u00a0', ' ');
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));
const isNamed = (label: string | null | undefined, name: string) => inPage(name).some((one) => untied(label ?? '').startsWith(one));
const named = (tag: string, name: string) => inPage(name).flatMap((wanted) => all(tag).filter((one) => untied(one.getAttribute('aria-label') ?? one.textContent).startsWith(wanted)).at(-1) ?? [])[0];
const press = async (...names: string[]) => {
  for (const name of names) {
    const found = named('button', name);
    if (!found) throw new Error(`No "${name}" in: ${untied(page.root.textContent)}`);
    click(found);
    await settle();
  }
};
/** The keys on a thing that turns. */
const turn = async (name: string, key: string, times: number) => {
  for (let i = 0; i < times; i++) {
    const thing = all('div').find((one) => isNamed(one.getAttribute('aria-label'), name))!;
    thing.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { key }));
    await settle();
  }
};
const slide = async (name: string, place: number) => {
  const range = all('label').find((one) => isNamed(one.textContent, name))!.querySelector('input')!;
  range.value = String(place);
  range.dispatchEvent(new Event('input'));
  await settle();
  range.dispatchEvent(new Event('change'));
  await settle();
};
const says = (name: string) => inPage(name).some((one) => untied(page.root.textContent).includes(one));

async function open(niveau: string, position?: string) {
  render(null, page.root as unknown as Element);
  const session = newSession();
  session.start({ niveau, chrono: 'non' }, position);
  const state = session.state.value;
  if (state.phase !== 'playing') throw new Error(state.phase);
  render(h(state.game.panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  return { session, round: state.game };
}

/** Up in its row, one place at a time, until `above` others are over it. */
async function raise(name: string, above: number) {
  const rows = () => all('li').filter((one) => one.querySelectorAll('button').length === 2);
  const at = () => rows().findIndex((one) => inPage(name).some((word) => untied(one.textContent).includes(word)));
  for (let tries = 0; tries < 6 && at() > above; tries++) {
    click(rows()[at()].querySelectorAll('button')[0]);
    await settle();
  }
  expect(at(), name).toBe(above);
}
const inOrder = async (...names: string[]) => {
  for (const [i, name] of names.entries()) await raise(name, i);
};

const elephant = async () => {
  await press('La lampe', 'La toile');
  expect(says('La forme est remplie.')).toBe(false);
  await turn('La théière', 'ArrowRight', 2);
  await turn('Le tabouret', 'ArrowRight', 2);
  await slide('La lampe', 1);
  expect(says('La forme est remplie.')).toBe(true);
  await press('Continuer');
};
const boat = async () => {
  await press('La scène', 'La deuxième toile', 'La canne');
  expect(says('La forme est remplie.')).toBe(false);
  await press('La pancarte', 'Continuer');
};
/** The letters start at I. Then the word is read, the crank is put in its wheel and two ropes are let go. */
const wordAndRopes = async () => {
  await press('Derrière l’écran', 'L’écran, de ce côté', 'La scène', 'L’ardoise', '1 : Suivant', '1 : Suivant', '2 : Suivant', 'Essayer');
  await press('La cabine des lampes', 'Le panneau', 'Les sacs', 'La manivelle', 'La grande roue', 'Lâcher des cordes');
  await turn('Corde 2', 'Enter', 1);
  await turn('Corde 3', 'Enter', 1);
  await press('Essayer');
};
const lastWall = ['Derrière l’écran', 'La grosse lampe', 'Ouvrir le parapluie', 'Le retourner', 'Continuer', 'Dire oui à Filoche', 'Celle qui fait rire', 'Le soleil', 'COUCOU', 'Voir mon résultat'];

describe.each(LANGUAGES)('in %s', (language) => {
  beforeAll(async () => {
    spoken = language;
    newSession = await load(language);
  });

  it('goes through the whole story, and a round closed on the way opens again where it was', async () => {
    const first = await open('moyen');
    await elephant();
    await press('Le tuyau', 'Répondre dans le tuyau', 'Petit rond', 'Grand rond', 'Petit rond', 'Petit rond', 'Grand rond', 'Essayer');
    expect(says('La clé')).toBe(true);
    const { session } = await open('moyen', first.round.saves!.value);
    await press('La réserve', 'La clé', 'L’armoire', 'Les affiches par terre', 'Un coin de papier', 'L’étiquette du mur');
    await boat();
    await press('La réserve', 'Accrocher les affiches');
    await inOrder('Vaubrume', 'Montcaillou', 'Sablefin', 'Pré-Long', 'Toits-Bleus');
    await press('Essayer', 'Derrière l’écran', 'Les phrases au mur', 'Ranger les costumes');
    await inOrder('Le loup', 'La lune', 'Le pirate', 'Le roi');
    await press('Essayer', 'La scène', 'La troisième toile');
    await slide('La lampe', 3);
    await press('Continuer', 'Le carnet tombé', 'La réserve', 'Soulever une affiche', 'Pré-Long', 'Essayer');
    await wordAndRopes();
    await press('Les deux lampes');
    await slide('L’assiette', 2);
    await slide('L’éventail', 0);
    await press('Continuer', 'Le cadran, dehors', 'L’affiche neuve', 'La boîte à aiguille', ...Array<string>(6).fill('Heure : Suivant'), 'Essayer');
    expect(says('L’ampoule dorée')).toBe(true);
    await press(...lastWall);
    expect(session.state.value.phase).toBe('ended');
  });

  it('goes through the short story of the easy level', async () => {
    const { session } = await open('facile');
    await elephant();
    await press('Le tuyau', 'Répondre dans le tuyau', 'Grand rond', 'Petit rond', 'Petit rond', 'Grand rond', 'Essayer');
    await press('La réserve', 'La clé', 'L’armoire', 'Les affiches par terre', 'L’étiquette du mur');
    expect(says('Un coin de papier')).toBe(false);
    await boat();
    await press('La réserve', 'Accrocher les affiches');
    await inOrder('Vaubrume', 'Montcaillou', 'Sablefin', 'Toits-Bleus');
    await press('Essayer', 'Derrière l’écran', 'Les phrases au mur', 'Ranger les costumes');
    await inOrder('Le roi', 'Le loup', 'La lune');
    await press('Essayer', 'La scène', 'La troisième toile');
    await slide('La lampe', 3);
    await press('Continuer');
    expect(says('Le carnet tombé')).toBe(false);
    await wordAndRopes();
    expect(says('Les deux lampes')).toBe(false);
    await press(...lastWall);
    expect(session.state.value.phase).toBe('ended');
  });
});
