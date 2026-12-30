// The pages of the educational mode, run in a minimal page: what they say, where the focus goes, what they change.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import { all, click, field, installPage, one, page, submit, type } from '../testPage';

installPage();
const { learning } = await import('./store');
const { ParentsPage } = await import('./ParentsPage');
const { saved, STORAGE_KEY: SAVED_KEY, LEVELS_KEY } = await import('../saved');
const { createStorage } = await import('./testStorage');
const { openSettings } = await import('./openSettings');
const { GamePage } = await import('../GamePage');
const { failed3D } = await import('../openView');
const { RoundNotice, RoundReward } = await import('./MinutesText');
const { REAL_ROUND } = await import('./minutes');
const { texts } = await import('./texts');
const { solo } = await import('../solo');
const { t: limitTexts } = await import('../limits/texts');
const { fr } = texts;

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
  failed3D.value = false;
});
afterEach(async () => {
  await show(null);
  solo.value = null;
  vi.useRealTimers();
});

it('lists only the solo game when adjusting its limits', async () => {
  solo.value = 'b';
  await show(h(ParentsPage, { games }));
  await answer(solve());
  await act(() => {
    const on = field(limitTexts().on);
    on.checked = true;
    on.dispatchEvent(new Event('change'));
  });
  await act(() => { click(one('button', limitTexts().adjust)); });
  expect(all('h3').map((heading) => heading.textContent)).toEqual(['Jeu b']);
});

it('takes the focus on its title when it replaces the page that waited for its script, and only then', async () => {
  await show(h(ParentsPage, { games }));
  expect(page.focused).not.toBe(one('h1'));
  await show(null);
  await show(h(ParentsPage, { games, waited: true }));
  expect(page.focused).toBe(one('h1'));
});

it('opens the settings with the calculation only, and turns the mode on', async () => {
  await show(h(ParentsPage, { games }));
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
  await show(h(ParentsPage, { games }));
  const first = one('p', 'Multipliez').textContent;
  await answer('1');
  expect(text()).toContain(fr.adult.wait(5));
  expect(one('p', 'Multipliez').textContent).not.toBe(first);
  expect(page.focused).toBe(field(fr.adult.answer));
  expect(field(fr.adult.answer).value).toBe('');
  expect(one('button', fr.adult.submit).getAttribute('aria-disabled')).toBe('true');
  await answer(solve());
  expect(text()).not.toContain(fr.settings.on);
  // Not silent: the button says how long is left.
  expect(text()).toContain(fr.adult.notYet(5));
  await wait(3);
  await act(() => { submit(); });
  expect(text()).toContain(fr.adult.notYet(2));
  await wait(3);
  expect(text()).toContain(fr.adult.again);
  expect(one('button', fr.adult.submit).getAttribute('aria-disabled')).not.toBe('true');
  await act(() => { submit(); });
  expect(text()).toContain(fr.settings.on);
});

it('says that the answer is missing', async () => {
  await show(h(ParentsPage, { games }));
  await act(() => { submit(); });
  expect(text()).toContain(fr.adult.empty);
  expect(page.focused).toBe(field(fr.adult.answer));
  expect(learning.state.value.errors).toBe(0);
  await act(() => { type(fr.adult.answer, '1'); });
  expect(text()).not.toContain(fr.adult.empty);
});

it('ends the wait when the clock goes back while the page is open', async () => {
  await show(h(ParentsPage, { games }));
  await answer('1');
  vi.setSystemTime(NOON - 3_600_000); // during the wait
  for (let i = 0; i < 7; i++) await wait(1); // the page is drawn each second
  expect(text()).toContain(fr.adult.again);
  await act(() => { type(fr.adult.answer, String(solve())); });
  vi.setSystemTime(NOON - 7_200_000); // after it, with the answer already typed
  await act(() => { submit(); });
  expect(text()).toContain(fr.adult.notYet(5));
  await wait(6);
  await act(() => { submit(); });
  expect(text()).toContain(fr.settings.on);
});

