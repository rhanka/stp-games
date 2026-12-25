import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { type FakeElement, installPage, one, page } from '../testPage';

installPage();
const { Hero } = await import('./Hero');

/** The observers that still watch something, with what they call. */
const alive = new Map<object, { run: () => void; seen: unknown }>();
class Observer {
  constructor(private readonly run: () => void) {}
  observe(seen: unknown) { alive.set(this, { run: this.run, seen }); }
  disconnect() { alive.delete(this); }
}

const show = (what: Parameters<typeof render>[0]) => act(() => render(what, page.root as unknown as Element));
const hero = () => h(Hero, { games: [] });

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', Observer);
  vi.stubGlobal('getComputedStyle', () => ({ minHeight: '320px' }));
});
afterEach(async () => {
  await show(null);
  alive.clear();
});

it('watches its height with one observer, that goes with it', async () => {
  await show(hero());
  expect(alive.size).toBe(1);
  await show(hero()); // drawn again, not mounted again
  expect(alive.size).toBe(1);
  await show(null);
  expect(alive.size).toBe(0);
  await show(hero());
  expect(alive.size).toBe(1);
  await show(null);
  expect(alive.size).toBe(0);
});

it('says that it is higher than the screen, and no longer when it fits again', async () => {
  await show(hero());
  const [{ run, seen }] = alive.values();
  const header = one('header');
  expect(seen).toBe(header);
  const measured = Object.assign(header, {
    offsetHeight: 0,
    toggleAttribute(this: FakeElement, name: string, on: boolean) { if (on) this.setAttribute(name, ''); else this.removeAttribute(name); },
  });
  for (const [height, tall] of [[320, null], [321, null], [450, ''], [320, null]] as const) {
    measured.offsetHeight = height;
    run();
    expect(header.getAttribute('data-tall'), `${height} px`).toBe(tall);
  }
});

it('is drawn by a browser that has no observer', async () => {
  vi.stubGlobal('ResizeObserver', undefined);
  await show(hero());
  expect(one('header').getAttribute('class')).toBe('g-hero');
});
