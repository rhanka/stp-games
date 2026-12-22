import { expect, it } from 'vitest';
import type { GameMeta } from './contract';
import { formats, gameLanguage, localize, textIn, type Text, type Translated } from './i18n';

const french: GameMeta = {
  id: 'demo', title: 'Démo', summary: 'Un essai.', learning: 'Rien.', rules: ['Jouez.'], players: 1, view: { width: 10, height: 20 },
};
const both: GameMeta<Text> = {
  ...french,
  title: { fr: 'Démo', en: 'Demo' },
  summary: { fr: 'Un essai.', en: 'A trial.' },
  learning: { fr: 'Rien.', en: 'Nothing.' },
  rules: [{ fr: 'Jouez.', en: 'Play.' }],
  options: [{
    id: 'speed', label: { fr: 'Vitesse', en: 'Speed' }, choices: [{ value: 'slow', label: { fr: 'Lente', en: 'Slow' } }], default: 'slow',
  }],
};

it('rejects a missing or an extra key when the types are checked', () => {
  const fr = { start: 'Partez.', score: (points: number) => `${points}` };
  const complete: Translated<typeof fr> = { fr, en: { start: 'Go.', score: (points) => `${points}` } };
  // @ts-expect-error `score` is missing
  const missing: Translated<typeof fr> = { fr, en: { start: 'Go.' } };
  // @ts-expect-error `more` does not exist in French
  const extra: Translated<typeof fr> = { fr, en: { start: 'Go.', score: () => '', more: '' } };
  // @ts-expect-error a text needs both languages
  const half: Text = { fr: 'Partez.' };
  expect([complete, missing, extra, half]).toHaveLength(4);
});

it('gives the metadata in one language and keeps everything else', () => {
  expect(localize(both, 'en')).toEqual({
    id: 'demo', title: 'Demo', summary: 'A trial.', learning: 'Nothing.', rules: ['Play.'], players: 1, view: { width: 10, height: 20 },
    options: [{ id: 'speed', label: 'Speed', choices: [{ value: 'slow', label: 'Slow' }], default: 'slow' }],
  });
  expect(localize(both, 'fr').title).toBe('Démo');
  expect(localize(french, 'en')).toEqual(french);
  expect([textIn('Démo', 'en'), textIn(both.title, 'en')]).toEqual(['Démo', 'Demo']);
});

it('keeps a game in French until all its metadata is translated', () => {
  expect(gameLanguage(both, 'en')).toBe('en');
  expect(gameLanguage(both, 'fr')).toBe('fr');
  expect(gameLanguage(french, 'en')).toBe('fr');
  expect(gameLanguage({ ...both, rules: ['Jouez.'] }, 'en')).toBe('fr');
});

it('agrees nouns and writes numbers and dates as each language does', () => {
  const nouns = { one: 'point', other: 'points' };
  expect([0, 1, 2].map((n) => formats.fr.count(n, nouns))).toEqual(['0 point', '1 point', '2 points']);
  expect([0, 1, 2].map((n) => formats.en.count(n, nouns))).toEqual(['0 points', '1 point', '2 points']);
  expect(formats.fr.number(5760)).toMatch(/^5\s760$/);
  expect(formats.en.number(5760)).toBe('5,760');
  const day = Date.UTC(2026, 6, 14, 12);
  const options = { dateStyle: 'long', timeZone: 'UTC' } as const;
  expect(formats.fr.date(day, options)).toBe('14 juillet 2026');
  expect(formats.en.date(day, options)).toBe('July 14, 2026');
});
