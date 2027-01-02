import { spoken } from '../../../../core/i18n';
import type { WorldTexts } from '../../worldPart';

export const fr: WorldTexts = {
  world: '1 · L’atelier',
  courses: {
    billet: 'Le billet plié',
  },
  beats: [
    '« Premier rang. Je ne vois que du bois. »',
    '« Même d’ici, la fenêtre est trop haute. »',
    '« Son ombre arrive jusqu’à nous ! »',
  ],
};

export const en: WorldTexts = {
  world: '1 · Workshop',
  courses: {
    billet: 'Folded ticket',
  },
  beats: [
    '“Front row. All I see is wood.”',
    '“Even up here, the window is too high.”',
    '“Her shadow reaches us!”',
  ],
};

export const texts = spoken({ fr, en });
