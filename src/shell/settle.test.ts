// A press that was meant for the previous screen: on the end of a round, the pause, the start screen and the rating dialog.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../core/contract';
import type { Session } from '../core/session';
import type { Voice } from '../voice/voice';
import { activate, all, choose, installPage, one, page, send, submit, tap } from './testPage';

let shown: Session;
vi.mock('./GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));
/** The page of a game loads it first. */
let coming = Promise.resolve();
vi.mock('./games', () => ({ loadGame: async ({ meta }: { meta: { id: string } }) => coming.then(() => module(meta.id)), loadPart: vi.fn(), hasPart: () => true }));

installPage();
const { SETTLE_MS, settle } = await import('./settle');
const { GamePage } = await import('./GamePage');
const { Garage } = await import('../games/degringolade/Garage');
const { App } = await import('./App');
const { followHash } = await import('./router');
const { settings } = await import('./sound/settings');
const { fr } = await import('./ratings/texts');
await (await import('./loadRest')).loadRest(); // the page has asked for it early

/** A game whose name begins with "speaking" has sounds and a voice. */
const module = (id: string): GameModule => ({
  ...(id === 'early-garage' && { startChoice: { option: 'bolide', Panel: Garage } }),
  ...(id.startsWith('speaking') && { voice: { create: () => ({ dispose: () => {} }) as unknown as Voice, start: { fr: ['Un.'], en: ['One.'] } } }),
  meta: {
    ...(id.startsWith('speaking') && { look: { effects: true as const } }),
    id, title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 },
    ...(id === 'early-garage' && { options: [{ id: 'bolide', label: 'Bolide', default: 'lame', choices: [{ value: 'lame', label: 'Essorage' }, { value: 'frelon', label: 'Bras-en-l’Air' }] }] }),
    ...(id.startsWith('early-tap') && { options: [{ id: 'color', label: 'Couleur', default: 'red', choices: [{ value: 'red', label: 'Rouge' }, { value: 'blue', label: 'Bleu' }] }] }),
  },
  create() {
    const outcome = signal<Outcome | null>(null);
    return {
      status: signal('En jeu'), score: signal(null), outcome, update: () => {}, render: () => {}, dispose: () => {},
      input: () => { outcome.value = { result: 'won', message: 'Fin' }; },
    };
  },
});

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const button = (label: string) => one('button', label);
const phase = () => shown.state.value.phase;
const press = (label: string, began?: number, ended?: number) => act(() => tap(button(label), began, ended));
const wait = (milliseconds: number) => act(() => { vi.advanceTimersByTime(milliseconds); });
const end = () => act(() => shown.input({ type: 'action', action: 'up', phase: 'down' }));
const dialogOpen = () => one('dialog').getAttribute('open') !== null;

