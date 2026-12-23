import { expect, it } from 'vitest';
import { en, fr } from './texts';

it('has every text in both languages, none of them the same', () => {
  expect(Object.keys(en)).toEqual(Object.keys(fr));
  for (const [key, text] of Object.entries(en)) {
    expect(text.trim()).not.toBe('');
    expect(text).not.toBe(fr[key as keyof typeof fr]);
  }
});
