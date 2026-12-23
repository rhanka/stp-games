// The panels of a round take the focus with their first picture. Without `act`, which would also run what waits for the next frame.
import { h, render } from 'preact';
import { signal } from '@preact/signals';
import { afterEach, expect, it } from 'vitest';
import type { GameMeta } from '../core/contract';
import type { Session } from '../core/session';
import { installPage, page } from './testPage';

installPage();
const { PausePanel } = await import('./PausePanel');
const { EndPanel } = await import('./EndPanel');
const root = page.root as unknown as Element;
afterEach(() => render(null, root));

const meta: GameMeta = { id: 'demo', title: 'Démo', summary: '', learning: '', rules: ['Un but.'], players: 1, view: { width: 1, height: 1 } };
const minutes = { limited: signal(false), reward: signal(null) } as never;

it('gives the focus to "Reprendre" before a key can reach another button of the pause', () => {
  const session = { blocked: signal(null) } as unknown as Session;
  render(h(PausePanel, { meta, session, minutes, onHelp() {} }), root);
  expect(page.focused?.textContent).toContain('Reprendre');
});

it('gives the focus to the panel at the end of a round, not to its first button', () => {
  const session = { blocked: signal(null) } as unknown as Session;
  render(h(EndPanel, { meta, session, minutes, outcome: { result: 'finished', score: 3, message: '' }, rank: null, onEasier() {} }), root);
  expect(page.focused?.getAttribute('class')).toBe('end');
});
