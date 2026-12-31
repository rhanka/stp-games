// The credits of a game: links on the site, and plain text in an app of one game, which nothing may leave.
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, expect, it, vi } from 'vitest';
import type { GameModule } from '../core/contract';
import { all, installPage, page } from './testPage';

vi.mock('./GameCanvas', () => ({ GameCanvas: () => h('canvas', {}) }));
installPage();
const { GamePage } = await import('./GamePage');
const { solo } = await import('./solo');

const module = {
  meta: {
    id: 'demo-credits', title: 'Demo', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 },
    credits: [{ text: 'A piece', href: 'https://example.org/licence' }],
  },
  create: () => ({}),
} as unknown as GameModule;
const show = () => act(() => render(h(GamePage, { module, games: [] }), page.root as unknown as Element));
const line = () => all('li').map((item) => item.textContent).find((text) => text?.includes('A piece'));
const links = () => all('a').filter((link) => String(link.getAttribute('href')).includes('example.org'));

afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  solo.value = null;
});

it('links to the licence on the site', async () => {
  await show();
  expect(links()).toHaveLength(1);
  expect(line()).toBe('A piece');
});

it('writes the address without a link in an app of one game', async () => {
  solo.value = 'demo-credits';
  await show();
  expect(links()).toEqual([]);
  expect(line()).toBe('A piece · https://example.org/licence');
});
