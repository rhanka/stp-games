// The screens of the ratings, run in a minimal page: what they say, where the focus goes, what they keep.
import { signal } from '@preact/signals';
import { h, render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule, Outcome } from '../../core/contract';
import type { Session } from '../../core/session';
import css from './ratings.css?raw';
import { all, choose, click, field, installPage, one, page, submit, type } from '../testPage';

installPage();
const { MAX_COMMENT, ratings, STORAGE_KEY } = await import('./store');
const { fr } = await import('./texts');
const { GameRating } = await import('./GameRating');
const { GamePage } = await import('../GamePage');
const { PlayScreen } = await import('../PlayScreen');
const { Shelf } = await import('../catalogue/Shelf');
const { SearchView } = await import('../catalogue/SearchView');
const { preferences } = await import('../catalogue/preferences');
const { loadAccount } = await import('../loadRest');
const { texts: accountTexts } = await import('../account/texts');

const instance = () => ({
  status: signal(''), score: signal(null), outcome: signal<Outcome | null>(null),
  input: () => {}, update: () => {}, render: () => {}, dispose: () => {},
});
function game(id: string): GameModule {
  return {
    meta: { id, title: `Jeu ${id}`, summary: 'Un résumé.', learning: 'Un savoir.', rules: ['Une règle.'], players: 1, view: { width: 1, height: 1 } },
    create: instance,
  };
}

const show = (what: ComponentChild) => act(() => render(what, page.root as unknown as Element));
const text = () => page.root.textContent;
const press = (label: string) => act(() => { click(one('button', label)); });
const buttons = () => all('button').map((button) => button.textContent);

/** The screen of a round in the given phase, without a real game loop. */
function round(id: string, phase: 'playing' | 'paused' | 'ended') {
  const state = { phase, game: instance(), outcome: { result: 'won', message: 'Bravo.' } } as never;
  const session = {
    options: () => ({}),
    state: signal(state), blocked: signal(null), block: () => {}, pause: () => {}, resume: () => {}, onInterrupt: () => () => {},
  } as unknown as Session;
  const minutes = { limited: signal(false), notice: signal(null), reward: signal(null) };
  return h(PlayScreen, { meta: game(id).meta, session, state, minutes, rank: null, onHelp: () => {}, onEasier: () => {}, onView: () => {}, key: `${phase}-${Math.random()}` });
}

let entries: Map<string, string>;
beforeEach(() => {
  entries = new Map();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => void entries.set(key, value),
    removeItem: (key: string) => void entries.delete(key),
  } as Storage;
  page.storage = () => storage;
  ratings.receive(null);
  preferences.erase();
  // The minimal page has no WebGL: the canvas reports it and stays empty.
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(async () => {
  await show(null);
  vi.restoreAllMocks();
});

it('shows the account opinions panel in the default space when the service answers', async () => {
  const location = window.location;
  Object.assign(window, { location: { ...location, origin: 'https://games.example' } });
  const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    new Response('{}', { status: 401, headers: { 'content-type': 'application/json' } }));
  try {
    await show(h(GameRating, { meta: game('with-account').meta }));
    await act(async () => { await loadAccount(); });
    expect(fetch).toHaveBeenCalledWith('/api/games/v1/me', expect.anything());
    await vi.waitFor(() => expect(text()).toContain(accountTexts.sectionTitle));
  } finally {
    Object.assign(window, { location });
  }
});

it('gives, changes and deletes a rating on the page of a game, each with an undo', async () => {
  await show(h(GamePage, { module: game('a'), games: [] }));
  expect(text()).toContain(fr.mine);
  expect(text()).not.toContain(fr.noThanks);
  await press(fr.rate);
  expect(text()).toContain(fr.privacy);
  expect(page.focused).toBe(field(fr.stars(1)));
  await act(() => { choose(fr.stars(3)); });
  await act(() => { type(fr.comment, 'Un\nDeux <b>gras</b>'); });
  expect(ratings.list()).toEqual([]);
  await act(() => { submit(1); });
  expect(ratings.list()).toEqual([{ gameId: 'a', stars: 3, comment: 'Un\nDeux <b>gras</b>' }]);
  expect(text()).toContain(fr.saved);
  expect(text()).toContain(fr.stars(3));
  expect(text()).toContain(fr.privacy);
  expect(one('p', 'gras').textContent).toBe('Un\nDeux <b>gras</b>');
  expect(all('b')).toEqual([]);
  const section = one('section', fr.mine);
  expect(page.focused).toBe(section);

  await press(fr.change);
  expect(field(fr.comment).value).toBe('Un\nDeux <b>gras</b>');
  expect(field(fr.stars(3)).checked).toBe(true);
  await act(() => { choose(fr.stars(5)); });
  await act(() => { submit(1); });
  expect(ratings.get('a')!.stars).toBe(5);
  await press(fr.undo);
  expect(ratings.get('a')).toEqual({ stars: 3, comment: 'Un\nDeux <b>gras</b>' });
  expect(text()).toContain(fr.undone);
  expect(page.focused).toBe(section);

  await press(fr.remove);
  expect(ratings.get('a')).toBeUndefined();
  expect(text()).toContain(fr.removed);
  expect(text()).not.toContain('gras');
  await press(fr.undo);
  expect(ratings.get('a')!.stars).toBe(3);
  expect(buttons()).not.toContain(fr.undo);
});

