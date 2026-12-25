import { expect, it } from 'vitest';
import { en, fr, type Texts } from './texts';

/** Every text, with functions called on sample values. */
const flatten = (texts: Texts) => Object.values(texts).flatMap((text) =>
  typeof text === 'string' ? [text] : [[1, 12_000], [3, 12_000]].map((values) => (text as (...values: unknown[]) => string)(...values)));

it('has every text in both languages, and nothing left in French in the English one', () => {
  const [french, english] = [flatten(fr), flatten(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => text === french[index] || /[éèàçêô]/i.test(text))).toEqual([]);
});

it('names the button to press when the site does not answer', () => {
  for (const { noAnswer, partNoAnswer, retry } of [fr, en]) for (const text of [noAnswer, partNoAnswer]) expect(text).toContain(retry);
});

it('writes a size the way people read it', () => {
  const plain = (text: string) => text.replace(/\s/g, ' ');
  expect([0, 12_400, 999_400, 999_600, 6_240_000, 12_000_000].map((bytes) => plain(fr.size(bytes)))).toEqual(['1 ko', '12 ko', '999 ko', '1 Mo', '6,2 Mo', '12 Mo']);
  expect(plain(en.size(6_240_000))).toBe('6.2 MB');
  expect(plain(fr.progress(3_200_000, 6_000_000))).toBe('3,2 Mo sur 6 Mo');
});
