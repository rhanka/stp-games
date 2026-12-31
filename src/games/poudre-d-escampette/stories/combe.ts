import { language } from '../../../core/i18n';
import type { Words } from '../../../core/words';

export const fr = {
  ready: ['Glisse le pouce pour tourner.', 'Tourne avec ← et →.'] as Words,
  ground: { groomed: 'Damée', powder: 'Poudreuse', ice: 'Glace', crust: 'Croûte' },
  air: 'En l’air',
  fall: 'Debout dans un instant',
  finish: 'Arrivée',
  falls: (n: number) => n === 1 ? '1 chute' : `${n} chutes`,
};

export const en: typeof fr = {
  ready: ['Slide your thumb to turn.', 'Turn with ← and →.'] as Words,
  ground: { groomed: 'Groomed', powder: 'Powder', ice: 'Ice', crust: 'Crust' },
  air: 'Airborne',
  fall: 'Back up in a moment',
  finish: 'Finish',
  falls: (n: number) => n === 1 ? '1 fall' : `${n} falls`,
};

export const downhill = { fr, en }[language];