it('asks for the stars, not for the comment, and cancels without a trace', async () => {
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  await act(() => { type(fr.comment, 'Sans étoile'); });
  await act(() => { submit(); });
  expect(text()).toContain(fr.missing);
  expect(page.focused).toBe(field(fr.stars(1)));
  expect(ratings.list()).toEqual([]);
  await act(() => { choose(fr.stars(1)); });
  expect(text()).not.toContain(fr.missing);
  await press(fr.cancel);
  expect(ratings.list()).toEqual([]);
  expect(entries.size).toBe(0);
  await press(fr.rate);
  expect(field(fr.comment).value).toBe('');
  await act(() => { choose(fr.stars(2)); });
  await act(() => { submit(); });
  expect(ratings.get('a')).toEqual({ stars: 2, comment: '' });
});

it('counts the characters and says when the limit is reached', async () => {
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  expect(field(fr.comment).getAttribute('maxLength')).toBe(String(MAX_COMMENT));
  expect(text()).toContain(fr.counter(0, MAX_COMMENT));
  await act(() => { type(fr.comment, 'x'.repeat(499)); });
  expect(text()).toContain(fr.counter(499, MAX_COMMENT));
  expect(text()).not.toContain(fr.full(MAX_COMMENT));
  await act(() => { type(fr.comment, 'x'.repeat(500)); });
  expect(text()).toContain(fr.full(MAX_COMMENT));
});

it('counts an emoji as the limit of the field does, and keeps all that was counted', async () => {
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  await act(() => { type(fr.comment, '😀'); });
  expect(text()).toContain(fr.counter(2, MAX_COMMENT));
  const full = `${'x'.repeat(498)}😀`;
  await act(() => { type(fr.comment, full); });
  expect(text()).toContain(fr.counter(500, MAX_COMMENT));
  expect(text()).toContain(fr.full(MAX_COMMENT));
  await act(() => { choose(fr.stars(3)); });
  await act(() => { submit(); });
  expect(ratings.get('a')!.comment).toBe(full);
});

it('asks for no personal information, next to the comment', async () => {
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  const described = field(fr.comment).getAttribute('aria-describedby')!.split(' ');
  expect(all('p').filter((line) => described.includes(line.getAttribute('id')!)).map((line) => line.textContent)).toEqual([fr.personal, fr.counter(0, MAX_COMMENT)]);
});

it('no longer undoes a change once another tab has changed the same rating', async () => {
  const other = (a: object | undefined, b = 1) => act(() => ratings.receive(JSON.stringify({ version: 1, ratings: { a, b: { stars: b, comment: '' } } })));
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  await act(() => { choose(fr.stars(3)); });
  await act(() => { submit(); });
  await other({ stars: 3, comment: '' }, 2); // about another game
  expect(buttons()).toContain(fr.undo);
  await other({ stars: 5, comment: 'Plus tard' });
  expect(buttons()).not.toContain(fr.undo);
  expect(text()).not.toContain(fr.saved);
  expect(ratings.get('a')).toEqual({ stars: 5, comment: 'Plus tard' });

  await press(fr.remove);
  expect(buttons()).toContain(fr.undo);
  await other({ stars: 1, comment: '' });
  expect(buttons()).not.toContain(fr.undo);
  expect(text()).not.toContain(fr.removed);
});

it('offers five radio buttons of one group, each with its number of stars', async () => {
  await show(h(GameRating, { meta: game('a').meta }));
  await press(fr.rate);
  const radios = all('input');
  expect(radios.map((radio) => radio.getAttribute('type'))).toEqual(Array(5).fill('radio'));
  expect(new Set(radios.map((radio) => radio.getAttribute('name'))).size).toBe(1);
  await act(() => { choose(fr.stars(3)); });
  const filled = all('label').slice(0, 5).map((label) => all('svg', label)[0].getAttribute('class')!.includes('star-on'));
  expect(filled).toEqual([true, true, true, false, false]);
  const rule = /\.stars-input label \{([^}]*)\}/.exec(css)![1];
  expect(rule).toContain('width: max(2.75rem, 44px);');
  expect(rule).toContain('height: max(2.75rem, 44px);');
});

it('invites at the end of a round only, without taking the focus, and once per visit', async () => {
  for (const phase of ['playing', 'paused'] as const) {
    await show(round('once', phase));
    expect(text(), phase).not.toContain(fr.rate);
  }
  await show(round('once', 'ended'));
  expect(buttons()).toEqual([fr.rate, fr.noThanks, fr.save, fr.cancel, 'Réglages', 'Rejouer']);
  expect(one('dialog').getAttribute('open')).toBeNull();
  expect(page.focused).toBe(all('section')[0]);
  await show(round('once', 'ended'));
  expect(buttons()).toEqual(['Réglages', 'Rejouer']);
});

