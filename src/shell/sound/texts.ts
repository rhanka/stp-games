/** Every text about the sound, in French and in English. The shell uses `fr` for now. texts.test.ts compares both. */
export const fr = {
  title: 'Son',
  mute: 'Couper le son',
  unmute: 'Remettre le son',
  music: 'Musique',
  effects: 'Bruitages',
};

export const en: typeof fr = {
  title: 'Sound',
  mute: 'Turn the sound off',
  unmute: 'Turn the sound on',
  music: 'Music',
  effects: 'Effects',
};

export const texts = fr;
