import { type ComponentChildren, type FunctionComponent, isValidElement, type VNode } from 'preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';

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
  const { GamePage } = await import('./GamePage');
  return { App, GamePage, route };
}

it('offers the installation, and ends with the version', async () => {
  const { App } = await open();
  expect(elements(App({ games: [] })).some(({ props }) => props.class === 'install')).toBe(true);
  const last = (version?: string) => elements(App({ games: [], version })).at(-1)!;
  expect(last('cb3a4ca 1798000000').props.class).toBe('version');
  expect(text(last('cb3a4ca 1798000000'))).toMatch(/^Version cb3a4ca · /);
  expect(text(last())).toBe('Version développement');
});

it('shows the page of a game alone', async () => {
  const { App, GamePage, route } = await open();
  const module = { meta: { id: 'a-game' } } as GameModule;
  route.value = { page: 'game', id: 'a-game' };
  const page = App({ games: [module] });
  expect(page.type).toBe(GamePage);
  expect(page.props).toEqual({ module, games: [module] });
});
