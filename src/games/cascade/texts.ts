/** Every text of the game, in French and in English. Each status fits on one line at 360 px. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { Kind } from './rules';

export const fr = {
  title: 'Cascade',
  summary: 'Empile des feuilles, des gouttes, des soleils et des pierres, puis regarde-les tomber en chaîne.',
  learning: 'Se repérer dans l’espace, imaginer une rotation et prévoir les effets d’une action.',
  rules: [
    'Place chaque pièce qui descend dans le puits.',
    'Le contour en pointillé montre où la pièce va se poser.',
    'Une ligne pleine disparaît.',
    'Cinq symboles pareils ou plus qui se touchent par un côté disparaissent aussi.',
    'Ensuite, tout ce qui est en l’air tombe : une chaîne peut commencer et rapporte plus de points.',
    'La partie se termine quand une nouvelle pièce n’a plus de place en haut.',
    [
      'Au doigt : touche le puits pour tourner, glisse pour déplacer, lance vers le bas pour poser. Les boutons font la même chose.',
      'Au clavier : flèches pour déplacer, descendre et tourner, Espace pour poser, X pour tourner dans l’autre sens.',
    ],
  ] as Words[],
  pace: { label: 'Rythme', progressive: 'Progressif', calm: 'Calme, vitesse constante' },

  first: 'Place la première pièce.',
  aim: 'Forme une ligne ou un groupe de 5.',
  full: 'Le puits est plein.',
  points: (count: number) => `${count} ${count > 1 ? 'points' : 'point'}`,
  gain: (what: string, points: string) => `${what} : +${points}.`,
  levelNow: (level: number) => `Niveau ${level}`,
  chain: (length: number) => `Chaîne ×${length}`,
  rows: (count: number) => `${count} ${count > 1 ? 'lignes' : 'ligne'}`,
  groups: (count: number) => `${count} groupes`,
  /** Always several: a group has five symbols or more. */
  kinds: { leaf: 'feuilles', drop: 'gouttes', sun: 'soleils', stone: 'pierres' } satisfies Record<Kind, string>,
  and: ' et ',
  finished: (points: string) => `Le puits est plein. Tu as ${points}.`,

  // On the canvas
  next: 'Suivante',
  calm: 'Calme',
  level: 'Niveau',
  best: 'Chaîne max.',
  toClear: 'Pour effacer',
  fullRow: 'ligne pleine',
  same: '5 pareils',
  side: 'côte à côte',
  over: 'Puits plein',
  buttons: { left: 'Gauche', right: 'Droite', rotate: 'Tourner', down: 'Bas', drop: 'Poser' } satisfies Record<ButtonId, string>,
};

export const en: typeof fr = {
  title: 'Cascade',
  summary: 'Stack up leaves, raindrops, suns and stones, then watch them tumble one after another.',
  learning: 'Picturing how a shape turns, finding where it fits and guessing what happens next.',
  rules: [
    'Find a place in the well for each falling piece.',
    'The dotted outline shows where the piece will land.',
    'A full row disappears.',
    'Five or more matching symbols that touch side by side disappear too.',
    'Then everything left in the air falls down. This can start a chain, which is worth more points.',
    'The game ends when there is no room at the top for a new piece.',
    [
      'With a finger: tap the well to turn, slide to move, flick down to drop. The buttons do the same.',
      'With the keyboard: arrows to move, go down and turn, Space to drop, X to turn the other way.',
    ],
  ],
  pace: { label: 'Pace', progressive: 'Faster and faster', calm: 'Calm, always the same speed' },

  first: 'Place the first piece.',
  aim: 'Make a full row or a group of 5.',
  full: 'The well is full.',
  points: (count) => `${count} ${count === 1 ? 'point' : 'points'}`,
  gain: (what, points) => `${what}: +${points}.`,
  levelNow: (level) => `Level ${level}`,
  chain: (length) => `Chain ×${length}`,
  rows: (count) => `${count} ${count === 1 ? 'row' : 'rows'}`,
  groups: (count) => `${count} groups`,
  kinds: { leaf: 'leaves', drop: 'raindrops', sun: 'suns', stone: 'stones' },
  and: ' and ',
  finished: (points) => `The well is full. You have ${points}.`,

  next: 'Next',
  calm: 'Calm',
  level: 'Level',
  best: 'Best chain',
  toClear: 'To clear',
  fullRow: 'a full row',
  same: '5 the same',
  side: 'side by side',
  over: 'The well is full',
  buttons: { left: 'Left', right: 'Right', rotate: 'Turn', down: 'Down', drop: 'Drop' },
};

export const texts = spoken({ fr, en });
