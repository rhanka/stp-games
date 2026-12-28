import { expect, it, vi } from 'vitest';
import { en, fr } from './texts';

it.each([
  [0, 0, 0, '0 note juste sur 3.', '0 of 3 notes hit.'],
  [1, 1, 0, '1 note juste sur 3. 1 erreur de frappe. 0 point.', '1 of 3 notes hit. 1 wrong tap. 0 points.'],
  [2, 1, 1, '2 notes justes sur 3. 1 erreur de frappe. 1 point.', '2 of 3 notes hit. 1 wrong tap. 1 point.'],
  [4, 2, 2, '4 notes justes sur 5. 2 erreurs de frappe. 2 points.', '4 of 5 notes hit. 2 wrong taps. 2 points.'],
] as const)('agrees hits (%i), wrong taps (%i) and points (%i) with the locale', (hits, wrongs, score, french, english) => {
  const total = Math.max(3, hits + 1);
  expect(fr.result(hits, total, wrongs, score)).toBe(french);
  expect(en.result(hits, total, wrongs, score)).toBe(english);
});

it.each([
  ['fr', ['Ré♯', 'Sol♯', 'Ré♭', 'La♭', 'Mi♭'], 'Thème de Mozart'],
  ['en', ['D♯', 'G♯', 'D♭', 'A♭', 'E♭'], 'Twinkle, Twinkle'],
] as const)('uses the written accidentals and localized title in %s', async (language, labels, title) => {
  vi.resetModules();
  const { speak } = await import('../core/i18n');
  speak(language);
  try {
    const { tunes } = await import('./scores');
    const { piano } = await import('../games/pluie-de-touches/piano');
    const { texts } = await import('./texts');
    const elise = piano(tunes.elise.tones).arrange(tunes.elise.tones).notes;
    const largo = piano(tunes.largo.tones).arrange(tunes.largo.tones).notes;
    expect(elise.find(({ pitch }) => pitch === 75)?.label).toBe(labels[0]);
    expect(elise.find(({ pitch }) => pitch === 68)?.label).toBe(labels[1]);
    expect(largo.find(({ pitch }) => pitch === 61)?.label).toBe(labels[2]);
    expect(largo.find(({ pitch }) => pitch === 68)?.label).toBe(labels[3]);
    expect(largo.find(({ pitch }) => pitch === 63)?.label).toBe(labels[4]);
    expect(texts.pieces.mozart).toBe(title);
  } finally {
    speak('fr');
  }
});
