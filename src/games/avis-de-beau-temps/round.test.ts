// The first act by the buttons of the page: the jars get their names, then the first weathers open and close.
import { h, render } from 'preact';
import { expect, it } from 'vitest';
import { createSession } from '../../core/session';
import { createRecordingRenderer } from '../../core/testing';
import type { Scenario } from '../../narrative/format';
import { VIEW } from '../../narrative/picture';
import { begin, easier, replyOf } from '../../narrative/rules';
import { all, click, installPage, page } from '../../shell/testPage';
import later, { FLOWERS } from './later';
import { FIT } from './Overlay';
import { JARS, pictures } from './pictures';
import data from './scenario.json';

installPage();
const { default: game } = await import('./index');
const untied = (text: string) => text.replaceAll('\u00a0', ' ').replaceAll('\u202f', ' ');
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));

it('names the jars, then opens one weather at a time in the whole house', async () => {
  const session = createSession({ ...game, later: async () => later });
  session.start({});
  const { value: state } = session.state;
  if (state.phase !== 'playing') throw new Error(state.phase);
  render(h(state.game.panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  const buttons = (name: string) => all('button').filter((button) => untied(button.getAttribute('aria-label') ?? button.textContent).startsWith(name));
  const press = async (...names: string[]) => {
    for (const name of names) {
      if (!buttons(name).length) throw new Error(`No "${name}" in: ${untied(page.root.textContent)}`);
      click(buttons(name).at(-1)!);
      await settle();
    }
  };
  await press('Courir voir');
  expect(buttons('Brume')).toHaveLength(0);
  await press('L’atelier des étiquettes', 'Le registre d’Isa', 'Le tas d’étiquettes');
  expect(untied(page.root.textContent)).toContain('il en retombe vingt');
  await press('La salle des bocaux', 'Observer les bocaux', 'Continuer', 'Remettre les noms');
  const { slots, answer, words } = data.scenes.flatMap(({ steps = [] }) => steps as { id: string; ask?: { slots: { id: string; label: { fr: string } }[]; answer: Record<string, string>; words: Record<string, { fr: string }> } }[]).find(({ id }) => id === 'bocaux')!.ask!;
  for (const { id } of slots) await press(words[answer[id]].fr);
  await press('Essayer');
  expect(untied(page.root.textContent)).toContain('dans ta poche');

  await press('Brume');
  expect(untied(page.root.textContent)).toContain('On l’entend ronfler');
  expect(buttons('Brume')[0].getAttribute('aria-pressed')).toBe('true');
  await press('Vent');
  expect(buttons('Brume')[0].getAttribute('aria-pressed')).toBe('false');
  await press('L’atelier des étiquettes', 'Le tas d’étiquettes');
  expect(untied(page.root.textContent)).toContain('toutes les étiquettes s’envolent');
  await press('Vent');
  expect(buttons('Vent')[0].getAttribute('aria-pressed')).toBe('false');
  render(null, page.root as unknown as Element);
});

it('draws every room under every weather, and gives no name to a jar before the player does', () => {
  const draw = (key: string, air: string | null, done: readonly string[] = []) => {
    const r = createRecordingRenderer(VIEW);
    ({ ...pictures, ...later } as typeof pictures)[key].draw(r, { has: (id) => done.includes(id), time: 60, air });
    return JSON.stringify(r.calls);
  };
  for (const key of ['entree', 'bocaux', 'atelier', 'verriere', 'chambre']) {
    const all = [null, ...JARS].map((air) => draw(key, air));
    expect(new Set(all).size, key).toBe(all.length);
  }
  expect(draw('cinq-bocaux', null)).not.toBe(draw('cinq-bocaux', null, ['bocaux']));
});

it('draws the flowers as the door counts them', () => {
  const { answer } = data.scenes.flatMap(({ steps = [] }) => steps as { id: string; ask?: { answer: Record<string, string> } }[]).find(({ id }) => id === 'porte-cartes')!.ask!;
  // Yellow, red, blue: the plate of the cold room gives this order.
  expect(['yellow', 'red', 'blue'].map((which) => String(FLOWERS.filter((one) => one === which).length))).toEqual(Object.values(answer));
});

it('lays the clear sheet where the story says that it fits', () => {
  const { slots, answer } = data.scenes.flatMap(({ steps = [] }) => steps as { id: string; ask?: { slots: { id: string; options: string[] }[]; answer: Record<string, string> } }[]).find(({ id }) => id === 'aligner-calque')!.ask!;
  const at = Object.fromEntries(slots.map(({ id, options }) => [id, options.indexOf(answer[id])]));
  expect(at).toEqual({ glisse: FIT.glisse - 1, monte: FIT.monte - 1, tourne: FIT.tourne });
});

it('asks one more thing of the player at the usual level than at the easy one', () => {
  const usual = data as unknown as Scenario;
  const easy = easier(usual)!;
  const answersOf = (one: Scenario) => Object.fromEntries(one.scenes.flatMap(({ steps = [] }) => steps).filter(({ ask }) => ask).map(({ id, ask }) => [id, Object.values(ask!.answer).join(' ')]));
  const [all, short] = [answersOf(usual), answersOf(easy)];
  // The song as it is heard, or from its end, as the night rules of the hall ask.
  expect(short['porte-toit']).toBe('grave aigu moyen moyen aigu');
  expect(all['porte-toit']).toBe(short['porte-toit'].split(' ').reverse().join(' '));
  expect({ ...all, 'porte-toit': '' }).toEqual({ ...short, 'porte-toit': '' });
  expect(easy.facts.consigne.text!.fr).not.toContain('envers');
  expect(usual.facts.consigne.text!.fr).toContain('envers');
  expect(easy.facts['bottes-dehors'].text!.fr).toContain('sa gauche, c’est ta droite');
  expect(usual.facts['bottes-dehors'].text!.fr).not.toContain('gauche');
  expect(game.meta.options!.map((option) => [option.id, option.default])).toEqual([['niveau', 'moyen'], ['chrono', 'oui']]);
});

it('gives Barnabé something new to say once he is cured', () => {
  const story = data as unknown as Scenario;
  const talk = story.scenes.flatMap(({ steps = [] }) => steps).find(({ id }) => id === 'parler-barnabe')!;
  const heard = (...log: string[]) => replyOf({ ...begin(story), log }, talk).map(({ fr }) => fr).join(' ');
  expect(heard('nuit')).toContain('rhume');
  expect(heard('nuit', 'sortir-orage')).toContain('léger');
  expect(heard('nuit', 'sortir-orage')).not.toContain('rhume');
});
