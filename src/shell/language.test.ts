import { afterEach, expect, it, vi } from 'vitest';
import { language } from '../core/i18n';
import { chooseLanguage, followLanguage, pickLanguage, STORAGE_KEY } from './language';

const components = import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true });

let stop = () => {};

afterEach(() => {
  stop();
  vi.unstubAllGlobals();
  language.value = 'fr';
});

it('prefers the choice of the player, then the browser, then French', () => {
  expect(pickLanguage('en', ['fr-CA'])).toBe('en');
  expect(pickLanguage('xx', ['en-GB', 'fr'])).toBe('en');
  expect(pickLanguage(null, ['de-DE', 'EN-us', 'fr'])).toBe('en');
  expect(pickLanguage(null, ['de-DE'])).toBe('fr');
  expect(pickLanguage(null, [])).toBe('fr');
});

it('sets the language of the page, and keeps the choice on the device', () => {
  const page = { documentElement: { lang: 'fr' }, title: '' };
  const kept = new Map<string, string>();
  vi.stubGlobal('document', page);
  vi.stubGlobal('navigator', { languages: ['en-US'] });
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) });
  stop = followLanguage();
  expect(page).toEqual({ documentElement: { lang: 'en' }, title: 'Family games' });
  expect(kept.size).toBe(0);
  chooseLanguage('fr');
  expect(page).toEqual({ documentElement: { lang: 'fr' }, title: 'Jeux en famille' });
  expect([...kept]).toEqual([[STORAGE_KEY, 'fr']]);
});

it('still changes the language when storage is turned off', () => {
  const refuse = () => {
    throw new Error('denied');
  };
  vi.stubGlobal('document', { documentElement: {} });
  vi.stubGlobal('navigator', { languages: [] });
  vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
  stop = followLanguage();
  chooseLanguage('en');
  expect(language.value).toBe('en');
});

it.each(Object.entries(components))('%s takes its words from texts.ts', (path, source) => {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/ .*$/gm, '');
  // Words between two tags on one line, and French letters anywhere. The names of the languages are the exception.
  const written = [...code.matchAll(/(?<!=)>([^<>{}();=]*\p{L}{2,}[^<>{}();=]*)<\//gu)].map((match) => match[1]);
  const french = path === './LanguageSwitch.tsx' ? [] : code.match(/.*[àâçéèêëîïôöûùœ«»].*/gi) ?? [];
  expect([...written, ...french]).toEqual([]);
});
