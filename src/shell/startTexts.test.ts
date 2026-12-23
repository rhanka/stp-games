import { expect, it } from 'vitest';
import { frenchFaults } from '../core/testing';
import { fr as catalogue } from './catalogue/texts';
import { fr as loading } from './loading/texts';
import { en, fr as around } from './pageTexts';
import { fr as ratings } from './ratings/texts';
import { fr as start } from './startTexts';

it('says "tu" in the catalogue and on the whole page of a game: its choices, its loading and its rating', () => {
  const texts = [catalogue, start, loading, ratings].flatMap((all) => Object.entries(all)
    .map(([key, text]) => [key, typeof text === 'function' ? (text as (...values: unknown[]) => string)(2, 3) : text]));
  expect(texts.length).toBeGreaterThan(80);
  expect(frenchFaults(texts.map(([, text]) => text))).toEqual([]);
});

it('has the texts around the games in both languages', () => {
  const flatten = (texts: typeof around) => Object.values(texts).flatMap((text) => (typeof text === 'function' ? [(text as (...values: unknown[]) => string)(2, 3)] : text));
  const [french, english] = [flatten(around), flatten(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => text === french[index] || /[éèàçêô«]/i.test(text))).toEqual([]);
});
