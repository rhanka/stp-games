// The attribute that dresses the site for an age. The values themselves are in theme/theme.test.ts.
import { afterEach, expect, it, vi } from 'vitest';
import { installPage } from './testPage';

installPage();
const bars = [{ content: '#2b4132', dataset: {} }, { content: '#170c07', dataset: {} }];
const root = document.documentElement;
Object.assign(document, { querySelectorAll: () => bars });
vi.stubGlobal('getComputedStyle', () => ({ getPropertyValue: () => (root.dataset.age ? ' #161b2a' : ' #2b4132') }));
const { ageLook, followAge, lightOf } = await import('./ageLook');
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
