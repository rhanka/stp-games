// The attribute that dresses the site for an age. The values themselves are in theme/theme.test.ts.
import { afterEach, expect, it, vi } from 'vitest';
import { testTheme } from '../core/testing';
import sheet from './theme/games.css?raw';
import { installPage } from './testPage';

installPage();
const bars = [{ content: '#2b4132', dataset: {} }, { content: '#170c07', dataset: {} }];
const root = document.documentElement;
Object.assign(document, { querySelectorAll: () => bars });
vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => (root.dataset.age ? ' #161b2a' : ' #2b4132') }));
const { ageLook, dressed, followAge, lightOf } = await import('./ageLook');
const { chosenAge } = await import('./catalogue/age');

afterEach(() => { chosenAge.value = undefined; });

it('changes the site at the touch of the age, and gives the house back as it was', () => {
  const stop = followAge();
  expect(root.dataset.age).toBeUndefined();
  const house = lightOf();
  chosenAge.value = '11-14';
  expect([root.dataset.age, ageLook.value]).toEqual(['11-14', '11-14']);
  expect(bars.map(({ content }) => content)).toEqual(['#161b2a', '#161b2a']);
  expect(lightOf()).not.toBe(house);
  for (const age of ['3-6', '7-10', undefined] as const) {
    chosenAge.value = '11-14';
    chosenAge.value = age;
    expect('age' in root.dataset, `${age}`).toBe(false);
    expect(bars.map(({ content }) => content)).toEqual(['#2b4132', '#170c07']);
    expect(lightOf()).toBe(house);
  }
  stop();
});

it('gives a canvas the buttons, the focus and the corners of the sheet, for an age only', () => {
  expect(dressed(testTheme)).toBe(testTheme);
  const block = /^:root\[data-age="11-14"\] \{\n([^}]*)\}/m.exec(sheet)![1];
  const value = (name: string) => new RegExp(`${name}: ([^;]*);`).exec(block)?.[1] ?? new RegExp(`${name}: ([^;]*);`).exec(sheet)![1];
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '16px', getPropertyValue: value }));
  chosenAge.value = '11-14';
  const { ivory, brass, focus, radius } = dressed(testTheme).pageButtons!;
  expect([radius, brass.shine]).toEqual([6, [0, 0, 0, 0]]);
  const colors = [...Object.values(ivory), brass.light, brass.dark, brass.edge, brass.text, focus.line, focus.halo];
  expect(colors).toHaveLength(12);
  for (const color of colors) expect(color.every((part) => part >= 0 && part <= 1), `${color}`).toBe(true);
  expect(ivory.text).toEqual([0xf3 / 255, 0xf6 / 255, 0xfc / 255, 1]);
});

it.each([['ivory-light', ''], ['brass-shine', 'none'], ['focus-halo', 'rgb(1 2 3)'], ['radius-piece', '']])('keeps the buttons of the house when %s is “%s” in the sheet', (odd, written) => {
  const value = (name: string) => (name.endsWith(`-${odd}`) ? written : name.endsWith('radius-piece') ? '.375rem' : '#10141f');
  vi.stubGlobal('getComputedStyle', () => ({ fontSize: '16px', getPropertyValue: value }));
  chosenAge.value = '11-14';
  expect(dressed(testTheme)).toBe(testTheme);
});
