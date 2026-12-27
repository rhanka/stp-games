import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { followHash, gameHref, listHref, parentsHref, parseRoute, route, searchHref } from './router';

beforeEach(() => {
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});
afterEach(() => vi.unstubAllGlobals());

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
