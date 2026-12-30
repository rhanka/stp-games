// The real screens that hold the page, with a new version ready. Each one is shown at the address of the catalogue, with no focus:
// only its own hold can stop the reload.
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameMeta } from '../core/contract';
import { all, click, field, installPage, one, page, submit, type, choose } from './testPage';

vi.mock('./library', async (original) => {
  const { signal } = await import('@preact/signals');
  const { library } = await original<typeof import('./library')>();
  return { library: { ...library, busy: signal(false) } };
});

const meta: GameMeta = { id: 'a', title: 'Jeu a', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 } };
const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const press = (label: string) => act(() => { click(one('button', label)); });
const write = (label: string, value: string) => act(() => { type(label, value); });

const reload = vi.fn();
let observeChange: () => void;
beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  reload.mockClear();
  installPage();
  vi.stubGlobal('MutationObserver', class {
    constructor(refresh: () => void) { observeChange = refresh; }
    observe() {}
    disconnect() {}
  });
  Object.assign(document, { querySelector: () => null });
  Object.defineProperty(document, 'activeElement', { value: null }); // the field being written in is in autoUpdate.test.ts
  vi.stubGlobal('location', { hash: '#/', reload });
  const values = new Map<string, string>();
  vi.stubGlobal('sessionStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) });
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A new version becomes ready while the screen is shown. */
async function newVersion() {
  const waiting = Object.assign(new EventTarget(), {
    state: 'installed',
    postMessage(message: string, ports?: MessagePort[]) {
      if (message === 'version') return ports![0].postMessage('v2');
      waiting.state = 'activated';
      waiting.dispatchEvent(new Event('statechange'));
    },
  });
  const registration = Object.assign(new EventTarget(), { installing: null, waiting, active: new EventTarget(), update: async () => {} });
  vi.stubGlobal('navigator', { serviceWorker: { register: async () => registration } });
  const { keepUpToDate } = await import('./autoUpdate');
  keepUpToDate();
  await afterGesture();
}

/** The player touches the page, then leaves it alone for longer than the wait. */
async function afterGesture() {
  document.dispatchEvent(new Event('click'));
  for (let turn = 0; turn < 5; turn++) {
    await vi.advanceTimersByTimeAsync(1000);
    await new Promise((resolve) => setImmediate(resolve)); // the answer of the worker comes through a real port
  }
}

async function appliedOnceGone() {
  expect(reload).not.toHaveBeenCalled();
  await show(null);
  await afterGesture();
  expect(reload).toHaveBeenCalledOnce();
}

it('never reloads while a rating is being written on the page of a game', async () => {
  const { GameRating } = await import('./ratings/GameRating');
  const { fr } = await import('./ratings/texts');
  await show(h(GameRating, { meta }));
  await press(fr.rate);
  await write(fr.comment, 'Pas encore enregistré');
  await newVersion();
  expect(reload).not.toHaveBeenCalled();
  expect(field(fr.comment).value).toBe('Pas encore enregistré');
  await press(fr.cancel);
  await afterGesture();
  expect(reload).toHaveBeenCalledOnce();
});

it('never reloads while the dialog of a rating keeps a text, even closed', async () => {
  const { RatingInvitation } = await import('./ratings/RatingInvitation');
  const { fr } = await import('./ratings/texts');
  await show(h(RatingInvitation, { meta }));
  await press(fr.rate);
  await write(fr.comment, 'Pas encore enregistré');
  await newVersion();
  expect(reload).not.toHaveBeenCalled();
  await press(fr.cancel);
  await afterGesture();
  expect(one('dialog').getAttribute('open')).toBeNull();
  expect(field(fr.comment).value).toBe('Pas encore enregistré');
  await appliedOnceGone();
});

it('never reloads while the undo of a rating is offered', async () => {
  const { GameRating } = await import('./ratings/GameRating');
  const { fr } = await import('./ratings/texts');
  await show(h(GameRating, { meta }));
  await press(fr.rate);
  await act(() => { choose(fr.stars(3)); });
  await act(() => { submit(); });
  await newVersion();
  expect(reload).not.toHaveBeenCalled();
  await press(fr.undo);
  await afterGesture();
  expect(reload).toHaveBeenCalledOnce();
});

it('never reloads while the settings are open', async () => {
  const { ParentsPage } = await import('./learning/ParentsPage');
  const { openSettings } = await import('./learning/openSettings');
  const { texts: { fr } } = await import('./learning/texts');
  openSettings();
  location.hash = '#/';
  await show(h(ParentsPage, { games: [] }));
  await write(fr.settings.newCode, '24');
  await newVersion();
  expect(field(fr.settings.newCode).value).toBe('24');
  await appliedOnceGone();
});

it('never reloads while the screen without minutes is open', async () => {
  const { TimeUp } = await import('./learning/TimeUp');
  await show(h(TimeUp, { meta, games: [], closure: { reason: 'stock', at: null, needsMinutes: false }, stopped: null, asked: false, onGiven: () => {}, onLeave: () => {} }));
  await newVersion();
  await appliedOnceGone();
});

it('never reloads while a break of the time limits is on screen', async () => {
  const { TimeUp } = await import('./learning/TimeUp');
  await show(h(TimeUp, { meta, games: [], closure: { reason: 'break', at: Date.now(), needsMinutes: false }, stopped: null, asked: false, onGiven: () => {}, onLeave: () => {} }));
  await newVersion();
  await appliedOnceGone();
});

it('never reloads while the time limits are being adjusted', async () => {
  const { LimitsPage } = await import('./limits/LimitsPage');
  await show(h(LimitsPage, { games: [], onBack: () => {} }));
  await newVersion();
  await appliedOnceGone();
});

it('never reloads while the time limits of the settings are on screen', async () => {
  const { LimitsPanel } = await import('./limits/LimitsPanel');
  await show(h(LimitsPanel, { back: false, onAdjust: () => {} }));
  await newVersion();
  await appliedOnceGone();
});

it('never reloads while the problem for adults is open', async () => {
  const { Unlock } = await import('./learning/Unlock');
  const { texts: { fr } } = await import('./learning/texts');
  await show(h(Unlock, { onUnlock: () => {} }));
  await write(fr.adult.answer, '12');
  await newVersion();
  expect(field(fr.adult.answer).value).toBe('12');
  await appliedOnceGone();
});

it('never reloads at the address of the settings', async () => {
  const { parseRoute, route } = await import('./router');
  location.hash = '#/parents';
  route.value = parseRoute(location.hash);
  await newVersion();
  expect(reload).not.toHaveBeenCalled();
  location.hash = '#/';
  route.value = parseRoute(location.hash);
  await afterGesture();
  expect(reload).toHaveBeenCalledOnce();
});

it('offers the solo update only when idle and applies an explicit tap while still on the start screen', async () => {
  const { SoloUpdateNotice } = await import('./UpdateNotice');
  const { solo } = await import('./solo');
  const { startScreen } = await import('./autoUpdate');
  const { library } = await import('./library');
  const busy = library.busy as import('@preact/signals').Signal<boolean>;
  busy.value = true;
  location.hash = '#/jeu/a';
  solo.value = 'a';
  startScreen.value = true;
  await show(h(SoloUpdateNotice, {}));
  await newVersion();
  expect(page.root.querySelector('.notice')).toBeNull();
  await act(() => { busy.value = false; });
  expect(page.root.querySelector('.notice')).not.toBeNull();
  const open = vi.spyOn(document, 'querySelector').mockReturnValue({} as Element);
  await act(() => { observeChange(); });
  expect(page.root.querySelector('.notice')).toBeNull();
  open.mockRestore();
  await act(() => { observeChange(); });
  const box = page.root.querySelector('.notice');
  expect(box).not.toBeNull();
  expect(reload).not.toHaveBeenCalled(); // offered, not applied by itself
  await act(() => {
    busy.value = true; // a download begins just as the player taps the visible notice
    click(all('button', box!)[0]);
  });
  expect(reload).toHaveBeenCalledOnce();
  busy.value = false;
  solo.value = null;
  startScreen.value = false;
});

it('does not apply the update from the start screen of an app once a round has started', async () => {
  const { UpdateNotice } = await import('./UpdateNotice');
  const { solo } = await import('./solo');
  const { startScreen, soloStartIsShowing } = await import('./autoUpdate');
  location.hash = '#/jeu/a';
  solo.value = 'a';
  startScreen.value = true;
  const notice = () => show(h(UpdateNotice, { mayReload: soloStartIsShowing }));
  await notice();
  await newVersion();
  await notice();
  const box = page.root.querySelector('.notice');
  expect(box).not.toBeNull();
  // A round has started since the notice was shown: the guard, asked again, refuses the reload.
  startScreen.value = false;
  await act(() => {
    click(all('button', box!)[0]);
  });
  expect(reload).not.toHaveBeenCalled();
  solo.value = null;
});