it('shows the invitation at once, in its place', async () => {
  await show(round('guard', 'ended'));
  const [invitation] = all('div').filter((element) => element.getAttribute('class') === 'rating-invitation');
  expect(all('button', invitation).map((button) => button.textContent)).toContain(fr.noThanks);
  // Nothing hides it at first: the keyboard and the screen readers use it at once. settle.ts holds the late presses back.
  expect(css).not.toContain('visibility: hidden');
});

it('never invites again after a dismissal, on a later visit either', async () => {
  await show(round('no', 'ended'));
  await press(fr.noThanks);
  expect(text()).toContain(fr.later);
  expect(buttons()).toEqual(['Réglages', 'Rejouer']);
  expect(page.focused?.getAttribute('class')).toBe('rating-invitation');

  // Another visit: only the device remembers.
  vi.resetModules();
  const later = await import('./RatingInvitation');
  const { ratings: kept } = await import('./store');
  expect(kept.dismissed('no')).toBe(true);
  await show(h(later.RatingInvitation, { meta: game('no').meta, key: 'no' }));
  expect(text()).toBe('');
  await show(h(later.RatingInvitation, { meta: game('other').meta, key: 'other' }));
  expect(buttons()).toContain(fr.rate);
  // The page of the game still allows a rating, without asking.
  await show(h(GameRating, { meta: game('no').meta }));
  expect(buttons()).toEqual([fr.rate]);
});

it('does not invite for a game already rated', async () => {
  ratings.put('rated', { stars: 4, comment: '' });
  await show(round('rated', 'ended'));
  expect(buttons()).toEqual(['Réglages', 'Rejouer']);
});

it('rates from the end panel, in a dialog that only the player opens, and undoes', async () => {
  await show(round('end', 'ended'));
  await press(fr.rate);
  expect(one('dialog').getAttribute('open')).toBe('');
  expect(text()).toContain(fr.rateTitle('Jeu end'));
  await act(() => { choose(fr.stars(4)); });
  await press(fr.cancel);
  expect(one('dialog').getAttribute('open')).toBeNull();
  expect(ratings.list()).toEqual([]);
  await press(fr.rate);
  await act(() => { submit(); });
  expect(ratings.get('end')).toEqual({ stars: 4, comment: '' });
  expect(all('dialog')).toEqual([]);
  expect(text()).toContain(fr.saved);
  await press(fr.undo);
  expect(ratings.get('end')).toBeUndefined();
  expect(text()).toContain(fr.undone);
  expect(buttons()).toEqual(['Réglages', 'Rejouer']);
});

it('shows the stars on the card, sorts by them, and follows another tab', async () => {
  ratings.put('b', { stars: 2, comment: 'Secret' });
  ratings.put('c', { stars: 5, comment: '' });
  const titles = () => all('h3').map((title) => title.textContent);
  const games = ['a', 'b', 'c'].map(game);
  await show(h(SearchView, { games }));
  expect(titles()).toEqual(['Jeu a', 'Jeu b', 'Jeu c']);
  const card = (title: string) => all('a').find((link) => link.textContent.includes(title))!.textContent;
  expect(card('Jeu a')).not.toContain(fr.mine);
  expect(card('Jeu b')).toContain(`${fr.mine} : ${fr.stars(2)}`);
  expect(text()).not.toContain('Secret');

  await act(() => { choose(fr.sort); });
  expect(titles()).toEqual(['Jeu c', 'Jeu b', 'Jeu a']);
  await show(h(Shelf, { games })); // the shelves follow the same order
  expect(titles()).toEqual(['Jeu c', 'Jeu b', 'Jeu a']);
  expect(text()).toContain(fr.notErasedHere);
  await press('Effacer mes choix');
  expect(titles()).toEqual(['Jeu a', 'Jeu b', 'Jeu c']);
  expect(ratings.list()).toHaveLength(2);
  await show(h(SearchView, { games }));
  await act(() => { choose(fr.sort); });

  const newValue = JSON.stringify({ version: 1, ratings: { a: { stars: 1, comment: '' } }, dismissed: [] });
  await act(() => { window.dispatchEvent(Object.assign(new Event('storage'), { key: STORAGE_KEY, newValue })); });
  expect(titles()).toEqual(['Jeu a', 'Jeu b', 'Jeu c']);
  expect(card('Jeu b')).not.toContain(fr.mine);
});

it('still rates when the storage is denied or full, and says that the change will be lost', async () => {
  const full = { getItem: () => null, setItem: () => { throw new Error('full'); } } as unknown as Storage;
  for (const [id, storage] of [['denied', () => { throw new Error('denied'); }], ['full', () => full]] as const) {
    page.storage = storage;
    ratings.receive(null);
    await show(h(GameRating, { meta: game(id).meta, key: id }));
    await press(fr.rate);
    await act(() => { choose(fr.stars(3)); });
    await act(() => { submit(); });
    expect(text()).toContain(fr.stars(3));
    expect(text()).toContain(fr.notKept);
    await show(h(Shelf, { games: [game(id)] }));
    expect(text()).toContain(fr.stars(3));
  }
});
