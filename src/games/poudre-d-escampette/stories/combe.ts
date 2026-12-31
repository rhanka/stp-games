import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { TrickLabels } from '../descent/hud';

export const fr = {
  ready: ['Glisse le pouce pour tourner.', 'Tourne avec ← et →.'] as Words,
  ground: { groomed: 'Damée', powder: 'Poudreuse', ice: 'Glace', crust: 'Croûte' },
  air: 'En l’air',
  rail: 'Sur le rail',
  fall: 'Debout dans un instant',
  finish: 'Arrivée',
  falls: (n: number) => n === 1 ? '1 chute' : `${n} chutes`,
  tricks: {
    grabs: { nose: 'Grab avant', tail: 'Grab arrière', edge: 'Grab carre', cross: 'Grab croisé' },
    frontflip: 'Frontflip',
    backflip: 'Backflip',
    railFlat: 'Slide rail',
    railKink: 'Rail cassé',
    box: 'Slide box',
  } satisfies TrickLabels as TrickLabels,
};

export const en: typeof fr = {
  ready: ['Slide your thumb to turn.', 'Turn with ← and →.'],
  ground: { groomed: 'Groomed', powder: 'Powder', ice: 'Ice', crust: 'Crust' },
  air: 'Airborne',
  rail: 'On the rail',
  fall: 'Back up in a moment',
  finish: 'Finish',
  falls: (n: number) => n === 1 ? '1 fall' : `${n} falls`,
  tricks: {
    grabs: { nose: 'Nose grab', tail: 'Tail grab', edge: 'Edge grab', cross: 'Cross grab' },
    frontflip: 'Frontflip',
    backflip: 'Backflip',
    railFlat: 'Rail slide',
    railKink: 'Kinked rail',
    box: 'Box slide',
  },
};

export const downhill = spoken({ fr, en });
