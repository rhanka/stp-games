// What a round says while its flat view is on its way, in both languages.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameView, LateView, ShownView } from '../../core/contract';
import type { Session } from '../../core/session';
import { SILENCE } from '../../pwa/library';
import { all, click, installPage, one, page } from '../testPage';

const SAID = {
  fr: { loading: 'La vue 2D se charge…', long: ' C’est long, mais on attend encore.', trying: 'On réessaie à chaque retour de la connexion.', failed: 'La vue 2D n’a pas pu se charger. La partie t’attend.', again: 'Réessayer', stays: 'La vue 2D n’a pas pu se charger : le jeu reste en 3D.' },
  en: { loading: 'Loading the 2D view…', long: ' It is taking a while, but we are still waiting.', trying: 'We try again each time the connection is back.', failed: 'The 2D view could not be loaded. Your round is waiting for you.', again: 'Try again', stays: 'The 2D view could not be loaded: the game stays in 3D.' },
};

beforeEach(() => {
  vi.resetModules();
  installPage();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe.each(['fr', 'en'] as const)('in the language %s', (language) => {
  const said = SAID[language];
  async function setup(first: LateView | null) {
    (await import('../../core/i18n')).speak(language);
    const { HeldView, useLateNews } = await import('./HeldView');
    const { viewNews } = await import('../openView');
    const late = signal(first);
    const ask = vi.fn();
    const onFreed = vi.fn();
    const shown = signal<ShownView>(first?.held ? '2d' : 'both');
    // What a game does: src/games/flipper/index.ts.
    const show = (next: '2d' | '3d') => {
      late.value = null;
      shown.value = next;
    };
    const roundOf = (view: GameView) => ({ phase: 'playing', game: { view } });
    const view: GameView = { shown, moved: signal(false), turn() {}, show, late, ask };
    const state = signal<unknown>(roundOf(view));
    const session = { state } as unknown as Session;
    const Both = () => {
      useLateNews(view);
      return h(HeldView, { session, onFreed });
    };
    await act(() => render(h(Both, {}), page.root as unknown as Element));
    const wait = (time: number) => act(() => { vi.advanceTimersByTime(time); });
    const tell = (next: LateView | null) => act(() => { late.value = next; });
    const go = (next: ShownView) => act(() => { shown.value = next; });
    /** Another round, whose view is there. */
    const change = () => act(() => { state.value = roundOf({ ...view, late: signal(null) }); });
    return { ask, onFreed, viewNews, shown, wait, tell, go, change, text: () => page.root.textContent };
  }

  it('keeps the notice and the focus when the connection comes back and the view is asked for again by itself, once if the player was first', async () => {
    Object.assign((await import('./connection')).AGAIN, { least: 1000, most: 1000 });
    const { ask, wait, tell, text } = await setup({ phase: 'failed', held: true });
    ask.mockImplementation(() => void tell({ phase: 'coming', held: true }));
    const back = () => act(() => { window.dispatchEvent(new Event('online')); });
    one('button', said.again).focus();
    await back();
    await wait(1000);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(page.focused).toBe(one('button', said.again)); // the words and the button stay meanwhile
    expect([text().includes(said.failed), text().includes(said.trying)]).toEqual([true, true]);
    await tell({ phase: 'failed', held: true });
    expect([text().includes(said.failed), text().includes(said.trying)]).toEqual([true, true]); // the line stays between two tries
    await wait(10_000);
    await back();
    await act(() => { click(one('button', said.again)); });
    await tell({ phase: 'failed', held: true });
    await wait(10_000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('says that the view of a held round is on its way, then that it has not come, with a button to try again', async () => {
    const { ask, onFreed, viewNews, wait, tell, text } = await setup({ phase: 'coming', held: true });
    expect(text()).toBe(''); // most often it is there before anybody could read
    await wait(700);
    expect(text()).toBe(said.loading);
    await tell({ phase: 'failed', held: true });
    expect(text()).toContain(said.failed);
    expect(ask).not.toHaveBeenCalled();
    one('button', said.again).focus();
    await act(() => { click(one('button', said.again)); });
    expect(ask).toHaveBeenCalledTimes(1);
    await tell({ phase: 'coming', held: true });
    expect(text()).toBe(said.loading);
    expect(page.focused?.textContent).toBe(said.loading); // the button has gone, the focus stays in the notice
    expect(onFreed).not.toHaveBeenCalled();
    await tell(null);
    expect(text()).toBe('');
    expect(onFreed).toHaveBeenCalledTimes(1);
    expect(viewNews.value).toBeNull();
  });

  it('gives a request that hangs its time, then the button; an answer that still comes is taken', async () => {
    const { ask, onFreed, wait, tell, text } = await setup({ phase: 'coming', held: true });
    await wait(4000);
    expect(text()).toBe(said.loading);
    await wait(SILENCE - 4001);
    expect(text()).toBe(said.loading + said.long);
    await wait(1);
    expect(text()).toContain(said.failed);
    await act(() => { click(one('button', said.again)); });
    expect(ask).toHaveBeenCalledTimes(1);
    expect(text()).toBe(said.loading);
    await wait(SILENCE);
    expect(text()).toContain(said.failed);
    await tell(null);
    expect(text()).toBe('');
    expect(onFreed).toHaveBeenCalledTimes(1);
  });

  it('counts the time of a request that hangs once, however often the connection blinks', async () => {
    Object.assign((await import('./connection')).AGAIN, { least: 1000, most: 1000 });
    const { wait, text } = await setup({ phase: 'coming', held: true });
    for (let time = 0; time < SILENCE - 1000; time += 1000) {
      if (time % 5000 === 0) await act(() => { window.dispatchEvent(new Event('online')); });
      await wait(1000);
    }
    expect(text()).toBe(said.loading + said.long);
    await wait(1000);
    expect(text()).toContain(said.failed);
  });

  it('says its line once in a minute of tries that fail', async () => {
    Object.assign((await import('./connection')).AGAIN, { least: 300, most: 300, apart: 0 }); // the tries are 6 s apart here
    const { ask, wait, tell } = await setup({ phase: 'failed', held: true });
    ask.mockImplementation(() => void tell({ phase: 'coming', held: true }));
    const lines = new Set<unknown>();
    for (let time = 0; time < 60_000; time += 6000) {
      await act(() => { window.dispatchEvent(new Event('online')); });
      for (const part of [1000, 5000]) {
        await wait(part);
        for (const line of all('p')) if (line.getAttribute('role') === 'status') lines.add(line);
        if (part === 1000) await tell({ phase: 'failed', held: true });
      }
    }
    expect(ask.mock.calls.length).toBeGreaterThan(8);
    expect([...lines]).toHaveLength(1);
  });

  it('says its line for a try that is refused at once, and until the player asks', async () => {
    Object.assign((await import('./connection')).AGAIN, { least: 1000, most: 1000 });
    const { ask, wait, tell, text } = await setup({ phase: 'failed', held: true });
    expect(text()).not.toContain(said.trying);
    await act(() => { window.dispatchEvent(new Event('online')); });
    await wait(1000);
    expect(ask).toHaveBeenCalledTimes(1);
    await tell({ phase: 'failed', held: true });
    expect(one('p', said.trying).getAttribute('class')).toBeNull();
    await act(() => { click(one('button', said.again)); });
    await tell({ phase: 'coming', held: true });
    await tell({ phase: 'failed', held: true });
    expect(text()).toContain(said.failed);
    expect(text()).not.toContain(said.trying);
  });

  it('tries again behind the words when the connection comes back after a request without an answer, and gives that try its time', async () => {
    Object.assign((await import('./connection')).AGAIN, { least: 1000, most: 1000 });
    const { ask, wait, text } = await setup({ phase: 'coming', held: true });
    await wait(SILENCE);
    expect(text()).toContain(said.failed);
    const button = one('button', said.again);
    button.focus();
    await act(() => { window.dispatchEvent(new Event('online')); });
    await wait(1000);
    expect(ask).toHaveBeenCalledTimes(1);
    const line = one('p', said.trying);
    expect(line.getAttribute('class')).toBe('waiting');
    expect([text().includes(said.failed), page.focused]).toEqual([true, button]);
    await wait(SILENCE - 1);
    expect(line.getAttribute('class')).toBe('waiting');
    await wait(1);
    expect(line.getAttribute('class')).toBeNull();
    expect([one('p', said.trying), text().includes(said.failed)]).toEqual([line, true]);
  });

  it('leaves the focus alone when the player was elsewhere, goes to another round or leaves', async () => {
    const { onFreed, tell, change } = await setup({ phase: 'failed', held: true });
    await tell(null);
    await tell({ phase: 'failed', held: true });
    one('button', said.again).focus();
    await change();
    await act(() => render(null, page.root as unknown as Element));
    expect(onFreed).not.toHaveBeenCalled();
  });

  it('says it in the news of the view when the round goes on in 3D', async () => {
    const { viewNews, wait, tell } = await setup({ phase: 'coming', held: false });
    expect(viewNews.value).toBeNull();
    await wait(700);
    expect(viewNews.value).toBe(said.loading);
    await tell({ phase: 'failed', held: false });
    expect(viewNews.value).toBe(said.stays);
    expect(all('button')).toEqual([]);
    await tell({ phase: 'coming', held: false });
    await wait(700);
    await tell(null);
    expect(viewNews.value).toBeNull();
  });

  it('takes the news away once the player changes the view', async () => {
    const { viewNews, go } = await setup({ phase: 'failed', held: false });
    await go('3d');
    viewNews.value = said.stays;
    await go('both');
    expect(viewNews.value).toBeNull();
  });

  it('stays in 3D when the request hangs, and says it', async () => {
    const { viewNews, shown, wait } = await setup({ phase: 'coming', held: false });
    await wait(SILENCE - 1);
    expect([shown.value, viewNews.value]).toEqual(['both', said.loading]);
    await wait(1);
    expect([shown.value, viewNews.value]).toEqual(['3d', said.stays]);
  });
});
