import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { withParts } from '../../core/parts';
import type { Session } from '../../core/session';
import { activate, all, choose, installPage, one, page, submit } from '../../shell/testPage';
import { upright } from '../../tiles/layout';
import game from './index';
import { fixed, oldRound } from './levels';
import { markWon } from './progress';
import tall from './parts/hauts';
import hidden from './parts/secrets';

let session: Session;
vi.mock('../../shell/GameCanvas', () => ({
  GameCanvas: (props: { session: Session }) => {
    session = props.session;
    return h('canvas', {});
  },
}));
vi.mock('../../shell/loading/opening', async () => {
  const { signal } = await import('@preact/signals');
  const open = signal('open');
  return { openings: { part: () => open, askPart: async () => {}, askPartAgain: async () => {} } };
});

installPage();
const { GamePage } = await import('../../shell/GamePage');
await (await import('../../shell/loadRest')).loadWinBar();
const { saved } = await import('../../shell/saved');
const { learning, STORAGE_KEY } = await import('../../shell/learning/store');
const { createStorage } = await import('../../shell/learning/testStorage');
const id = game.meta.id;
const parts = { hauts: tall, secrets: hidden };
const module = withParts(game, key => parts[key as keyof typeof parts]);
const show = (view: ComponentChild = h(GamePage, { module, games: [] })) =>
  act(() => render(view, page.root as unknown as Element));
const levels = () => all('input').filter(input => input.getAttribute('name') === 'niveau');
const selected = () => levels().find(input => input.checked)?.value;
const available = () => levels().filter(input => input.getAttribute('disabled') === null).map(input => input.value);
const activeRound = () => {
  const state = session.state.peek();
  if (!('game' in state)) throw new Error('No active round');
  return state.game;
};
const tick = (seconds: number) => {
  for (let n = 0; n < seconds * 60; n++) session.tick(1 / 60);
};
const tapBoard = (id: 'hint' | 'map') => {
  const b = upright.buttons[id];
  for (const phase of ['down', 'up'] as const) session.input({ type: 'pointer', phase, x: b.x + b.width / 2, y: b.y + b.height / 2 });
};
const win = async () => {
  for (let i = 0; i < 12 && session.state.peek().phase === 'playing'; i++) {
    await act(() => { tapBoard('hint'); tick(1); });
  }
  expect(session.state.peek().phase).toBe('ended');
};

beforeEach(() => {
  const { storage } = createStorage();
  page.storage = () => storage;
  saved.refresh();
});

afterEach(async () => {
  await show(null);
  learning.erase();
  page.storage = () => { throw new Error('No storage'); };
});

it('preselects each mode’s first unwon level and shows won, open and locked tiles', async () => {
  saved.keepProgress(id, markWon(markWon('', 1, 1), 0, 1));
  await show();
  expect(selected()).toBe('2');
  expect(available()).toEqual(['1', '2', '3', '4']);
  const ticks = () => page.root.querySelectorAll('.g-level-map')[0].querySelectorAll('.g-tick');
  expect(ticks()).toHaveLength(1);
  expect(one('label', '1Réussi').contains(ticks()[0])).toBe(true);
  await act(() => choose('1Réussi'));
  expect(selected()).toBe('1');
  expect(ticks()).toHaveLength(1);
  expect(all('label').some(label => label.textContent === '5Verrouillé')).toBe(true);
  await act(() => choose('Moyen'));
  expect(selected()).toBe('2');
  await act(() => choose('Difficile'));
  expect(selected()).toBe('1');
});

it('shows and resumes a legacy round in the proper mode and returns to the same tile from the board', async () => {
  saved.keepRound(id, { options: { chapitre: 'cols', vue: '2d' }, position: '2/0/2/03', at: 1 });
  const n = String(oldRound('2/0/2/')!.level);
  await show();
  expect(selected()).toBe(n);
  expect(one('label', n + 'En cours')).toBeDefined();
  await act(() => { submit(); });
  expect(session.options()).toMatchObject({ chapitre: 'hauts', niveau: n, vue: '2d' });
  expect(activeRound().saves?.value).toBe(`v1/1/${n}/2/03`);
  await act(() => tapBoard('map'));
  expect(selected()).toBe(n);
  expect(one('button', 'Reprendre')).toBeDefined();
});

it('holds a solved board at the win bar, replays it, and offers generated levels in the same mode', async () => {
  let progress = '1'.repeat(75);
  progress = markWon(progress, 0, 1);
  await show();
  await act(() => { submit(); });
  await win();
  expect(one('h2', 'Niveau 1 réussi').getAttribute('aria-label')).toBe('Niveau 1 réussi');
  const wonRound = activeRound();
  await act(() => tick(6));
  expect(activeRound()).toBe(wonRound);
  expect(all('button').map(b => b.textContent.trim())).toEqual(['Niveau suivant', 'Rejouer', 'Niveaux']);
  await act(() => activate(one('button', 'Rejouer')));
  expect(session.options().niveau).toBe('1');
  expect(activeRound()).not.toBe(wonRound);
  await win();
  await act(() => activate(one('button', 'Niveaux')));
  expect(selected()).toBe('2');
  await show(null);

  saved.forgetRound(id);
  saved.keepProgress(id, progress);
  await show();
  expect(selected()).toBe(String(fixed[0] + 1));
  await act(() => { submit(); });
  expect(session.options()).toMatchObject({ chapitre: 'plage', niveau: '17' });
  expect(activeRound().chapter?.value.count).toBe('17');
});

it('earns minutes on the third win, adding time from levels won across visits', async () => {
  const { storage } = createStorage();
  page.storage = () => storage;
  learning.set({ on: true });
  await show();
  await act(() => { submit(); });
  await act(() => tick(11));
  await win();
  expect(learning.state.peek().balance).toBe(0);

  await show(null);
  learning.receive(storage.getItem(STORAGE_KEY));
  await show();
  await act(() => { submit(); });
  await act(() => tick(11));
  await win();
  expect(learning.state.peek().balance).toBe(0);

  await act(() => activate(one('button', 'Niveau suivant')));
  await act(() => tick(11));
  await win();
  expect(learning.state.peek().balance).toBe(300);
  expect(one('section', 'Niveau 3 réussi').querySelectorAll('p').some(p => p.getAttribute('id') === 'rung-minutes')).toBe(true);
  await act(() => activate(one('button', 'Rejouer')));
  await win();
  expect(learning.state.peek().balance).toBe(300);
  expect(all('p').some(p => p.getAttribute('id') === 'rung-minutes')).toBe(false);
});

it('counts the two wins of a legacy save when the resumed level is won', async () => {
  learning.set({ on: true });
  saved.keepRound(id, { options: { chapitre: 'plage', vue: '2d' }, position: '0/0/2/', at: 1 });
  await show();
  await act(() => { submit(); });
  expect(activeRound().saves?.value).toBe('v1/0/2/2/');
  await show(null);
  await show();
  await act(() => { submit(); });
  expect(activeRound().saves?.value).toBe('v1/0/2/2/');
  await act(() => tick(31));
  await win();
  expect(learning.state.peek().balance).toBe(300);
});
