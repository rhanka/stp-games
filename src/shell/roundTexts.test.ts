import { expect, it } from 'vitest';
import { en, fr } from './roundTexts';

it('has every text in both languages, and nothing left in French in the English one', () => {
  const same = ['Pause', 'Score']; // the same word in both
  expect(Object.keys(en)).toEqual(Object.keys(fr));
  for (const text of [...Object.values(fr), ...Object.values(en)]) expect(text.trim()).not.toBe('');
  expect(Object.values(en).filter((text, index) => (text === Object.values(fr)[index] && !same.includes(text)) || /[éèàçêô]/i.test(text))).toEqual([]);
});
