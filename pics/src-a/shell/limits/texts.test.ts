import { expect, it } from 'vitest';
import css from './limits.css?raw';
import { texts } from './texts';

/** Every text, with functions called on sample values. */
function flatten(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [String(value(2, 90, true)), String(value(1, 65, false))];
  return Object.values(value as object).flatMap(flatten);
}

// The type check already refuses a missing key.
it('has no empty text and nothing left in French in the English version', () => {
  const [fr, en] = [flatten(texts.fr), flatten(texts.en)];
  expect(en).toHaveLength(fr.length);
  for (const text of [...fr, ...en]) expect(text.trim()).not.toBe('');
  // "Strict" is the same word in both.
  expect(en.filter((text, index) => text === fr[index] && text !== 'Strict' && !/^\d+ minutes?$/.test(text))).toEqual([]);
  expect(en.filter((text) => /[éèàçêô]/i.test(text))).toEqual([]);
});

it('writes the times as each language does', () => {
  expect([420, 1170, 5].map(texts.fr.clock)).toEqual(['7 h', '19 h 30', '0 h 05']);
  expect([420, 1170, 5].map(texts.en.clock)).toEqual(['7:00', '19:30', '0:05']);
  expect(texts.fr.page.date(new Date(2026, 11, 22, 12).getTime())).toBe('mardi 22 décembre');
});

it('says "last round" and never counts seconds to a child', () => {
  expect([texts.fr.last.break, texts.en.last.break]).toEqual(['Dernière partie avant la pause.', 'Last round before the break.']);
  for (const { last, left, long, now, closed, stopped } of [texts.fr, texts.en]) {
    expect(flatten({ last, left, long, now, closed, stopped }).filter((text) => /second/i.test(text))).toEqual([]);
  }
});

it('says that the minutes are choices, not a medical rule', () => {
  expect(texts.fr.proposals).toContain('pas une règle médicale');
  expect(texts.en.proposals).toContain('not a medical rule');
});

it('uses only the colours and sizes of the theme', () => {
  expect(css).not.toMatch(/#[0-9a-f]{3}|rgb\(/i);
});
