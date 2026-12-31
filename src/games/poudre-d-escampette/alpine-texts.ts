import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const fr = {
  mountain: 'La grande combe',
  gear: 'Équipement',
  skis: 'Skis',
  board: 'Snowboard',
  summary: 'Trace ta ligne en skis ou en snowboard dans une combe alpine.',
  rules: [
    ['Glisse de côté pour tourner.', 'Tourne avec ← et → ou le stick gauche.'],
    ['Maintiens pour te baisser. Relâche pour sauter.', 'Maintiens ↓, Espace ou le bouton du bas pour te baisser. Relâche pour sauter.'],
    'Suis le couloir entre les arbres et franchis les deux bosses.',
  ] as Words[],
};

const en: typeof fr = {
  mountain: 'The alpine bowl',
  gear: 'Equipment',
  skis: 'Skis',
  board: 'Snowboard',
  summary: 'Pick a line through an alpine bowl on skis or a snowboard.',
  rules: [
    ['Slide sideways to turn.', 'Turn with ← and → or the left stick.'],
    ['Hold to crouch. Release to jump.', 'Hold ↓, Space or the bottom button to crouch. Release to jump.'],
    'Follow the corridor between the trees and ride over both jumps.',
  ],
};

export const alpine = spoken({ fr, en });
