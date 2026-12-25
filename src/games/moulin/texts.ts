import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Le moulin',
  summary: 'Aligne trois pions pour fermer un moulin, et prends un pion à l’adversaire.',
  learning: 'Anticiper : préparer une double menace, et voir celle de l’autre à temps.',
  rules: [
    'Chacun pose d’abord ses neuf pions, un par tour, sur les points du plateau.',
    'Ensuite, un pion glisse le long d’une ligne jusqu’au point voisin, s’il est libre.',
    'Trois pions alignés sur une ligne forment un moulin : prends alors un pion adverse, mais pas dans un moulin s’il y en a d’autres.',
    'Qui n’a plus que trois pions peut sauter sur n’importe quel point libre.',
    'Tu gagnes quand l’adversaire n’a plus que deux pions, ou ne peut plus bouger.',
    'La partie est nulle si la même position revient trois fois, ou après trente coups chacun sans prise.',
  ],
  set: { label: 'Décor', classic: 'La cour du moulin', real: 'Ardoise et laiton' },
  reasons: {
    two: 'il ne reste que deux pions en face',
    blocked: 'plus aucun pion ne peut bouger en face',
    quiet: 'trente coups chacun sans prise',
    again: 'la même position est revenue trois fois',
  },
  place: 'pose un pion',
  choose: 'choisis un pion',
  slide: 'choisis où aller',
  fly: 'saute où tu veux',
  take: 'prends un pion',
  inHand: (count: number) => `À poser : ${count}`,
  onBoard: (count: number) => `En jeu : ${count}`,
  closes: 'Ce coup ferme un moulin.',
  blocks: 'Ce coup bloque un moulin.',
  tutorial: {
    place: ['Touche un point : ton pion s’y pose.', 'Vise un point avec les flèches, puis Entrée.'],
    mill: 'Ferme la ligne : trois pions, c’est un moulin !',
    take: 'Prends le pion entouré de rouge que tu veux.',
    block: 'Attention : bloque la ligne des Blancs.',
    slide: 'Glisse ton pion d’un point pour fermer le moulin.',
  },
};

export const en: typeof fr = {
  title: 'Nine Men’s Morris',
  summary: 'Line up three pieces to close a mill, and take a piece from the other player.',
  learning: 'Thinking ahead: building two threats at once, and seeing the other player’s in time.',
  rules: [
    'First, you each place your nine pieces, one per turn, on the points of the board.',
    'After that, a piece slides along a line to the next point, if it is empty.',
    'Three pieces in a row on a line make a mill: take a piece from the other player, but not from a mill if there are others.',
    'When you have only three pieces left, they can jump to any empty point.',
    'You win when the other player has only two pieces left, or cannot move.',
    'The game is a draw if the same position comes three times, or after thirty moves each without a capture.',
  ],
  set: { label: 'Look', classic: 'The yard of the mill', real: 'Slate and brass' },
  reasons: {
    two: 'only two pieces are left on the other side',
    blocked: 'no piece of the other side can move',
    quiet: 'thirty moves each without a capture',
    again: 'the same position came three times',
  },
  place: 'place a piece',
  choose: 'pick a piece',
  slide: 'pick where to go',
  fly: 'jump anywhere',
  take: 'take a piece',
  inHand: (count) => `To place: ${count}`,
  onBoard: (count) => `In play: ${count}`,
  closes: 'This move closes a mill.',
  blocks: 'This move blocks a mill.',
  tutorial: {
    place: ['Tap a point: your piece goes there.', 'Aim at a point with the arrow keys, then Enter.'],
    mill: 'Close the line: three pieces make a mill!',
    take: 'Take any of the pieces with a red ring.',
    block: 'Watch out: block White’s line.',
    slide: 'Slide your piece one point to close the mill.',
  },
};

// Every game of the family has at least these.
export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
