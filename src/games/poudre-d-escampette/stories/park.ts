import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { TrickLabels } from '../descent/hud';

export const fr = {
  ready: ['Choisis ta ligne : facile à gauche, difficile à droite.', 'Tourne avec ← et →, relâche Espace au bord du tremplin.'] as Words,
  ground: { groomed: 'Damée', powder: 'Poudreuse', ice: 'Glace', crust: 'Croûte' },
  air: 'En l’air',
  rail: 'Sur le rail',
  fall: 'Debout dans un instant',
  finish: 'Fin du snowpark',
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
  ready: ['Pick a line: easy on the left, hard on the right.', 'Steer with ← and →, release Space at the lip.'],
  ground: { groomed: 'Groomed', powder: 'Powder', ice: 'Ice', crust: 'Crust' },
  air: 'Airborne',
  rail: 'On the rail',
  fall: 'Back up in a moment',
  finish: 'Park complete',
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

export const parkTexts = spoken({ fr, en });
