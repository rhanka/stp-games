import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { TrickLabels } from '../descent/hud';

export const fr = {
  ready: ['Maintiens sur chaque bosse pour l’amortir, relâche pour tourner.', 'Maintiens ↓ ou Espace sur les bosses, tourne avec ← et →.'] as Words,
  ground: { groomed: 'Ligne creusée', powder: 'Poudreuse', ice: 'Glace', crust: 'Bosses' },
  air: 'Saut de bosses',
  rail: 'Sur le rail',
  fall: 'Debout dans un instant',
  finish: 'Champ de bosses franchi',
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
  ready: ['Hold over each bump to absorb it, release to turn.', 'Hold ↓ or Space over bumps, steer with ← and →.'],
  ground: { groomed: 'Worn line', powder: 'Powder', ice: 'Ice', crust: 'Moguls' },
  air: 'Mogul air',
  rail: 'On the rail',
  fall: 'Back up in a moment',
  finish: 'Moguls complete',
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

export const mogulsTexts = spoken({ fr, en });
