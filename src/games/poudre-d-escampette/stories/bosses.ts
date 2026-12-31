import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { TrickLabels } from '../descent/hud';

export const fr = {
  summary: 'Amortis un champ de bosses raide et place deux sauts acrobatiques.',
  rules: [
    ['Glisse de côté pour tourner.', 'Tourne avec ← et → ou le stick gauche.'],
    ['Maintiens pour te baisser. Relâche pour sauter.', 'Maintiens ↓, Espace ou le bouton du bas pour te baisser. Relâche pour sauter.'],
    ['En l’air, glisse de côté pour tourner, haut ou bas pour un salto, ou reste fixe pour un grab.', 'En l’air, ← et → font tourner, ↑ et ↓ font un salto, Espace attrape la planche ou les skis.'],
    'Maintiens sur chaque bosse pour l’amortir, relâche dans le creux et vise les deux sauts.',
  ] as Words[],
  lesson: [
    { text: 'Maintiens sur chaque bosse pour l’amortir.', keys: 'Maintiens ↓ ou Espace sur chaque bosse.' },
    { text: 'Relâche dans le creux et enchaîne des virages courts.', keys: 'Relâche dans le creux et tourne avec ← et →.' },
    { text: 'Saute sur le tremplin et place une figure en l’air.', keys: 'Saute sur le tremplin et place une figure.' },
    { text: 'Suis les traces creusées et vise les deux sauts !' },
  ] as readonly { text: string; keys?: string }[],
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
  summary: 'Absorb a steep mogul field and throw two aerial tricks.',
  rules: [
    ['Slide sideways to turn.', 'Turn with ← and → or the left stick.'],
    ['Hold to crouch. Release to jump.', 'Hold ↓, Space or the bottom button to crouch. Release to jump.'],
    ['In the air, slide sideways to spin, up or down to flip, or hold still to grab.', 'In the air, ← and → spin, ↑ and ↓ flip, Space grabs your board or skis.'],
    'Hold over each bump to absorb it, release in the trough and hit both jumps.',
  ],
  lesson: [
    { text: 'Hold over each bump to absorb it.', keys: 'Hold ↓ or Space over each bump.' },
    { text: 'Release in the trough and link short turns.', keys: 'Release in the trough and steer with ← and →.' },
    { text: 'Launch off the jump and throw an air trick.', keys: 'Launch off the jump and throw a trick.' },
    { text: 'Follow the worn lines and nail both jumps!' },
  ],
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
