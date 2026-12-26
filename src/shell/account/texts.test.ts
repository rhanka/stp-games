import { expect, it } from 'vitest';
import { en, fr, type ErrorCode, type Texts } from './texts';

const flatten = (value: Texts): string[] => {
  const out: string[] = [];
  for (const entry of Object.values(value)) {
    if (typeof entry === 'string') {
      out.push(entry);
    } else if (typeof entry === 'function') {
      out.push((entry as (a: unknown, b?: unknown) => string)(1, 2));
      out.push((entry as (a: unknown, b?: unknown) => string)(3, 5));
    } else {
      out.push(...Object.values(entry));
    }
  }
  return out;
};

it('has every text in both languages, and nothing left in French in the English one', () => {
  const [french, english] = [flatten(fr), flatten(en)];
  expect(english).toHaveLength(french.length);
  for (const text of [...french, ...english]) expect(text.trim()).not.toBe('');
  expect(english.filter((text, index) => text === french[index] || /[éèàçêô]/i.test(text))).toEqual([]);
});

it('covers every contract error code in both languages', () => {
  const required: ErrorCode[] = [
    'invalid_target',
    'invalid_rating',
    'invalid_text',
    'invalid_version',
    'invalid_cursor',
    'unauthenticated',
    'adult_required',
    'adult_verification_required',
    'denied',
    'text_not_allowed',
    'forbidden',
    'origin_mismatch',
    'not_found',
    'invalid_content_type',
    'rate_limited',
    'internal',
    'network',
    'invalid_response',
  ];
  expect(Object.keys(fr.errors).sort()).toEqual([...required].sort());
  expect(Object.keys(en.errors).sort()).toEqual([...required].sort());
});

it('gives no hint of the required age in the year question', () => {
  const ageTexts = [fr.yearTitle, fr.yearLabel, fr.yearNotKept, en.yearTitle, en.yearLabel, en.yearNotKept];
  for (const text of ageTexts) {
    expect(text).not.toMatch(/\b(18|19|adult|majeur)\b/i);
  }
});

it('never promises that a comment is private', () => {
  expect(fr.publicNotice).toContain('public');
  expect(en.publicNotice).toContain('public');
});

it('agrees backup phrasing with presence of a date', () => {
  expect(fr.withdrawnBody(null)).not.toMatch(/\d{4}/);
  expect(fr.withdrawnBody('2027-01-15')).toContain('2027-01-15');
  expect(en.erasedBody(null)).not.toMatch(/\d{4}/);
  expect(en.erasedBody('2027-01-15')).toContain('2027-01-15');
});
