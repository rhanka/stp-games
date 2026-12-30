import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { catalogueHref, followHash, gameHref, homeHref, listHref, parentsHref, parseRoute, route, searchHref, switchView, switchViewClick } from './router';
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

it('returns from solo settings to the game with system Back or the in-page link', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: gameHref('flipper') };
  const entries = [{ hash: place.hash, state: null as unknown }];
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  const history = {
    get state() { return entries.at(-1)?.state; },
    pushState: (state: unknown, _unused: unknown, hash: string) => {
      entries.push({ hash, state });
      place.hash = hash;
    },
    back: () => {
      entries.pop();
      place.hash = entries.at(-1)!.hash;
      page.dispatchEvent(new Event('hashchange'));
    },
  };
  vi.stubGlobal('history', history);
  solo.value = 'flipper';
  followHash();
  for (const back of [history.back, () => switchView(gameHref('flipper'))]) {
    switchView(parentsHref);
    switchView(parentsHref);
    expect(route.value).toEqual({ page: 'parents' });
    expect(entries.map(({ hash }) => hash)).toEqual([gameHref('flipper'), parentsHref]);
    back();
    expect(route.value).toEqual({ page: 'game', id: 'flipper' });
    expect(entries.map(({ hash }) => hash)).toEqual([gameHref('flipper')]);
  }
});

it('replaces a direct solo settings entry when the player goes to the game', () => {
  const place = { hash: parentsHref };
  const replaceState = vi.fn((_state: unknown, _unused: unknown, hash: string) => { place.hash = hash; });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { scrollTo: vi.fn() }));
  vi.stubGlobal('location', place);
  vi.stubGlobal('history', { state: null, replaceState });
  solo.value = 'flipper';
  followHash();
  switchView(gameHref('flipper'));
  expect(route.value).toEqual({ page: 'game', id: 'flipper' });
  expect(replaceState).toHaveBeenCalledExactlyOnceWith(null, '', gameHref('flipper'));
});

it('switches views on the ordinary site by the usual hash navigation', () => {
  const place = { hash: gameHref('aligne-4') };
  vi.stubGlobal('location', place);
  vi.stubGlobal('window', Object.assign(new EventTarget(), { scrollTo: vi.fn() }));
  switchView(parentsHref);
  expect(place.hash).toBe(parentsHref);
});

it('takes over the click of a view link only in an app, and only for a plain click', () => {
  const page = Object.assign(new EventTarget(), { scrollTo: vi.fn() });
  const place = { hash: gameHref('flipper') };
  const pushed: string[] = [];
  vi.stubGlobal('window', page);
  vi.stubGlobal('location', place);
  vi.stubGlobal('history', {
    pushState: (_state: unknown, _unused: unknown, url: string) => {
      pushed.push(url);
      place.hash = url;
    },
  });
  followHash();
  const click = (href: string, more: Record<string, unknown> = {}) => {
    const event = {
      defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
      currentTarget: { getAttribute: () => href },
      preventDefault: vi.fn(),
      ...more,
    } as unknown as MouseEvent;
    switchViewClick(event);
    return event;
  };
  // On the ordinary site, the link does its usual navigation.
  let event = click(parentsHref);
  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(place.hash).toBe(gameHref('flipper'));
  // In an app, a plain click pushes the settings entry; a click with a modifier key is left to the browser.
  solo.value = 'flipper';
  event = click(parentsHref);
  expect(event.preventDefault).toHaveBeenCalledOnce();
  expect(route.value).toEqual({ page: 'parents' });
  expect(pushed).toEqual([parentsHref]);
  event = click(gameHref('flipper'), { ctrlKey: true });
  expect(event.preventDefault).not.toHaveBeenCalled();
  expect(pushed).toEqual([parentsHref]);
  // A link that leaves the page is not taken over.
  event = click('./privacy.html');
  expect(event.preventDefault).not.toHaveBeenCalled();
});
