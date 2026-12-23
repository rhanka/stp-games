// A press that was meant for the previous screen: on the end of a round, the pause, the start screen and the rating dialog.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../core/contract';
import type { Session } from '../core/session';
import { activate, all, installPage, one, page, submit, tap } from './testPage';

let shown: Session;
vi.mock('./GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));

installPage();
const { SETTLE_MS } = await import('./settle');
const { GamePage } = await import('./GamePage');
const { fr } = await import('./ratings/texts');

const module = (id: string): GameModule => ({
  meta: { id, title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 } },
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
  for (const label of ['Rejouer', 'Options', fr.noThanks, fr.rate]) await press(label);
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
