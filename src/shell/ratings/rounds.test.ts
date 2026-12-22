// The invitation to rate beside the tutorial, the 3D view and the minutes. Only the canvas is replaced: the sessions are real.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import type { Session } from '../../core/session';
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
const { learning } = await import('../learning/store');
const { GRACE } = await import('../learning/policy');
const { fr: minutes } = (await import('../learning/texts')).texts;
const { GamePage } = await import('../GamePage');
const { fr } = await import('./texts');

const VIEWS = [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }];

/** Won with `up`. */
function game(id: string, educational: boolean): GameModule {
  return {
    meta: {
      id, title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 },
      educational, tutorial: [{ text: 'Un.' }], options: [{ id: 'vue', label: 'Vue', choices: VIEWS, default: '3d' }],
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
const open = (module: GameModule) => show(h(GamePage, { module, games: [module] }));
const text = () => page.root.textContent;
const push = (label: string) => act(() => { click(one('button', label)); });
const win = () => act(() => shown.input({ type: 'action', action: 'up', phase: 'down' }));
const phase = () => shown.state.value.phase;
/** Active seconds, with one input per second that no game here uses. */
const play = (seconds: number) => act(() => {
  for (let i = 0; i < seconds * 16; i++) {
    if (i % 16 === 0) shown.input({ type: 'action', action: 'secondary', phase: 'down' });
    shown.tick(1 / 16);
  }
});

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 12).getTime() });
  learning.erase();
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('does not invite in the tutorial, nor when a round starts again in 2D, but at its end', async () => {
  await open(game('views', false));
  await push('Comment jouer');
  await win();
  expect(phase()).toBe('ended');
  expect(text()).not.toContain(fr.rate);
  await push('Fermer');

  await act(() => { submit(); });
  await play(5);
  await act(() => { shown.change({ vue: '2d' }); });
  expect(phase()).toBe('playing');
  expect(text()).not.toContain(fr.rate);
  await win();
  expect(text()).toContain(fr.noThanks);
});

it('says what the round brought before it invites', async () => {
  learning.set({ on: true });
  await open(game('reward', true));
  await act(() => { submit(); });
  await play(60);
  await win();
  const panel = one('section', 'Gagné');
  expect(page.focused).toBe(panel);
  const reward = panel.textContent.indexOf(minutes.reward.earned(5));
  expect(reward).toBeGreaterThan(0);
  expect(panel.textContent.indexOf(fr.rate)).toBeGreaterThan(reward);
  expect(panel.getAttribute('aria-labelledby')).toBe('end-title end-message end-minutes');
});

it('leaves the page without minutes alone, after a round that was stopped or an invitation left open', async () => {
  const timeUp = () => {
    expect(one('h1').textContent).toBe(minutes.timeUp.title.stock);
    expect(page.focused).toBe(one('h1'));
    for (const words of [fr.rate, fr.noThanks, fr.mine]) expect(text()).not.toContain(words);
    expect(all('dialog')).toEqual([]);
  };
  learning.set({ on: true });
  learning.give(10);
  await open(game('stopped', false));
  await act(() => { submit(); });
  await play(10 * 60 + GRACE + 5);
  expect(phase()).toBe('stopped');
  timeUp();
  await show(null);

  learning.give(10);
  await open(game('left', false));
  await act(() => { submit(); });
  await play(10 * 60 + 5);
  await win();
  await push(fr.rate);
  expect(one('dialog').getAttribute('open')).toBe('');
  await push('Rejouer');
  timeUp();
});
