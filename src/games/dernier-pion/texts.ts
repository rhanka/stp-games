/** Every sentence of the game. What all the games of tiles say is in src/tiles/texts.ts. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: readonly Words[];
  chapters: readonly string[];
  counted: string;
  aim: string;
  /** What the keys are on, for the screen readers. */
  tiles: { peg: string; chosen: string; hole: string; star: string; none: string };
  advice: readonly string[];
  tutorial: readonly { text: string; keys?: string }[];
}

export const fr: Texts = {
  title: 'Le dernier pion',
  summary: 'Chaque saut enlève un pion : il ne doit en rester qu’un.',
  learning: 'Raisonner à rebours, et choisir l’ordre de ses gestes.',
  rules: [
    ['Touche un pion, puis le trou où il doit sauter. Ou tire-le vers ce trou.', 'Les flèches vont d’un trou à l’autre, Entrée choisit le pion, puis le trou.'],
    'Un pion saute tout droit par-dessus son voisin, dans le trou vide juste derrière.',
    'Le pion sauté s’en va. Le dernier gagne une couronne.',
    'S’il y a une étoile sur le plateau, le dernier pion doit finir dessus.',
    'Plusieurs sauts à la suite avec le même pion comptent pour un seul coup.',
  ],
  chapters: ['La nappe du matin', 'Les étoiles', 'Le grand plateau', 'La couronne'],
  counted: 'Coups',
  aim: 'Saute, et ne garde qu’un seul pion.',
  tiles: { peg: 'pion', chosen: 'pion choisi', hole: 'trou vide', star: 'trou vide avec l’étoile', none: 'pas de trou' },
  advice: [
    'Un seul saut suffit.', 'Le même pion peut sauter deux fois.', 'Commence par un pion du bout.', 'Lequel doit partir en premier ?', 'Le dernier finit sur l’étoile.',
    'Garde les pions près les uns des autres.', 'Pense à la fin d’abord : d’où vient le dernier saut ?', 'Un pion garde toujours sa couleur : regarde où elle peut aller.', 'Enchaîne les sauts pour gagner des étoiles.', 'Libère l’étoile assez tôt.',
  ],
  tutorial: [
    { text: 'Touche le pion de gauche pour le choisir.', keys: 'Va sur le pion de gauche, puis appuie sur Entrée.' },
    { text: 'Touche le trou vide : le pion saute par-dessus son voisin.', keys: 'Va sur le trou vide, puis appuie sur Entrée.' },
    { text: 'Touche Annuler pour reprendre un coup.' },
    { text: 'Touche Indice : une flèche montre un bon saut.' },
  ],
};

export const en: Texts = {
  title: 'The Last Peg',
  summary: 'Each jump takes a peg away: finish with only one.',
  learning: 'Reasoning backwards, and choosing the order of your moves.',
  rules: [
    ['Tap a peg, then the hole where it should jump. Or drag it towards that hole.', 'The arrow keys go from hole to hole, Enter picks the peg, then the hole.'],
    'A peg jumps straight over its neighbour, into the empty hole right behind.',
    'The peg that was jumped goes away. The last one wins a crown.',
    'If there is a star on the board, the last peg has to end on it.',
    'Several jumps in a row with the same peg count as a single move.',
  ],
  chapters: ['The morning cloth', 'The stars', 'The large board', 'The crown'],
  counted: 'Moves',
  aim: 'Jump, and keep only one peg.',
  tiles: { peg: 'peg', chosen: 'chosen peg', hole: 'empty hole', star: 'empty hole with the star', none: 'no hole' },
  advice: [
    'A single jump is enough.', 'The same peg can jump twice.', 'Begin with a peg at the end.', 'Which one has to go first?', 'The last one ends on the star.',
    'Keep the pegs close to each other.', 'Think of the end first: where does the last jump come from?', 'A peg always keeps its colour: see where that colour can go.', 'Link the jumps to win stars.', 'Free the star early.',
  ],
  tutorial: [
    { text: 'Tap the peg on the left to pick it.', keys: 'Go to the peg on the left, then press Enter.' },
    { text: 'Tap the empty hole: the peg jumps over its neighbour.', keys: 'Go to the empty hole, then press Enter.' },
    { text: 'Tap Undo to take a move back.' },
    { text: 'Tap Hint to see a good jump.' },
  ],
};

export const texts = spoken({ fr, en });
