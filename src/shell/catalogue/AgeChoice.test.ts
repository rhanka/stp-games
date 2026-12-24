// The row of ages on the first page: not there before the cards, and what is said after a touch.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameCard } from './card';
import { all, installPage, page } from '../testPage';

beforeEach(() => {
  vi.resetModules();
  installPage();
});
afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  vi.unstubAllGlobals();
});

it('keeps its place until the cards are here, then says each choice, the way back to all the games too', async () => {
  const { AgeChoice } = await import('./AgeChoice');
  const { chosenAge } = await import('./age');
  const games = (['3-6', '7-10', '7-10'] as const).map((age, index): GameCard => ({ meta: { id: `g${index}`, title: `Jeu ${index}`, summary: '', learning: '', players: 1, look: { ages: [age] } } }));
  const show = (here: readonly GameCard[] | null) => act(() => render(h(AgeChoice, { games: here }), page.root as unknown as Element));
  const isToCome = () => all('fieldset')[0].getAttribute('class')!.includes('g-to-come');
  const said = () => all('p')[0].textContent;
  const touch = (index: number) => act(() => { all('input')[index].dispatchEvent(new Event('change')); });
  await show(null);
  expect([isToCome(), all('input').length, said()]).toEqual([true, 5, '']);
  await show(games);
  expect([isToCome(), said()]).toEqual([false, '']);
  await touch(2);
  expect([chosenAge.value, said()]).toEqual(['7-10', 'De 7 à 10 ans : 2 jeux.']);
  await touch(0);
  expect([chosenAge.value, said()]).toEqual([undefined, 'Tous les âges : 3 jeux.']);
});
