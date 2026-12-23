/** Every text about the sound, in French and in English. texts.test.ts compares both. */
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Son',
  mute: 'Couper le son',
  unmute: 'Remettre le son',
  music: 'Musique',
  effects: 'Bruitages',
  voice: 'Voix',
};

export const en: typeof fr = {
  title: 'Sound',
  mute: 'Turn the sound off',
  unmute: 'Turn the sound on',
  music: 'Music',
  effects: 'Effects',
  voice: 'Voice',
};

export const texts = spoken({ fr, en });
