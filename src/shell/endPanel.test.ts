// The end of a round and its pause, as the page writes them. Their first moments are in settle.test.ts, what the player earns in learning/.
import { signal } from '@preact/signals';
import { type ComponentChild, h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../core/contract';
import type { Session } from '../core/session';
import { registerSaveFormat } from './savedProgress';
import { all, choose, click, installPage, one, page, submit } from './testPage';

let shown: Session;
vi.mock('./GameCanvas', () => ({
  GameCanvas: ({ session, controls }: { session: Session; controls?: ComponentChild }) => {
    shown = session;
    return h('canvas', null, controls);
  },
}));
installPage();
const { GamePage } = await import('./GamePage');

const started: Record<string, string>[] = [];
let outcome = signal<Outcome | null>(null);
const LEVELS = [['facile', 'Facile'], ['moyen', 'Moyen'], ['difficile', 'Difficile']].map(([value, label]) => ({ value, label }));
const game = (id: string, level: string | null): GameModule => ({
  meta: {
    id, title: 'Démo', summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.', 'Une autre.'], players: 1, view: { width: 1, height: 1 },
    options: level === null ? [] : [{ id: 'niveau', label: 'Niveau', choices: LEVELS, default: level }],
  },
  create(ctx) {
    started.push({ ...ctx.options });
    outcome = signal<Outcome | null>(null);
    return { status: signal('En jeu'), score: signal(null), outcome, update() {}, render() {}, dispose() {}, input() {} };
  },
});

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const push = (label: string) => act(() => { click(one('button', label)); });
let count = 0;
async function play(level: string | null, result?: Outcome) {
  vi.useFakeTimers();
  started.length = 0;
  const module = game(`end-${count++}`, level);
  await show(h(GamePage, { module, games: [] }));
  await act(() => { submit(); });
  if (result) await end(result);
}
const end = (result: Outcome) => act(() => {
  outcome.value = result;
  shown.tick(1 / 16);
  vi.advanceTimersByTime(2000);
});
afterEach(async () => {
  await show(null);
  vi.useRealTimers();
});

it('gives the stars of the level that was won, in words too, and names the panel by all it says', async () => {
  await play('moyen', { result: 'won', message: 'Fini en 12 coups.', score: 40 });
  const panel = one('section', 'Gagné !');
  expect(page.focused).toBe(panel);
  expect(panel.textContent).toMatch(/^2 étoiles sur 3\.Gagné !Niveau MoyenFini en 12 coups\. Score : 40\./);
  expect(all('span').filter((span) => span.classes.has('g-star') || span.getAttribute('class')?.startsWith('g-star')).map((span) => span.getAttribute('class'))).toEqual(['g-star', 'g-star', 'g-star g-hollow']);
  const ids = panel.getAttribute('aria-labelledby')!.split(' ');
  expect(ids).toEqual(['end-stars', 'end-title', 'end-level', 'end-message']);
  for (const id of ids) expect(['span', 'h2', 'p'].flatMap((tag) => all(tag)).filter((element) => element.getAttribute('id') === id), id).toHaveLength(1);
});

it.each([
  ['a game without levels', null, 'won', 'Gagné !'], ['a draw', 'moyen', 'draw', 'Égalité'], ['a loss', 'facile', 'lost', 'Pas cette fois'], ['a round without winner', 'moyen', 'finished', 'Partie terminée'],
] as const)('gives no star, and proposes nothing, for %s', async (_, level, result, title) => {
  await play(level, { result, message: 'Voilà.' });
  const panel = one('section', title);
  expect(panel.textContent).not.toMatch(/étoiles? sur 3|Niveau|Essayer/);
  expect(panel.getAttribute('aria-labelledby')).toBe('end-title end-message');
});

it('proposes the level under after a loss, never chosen in advance', async () => {
  const lost: Outcome = { result: 'lost', message: 'L’ordinateur gagne.' };
  await play('difficile', lost);
  expect(all('input').filter((input) => input.getAttribute('type') === 'checkbox').map((input) => input.checked)).toEqual([false]);
  await push('Rejouer');
  expect(started.map(({ niveau }) => niveau)).toEqual(['difficile', 'difficile']);
  await end(lost);
  await act(() => { choose('Essayer en Moyen'); });
  // The main button says what it will do.
  expect(all('button').map((button) => button.textContent)).toContain('Jouer en Moyen');
  expect(all('button').map((button) => button.textContent)).not.toContain('Rejouer');
  await push('Jouer en Moyen');
  expect(started.map(({ niveau }) => niveau)).toEqual(['difficile', 'difficile', 'moyen']);
  // The start screen shows the level that is now played.
  await end(lost);
  await push('Réglages');
  expect(all('input').filter((input) => input.checked).map((input) => input.value)).toEqual(['moyen']);
});

it('names the rung of a ladder, without stars, does not advance on win, and proposes the one under it on loss', async () => {
  const ladder = (options: GameModule['meta']['options'] = []) => options.map((option) => ({ ...option, default: '3', rungs: true as const, choices: ['1', '2', '3', '4'].map((value) => ({ value, label: value })) }));
  vi.useFakeTimers();
  started.length = 0;
  const module = game(`end-${count++}`, 'moyen');
  module.meta.options = ladder(module.meta.options);
  await show(h(GamePage, { module, games: [] }));
  await act(() => { submit(); });
  await end({ result: 'won', message: 'Voilà.' });
  expect(started.map(({ niveau }) => niveau)).toEqual(['3']);
  expect(one('section', 'Gagné !').textContent).toMatch(/^Gagné !Échelon 3 sur 4Voilà\./);
  await push('Rejouer');
  await end({ result: 'lost', message: 'Voilà.' });
  await act(() => { choose('Essayer l’échelon 2'); });
  await push('Jouer l’échelon 2');
  expect(started.map(({ niveau }) => niveau)).toEqual(['3', '3', '2']);
});

it('leads from the end to the catalogue, to the settings, or to another round, in this order', async () => {
  await play(null, { result: 'finished', message: 'Voilà.' });
  const dock = all('div').find((div) => div.getAttribute('class') === 'end-dock')!;
  expect(dock.childNodes.map((node) => node.textContent)).toEqual(['Tous les jeux', 'Réglages', 'Rejouer']);
  expect(one('a', 'Tous les jeux').getAttribute('href')).toBe('#/');
});

it('opens the pause on "Reprendre", with the rules at hand', async () => {
  await play('facile');
  await act(() => shown.pause());
  const sheet = one('section', 'Pause');
  expect([sheet.getAttribute('role'), sheet.getAttribute('aria-modal')]).toEqual(['dialog', 'true']);
  expect(all('button', sheet).map((button) => button.textContent)).toEqual(['Reprendre', 'Recommencer', 'Comment jouer', 'Quitter la partie']);
  expect(page.focused).toBe(one('button', 'Reprendre'));
  expect(all('li', sheet).map((rule) => rule.textContent)).toEqual(['Une règle.', 'Une autre.']);
  // Without a picture of the game there is nothing to go back to: the panel says why, and takes the focus.
  await act(() => shown.block('L’image est perdue.'));
  expect(all('button', sheet).map((button) => button.textContent)).not.toContain('Reprendre');
  expect(one('p', 'L’image est perdue.').getAttribute('role')).toBe('alert');
  expect(page.focused).toBe(sheet);
});

it.each(['Pause', 'Gagné !'])('shows a refused save in the %s panel once play stops', async title => {
  vi.useFakeTimers();
  const words = 'La partie reste disponible tant que cette page est ouverte.';
  const module = game(`save-notice-${count++}`, null);
  registerSaveFormat(module.meta.id, {
    merge: (_, next) => next, legacy: text => text, extended: () => false,
    full: () => undefined, notice: () => words,
  });
  const position = signal('');
  const create = module.create;
  module.create = ctx => ({ ...create(ctx), saves: position });
  await show(h(GamePage, { module, games: [] }));
  await act(() => { submit(); });
  const notices = () => all('p').filter(p => p.textContent === words);
  await act(() => shown.pause());
  expect(notices()).toHaveLength(0);
  await push('Reprendre');
  await act(() => { position.value = 'classic checkpoint'; });
  expect(notices()).toHaveLength(0);

  if (title === 'Pause') await act(() => shown.pause());
  else await end({ result: 'won', message: 'Voilà.' });
  const notice = one('p', words);
  expect(one('section', title).contains(notice)).toBe(true);
  expect(notice.getAttribute('role')).toBe('status');

  if (title === 'Pause') {
    await push('Reprendre');
    await act(() => shown.pause());
    expect(notices()).toHaveLength(0);
  }
});
