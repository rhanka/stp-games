import { expect, it } from 'vitest';
import { en, fr, type Texts } from './texts';

const flatten = ({ sorts, categories, players, ...texts }: Texts) => [...[sorts, categories, players].flatMap((group) => Object.values(group)), ...Object.values(texts).flatMap((text) =>
  typeof text === 'string' ? [text] : [0, 1, 3].map((value) => (text as (value: unknown) => string)(value)))];

it('has every text in both languages, and nothing left in French in the English one', () => {
  const [french, english] = [flatten(fr), flatten(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => (text === french[index] && text !== 'Parents') || /[éèàçêô]/i.test(text))).toEqual([]);
});