let count = 0;
beforeEach(async () => {
  vi.useFakeTimers();
  await show(h(GamePage, { module: module(`game-${count++}`), games: [] })); // the invitation comes once per game
  await act(() => { submit(); });
  await wait(2000);
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('ignores on the end screen a press that began before it, however long it lasts', async () => {
  const before = performance.now() - 5;
  await end();
  await press('Rejouer', before, before + 10);
  expect(phase()).toBe('ended');
  await wait(2000);
  await press('Rejouer', before, performance.now());
  expect(phase()).toBe('ended');
});

it('ignores a press in the first moments of the end screen, then answers to the first one', async () => {
  await end();
  await wait(SETTLE_MS - 50);
  for (const label of ['Rejouer', 'Réglages', fr.noThanks, fr.rate]) await press(label);
  expect(phase()).toBe('ended');
  expect(button(fr.noThanks)).toBeDefined();
  expect(dialogOpen()).toBe(false);
  // Begun too early, and released later.
  await press('Rejouer', performance.now(), performance.now() + 300);
  expect(phase()).toBe('ended');
  await wait(100);
  await press('Rejouer');
  expect(phase()).toBe('playing');
});

it('counts from the frame that shows the screen', async () => {
  const frames: (() => void)[] = [];
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  try {
    await end();
    await wait(1000); // a slow device
    await act(() => frames.forEach((run) => run()));
    await press('Rejouer');
    expect(phase()).toBe('ended');
  } finally {
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
  }
});

it('lets the keyboard and the screen readers act at once, even after a tap on the canvas', async () => {
  tap(one('canvas'));
  await end();
  expect(page.focused).toBe(one('section', 'Gagné'));
  expect(all('button').filter((element) => element.getAttribute('disabled') !== null || element.getAttribute('aria-disabled') !== null)).toEqual([]);
  await act(() => activate(button('Rejouer')));
  expect(phase()).toBe('playing');
});

it('guards the pause panel, then the start screen that follows it', async () => {
  await press('Pause'); // the button of a round in progress answers at once
  expect(phase()).toBe('paused');
  await press('Quitter la partie');
  await press('Recommencer');
  await press('Reprendre');
  expect(phase()).toBe('paused');
  await wait(SETTLE_MS + 50);
  await press('Quitter la partie');
  expect(phase()).toBe('idle');
  // This link was not there during the round.
  const left = vi.fn();
  one('a', 'Tous les jeux').addEventListener('click', left);
  await act(() => tap(one('a', 'Tous les jeux')));
  expect(left).not.toHaveBeenCalled();
  await press('Comment jouer');
  expect(one('h1').textContent).toBe('Démo');
  await wait(SETTLE_MS + 50);
  await press('Comment jouer');
  expect(one('h1').textContent).toContain('comment jouer');
});

it('guards the rating dialog, and the end screen when the dialog closes', async () => {
  await end();
  await wait(SETTLE_MS + 50);
  await press(fr.rate);
  expect(dialogOpen()).toBe(true);
  await press(fr.cancel);
  expect(dialogOpen()).toBe(true);
  await wait(SETTLE_MS + 50);
  await press(fr.cancel);
  expect(dialogOpen()).toBe(false);
  await press('Rejouer');
  expect(phase()).toBe('ended');
});

// Two fingers: number 1 was on the page before the end screen, number 2 is meant for it.
for (const [browser, named] of [['names the finger of a click', true], ['does not', false]] as const) {
  it(`judges each finger by its own press, when the browser ${browser}`, async () => {
    const clicking = (id: number, x: number) => ({ id: named ? id : undefined, x });
    send(one('canvas'), 'pointerdown', performance.now(), 0, { id: 1, x: 10 });
    await end();
    await wait(SETTLE_MS + 50);

    // The old finger leaves after the start of a new press: it does nothing.
    const again = button('Rejouer');
    send(button('Réglages'), 'pointerdown', performance.now(), 0, { id: 2, x: 200 });
    send(again, 'pointerup', performance.now(), 0, { id: 1, x: 10 });
    await act(() => send(again, 'click', performance.now(), 1, clicking(1, 10)));
    expect(phase()).toBe('ended');

    // The new finger answers, although the old one has just been refused.
    send(button('Réglages'), 'pointerup', performance.now(), 0, { id: 2, x: 200 });
    await act(() => send(button('Réglages'), 'click', performance.now(), 1, clicking(2, 200)));
    expect(phase()).toBe('idle');
  });

  it(`answers to a meant press while an older finger stays or leaves, when the browser ${browser}`, async () => {
    send(one('canvas'), 'pointerdown', performance.now(), 0, { id: 1, x: 10 });
    await end();
    await wait(SETTLE_MS + 50);
    const again = button('Rejouer');
    send(again, 'pointerdown', performance.now(), 0, { id: 2, x: 200 });
    send(again, 'pointerup', performance.now(), 0, { id: 2, x: 200 });
    send(one('canvas'), 'pointerup', performance.now(), 0, { id: 1, x: 10 }); // between the release and its click
    await act(() => send(again, 'click', performance.now(), 1, { id: named ? 2 : undefined, x: 200 }));
    expect(phase()).toBe('playing');
  });
}

it('guards the end screen when Escape closes the rating dialog', async () => {
  await end();
  await wait(SETTLE_MS + 50);
  await press(fr.rate);
  await wait(SETTLE_MS + 50);
  const under = performance.now();
  await wait(50);
  await act(async () => { one('dialog').close(); });
  expect(dialogOpen()).toBe(false);
  await press('Rejouer', under, performance.now());
  await press('Rejouer');
  expect(phase()).toBe('ended');
  await wait(SETTLE_MS + 50);
  await press('Rejouer');
  expect(phase()).toBe('playing');
});

/** Holds the frames back until the test runs them, as a slow device does. */
async function withSlowFrames(run: (showFrame: () => Promise<void>) => Promise<void>) {
  const frames = new Map<number, () => void>();
  let last = 0;
  vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
    frames.set(++last, callback);
    return last;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  try {
    await run(() => act(() => {
      const waiting = [...frames.values()];
      frames.clear();
      for (const callback of waiting) callback();
    }));
  } finally {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 0));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  }
}

