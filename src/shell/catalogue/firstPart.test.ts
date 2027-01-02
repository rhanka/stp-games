import { afterEach, expect, it, vi } from 'vitest';
import { CATEGORIES } from '../../core/categories';
import type { GameCard } from './card';
import { ENTITLEMENT_KEY } from '../flipperPurchase';
import { needsAllCards } from './allCards';
import { FIRST, firstPart, firstShelves } from './firstPart';
import { shelves } from './organise';
import { DEFAULTS } from './preferences';

const cards = (count: number): GameCard[] => Array.from({ length: count }, (_, index) => ({
  meta: {
    id: `g${index}`, title: `Titre ${String((index * 7919) % 1000).padStart(3, '0')}`, summary: 'Un résumé.', learning: 'Un savoir.', players: index % 4 ? 1 : 2,
    categories: [CATEGORIES[index % CATEGORIES.length].id], ...(index === count - 1 && { featured: true }), ...(index === 5 && { draft: true }),
  },
}));
const listed = (all: GameCard[]) => all.filter(({ meta }) => !meta.draft);

it.each([4, 30, 200])('outlines the very shelves that all the cards make, with %i games', (count) => {
  const all = cards(count);
  const { cards: known, rows } = firstPart(all);
  const [first, whole] = [firstShelves(rows, known, DEFAULTS, 'Épinglés'), shelves(listed(all), DEFAULTS)];
  expect(first.map(({ id, title, more, total }) => [id, title, more, total])).toEqual(whole.map(({ id, title, more, total }) => [id, title, more, total]));
  for (const [at, row] of first.entries()) {
    expect(row.games.length + row.waiting!).toBe(whole[at].games.length); // as many boxes: nothing moves
    expect(row.games.map(({ meta }) => meta.id)).toEqual(whole[at].games.slice(0, row.games.length).map(({ meta }) => meta.id));
    if (at < FIRST.rows) expect(row.games.length).toBeGreaterThanOrEqual(Math.min(FIRST.boxes, whole[at].games.length));
  }
  expect(known.filter(({ meta }) => meta.featured)).toHaveLength(1);
  expect(known.filter(({ meta }) => meta.draft)).toEqual([]);
  expect(known.length).toBeLessThanOrEqual(FIRST.rows * FIRST.boxes + 1);
});

it('puts a game that is pinned before the others are here on its shelf at once', () => {
  const { cards: known, rows } = firstPart(cards(60));
  const [pinned, ...others] = firstShelves(rows, known, { pinned: [known[2].meta.id, 'not here yet'] }, 'Épinglés');
  expect(pinned).toMatchObject({ id: 'pinned', title: 'Épinglés', games: [known[2]] });
  expect(others).toHaveLength(rows.length);
  const dated = cards(60).map((card, index) => ({ meta: { ...card.meta, look: { since: `0.2.${index}` } } }));
  const part = firstPart(dated);
  const ids = (list: { id: string }[]) => list.map(({ id }) => id).slice(0, 2);
  const pins = { pinned: [part.cards[2].meta.id] };
  expect(ids(firstShelves(part.rows, part.cards, pins, 'Épinglés'))).toEqual(['new', 'pinned']); // as with all the cards
  expect(ids(shelves(listed(dated), { ...DEFAULTS, ...pins }))).toEqual(['new', 'pinned']);
  expect(firstShelves(part.rows, part.cards, DEFAULTS, 'Épinglés')[0]).toMatchObject({ id: 'new', waiting: 0 });
});

const visit = (hash: string, local: object = {}, session: object = {}) => {
  vi.stubGlobal('location', { hash });
  vi.stubGlobal('localStorage', local);
  vi.stubGlobal('sessionStorage', session);
  return needsAllCards();
};
afterEach(() => vi.unstubAllGlobals());

it('keeps the first-screen shortcut when the device has only a Flipper purchase', () => {
  expect(visit('', { [ENTITLEMENT_KEY]: 'true' })).toBe(false);
  expect(visit('', { [ENTITLEMENT_KEY]: 'true', 'stp-games.catalogue': '{}' })).toBe(true);
});

it('asks for all the cards with the page only when its first screen needs them', () => {
  for (const hash of ['', '#', '#/']) expect(visit(hash), hash).toBe(false);
  for (const hash of ['#/recherche', '#/jeu/g1', '#/parents']) expect(visit(hash), hash).toBe(true);
  expect(visit('', { 'stp-games.language': 'en', other: '1' })).toBe(false);
  expect(visit('', { 'stp-games.catalogue': '{}' })).toBe(true);
  expect(visit('', { 'stp-games.age': '{}' })).toBe(true); // its games have the first shelf
  expect(visit('', {}, { 'stp-games.place': '{}' })).toBe(true);
  expect(visit('', {}, { 'stp-games.reloaded': '1' })).toBe(false);
  vi.stubGlobal('localStorage', undefined);
  expect(needsAllCards()).toBe(false);
});
