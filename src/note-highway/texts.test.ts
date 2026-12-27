import { expect, it, vi } from 'vitest';

it.each([
  ['fr', ['Ré♯', 'Sol♯', 'Ré♭', 'La♭', 'Mi♭'], 'Ah ! vous dirai-je, maman'],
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
