import { spoken } from '../../../core/i18n';
import type { Words } from '../../../core/words';
import type { TrickLabels } from '../descent/hud';

export const fr = {
  summary: 'Trace ta ligne en skis ou en snowboard dans une combe alpine.',
  rules: [
    ['Glisse de côté pour tourner.', 'Tourne avec ← et → ou le stick gauche.'],
    ['Maintiens pour te baisser. Relâche pour sauter.', 'Maintiens ↓, Espace ou le bouton du bas pour te baisser. Relâche pour sauter.'],
    ['En l’air, glisse de côté pour tourner, haut ou bas pour un salto, ou reste fixe pour un grab.', 'En l’air, ← et → font tourner, ↑ et ↓ font un salto, Espace attrape la planche ou les skis.'],
    'Franchis bosses naturelles, mouvements de terrain et corniches.',
  ] as Words[],
  lesson: [
    { text: 'Glisse le pouce de côté pour tracer ta ligne.', keys: 'Tourne avec ← et →.' },
    { text: 'Maintiens pour te baisser, relâche pour sauter.', keys: 'Maintiens ↓ ou Espace, puis relâche pour sauter.' },
    { text: 'En l’air, glisse de côté pour tourner ou reste fixe.', keys: 'En l’air, ← ou → pour tourner, Espace pour un grab.' },
    { text: 'Franchis bosses et corniches, bonne descente !' },
  ] as readonly { text: string; keys?: string }[],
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
  summary: 'Pick a line through an alpine bowl on skis or a snowboard.',
  rules: [
    ['Slide sideways to turn.', 'Turn with ← and → or the left stick.'],
    ['Hold to crouch. Release to jump.', 'Hold ↓, Space or the bottom button to crouch. Release to jump.'],
    ['In the air, slide sideways to spin, up or down to flip, or hold still to grab.', 'In the air, ← and → spin, ↑ and ↓ flip, Space grabs your board or skis.'],
    'Ride natural jumps, wind lips, rollers and cliff drops.',
  ],
  lesson: [
    { text: 'Slide your thumb sideways to pick your line.', keys: 'Steer with ← and →.' },
    { text: 'Hold to crouch, then release to jump.', keys: 'Hold ↓ or Space, then release to jump.' },
    { text: 'In the air, slide sideways to spin or hold still.', keys: 'In the air, ← or → to spin, Space to grab.' },
    { text: 'Hit the lips and cliffs, enjoy the descent!' },
  ],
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