it('does not guard the next screen with the frame of a screen already left', () => withSlowFrames(async (showFrame) => {
  await end();
  await act(() => activate(button('Rejouer'))); // the keyboard does not wait
  await wait(1000);
  await showFrame();
  await press('Pause');
  expect(phase()).toBe('paused');
}));

it('answers at once on a page restored from the cache of the browser', () => withSlowFrames(async (showFrame) => {
  await end();
  await wait(1000); // spent on another page, before the frame
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  await showFrame();
  await press('Rejouer');
  expect(phase()).toBe('playing');
}));

const go = (hash: string) => act(() => {
  location.hash = hash;
  window.dispatchEvent(new Event('hashchange'));
});

it('does not open a card of the catalogue with a second tap on "Tous les jeux"', async () => {
  const games = [module('demo')];
  Object.assign(window, { scrollTo: () => {} });
  followHash();
  await show(h(App, { games }));
  // On its shelf: the game of the week leads to the same page.
  const box = () => all('a').find((link) => link.getAttribute('class')?.includes('card') && link.textContent.includes('Démo'))!;
  const opened = vi.fn();
  box().addEventListener('click', opened);
  await act(() => tap(box()));
  expect(opened).toHaveBeenCalledTimes(1); // the first screen of a visit takes the place of nothing

  await go('#/jeu/demo');
  for (let turn = 0; turn < 10 && all('form').length === 0; turn++) await wait(10); // its code is loading
  await wait(2000);
  await act(() => { submit(); });
  await wait(2000);
  await end();
  await wait(SETTLE_MS + 50);
  await act(() => tap(one('a', 'Tous les jeux')));
  await go('#/');
  const card = box();
  opened.mockClear();
  card.addEventListener('click', opened);
  await act(() => tap(card));
  expect(opened).not.toHaveBeenCalled();
  await wait(SETTLE_MS + 50);
  await act(() => tap(card));
  expect(opened).toHaveBeenCalledTimes(1);
});

/** Taps on "Tous les jeux", and says whether it answers. */
async function leaves() {
  const left = vi.fn();
  const link = one('a', 'Tous les jeux');
  link.addEventListener('click', left);
  await act(() => tap(link));
  link.removeEventListener('click', left);
  return left.mock.calls.length === 1;
}

/** The page of a game from its box: its code comes long after the page. What follows is done just after the game opens. */
async function openLate(id: string, atFirst = async () => {}) {
  let come = () => {};
  coming = new Promise((resolve) => { come = resolve; });
  Object.assign(window, { scrollTo: () => {} });
  followHash();
  await show(h(App, { games: [module(id)] }));
  await go(`#/jeu/${id}`);
  await atFirst();
  await wait(2000);
  expect(all('form')).toHaveLength(0);
  await act(async () => { come(); });
  for (let turn = 0; turn < 10 && all('form').length === 0; turn++) await wait(10);
  expect(all('form')).toHaveLength(1);
}

it('keeps the first choice and Play taps on the newly loaded start form', async () => {
  await openLate('early-tap', async () => {
    send(one('a', 'Tous les jeux'), 'pointerdown', performance.now());
  });
  await wait(20); // the frame that shows the form
  const play = button('Jouer');
  const choice = one('label', 'Bleu');
  // The fake DOM leaves the native submit and radio activation to the test.
  const picked = vi.fn(() => choose('Bleu'));
  choice.addEventListener('click', picked);
  const played = vi.fn(() => submit());
  play.addEventListener('click', played);

  await act(() => {
    const now = performance.now();
    send(play, 'pointerup', now);
    send(play, 'click', now);
  });
  expect(played).not.toHaveBeenCalled();
  await act(() => tap(choice));
  expect(picked).toHaveBeenCalledOnce();
  await press('Jouer');
  expect(played).toHaveBeenCalledOnce();
  expect(shown.options().color).toBe('blue');
  await go('#/');
});

