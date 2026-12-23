// The page of a game with its tutorial and its 3D view, in the educational mode. Only the canvas is replaced: the sessions are real.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import type { Session } from '../../core/session';
import petitSaut from '../../games/petit-saut';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { GRACE } from './policy';
import { all, click, installPage, one, page, submit } from '../testPage';

/** The session of the canvas on the page: the round, or the tutorial. */
let shown: Session;
vi.mock('../GameCanvas', () => ({
  GameCanvas: ({ session }: { session: Session }) => {
    shown = session;
    return h('canvas', {});
  },
}));

installPage();
const { learning } = await import('./store');
const { GamePage } = await import('../GamePage');
const { fr } = (await import('./texts')).texts;

const NOON = new Date(2026, 11, 22, 12).getTime();
/** An input that no game here uses: the round goes on. */
const press = { type: 'action', action: 'secondary', phase: 'down' } as const;

/** Won with `up`. */
function game(educational: boolean): GameModule {
  return {
    meta: {
      id: 'demo', title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1,
      view: { width: 1, height: 1 }, educational, tutorial: [{ text: 'Un.' }, { text: 'Deux.' }, { text: 'Trois.' }],
    },
    create() {
      const outcome = signal<Outcome | null>(null);
      return {
        status: signal('En jeu'), score: signal(null), outcome, update: () => {}, render: () => {}, dispose: () => {},
        input: (event) => { if (event.type === 'action' && event.action === 'up') outcome.value = { result: 'won', message: 'Fin' }; },
      };
    },
  };
}

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const push = (label: string) => act(() => { click(one('button', label)); });
/** Active seconds on the canvas shown, with one input per second. The ticks add up without rounding. */
const play = (seconds: number) => act(() => {
  for (let i = 0; i < seconds * 16; i++) {
    if (i % 16 === 0) shown.input(press);
    shown.tick(1 / 16);
  }
});
const phase = () => shown.state.value.phase;

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  learning.erase();
  learning.set({ on: true });
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('uses no minutes during the tutorial, before a round or in its middle', async () => {
  learning.give(10);
  const module = game(false);
  await show(h(GamePage, { module, games: [module] }));
  const before = learning.state.value;
  await push('Comment jouer');
  await play(90);
  expect(phase()).toBe('playing');
  expect(learning.state.value).toBe(before);
  await push('Fermer');

  await act(() => { submit(); });
  await play(60);
  const round = shown;
  expect(learning.state.value.gift).toBe(540);
  // The button of the bar pauses the round, then opens the tutorial.
  await push('Comment jouer');
  expect(round.state.value.phase).toBe('paused');
  expect(shown).not.toBe(round);
  const { gift } = learning.state.value;
  await play(300);
  expect(learning.state.value.gift).toBe(gift);
  expect(round.state.value.phase).toBe('paused');
  await push('Fermer');
  expect(page.focused).toBe(one('button', 'Reprendre'));
  await push('Reprendre');
  expect(shown).toBe(round);
  await play(60);
  expect(learning.state.value.gift).toBe(480);
});

it('earns no minutes with the tutorial of an educational game, even when its game is won', async () => {
  const module = game(true);
  await show(h(GamePage, { module, games: [module] }));
  const win = () => act(() => shown.input({ type: 'action', action: 'up', phase: 'down' }));
  await push('Comment jouer');
  await play(60);
  await win();
  expect(phase()).toBe('ended');
  expect(learning.state.value.balance).toBe(0);
  await push('Fermer');
  // The same time in a round does.
  await act(() => { submit(); });
  await play(60);
  await win();
  expect(learning.state.value.balance).toBe(300);
});

it('names the end of a round with texts that are on the page, with a reward or without', async () => {
  for (const educational of [true, false]) {
    learning.give(10);
    const module = game(educational);
    await show(h(GamePage, { module, games: [module] }));
    await act(() => { submit(); });
    await play(60);
    await act(() => shown.input({ type: 'action', action: 'up', phase: 'down' }));
    const names = all('section').flatMap((section) => section.getAttribute('aria-labelledby')?.split(' ') ?? []);
    const ids = [...all('h2'), ...all('p')].map((element) => element.getAttribute('id'));
    expect(names).toHaveLength(educational ? 3 : 2);
    expect(ids).toEqual(expect.arrayContaining(names));
    await show(null);
  }
});

it('pauses and cuts a game shown in 3D like the others', async () => {
  const { meta } = petitSaut;
  const options = meta.options!.map((option) => (option.id === 'vue' ? { ...option, default: '3d' } : option));
  const module: GameModule = { ...petitSaut, meta: { ...meta, options } };
  learning.give(10);
  await show(h(GamePage, { module, games: [module] }));
  await act(() => { submit(); });
  const state = shown.state.value;
  if (!('game' in state)) throw new Error('No round');
  expect(createRecordingRenderer3D(meta.view).record(state.game).shapes().length).toBeGreaterThan(0);
  await play(60);

  Object.assign(document, { hidden: true });
  await act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  Object.assign(document, { hidden: false });
  expect(phase()).toBe('paused');
  const { gift } = learning.state.value;
  expect(gift).toBe(540);
  await play(60);
  expect(learning.state.value.gift).toBe(gift);

  await push('Reprendre');
  await play(9 * 60 + 60);
  expect(phase()).toBe('playing');
  await play(GRACE - 60 + 5);
  expect(shown.state.value).toMatchObject({ phase: 'stopped', message: fr.stopped });
  expect(one('h1').textContent).toBe(fr.timeUp.title.stock);
  // A frame that was already asked for draws nothing more.
  const scene = createRecordingRenderer3D(meta.view);
  shown.render3d(scene);
  expect(scene.shapes()).toEqual([]);
});
