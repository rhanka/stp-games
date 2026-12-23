import { signal } from '@preact/signals';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ShownView, ViewEvent } from '../core/contract';
import { all, click, installPage, one, page } from './testPage';

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  installPage();
});
afterEach(async () => {
  await act(() => render(null, page.root as unknown as Element));
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function setup(first: ShownView = '3d', turning?: boolean) {
  const { ViewControls } = await import('./ViewControls');
  const { failed3D } = await import('./openView');
  const shown = signal<ShownView>(first);
  const moved = signal(false);
  const turns: ViewEvent[] = [];
  const keep = vi.fn();
  const onView = vi.fn();
  const view = { shown, moved, turn() {}, show() {} };
  const session = { turn: (event: ViewEvent) => void turns.push(event), keep };
  await act(() => render(h(ViewControls, { view, session, turns: turning, onView }), page.root as unknown as Element));
  const button = (label: string) => all('button').find((element) => element.getAttribute('aria-label') === label)!;
  const pointer = (label: string, type: string) => act(() => { button(label).dispatchEvent(Object.assign(new Event(type), { button: 0 })); });
  return { shown, moved, turns, keep, onView, failed3D, button, pointer };
}
const off = (element: { getAttribute(name: string): string | null }) => element.getAttribute('class')!.includes('view-off');

it('offers the base view only when the player has left it, and keeps its place', async () => {
  const { moved, turns } = await setup();
  expect(off(one('button', 'Vue de base'))).toBe(true);
  await act(() => { moved.value = true; });
  expect(off(one('button', 'Vue de base'))).toBe(false);
  click(one('button', 'Vue de base'));
  expect(turns).toEqual([{ key: 'base', phase: 'down' }]);
});

it('offers only the choice of the view when two fingers play', async () => {
  const { button } = await setup('3d', false);
  expect(all('button')).toEqual([button('Vue 3D')]);
});

it('goes to 2D and back, and keeps the choice once the view is there, by a button or by a key', async () => {
  const { shown, turns, keep, onView, button } = await setup();
  expect(button('Vue 3D').getAttribute('aria-pressed')).toBe('true');
  click(button('Vue 3D'));
  expect(turns).toEqual([{ key: 'switch', phase: 'down' }]);
  await act(() => { shown.value = 'both'; });
  expect(onView).not.toHaveBeenCalled();
  await act(() => { shown.value = '2d'; });
  expect(button('Vue 3D').getAttribute('aria-pressed')).toBe('false');
  expect(off(button('Tourner la vue à gauche'))).toBe(true);
  await act(() => { shown.value = 'both'; });
  await act(() => { shown.value = '2d'; }); // changed their mind half way
  await act(() => { shown.value = '3d'; });
  expect(onView.mock.calls).toEqual([['2d'], ['3d']]);
  expect(keep.mock.calls).toEqual([[{ vue: '2d' }], [{ vue: '3d' }]]);
});

it('turns by one step for a press, goes on while it is held, and leaves nothing held', async () => {
  const { turns, pointer, button } = await setup();
  const label = 'Tourner la vue à droite';
  await pointer(label, 'pointerdown');
  expect(turns).toEqual([{ key: 'right', phase: 'down' }, { key: 'right', phase: 'up' }]);
  vi.advanceTimersByTime(1000);
  expect(turns.length).toBeGreaterThanOrEqual(12);
  await pointer(label, 'pointerleave');
  const { length } = turns;
  vi.advanceTimersByTime(1000);
  expect(turns).toHaveLength(length);
  // The click that follows a finger is not a second press; one from the keyboard is.
  button(label).dispatchEvent(Object.assign(new Event('click'), { detail: 1 }));
  expect(turns).toHaveLength(length);
  button(label).dispatchEvent(Object.assign(new Event('click'), { detail: 0 }));
  expect(turns).toHaveLength(length + 2);
});

it('is not there once 3D has failed, which is not a choice of the player', async () => {
  const { shown, keep, onView, failed3D } = await setup();
  await act(() => {
    failed3D.value = true;
    shown.value = '2d';
  });
  expect(all('button')).toHaveLength(0);
  expect(keep).not.toHaveBeenCalled();
  expect(onView).not.toHaveBeenCalled();
});
