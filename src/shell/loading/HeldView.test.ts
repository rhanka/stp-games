// What a round says while its flat view is on its way, in both languages.
import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameView, LateView, ShownView } from '../../core/contract';
import type { Session } from '../../core/session';
import { all, click, installPage, one, page } from '../testPage';

const SAID = {
  fr: { loading: 'La vue 2D se charge…', failed: 'La vue 2D n’a pas pu se charger. La partie t’attend.', again: 'Réessayer', stays: 'La vue 2D n’a pas pu se charger : le jeu reste en 3D.' },
  en: { loading: 'Loading the 2D view…', failed: 'The 2D view could not be loaded. Your round is waiting for you.', again: 'Try again', stays: 'The 2D view could not be loaded: the game stays in 3D.' },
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
    const onEnd = vi.fn();
    const view: GameView = { shown: signal<ShownView>('2d'), moved: signal(false), turn() {}, show() {}, late, ask };
    const session = { state: signal({ phase: 'playing', game: { view } }) } as unknown as Session;
    const Both = () => {
      useLateNews(view);
      return h(HeldView, { session, onEnd });
    };
    await act(() => render(h(Both, {}), page.root as unknown as Element));
    const wait = (time: number) => act(() => { vi.advanceTimersByTime(time); });
    const tell = (next: LateView | null) => act(() => { late.value = next; });
    return { ask, onEnd, viewNews, wait, tell, text: () => page.root.textContent };
  }

  it('says that the view of a held round is on its way, then that it has not come, with a button to try again', async () => {
    const { ask, onEnd, viewNews, wait, tell, text } = await setup({ phase: 'coming', held: true });
    expect(text()).toBe(''); // most often it is there before anybody could read
    await wait(700);
    expect(text()).toBe(said.loading);
    await tell({ phase: 'failed', held: true });
    expect(text()).toContain(said.failed);
    expect(ask).not.toHaveBeenCalled();
    await act(() => { click(one('button', said.again)); });
    expect(ask).toHaveBeenCalledTimes(1);
    await tell({ phase: 'coming', held: true });
    expect(text()).toBe(said.loading);
    expect(onEnd).not.toHaveBeenCalled();
    await tell(null);
    expect(text()).toBe('');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(viewNews.value).toBeNull();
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
});
