// The panels of a round take the focus with their first picture. Without `act`, which would also run what waits for the next frame.
import { h, render } from 'preact';
import { signal } from '@preact/signals';
import { afterEach, expect, it } from 'vitest';
import type { GameMeta } from '../core/contract';
import type { Session } from '../core/session';
import { installPage, one, page } from './testPage';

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

it('never moves focus when only disabled changes after mount, and keeps focus on the panel if the focused button becomes disabled', () => {
  const session = { blocked: signal(null) } as unknown as Session;
  const props = { meta, session, minutes, onHelp() {} };

  // Mount with disabled=true: focus lands on the panel, not the disabled "Reprendre" button.
  render(h(PausePanel, { ...props, disabled: true }), root);
  const sheet = one('section', 'Pause');
  expect(page.focused).toBe(sheet);

  // User tabs to "Quitter la partie"; pads become ready (disabled: true -> false) -> focus stays on "Quitter la partie".
  const leave = one('button', 'Quitter la partie');
  leave.focus();
  render(h(PausePanel, { ...props, disabled: false }), root);
  expect(page.focused).toBe(leave);

  // While focus is on "Quitter la partie" (enabled), a pad disconnects (disabled: false -> true) -> focus stays on "Quitter la partie".
  render(h(PausePanel, { ...props, disabled: true }), root);
  expect(page.focused).toBe(leave);

  // Staying on the panel when disabled flips true -> false does not jump to "Reprendre".
  sheet.focus();
  render(h(PausePanel, { ...props, disabled: false }), root);
  expect(page.focused).toBe(sheet);

  // Focus sits on "Reprendre" (or "Recommencer"), which becomes disabled -> focus moves to the panel, not another action.
  one('button', 'Reprendre').focus();
  render(h(PausePanel, { ...props, disabled: true }), root);
  expect(page.focused).toBe(sheet);

  render(h(PausePanel, { ...props, disabled: false }), root);
  one('button', 'Recommencer').focus();
  render(h(PausePanel, { ...props, disabled: true }), root);
  expect(page.focused).toBe(sheet);
});

it('gives the focus to the panel at the end of a round, not to its first button', () => {
  const session = { blocked: signal(null) } as unknown as Session;
  render(h(EndPanel, { meta, session, minutes, outcome: { result: 'finished', score: 3, message: '' }, rank: null, onEasier() {} }), root);
  expect(page.focused?.getAttribute('class')).toBe('end');
});