it('holds a tap made before the frame that shows the start form', async () => {
  const frames: (() => void)[] = [];
  try {
    await openLate('early-tap-slow', async () => {
      vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
      vi.stubGlobal('cancelAnimationFrame', (id: number) => { frames[id - 1] = () => {}; });
    });
    const choice = one('label', 'Bleu');
    const picked = vi.fn();
    choice.addEventListener('click', picked);
    await wait(100); // a slow device
    const began = performance.now();
    send(choice, 'pointerdown', began);
    await wait(20);
    await act(() => frames.splice(0).forEach((run) => run()));
    await act(() => {
      const now = performance.now();
      send(choice, 'pointerup', now);
      send(choice, 'click', now);
    });
    expect(picked).not.toHaveBeenCalled();
    await wait(20);
    await act(() => tap(choice));
    expect(picked).toHaveBeenCalledOnce();
  } finally {
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0));
    vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  }
  await go('#/');
});

it('lets a fresh tap pick a kart as soon as the garage opens', async () => {
  await openLate('early-garage', async () => {
    send(one('a', 'Tous les jeux'), 'pointerdown', performance.now());
  });
  await wait(20); // the frame that shows the form
  const chip = one('span', 'Bras-en-l’Air');
  const picked = vi.fn(() => choose('Bras-en-l’Air'));
  chip.addEventListener('click', picked);

  await act(() => {
    const now = performance.now();
    send(chip, 'pointerup', now);
    send(chip, 'click', now);
  });
  expect(picked).not.toHaveBeenCalled();
  await act(() => tap(chip));
  expect(picked).toHaveBeenCalledOnce();
  expect(one('h2', 'Bras-en-l’Air')).toBeDefined();
  await go('#/');
});

it('answers on what was there while the game opens under the finger, and on nothing that comes with it', async () => {
  await openLate('slow', async () => { expect(await leaves(), 'a second tap on the box').toBe(false); });
  await press('Comment jouer');
  expect(one('h1').textContent).toBe('Démo');
  const pin = button('Épingler');
  await act(() => tap(pin));
  expect(pin.getAttribute('aria-pressed')).toBe('true');
  expect(await leaves()).toBe(true);
  await go('#/');
});

it('answers on the sound while the game opens, but not when the game turns that button round', async () => {
  await openLate('speaking');
  await press('Couper le son');
  expect(settings.state.value.muted).toBe(true);
  settings.toggleAll();
  await go('#/');

  // The voice alone: the page does not know yet that this game speaks, and offers the sound. Then the same button would take the voice away.
  settings.toggle('music');
  settings.toggle('effects');
  const voiceAlone = { muted: false, music: false, effects: false, voice: true };
  expect(settings.state.value).toEqual(voiceAlone);
  await openLate('speaking-too', async () => { expect(button('Remettre le son')).toBeDefined(); });
  await press('Couper le son');
  expect(settings.state.value).toEqual(voiceAlone);
  await wait(SETTLE_MS + 50);
  await press('Couper le son');
  expect(settings.state.value).toEqual({ ...voiceAlone, muted: true });
  await go('#/');
});

it('holds "Tous les jeux" back at first when the visit begins on a game', async () => {
  coming = new Promise(() => {});
  Object.assign(window, { scrollTo: () => {} });
  location.hash = '#/jeu/direct';
  followHash();
  await show(h(App, { games: [module('direct')] }));
  expect(await leaves()).toBe(false);
  await wait(SETTLE_MS + 50);
  expect(await leaves()).toBe(true);
  await go('#/');
});

it('counts a page from its first image, even when its first screen has left before', () => withSlowFrames(async (showFrame) => {
  await show(h('a', { class: 'stays' }, 'Tous les jeux'));
  settle();
  settle(true)(); // the game loads, then waits for the player, before the first frame
  settle(true);
  await wait(1000); // a slow device
  await showFrame();
  expect(await leaves()).toBe(false);
  await wait(SETTLE_MS + 50);
  expect(await leaves()).toBe(true);
}));
