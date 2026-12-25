// The whole story by the buttons of the page, without its look: play.e2e.ts does it in a browser.
import { h, render } from 'preact';
import { expect, it } from 'vitest';
import { tell } from '../../core/i18n';
import { createSession, type SessionState } from '../../core/session';
import { all, click, installPage, page } from '../../shell/testPage';

installPage();
const { default: module } = await import('./index');
const { default: more } = await import('./laterGestures');
const { default: later } = await import('./later');
/** The game with what comes later, as the page brings it, once `coming` is over. */
const withRest = (coming: Promise<void> = Promise.resolve()) => ({ ...module, later: async () => {
  await coming;
  tell('bac-endormi/gestures', more);
  return later;
} });
const untied = (text: string) => text.replaceAll('\u00a0', ' ');
const settle = () => new Promise((resolve) => setTimeout(resolve, 1));
const press = async (...names: string[]) => {
  for (const name of names) {
    const found = all('button').filter((button) => untied(button.getAttribute('aria-label') ?? button.textContent).startsWith(name));
    if (!found.length) throw new Error(`No "${name}" in: ${untied(page.root.textContent)}`);
    click(found.at(-1)!);
    await settle();
  }
};
/** Opens the round kept at this position, before the rest has come, and the question that needs it. */
async function resume(position: string, question: string, control: string) {
  render(null, page.root as unknown as Element);
  let end = () => {};
  const made = withRest(new Promise((resolve) => { end = resolve; }));
  let asked = 0;
  const session = createSession({ ...made, later: () => { asked++; return made.later(); } });
  session.start({}, position);
  if (session.state.value.phase !== 'playing') throw new Error(session.state.value.phase);
  const { panel, chapter } = session.state.value.game;
  expect(asked, 'asked for at once').toBe(1);
  render(h(panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  await press(question);
  expect(untied(page.root.textContent)).toContain('La suite arrive');
  const { count } = chapter!.value;
  for (let i = 0; i < 180; i++) session.tick(1 / 60);
  expect(chapter!.value.count).toBe(count);
  end();
  await settle();
  await settle();
  expect(['ol', 'button'].flatMap((tag) => all(tag)).some((one) => (one.getAttribute('class') ?? '').split(' ').includes(control)), control).toBe(true);
  render(null, page.root as unknown as Element);
}

it('goes from the first page to the lanterns, with one mistake on the way', async () => {
  const session = createSession(withRest());
  session.start({});
  const { state } = session;
  if (state.value.phase !== 'playing') throw new Error(state.value.phase);
  const { panel, chapter, saves } = state.value.game;
  const kept: string[] = [];
  render(h(panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  await press('Courir au ponton', 'La bâche verte', 'Les canards', 'Continuer', 'Les marches', 'Continuer', 'Sous le saule', 'Le tronc gravé');
  // The light goes over the two carvings, as a finger moves it.
  for (const [x, y] of [[111, 100], [237, 110]]) {
    session.input({ type: 'pointer', phase: 'down', x, y });
    session.input({ type: 'pointer', phase: 'up', x, y });
  }
  await settle();
  await press('Continuer', 'La cabane du treuil', 'La fenêtre', 'Continuer', 'L’affiche', 'Continuer');
  await press('Le vieux four', 'Les gants du boulanger', 'La manivelle', 'La cheville en bois');
  expect(untied(page.root.textContent)).toContain('La manivelle réparée');
  kept.push(saves!.value);
  await press('Le mât', 'Essayer');
  expect(untied(page.root.textContent)).toContain('Pénalité : 1 min');
  await press('le soleil : Monter', 'l’oiseau : Monter', 'l’oiseau : Monter', 'Essayer');
  await press('La cabane du treuil', 'La manivelle réparée', 'Le treuil', ...Array<string>(12).fill('Tourner'));
  await press('Le ponton', 'Le cadenas', ...Array<string>(3).fill('Canards : Suivant'), ...Array<string>(2).fill('Nénuphars : Suivant'), ...Array<string>(4).fill('Marches : Suivant'), 'Essayer');
  await press('Faire monter la fanfare', 'Gus et Lili', 'La cloche peinte', 'Continuer', 'L’arrière du bac', 'Rosa et Omar', 'L’avant du bac', 'Les bancs', 'Lili et sa flûte', 'Essayer');
  await press('L’arrière du bac');
  kept.push(saves!.value);
  await press('La cloche', 'DOOONG', 'ding', 'ding', 'DOOONG', 'Essayer');
  expect(chapter!.value.name).toBe('Le bac est réveillé');
  await press('Voir mon résultat');
  const end = state.value as SessionState;
  if (end.phase !== 'ended') throw new Error(end.phase);
  expect(end.outcome.result).toBe('won');
  expect(untied(end.outcome.message)).toBe('Rang Comète. Temps : 1:00. Pénalités : 1 min. Aides : 0.');
  await resume(kept[0], 'Le mât', 'n-order');
  await resume(kept[1], 'La cloche', 'n-ring');
  render(null, page.root as unknown as Element);
});
