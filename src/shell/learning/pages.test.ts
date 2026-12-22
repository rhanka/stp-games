// The pages of the educational mode, run in a minimal page: what they say, where the focus goes, what they change.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import { all, click, field, installPage, one, page, submit, type } from './testPage';

installPage();
const { learning } = await import('./store');
const { ParentsPage, openSettings } = await import('./ParentsPage');
const { GamePage } = await import('../GamePage');
const { RoundNotice, RoundReward } = await import('./MinutesText');
const { fr } = (await import('./texts')).texts;

const NOON = new Date(2026, 11, 22, 12).getTime();

function game(id: string, educational: boolean): GameModule {
  return {
    meta: { id, title: `Jeu ${id}`, summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 }, educational },
    create: () => ({
      status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null),
      input: () => {}, update: () => {}, render: () => {}, dispose: () => {},
    }),
  };
}
const games = [game('vite', false), ...['a', 'b', 'c', 'd'].map((id) => game(id, true))];

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const text = () => page.root.textContent;
const wait = (seconds: number) => act(() => { vi.advanceTimersByTime(seconds * 1000); });

/** Reads the calculation on the page and solves it, as an adult would. */
function solve() {
  const [first, second, third] = one('p', 'Multipliez').textContent.match(/\d+/g)!.map(Number);
  return first * second + (text().includes('puis ajoutez') ? third : -third);
}
const answer = async (value: string | number) => {
  await act(() => { type(fr.adult.answer, String(value)); });
  await act(() => { submit(); });
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOON });
  learning.erase();
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('opens the settings with the calculation only, and turns the mode on', async () => {
  await show(h(ParentsPage, {}));
  expect(text()).toContain(fr.settings.limits);
  expect(text()).not.toContain(fr.settings.on);
  await answer(solve());
  expect(page.focused).toBe(field(fr.settings.on));
  expect(field(fr.settings.on).checked).toBe(false);

  await act(() => {
    field(fr.settings.on).checked = true;
    field(fr.settings.on).dispatchEvent(new Event('change'));
  });
  await act(() => { type(fr.settings.amounts.perDay, '90'); });
  expect(learning.state.value.settings).toEqual({ on: true, perRound: 5, stock: 30, perDay: 90, code: null });
  expect(text()).toContain(fr.settings.saved);

  await act(() => { click(one('button', fr.minutes(20))); });
  expect(text()).toContain(fr.adult.given(20));
  await act(() => { click(one('button', fr.settings.erase)); });
  expect(learning.state.value.settings.on).toBe(false);
  expect(field(fr.settings.on).checked).toBe(false);
});

it('asks another calculation after an error, waits, then accepts the answer', async () => {
  await show(h(ParentsPage, {}));
  const first = one('p', 'Multipliez').textContent;
  await answer('1');
  expect(text()).toContain(fr.adult.wait(5));
  expect(one('p', 'Multipliez').textContent).not.toBe(first);
  expect(page.focused).toBe(field(fr.adult.answer));
  expect(field(fr.adult.answer).value).toBe('');
  expect(one('button', fr.adult.submit).getAttribute('aria-disabled')).toBe('true');
  await answer(solve());
  expect(text()).not.toContain(fr.settings.on);
  await wait(6);
  expect(text()).toContain(fr.adult.again);
  expect(one('button', fr.adult.submit).getAttribute('aria-disabled')).not.toBe('true');
  await act(() => { submit(); });
  expect(text()).toContain(fr.settings.on);
});

it('replaces the calculation with a code, then goes back', async () => {
  await act(() => { openSettings(); });
  expect(location.hash).toBe('#/parents');
  await show(h(ParentsPage, {}));
  const change = async (code: string) => {
    await act(() => { type(fr.settings.newCode, code); });
    await act(() => { submit(); });
  };
  await change('12');
  expect(text()).toContain(fr.settings.badCode);
  await change('2468');
  expect(text()).toContain(fr.settings.usesCode);

  // The page asks again at the next opening.
  await show(null);
  await show(h(ParentsPage, {}));
  expect(text()).not.toContain('Multipliez');
  expect(field(fr.adult.code).getAttribute('type')).toBe('password');
  await act(() => { type(fr.adult.code, '2468'); });
  await act(() => { submit(); });
  await act(() => { click(one('button', fr.settings.dropCode)); });
  expect(learning.state.value.settings.code).toBeNull();
});

