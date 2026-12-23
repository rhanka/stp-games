import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { language, speak } from '../core/i18n';
import { chooseLanguage, languageOf, parseChoice, STORAGE_KEY, takeLanguage } from './language';

let kept: Record<string, string>;
let refuse: boolean;
const reload = vi.fn();
const manifest = { setAttribute: vi.fn() };
const page = { documentElement: { lang: 'fr' }, querySelector: () => manifest };
const browser = (...languages: string[]) => vi.stubGlobal('navigator', { languages });

beforeEach(() => {
  kept = {};
  refuse = false;
  reload.mockClear();
  manifest.setAttribute.mockClear();
  vi.stubGlobal('document', page);
  vi.stubGlobal('location', { reload });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept[key] ?? null,
    setItem(key: string, value: string) {
      if (refuse) throw new Error('full');
      kept[key] = value;
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  speak('fr');
});

it('takes the first language of the browser that the site speaks, and English without any', () => {
  expect(languageOf(['fr-CA', 'en'])).toBe('fr');
  expect(languageOf(['de', 'EN-gb', 'fr'])).toBe('en');
  expect(languageOf(['es-MX', 'fr'])).toBe('fr');
  expect(languageOf(['de', 'fry', 'enx'])).toBe('en');
  expect(languageOf([])).toBe('en');
});

it('says the language in the page, for the screen readers and the voices', () => {
  browser('en-US');
  expect(takeLanguage()).toBe('en');
  expect([language, page.documentElement.lang]).toEqual(['en', 'en']);
  browser('fr-FR');
  takeLanguage();
  expect([language, page.documentElement.lang]).toEqual(['fr', 'fr']);
});

it('keeps the choice of the player, which wins over the browser, and loads the page again', () => {
  browser('fr-FR');
  expect(chooseLanguage('en')).toBe(true);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(JSON.parse(kept[STORAGE_KEY])).toEqual({ version: 1, language: 'en' });
  expect(takeLanguage()).toBe('en');
});

it('changes nothing when the device keeps nothing', () => {
  refuse = true;
  expect(chooseLanguage('en')).toBe(false);
  expect(reload).not.toHaveBeenCalled();
  vi.stubGlobal('localStorage', undefined);
  browser('en');
  expect(takeLanguage()).toBe('en');
});

it('ignores a damaged choice, or one of another version', () => {
  for (const text of [null, '', '{', 'null', '3', '{"version":2,"language":"en"}', '{"version":1,"language":"de"}']) expect(parseChoice(text), String(text)).toBeNull();
});