it('asks again each time the settings are left, however they were opened', async () => {
  await show(h(ParentsPage, { games }));
  await answer(solve());
  expect(text()).toContain(fr.settings.on);
  await show(null);
  await show(h(ParentsPage, { games }));
  expect(text()).not.toContain(fr.settings.on);

  await act(() => { openSettings(); });
  await show(null);
  await show(h(ParentsPage, { games }));
  expect(text()).toContain(fr.settings.on);
  await show(null);
  await show(h(ParentsPage, { games }));
  expect(text()).not.toContain(fr.settings.on);
  expect(text()).toContain('Multipliez');
});

it('states every condition of a round that counts, and what is not checked', async () => {
  await act(() => { openSettings(); });
  await show(h(ParentsPage, { games }));
  expect(text()).toContain(fr.settings.earning(REAL_ROUND.active, REAL_ROUND.acted));
  for (const { settings } of [texts.fr, texts.en]) {
    const said = settings.earning(31, 7);
    for (const condition of ['31', '7', settings === texts.fr.settings ? 'jusqu’au bout' : 'to its end']) expect(said).toContain(condition);
    expect(said).not.toMatch(/vrai jeu|real play/);
  }
  expect(text()).toContain(fr.settings.unchecked);
});

it('tells a parent what to do about a forgotten code, without another way in', async () => {
  const forgotten = async (what: ComponentChild) => {
    await show(null);
    await show(what);
    return text().includes(fr.settings.forgotten);
  };
  expect(await forgotten(h(ParentsPage, { games }))).toBe(false);
  learning.set({ on: true, code: '2468' });
  expect(await forgotten(h(ParentsPage, { games }))).toBe(true);
  // One button, which wants the code, and no calculation.
  expect(all('button').map((button) => button.textContent)).toEqual([fr.adult.submit]);
  expect(text()).not.toContain('Multipliez');
  expect(await forgotten(h(GamePage, { module: games[0], games }))).toBe(false); // the page that a child sees most
  expect(learning.state.value.settings).toMatchObject({ on: true, code: '2468' });
});

it('replaces the calculation with a code, then goes back', async () => {
  await act(() => { openSettings(); });
  expect(location.hash).toBe('#/parents');
  await show(h(ParentsPage, { games }));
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
  await show(h(ParentsPage, { games }));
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

it('shows the page without minutes after a failure of 3D, then the minutes and the note about 2D together', async () => {
  const module = game('vite', false);
  module.meta.options = [{ id: 'vue', label: 'Vue', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' }];
  learning.set({ on: true });
  failed3D.value = true;
  await show(h(GamePage, { module, games }));
  expect(one('h1').textContent).toBe(fr.timeUp.title.stock);
  await act(() => { learning.give(10); });
  expect(text()).toContain(fr.left(10));
  expect(text()).toContain('choisis 3D pour réessayer');
  expect(field('2D').checked).toBe(true);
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
    [{ kind: 'filled', minutes: 30 }, 'Bravo, ta réserve est maintenant pleine : 30 minutes.'],
    [{ kind: 'full' }, fr.reward.full],
    [{ kind: 'short' }, fr.reward.short],
  ] as const) {
    await show(h(RoundReward, { id: 'x', minutes: { ...minutes, reward: signal(reward) } }));
    expect(text()).toBe(said);
  }
});

it('erases learning data without changing saved rounds or game progress', async () => {
  const { storage, entries } = createStorage();
  page.storage = () => storage;
  const id = 'ponts-et-ilots';
  try {
    saved.keepProgress(id, 'v1:' + '1'.repeat(60) + '+2');
    saved.keepRound(id, { position: 'starting board', options: { niveau: '16' }, at: NOON });
    saved.keepRung(id, 'bay/17');
    const game = saved.of(id);
    const saves = [entries.get(SAVED_KEY), entries.get(LEVELS_KEY)];
    await act(() => { openSettings(); });
    await show(h(ParentsPage, { games }));
    await act(() => {
      field(fr.settings.on).checked = true;
      field(fr.settings.on).dispatchEvent(new Event('change'));
    });
    expect(learning.state.value.settings.on).toBe(true);
    await act(() => { click(one('button', fr.settings.erase)); });
    expect(learning.state.value.settings.on).toBe(false);
    expect(saved.of(id)).toEqual(game);
    expect([entries.get(SAVED_KEY), entries.get(LEVELS_KEY)]).toEqual(saves);
  } finally {
    page.storage = () => { throw new Error('No storage'); };
  }
});
