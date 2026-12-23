import { expect, it } from 'vitest';
import { en, fr } from './roundTexts';

const written = (texts: typeof fr) => Object.values(texts).flatMap((text) => (typeof text === 'string' ? [text] : [1, 3].map((value) => (text as (value: unknown) => string)(value))));

it('has every text in both languages, and nothing left in French in the English one', () => {
  const same = ['Pause', 'Score']; // the same word in both
  expect(Object.keys(en)).toEqual(Object.keys(fr));
  const [french, english] = [written(fr), written(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => (text === french[index] && !same.includes(text)) || /[éèàçêô]/i.test(text))).toEqual([]);
});
