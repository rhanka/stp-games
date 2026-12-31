import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { ParkTrickLabels } from '../descent/parkDecor';

export const fr = {
  summary: 'Enchaîne tremplins, rails et half-pipe de nuit sous les projecteurs.',
  rules: [
    ['Glisse de côté pour tourner.', 'Tourne avec ← et → ou le stick gauche.'],
    ['Maintiens pour te baisser. Relâche pour sauter.', 'Maintiens ↓, Espace ou le bouton du bas pour te baisser. Relâche pour sauter.'],
    ['En l’air, glisse de côté pour tourner, haut ou bas pour un salto, ou reste fixe pour un grab.', 'En l’air, ← et → font tourner, ↑ et ↓ font un salto, Espace attrape la planche ou les skis.'],
    'Chaque zone offre un module facile à gauche et un difficile à droite, jusqu’au half-pipe.',
  ] as Words[],
  lesson: [
    { text: 'Relâche au bord du tremplin pour t’envoler.', keys: 'Maintiens Espace puis relâche au bord du tremplin.' },
    { text: 'En l’air, glisse pour tourner ou tiens pour un grab.', keys: 'En l’air, ← ou → pour tourner, Espace pour un grab.' },
    { text: 'Glisse sur la box ou le rail en gardant l’équilibre.', keys: 'Glisse sur la box et équilibre avec ← et →.' },
    { text: 'Varie tes figures pour faire grimper le multiplicateur !' },
  ] as readonly { text: string; keys?: string }[],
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
  } satisfies ParkTrickLabels as ParkTrickLabels,
};

export const en: typeof fr = {
  summary: 'Link kickers, rails and a half pipe at night under floodlights.',
  rules: [
    ['Slide sideways to turn.', 'Turn with ← and → or the left stick.'],
    ['Hold to crouch. Release to jump.', 'Hold ↓, Space or the bottom button to crouch. Release to jump.'],
    ['In the air, slide sideways to spin, up or down to flip, or hold still to grab.', 'In the air, ← and → spin, ↑ and ↓ flip, Space grabs your board or skis.'],
    'Every pair offers an easy feature on the left and a hard one on the right, ending in a half pipe.',
  ],
  lesson: [
    { text: 'Release at the kicker lip to take off.', keys: 'Hold Space then release at the kicker lip.' },
    { text: 'In the air, slide to spin or hold for a grab.', keys: 'In the air, ← or → to spin, Space for a grab.' },
    { text: 'Slide the box or rail and keep your balance.', keys: 'Slide the box and balance with ← and →.' },
    { text: 'Mix your tricks to build the multiplier!' },
  ],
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
