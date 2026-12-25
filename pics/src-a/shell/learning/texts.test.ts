import { expect, it } from 'vitest';
import shell from '../theme/round.css?raw';
import css from './learning.css?raw';
import { texts } from './texts';

/** Every text, with functions called on sample values. */
function flatten(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [String(value(2, 90, 3, true)), String(value(1, 5, 3, false))];
  return Object.values(value as object).flatMap(flatten);
}

// The type check already refuses a missing key.
it('has no empty text and nothing left in French in the English version', () => {
  const [fr, en] = [flatten(texts.fr), flatten(texts.en)];
  expect(en).toHaveLength(fr.length);
  for (const text of [...fr, ...en]) expect(text.trim()).not.toBe('');
  const same = en.filter((text, index) => text === fr[index]);
  expect(same.filter((text) => !/^\d+ minutes?$/.test(text))).toEqual([]);
  expect(en.filter((text) => /[éèàçêô]/i.test(text))).toEqual([]);
});

it('agrees the noun with the number', () => {
  expect([0, 1, 2].map(texts.fr.minutes)).toEqual(['0 minute', '1 minute', '2 minutes']);
  expect([0, 1, 2].map(texts.en.minutes)).toEqual(['0 minutes', '1 minute', '2 minutes']);
  expect(texts.fr.adult.wait(30)).toContain('30 secondes');
  expect(texts.fr.adult.wait(120)).toContain('2 minutes');
});

it('gives the warning of a round a fixed height, so that it never resizes the canvas', () => {
  const rule = /\.round-notice \{([^}]*)\}/.exec(css)![1];
  expect(rule).toMatch(/\sheight: [\d.]+em;/);
  expect(rule).toContain('flex: none;');
  expect(rule).toContain('white-space: nowrap;');
  for (const text of [texts.fr.soon, texts.fr.over, texts.en.soon, texts.en.over]) expect(text.length).toBeLessThanOrEqual(45);
});

it('leaves the outline of a title that has the focus', () => {
  const rules = [...`${shell}${css}`.matchAll(/([^{}]*)\{([^{}]*)\}/g)];
  const hiding = rules.filter(([, , body]) => /outline: (none|0)/.test(body)).map(([, selector]) => selector);
  expect(hiding.length).toBeGreaterThan(0); // the panels, which are not titles
  expect(hiding.filter((selector) => /h1/.test(selector))).toEqual([]);
});
