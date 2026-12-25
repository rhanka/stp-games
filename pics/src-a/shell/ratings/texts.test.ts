import { expect, it } from 'vitest';
import { en, fr, type Texts } from './texts';

/** Every text, with functions called on sample values. */
const flatten = (texts: Texts) => Object.values(texts).flatMap((text) =>
  typeof text === 'string' ? [text] : [1, 3].map((count) => (text as (value: unknown) => string)(count)));

it('has every text in both languages, and nothing left in French in the English one', () => {
  const [french, english] = [flatten(fr), flatten(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => text === french[index] || /[éèàçêô]/i.test(text))).toEqual([]);
});

it('agrees the noun with the number', () => {
  expect([1, 3].map(fr.stars)).toEqual(['1 étoile sur 5', '3 étoiles sur 5']);
  expect([1, 3].map(en.stars)).toEqual(['1 star out of 5', '3 stars out of 5']);
  expect([0, 1, 2].map((count) => fr.counter(count, 500))).toEqual(['0 caractère sur 500', '1 caractère sur 500', '2 caractères sur 500']);
});

it('says that a rating stays here, can be read by others and can be lost', () => {
  for (const part of ['sur cet appareil', 'jamais envoyée', 'Toute personne', 'disparaître']) expect(fr.privacy).toContain(part);
  for (const part of ['on this device', 'never sent', 'Anyone', 'disappear']) expect(en.privacy).toContain(part);
});
