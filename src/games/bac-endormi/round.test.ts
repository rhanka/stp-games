// The whole story by the buttons of the page, without its look: play.e2e.ts does it in a browser.
import { h, render } from 'preact';
import { expect, it } from 'vitest';
import { createSession, type SessionState } from '../../core/session';
import { all, click, installPage, page } from '../../shell/testPage';

installPage();
const { default: game } = await import('./index');

it('goes from the first page to the lanterns, with one mistake on the way', async () => {
  const untied = (text: string) => text.replaceAll('\u00a0', ' ');
  const settle = () => new Promise((resolve) => setTimeout(resolve, 1));
  const session = createSession(game);
  session.start({});
  const { state } = session;
  if (state.value.phase !== 'playing') throw new Error(state.value.phase);
  const { panel, chapter } = state.value.game;
  render(h(panel!, { act: session.act }), page.root as unknown as Element);
  await settle();
  const press = async (...names: string[]) => {
    for (const name of names) {
      const found = all('button').filter((button) => untied(button.getAttribute('aria-label') ?? button.textContent).startsWith(name));
      if (!found.length) throw new Error(`No "${name}" in: ${untied(page.root.textContent)}`);
      click(found.at(-1)!);
      await settle();
    }
  };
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
  await press('Le mât', 'Essayer');
  expect(untied(page.root.textContent)).toContain('Pénalité : 1 min');
  await press('le soleil : Monter', 'l’oiseau : Monter', 'l’oiseau : Monter', 'Essayer');
  await press('La cabane du treuil', 'La manivelle réparée', 'Le treuil', ...Array<string>(12).fill('Tourner'));
  await press('Le ponton', 'Le cadenas', ...Array<string>(3).fill('Canards : Suivant'), ...Array<string>(2).fill('Nénuphars : Suivant'), ...Array<string>(4).fill('Marches : Suivant'), 'Essayer');
  await press('Faire monter la fanfare', 'Gus et Lili', 'La cloche peinte', 'Continuer', 'L’arrière du bac', 'Rosa et Omar', 'L’avant du bac', 'Les bancs', 'Lili et sa flûte', 'Essayer');
  await press('L’arrière du bac', 'La cloche', 'DOOONG', 'ding', 'ding', 'DOOONG', 'Essayer');
  expect(chapter!.value.name).toBe('Le bac est réveillé');
  await press('Voir mon résultat');
  const end = state.value as SessionState;
  if (end.phase !== 'ended') throw new Error(end.phase);
  expect(end.outcome.result).toBe('won');
  expect(untied(end.outcome.message)).toBe('Rang Comète. Temps : 1:00. Pénalités : 1 min. Aides : 0.');
  render(null, page.root as unknown as Element);
});
