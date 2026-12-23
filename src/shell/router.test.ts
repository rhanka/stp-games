import { afterEach, expect, it, vi } from 'vitest';
import { followHash, gameHref, parentsHref, parseRoute, route } from './router';

afterEach(() => vi.unstubAllGlobals());

it('reads the game route and falls back to the catalogue', () => {
  expect(parseRoute(gameHref('aligne-4'))).toEqual({ page: 'game', id: 'aligne-4' });
  expect(parseRoute(parentsHref)).toEqual({ page: 'parents' });
  for (const hash of ['', '#', '#/', '#/jeu/', '#/jeu/../x', '#/autre', '#/parents/x']) {
    expect(parseRoute(hash)).toEqual({ page: 'catalogue' });
  }
});

it('opens each page at its top', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: '' };
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  followHash();
  expect(page.scrollTo).not.toHaveBeenCalled();
  place.hash = gameHref('aligne-4');
  page.dispatchEvent(new Event('hashchange'));
  expect(route.value).toEqual({ page: 'game', id: 'aligne-4' });
  expect(page.scrollTo).toHaveBeenCalledExactlyOnceWith(0, 0);
});
