import { expect, it } from 'vitest';
import { frenchFaults } from '../core/testing';
import { fr as loading } from './loading/texts';
import { fr as ratings } from './ratings/texts';
import { fr as start } from './startTexts';

/** Said in the catalogue, which still says "vous" to the owner of the device. */
const CATALOGUE = ['removed', 'notErasedHere'];

it('says "tu" on the whole page of a game: its choices, its loading and its rating', () => {
  const texts = [start, loading, ratings].flatMap((all) => Object.entries(all).filter(([key]) => !CATALOGUE.includes(key))
    .map(([key, text]) => [key, typeof text === 'function' ? (text as (...values: unknown[]) => string)(2, 3) : text]));
  expect(texts.length).toBeGreaterThan(50);
  expect(frenchFaults(texts.map(([, text]) => text))).toEqual([]);
});
