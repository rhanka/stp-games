import { type ComponentChildren, type FunctionComponent, isValidElement, type VNode } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameCard } from './catalogue/card';

// The real one needs the cards of all the games.
vi.mock('./games', () => ({ loadGame: vi.fn(), loadPart: vi.fn(), hasPart: vi.fn() }));

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => {} });
  vi.stubGlobal('document', { createElement: () => ({}) }); // the pictures of the catalogue create their canvas on import
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** Every HTML element of a tree whose components use no hook. */
function elements(node: ComponentChildren): VNode<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement(node)) return [];
  const { type, props } = node as VNode<Record<string, unknown>>;
  if (typeof type === 'function') return elements((type as FunctionComponent)(props));
  return [node as VNode<Record<string, unknown>>, ...elements(props.children as ComponentChildren)];
}

function text(node: ComponentChildren): string {
  if (Array.isArray(node)) return node.map(text).join('');
  if (isValidElement(node)) return text((node as VNode<{ children?: ComponentChildren }>).props.children);
  return typeof node === 'string' ? node : '';
}

/** The application, for a browser that offers to install it. */
async function open() {
  vi.stubGlobal('navigator', { standalone: false });
  const { App } = await import('./App');
  const { route } = await import('./router');
  const { GameEntry } = await import('./loading/GameEntry');
  return { App, GameEntry, route };
}

it('offers the installation, and ends with the version', async () => {
  const { App } = await open();
  expect(elements(App({ games: [] })).some(({ props }) => props.class === 'install')).toBe(true);
  const last = (version?: string) => elements(App({ games: [], version })).at(-1)!;
  expect(last('cb3a4ca 1798000000').props.class).toBe('version');
  expect(text(last('cb3a4ca 1798000000'))).toMatch(/^Version cb3a4ca · /);
  expect(text(last())).toBe('Version développement');
}, 60_000); // the first one loads the whole application: 19 s on a slow runner

it('opens a draft by its address, and names it nowhere else', async () => {
  const { App, GameEntry, route } = await open();
  const [ready, draft] = [{ meta: { id: 'a-game' } }, { meta: { id: 'a-draft', draft: true } }] as GameCard[];
  const games = [ready, draft];
  for (const page of ['catalogue', 'search', 'parents'] as const) {
    route.value = { page };
    expect((App({ games }) as VNode<{ games: unknown }>).props.games, page).toEqual([ready]); // the shelves, the search and the counts all read this list
  }
  route.value = { page: 'game', id: 'a-draft' };
  const own = App({ games });
  expect(own.type).toBe(GameEntry);
  expect(own.props).toEqual({ card: draft, games: [ready] }); // the page of the play limits suggests from this one
});

it('waits for all the cards on the pages that need them, not on the first one nor for a game whose card is here', async () => {
  const { App, GameEntry, route } = await open();
  const { Awaited } = await import('./loading/Awaited');
  const games = [{ meta: { id: 'a-game' } }] as GameCard[];
  const typeOf = () => (App({ games, outline: [] }) as VNode).type;
  route.value = { page: 'catalogue' };
  expect(typeOf()).not.toBe(Awaited);
  route.value = { page: 'game', id: 'a-game' };
  expect(typeOf()).toBe(GameEntry);
  for (const place of [{ page: 'search' }, { page: 'parents' }, { page: 'game', id: 'another' }] as const) {
    route.value = place;
    expect(typeOf(), place.page).toBe(Awaited);
  }
  expect((App({ games }) as VNode).type).toBe('main'); // all the cards are here: this game does not exist
});

it('shows the page of a game alone', async () => {
  const { App, GameEntry, route } = await open();
  const card = { meta: { id: 'a-game' } } as GameCard;
  route.value = { page: 'game', id: 'a-game' };
  const page = App({ games: [card] });
  expect(page.type).toBe(GameEntry);
  expect(page.props).toEqual({ card, games: [card] });
});

it('links the privacy pages nowhere on the ordinary site, with or without a contact', async () => {
  const { privacyPages } = await import('../pwa/privacy');
  const files = Object.values(privacyPages).map(({ file }) => `./${file}`);
  const linked = async () => {
    const { App } = await open();
    return elements(App({ games: [] }))
      .map(({ props }) => props.href)
      .filter((href): href is string => typeof href === 'string' && files.includes(href));
  };
  expect(await linked()).toEqual([]); // the repository keeps the contact empty
  // A contact set, as the signing of the apps requires: the ordinary site still shows no new link.
  vi.resetModules();
  vi.doMock('../pwa/privacy', async (original) => {
    const real = await original<typeof import('../pwa/privacy')>();
    return { ...real, CONTACT_EMAIL: 'privacy@sent-tech.ca' };
  });
  expect(await linked()).toEqual([]);
  vi.doUnmock('../pwa/privacy');
  vi.resetModules();
});

it('leads the way back to the one game of an app, and to the catalogue without the mark', async () => {
  const { App, route } = await open();
  const { solo } = await import('./solo');
  const { catalogueHref, gameHref } = await import('./router');
  const games = [{ meta: { id: 'a-game' } }] as GameCard[];
  route.value = { page: 'game', id: 'inconnu' }; // all the cards are here: this game does not exist
  const hrefs = () => elements(App({ games })).map(({ props }) => props.href).filter((href) => typeof href === 'string');
  expect(hrefs()).toEqual([catalogueHref]);
  solo.value = 'flipper';
  expect(hrefs()).toEqual([gameHref('flipper')]);
  solo.value = null;
});

it('links the games licence and third-party notices in the language of the page', async () => {
  const { licencePages } = await import('../pwa/licences');
  const { speak } = await import('../core/i18n');
  for (const lang of ['fr', 'en'] as const) {
    speak(lang);
    const { App } = await open();
    const hrefs = elements(App({ games: [] })).map(({ props }) => props.href).filter((href): href is string => typeof href === 'string');
    const page = licencePages[lang];
    expect(hrefs).toContain(`./${page.file}#${page.gamesAnchor}`);
    expect(hrefs).toContain(`./${page.file}#${page.noticesAnchor}`);
  }
  speak('fr');
});
