import { expect, it } from 'vitest';
import { DENSITIES, FEATURE, plan, safeSide } from './android-store.mjs';

const game = {
  id: 'flipper',
  titles: { fr: 'Flipper des histoires', en: 'Storybook Pinball' },
  colours: { background: '#25475c' },
};

it('keeps the 3D subject inside the safe circle at every adaptive density', () => {
  const { icon, foregrounds } = plan(game);
  expect(icon).toMatchObject({ size: 512, subject: 432, background: '#25475c' });
  expect(foregrounds.map(({ size }) => size)).toEqual(DENSITIES.map(([, size]) => size));
  for (const { size, subject, file, background } of foregrounds) {
    expect(subject).toBe(Math.floor((size * 66) / (108 * Math.SQRT2)));
    expect(subject).toBe(safeSide(size));
    expect(file).toMatch(/^android\/app\/generated\/flipper\/res\/drawable-\w+\/ic_launcher_foreground\.png$/);
    expect(background).toMatchObject({ alpha: 0 });
  }
});

it('plans one wide feature with the matching title per store language', () => {
  expect(FEATURE).toEqual({ width: 1024, height: 500 });
  expect(plan(game).features).toEqual([
    { language: 'fr', title: game.titles.fr, file: 'android/store/flipper/feature-1024x500-fr.png' },
    { language: 'en', title: game.titles.en, file: 'android/store/flipper/feature-1024x500-en.png' },
  ]);
});
