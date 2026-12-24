// The first page while the other cards are on their way: what it says when they do not come, and when they are all there.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { expect, it, vi } from 'vitest';
import type { GameCard } from './card';
import { firstPart } from './firstPart';
import { all, click, installPage, one, page } from '../testPage';

const cards: GameCard[] = Array.from({ length: 60 }, (_, index) => ({
  meta: { id: `g${index}`, title: `Jeu ${index}`, summary: 'Un résumé.', learning: 'Un savoir.', players: 1, categories: ['reflexion'], look: { since: `0.2.${index}` } },
}));
const arrival = vi.hoisted(() => ({ ask: vi.fn<() => Promise<unknown>>() }));
vi.mock('virtual:first-cards', () => ({ default: firstPart(cards) }));
vi.mock('./allCards', () => ({ allCards: null, fetchCards: () => arrival.ask() }));

installPage();
const { App } = await import('../App');
const { catalogue, loadCards } = await import('./cards');
const { fr } = await import('../loading/texts');

const buttons = () => all('button').map((button) => button.textContent).filter((label) => label === fr.retry || label === fr.reload);
/** The answer takes a few turns to reach the page. */
const again = () => act(async () => {
  click(one('button', fr.retry));
  await new Promise((resolve) => setTimeout(resolve, 20));
});
const show = () => act(() => render(h(App, { games: catalogue.value.cards, outline: catalogue.value.rows }), page.root as unknown as Element));

it('says that the other games have not come, offers to try again, then to load the page again, and says when they are all there', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  arrival.ask.mockRejectedValue(new Error('refused'));
  const focus = vi.fn();
  const find = vi.fn(() => ({ focus, setAttribute: () => {} }));
  Object.assign(document, { querySelector: find, body: null }); // no focus: that of the page
  await show();
  expect(page.root.textContent).not.toContain(fr.othersMissed);
  // At the start, and by a page opened meanwhile: one request, one refusal.
  await act(async () => { await Promise.allSettled([loadCards(), loadCards()]); });
  expect(arrival.ask).toHaveBeenCalledOnce();
  await show();
  expect(page.root.textContent).toContain(fr.othersMissed);
  expect(buttons()).toEqual([fr.retry, fr.reload]);
  expect(page.root.textContent).toContain('Jeu 59'); // the first shelf can be used meanwhile

  await again();
  await show();
  expect(page.root.textContent).toContain(fr.othersStillMissed);
  expect(buttons()).toEqual([fr.reload, fr.retry]);

  // Whoever asks, the player or the page by itself: the button goes, and its focus with it.
  arrival.ask.mockResolvedValue(cards);
  one('button', fr.retry).focus();
  await act(() => loadCards());
  await new Promise((resolve) => setTimeout(resolve, 20)); // the focus follows once the button is gone
  await show();
  expect(catalogue.value.rows).toBeNull();
  expect(buttons()).toEqual([]);
  expect(find.mock.calls).toEqual([['.shelf h2']]); // the button had the focus: the player goes on from the shelves
  expect(focus).toHaveBeenCalledOnce();
  expect(page.root.textContent).toContain('Tous les jeux sont là : 60.');
});

it('says it on the first page when they came while the player was elsewhere, and once', async () => {
  const { takeArrival } = await import('./cards');
  expect(takeArrival()).toBe(false); // said above
  const { Shelf } = await import('./Shelf');
  catalogue.value = firstPart(cards);
  await act(() => loadCards());
  const said = async () => {
    await act(() => render(null, page.root as unknown as Element));
    await act(() => render(h(Shelf, { games: cards }), page.root as unknown as Element));
    return page.root.textContent.includes('Tous les jeux sont là : 60.');
  };
  expect([await said(), await said()]).toEqual([true, false]);
});