it('opens every game while the mode is off', async () => {
  await show(h(GamePage, { module: games[0], games }));
  expect(one('button', 'Jouer')).toBeDefined();
  expect(text()).not.toContain('Mode éducatif');
});

it('proposes three educational games and a break without minutes, then opens the game when an adult gives some', async () => {
  learning.set({ on: true });
  await show(h(GamePage, { module: games[0], games }));
  expect(one('h1').textContent).toBe(fr.timeUp.title.stock);
  expect(page.focused).toBeNull();
  expect(text()).toContain(fr.timeUp.pause);
  expect(all('a').map((link) => link.getAttribute('href'))).toEqual(['#/', '#/jeu/a', '#/jeu/b', '#/jeu/c']);
  expect(all('button').map((button) => button.textContent)).toEqual([fr.adult.submit]);

  await answer(solve());
  await act(() => { click(one('button', fr.minutes(10))); });
  expect(text()).toContain(fr.left(10));
  expect(page.focused).toBe(one('button', 'Jouer'));
});

it('opens again at midnight without a click', async () => {
  learning.set({ on: true, perDay: 15 });
  learning.earn({ type: 'round-end', gameId: 'a', startedAt: 0, endedAt: 0, activeSeconds: 60, actedSeconds: 60, outcome: { result: 'won', message: '' } });
  learning.use(300, NOON);
  for (let i = 0; i < 4; i++) {
    learning.earn({ type: 'round-end', gameId: 'a', startedAt: 0, endedAt: 0, activeSeconds: 60, actedSeconds: 60, outcome: { result: 'won', message: '' } });
  }
  learning.use(600, NOON);
  vi.setSystemTime(new Date(2026, 11, 22, 23, 59, 50));
  await show(h(GamePage, { module: games[0], games }));
  expect(one('h1').textContent).toBe(fr.timeUp.title.day);
  await wait(31);
  expect(one('button', 'Jouer')).toBeDefined();
  expect(text()).toContain(fr.left(10));
});

it('forgets the refusal when minutes come from another tab', async () => {
  learning.set({ on: true });
  learning.give(10);
  await show(h(GamePage, { module: games[0], games }));
  learning.use(600, NOON);
  await act(() => { submit(); }); // the page of the game was open, and the minutes were used elsewhere
  expect(one('h1').textContent).toBe(fr.timeUp.title.stock);
  await act(() => { learning.give(10); });
  expect(one('button', 'Jouer')).toBeDefined();
  expect(text()).not.toContain(fr.refusal.stock);
});

it('keeps an educational game open without minutes', async () => {
  learning.set({ on: true });
  await show(h(GamePage, { module: games[1], games }));
  expect(one('button', 'Jouer')).toBeDefined();
});

it('says what a round brought, and keeps the line of the warning from the start', async () => {
  const minutes = { limited: signal(true), notice: signal<'soon' | 'over' | null>(null), reward: signal(null) };
  await show(h(RoundNotice, { minutes }));
  expect(one('p').getAttribute('role')).toBe('status');
  expect(text()).toBe('');
  await act(() => { minutes.notice.value = 'soon'; });
  expect(text()).toBe(fr.soon);
  await act(() => { minutes.limited.value = false; });
  expect(all('p')).toHaveLength(0);
  for (const [reward, said] of [
    [{ kind: 'earned', minutes: 1 }, 'Bravo, 1 minute de plus pour les autres jeux.'],
    [{ kind: 'full' }, fr.reward.full],
    [{ kind: 'short' }, fr.reward.short],
  ] as const) {
    await show(h(RoundReward, { id: 'x', minutes: { ...minutes, reward: signal(reward) } }));
    expect(text()).toBe(said);
  }
});
