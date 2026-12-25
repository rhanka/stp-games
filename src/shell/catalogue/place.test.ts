import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { keepPlace, takePlace } from './place';
import { educationalOnly, query } from './query';

const values = new Map<string, string>();
let top: number;
const scrollBy = vi.fn();
beforeEach(() => {
  values.clear();
  scrollBy.mockClear();
  query.value = '';
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  });
  // Their list has no box on a phone held flat: only a shelf can be measured.
  vi.stubGlobal('document', { querySelector: (what: string) => (what === '.shelf > .g-niche' ? { getBoundingClientRect: () => ({ top }) } : what === '.shelf' ? { getBoundingClientRect: () => ({ top: 0 }) } : null) });
  vi.stubGlobal('window', { scrollY: 700, scrollBy });
});
afterEach(() => vi.unstubAllGlobals());

it('brings back the search and the same place in the list, once', () => {
  query.value = 'mémoire';
  top = -400;
  keepPlace();
  query.value = ''; // the page is loaded again, without the notice
  top = 220;
  const scroll = takePlace();
  expect(query.value).toBe('mémoire');
  expect(scrollBy).not.toHaveBeenCalled();
  scroll();
  expect(scrollBy).toHaveBeenCalledWith(0, 620);

  query.value = '';
  takePlace()();
  expect(query.value).toBe('');
  expect(scrollBy).toHaveBeenCalledOnce();
});

it('leaves the page where it is when there is no shelf', () => {
  top = -400;
  keepPlace();
  vi.stubGlobal('document', { querySelector: () => null });
  takePlace()();
  expect(scrollBy).not.toHaveBeenCalled();
  expect(keepPlace).not.toThrow();
});

it('brings back the filter of the educational games', () => {
  educationalOnly.value = true;
  keepPlace();
  educationalOnly.value = false; // the page is loaded again
  takePlace();
  expect(educationalOnly.value).toBe(true);
  educationalOnly.value = false;
});

it('stays at the top of the page when it was there', () => {
  vi.stubGlobal('window', { scrollY: 0, scrollBy });
  keepPlace();
  takePlace()();
  expect(scrollBy).not.toHaveBeenCalled();
});

it('starts from the top with a damaged entry or without storage', () => {
  values.set('stp-games.place', '{');
  expect(takePlace()).not.toThrow();
  vi.stubGlobal('sessionStorage', undefined);
  expect(keepPlace).not.toThrow();
  expect(takePlace()).not.toThrow();
  expect(scrollBy).not.toHaveBeenCalled();
});
