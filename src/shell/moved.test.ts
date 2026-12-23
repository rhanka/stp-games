import { type ComponentChildren, type FunctionComponent, isValidElement, type VNode } from 'preact';
import type { ResolvedConfig } from 'vite';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { readMovedTo } from '../pwa/moved';
import { serviceWorker } from '../pwa/plugin';

const address = 'https://games.example/';

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal('window', { matchMedia: () => ({ matches: false }), addEventListener: () => {} });
  vi.stubGlobal('document', { createElement: () => ({}) }); // the pictures of the catalogue create their canvas on import
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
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

/** The application of a build made with this value of the setting, for a browser that offers to install it. */
async function open(movedTo: string | undefined) {
  vi.stubEnv('VITE_MOVED_TO', movedTo);
  vi.stubGlobal('navigator', { standalone: false });
  const { App } = await import('./App');
  const { route } = await import('./router');
  const { GamePage } = await import('./GamePage');
  return { App, GamePage, route };
}

it.each([undefined, ''])('announces nothing by default: %o', async (value) => {
  const { App } = await open(value);
  const all = elements(App({ games: [] }));
  expect(all.some(({ props }) => props.class === 'notice')).toBe(false);
  expect(all.some(({ props }) => props.class === 'install')).toBe(true);
});

it('announces the new address in French and in English, with a link and no more offer to install', async () => {
  const { App } = await open(address);
  const all = elements(App({ games: [] }));
  const notice = all.find(({ props }) => props.class === 'notice')!;
  const [french, english] = elements(notice).filter(({ type }) => type === 'p');
  expect(text(french)).toContain('nouvelle adresse');
  expect(french.props.lang).toBeUndefined(); // the language of the page
  expect(text(english)).toContain('new address');
  expect(english.props.lang).toBe('en');
  for (const paragraph of [french, english]) {
    const [link] = elements(paragraph).filter(({ type }) => type === 'a');
    expect(link.props.href).toBe(address);
    expect(text(link)).toBe(address);
  }
  expect(all.some(({ props }) => props.class === 'install')).toBe(false);
});

it('shows the announcement above the list of games', async () => {
  const { App } = await open(address);
  const { Shelf } = await import('./catalogue/Shelf');
  const games = [{ meta: { id: 'a-game' } } as GameModule];
  const catalogue = App({ games }) as VNode;
  const page = (catalogue.type as FunctionComponent)(catalogue.props) as VNode<{ children: ComponentChildren[] }>;
  const parts = page.props.children.filter((child) => isValidElement(child)) as VNode<Record<string, unknown>>[];
  const notice = parts.findIndex(({ props }) => props.address === address);
  const list = parts.findIndex(({ type }) => type === Shelf);
  expect(notice).toBeGreaterThan(-1);
  expect(list).toBeGreaterThan(notice);
  expect(parts[list].props.games).toEqual(games);
});

it('opens a draft by its address, and names it nowhere else', async () => {
  const { App, GamePage, route } = await open(undefined);
  const { Shelf } = await import('./catalogue/Shelf');
  const [ready, draft] = [{ meta: { id: 'a-game' } }, { meta: { id: 'a-draft', draft: true } }] as GameModule[];
  const games = [ready, draft];
  const catalogue = App({ games }) as VNode;
  const page = (catalogue.type as FunctionComponent)(catalogue.props) as VNode<{ children: ComponentChildren[] }>;
  const shelf = page.props.children.find((child) => isValidElement(child) && child.type === Shelf) as VNode<Record<string, unknown>>;
  expect(shelf.props.games).toEqual([ready]); // the search, the counts and the sorts all read this list
  route.value = { page: 'game', id: 'a-draft' };
  const own = App({ games });
  expect(own.type).toBe(GamePage);
  expect(own.props).toEqual({ module: draft, games: [ready] }); // the page of the play limits suggests from this one
});

it('shows the version at the bottom of the catalogue', async () => {
  const { App } = await open(undefined);
  const last = (version?: string) => elements(App({ games: [], version })).at(-1)!;
  expect(last('cb3a4ca 1798000000').props.class).toBe('version');
  expect(text(last('cb3a4ca 1798000000'))).toMatch(/^Version cb3a4ca · /);
  expect(text(last())).toBe('Version développement');
});

it('leaves the page of a game, hence its rounds and its tutorial, as it is', async () => {
  const { App, GamePage, route } = await open(address);
  const module = { meta: { id: 'a-game' } } as GameModule;
  route.value = { page: 'game', id: 'a-game' };
  const page = App({ games: [module] });
  expect(page.type).toBe(GamePage);
  expect(page.props).toEqual({ module, games: [module] });
});

it.each(['http://games.example/', 'javascript:alert(1)', 'games.example'])('stops the build on the address %s', (value) => {
  expect(() => readMovedTo(value)).toThrow('https');
  const { configResolved } = serviceWorker();
  const resolve = (env: Record<string, string>) => (configResolved as (config: ResolvedConfig) => void)({ root: '', env } as unknown as ResolvedConfig);
  expect(() => resolve({ VITE_MOVED_TO: value })).toThrow('https');
  expect(() => resolve({ VITE_MOVED_TO: address })).not.toThrow();
  expect(() => resolve({})).not.toThrow();
});
