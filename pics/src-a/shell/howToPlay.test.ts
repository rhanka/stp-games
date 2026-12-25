// The rules of a game that has no tutorial, for a finger and for a keyboard.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { inputKind } from '../core/words';
import { installPage, page } from './testPage';

installPage();
const { HowToPlay } = await import('./HowToPlay');
afterEach(() => act(() => render(null, page.root as unknown as Element)));

it('changes its words as soon as the player uses something else', async () => {
  const module: GameModule = {
    meta: {
      id: 'demo', title: 'Démo', summary: '', learning: '', players: 1, view: { width: 1, height: 1 },
      rules: ['Un but.', ['Touche.', 'Presse Entrée.'], ['', 'Au clavier : X.']],
    },
    create: () => ({ status: signal(''), score: signal(null), outcome: signal(null), input() {}, update() {}, render() {}, dispose() {} }),
  };
  inputKind.value = 'touch';
  await act(() => render(h(HowToPlay, { module, view: undefined, playLabel: 'Jouer', onPlay() {}, onLeave() {} }), page.root as unknown as Element));
  const rules = () => page.root.querySelectorAll('li').map(({ textContent }) => textContent);
  expect(rules()).toEqual(['Un but.', 'Touche.']);
  await act(() => void (inputKind.value = 'keys'));
  expect(rules()).toEqual(['Un but.', 'Presse Entrée.', 'Au clavier : X.']);
  await act(() => void (inputKind.value = 'touch'));
  expect(rules()).toEqual(['Un but.', 'Touche.']);
});
