// The voice on the real page of a game: its button, its paper, its line in the settings.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import type { Session } from '../../core/session';
import { thoughtRect } from '../../games/ecris-et-hop/layout';
import { modules } from '../build/modules';
import type { Sound } from '../sound/sound';
import { all, click, installPage, one, page, submit } from '../testPage';

let shown: Session;
vi.mock('../GameCanvas', () => ({
  GameCanvas: ({ session, message }: { session: Session; message: preact.ComponentChildren }) => {
    shown = session;
    return h('div', {}, message);
  },
}));
vi.mock('../sound/sound', () => {
  const none = () => {};
  const sound: Sound = {
    open: none, setTension: none, go: none, rest: none, finish: none, close: none,
    releaseInstrument: none, effect: none, hold: none, touch: none, hide: none,
    lower: none, setPulse: none, beat: () => null,
  };
  return { sound };
});

installPage();
const said: string[] = [];
const cancel = vi.fn();
Object.assign(window, { speechSynthesis: { getVoices: () => [{ lang: 'fr-FR', localService: true }], speak: ({ text }: { text: string }) => said.push(text), cancel } });
vi.stubGlobal('SpeechSynthesisUtterance', class { text: string; constructor(text: string) { this.text = text; } });
const { GamePage } = await import('../GamePage');
const { settings } = await import('../sound/settings');
const { loadPart } = await import('../games');

/** As the site does: a game comes with its first part. */
const open = async (id: string) => {
  const { parts } = modules[id].meta;
  if (parts?.first) await loadPart(id, parts.first);
  await act(() => render(h(GamePage, { module: modules[id], games: [] }), page.root as unknown as Element));
};
beforeEach(() => {
  vi.useFakeTimers();
  said.length = 0;
  cancel.mockClear();
});
afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  vi.useRealTimers();
});
const play = () => act(() => {
  window.dispatchEvent(Object.assign(new Event('click'), { detail: 1 }));
  submit();
});

it('explains Écris, et hop ! at its start, says the task of the moment again, and stops when the page is left', async () => {
  await open('ecris-et-hop');
  await play();
  expect(said).toEqual([modules['ecris-et-hop'].voice!.start.fr[0]]);
  const paper = () => all('button').filter((button) => button.getAttribute('class') === 'g-paper');
  expect(paper()[0].textContent).toContain(modules['ecris-et-hop'].voice!.start.fr.join(' '));
  await act(() => { click(paper()[0]); });
  expect(paper()).toEqual([]);

  await act(() => { click(one('button', 'Écouter')); });
  const state = shown.state.value;
  const task = 'game' in state ? state.game.task!().fr : [];
  expect(said.at(-1)).toBe(task[0]);
  expect(paper()[0].textContent).toContain(task.join(' '));

  cancel.mockClear();
  await act(() => { shown.pause(); });
  expect(cancel).toHaveBeenCalledOnce();
  expect(all('label').filter((label) => label.textContent === 'Voix')).toHaveLength(1);
  await act(() => { click(one('button', 'Reprendre')); });
  await act(() => { click(one('button', 'Écouter')); });
  cancel.mockClear();
  await act(() => render(null, page.root as unknown as Element));
  expect(cancel).toHaveBeenCalledOnce();
});

it('goes on while the first touch on the bubble opens it, and stops at the second one, as for any act', async () => {
  await open('ecris-et-hop');
  await play();
  const paper = () => all('button').filter((button) => button.getAttribute('class') === 'g-paper');
  await act(() => { click(one('button', 'Écouter')); });
  const { x, y, width, height } = thoughtRect(null);
  const touch = () => act(() => {
    for (const phase of ['down', 'up'] as const) shown.input({ type: 'pointer', phase, x: x + width / 2, y: y + height / 2 });
  });
  const saidOfGame = () => (shown.state.value as { game: GameInstance }).game.status.value;
  const before = saidOfGame();
  cancel.mockClear();
  await touch();
  expect(saidOfGame()).not.toBe(before);
  expect([cancel.mock.calls.length, paper().length]).toEqual([0, 1]);
  await touch();
  expect([cancel.mock.calls.length, paper().length]).toEqual([1, 0]);
});

it.each([[568, 320], [740, 360], [360, 640]])('plays Avant la pluie with the first touch, which also closes the words that lie over the garden: %d x %d', async (width, height) => {
  const { matchMedia } = window;
  Object.assign(window, { matchMedia: (query: string) => ({
    ...matchMedia(query), matches: query.includes('max-height') && height <= Number(/max-height: (\d+)px/.exec(query)![1]) && query.includes('landscape') === width > height,
  }) });
  await open('avant-la-pluie');
  await play();
  const paper = () => all('button').filter((button) => button.getAttribute('class') === 'g-paper').length;
  const game = () => (shown.state.value as unknown as { game: GameInstance & { centre(place: number): { x: number; y: number } } }).game;
  expect(paper()).toBe(1);
  const before = game().saves!.value;
  // The round of the case before goes on: a place that still has its toy.
  const place = before === '' ? 0 : before.split('/')[1].search(/[a-g]/);
  await act(() => {
    for (const phase of ['down', 'up'] as const) shown.input({ type: 'pointer', phase, ...game().centre(place) });
  });
  expect(game().saves!.value).not.toBe(before);
  expect(paper()).toBe(height === 320 ? 0 : 1);
  Object.assign(window, { matchMedia });
});

it('is silent once the whole sound is off, and its button says so', async () => {
  settings.toggleAll();
  await open('ecris-et-hop');
  await play();
  await act(() => { click(one('button', 'Écouter')); });
  expect(said).toEqual([]);
  expect(one('button', 'Écouter').textContent).toContain('La voix est coupée dans les réglages.');
  settings.toggleAll();
});

it('leaves a game without a voice as it was', async () => {
  await open('serpent');
  expect(all('label').filter((label) => label.textContent.includes('Voix'))).toEqual([]);
  await play();
  expect(all('button').filter((button) => button.textContent.includes('Écouter'))).toEqual([]);
});
