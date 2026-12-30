import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { catalogueHref, followHash, gameHref, homeHref, listHref, parentsHref, parseRoute, route, searchHref } from './router';
import { solo } from './solo';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  solo.value = null;
});

it('reads the game route and falls back to the catalogue', () => {
  expect(parseRoute(gameHref('aligne-4'))).toEqual({ page: 'game', id: 'aligne-4' });
  expect(parseRoute(parentsHref)).toEqual({ page: 'parents' });
  expect(parseRoute(searchHref)).toEqual({ page: 'search' });
  for (const hash of ['#/jeu/course', '#/jeu/course/']) expect(parseRoute(hash)).toEqual({ page: 'game', id: 'degringolade' });
  for (const hash of ['', '#', '#/', '#/jeu/', '#/jeu/../x', '#/autre', '#/parents/x', '#/recherche/x']) {
    expect(parseRoute(hash)).toEqual({ page: 'catalogue' });
  }
});

it('leads back from a game to the list that the player came from', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: searchHref };
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  followHash();
  const go = (hash: string) => {
    place.hash = hash;
    page.dispatchEvent(new Event('hashchange'));
  };
  go(gameHref('aligne-4'));
  expect(listHref.value).toBe(searchHref);
  go('#/');
  go(gameHref('aligne-4'));
  expect(listHref.value).toBe('#/');
});

it('opens each page at its top', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: '' };
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  followHash();
  expect(page.scrollTo).not.toHaveBeenCalled();
  place.hash = gameHref('aligne-4');
  page.dispatchEvent(new Event('hashchange'));
  expect(route.value).toEqual({ page: 'game', id: 'aligne-4' });
  expect(page.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
});

it('leads back home to the catalogue, or to the one game of an app', () => {
  expect(homeHref()).toBe(catalogueHref);
  solo.value = 'flipper';
  expect(homeHref()).toBe(gameHref('flipper'));
});

it('keeps an app of one game on its game, and lets the settings through', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: '' };
  const replaced: string[] = [];
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  vi.stubGlobal('history', {
    replaceState: (_state: unknown, _unused: unknown, url: string) => {
      replaced.push(url);
      place.hash = url;
    },
  });
  solo.value = 'flipper';
  followHash();
  // The start address, even without its hash, opens straight on the game, replacing the entry.
  expect(route.value).toEqual({ page: 'game', id: 'flipper' });
  expect(replaced).toEqual([gameHref('flipper')]);
  const go = (hash: string) => {
    place.hash = hash;
    page.dispatchEvent(new Event('hashchange'));
  };
  for (const hash of ['#/', searchHref, gameHref('degringolade'), '#/jeu/inconnu']) {
    go(hash);
    expect(route.value).toEqual({ page: 'game', id: 'flipper' });
  }
  // The settings stay reachable, and this game asks for no replacement.
  const before = replaced.length;
  go(parentsHref);
  expect(route.value).toEqual({ page: 'parents' });
  go(gameHref('flipper'));
  expect(route.value).toEqual({ page: 'game', id: 'flipper' });
  expect(replaced.length).toBe(before);
});
