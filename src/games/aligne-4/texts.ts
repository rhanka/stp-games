/** Every text of the game, in French and in English. Each status fits on two short lines at 360 px. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Player } from './rules';

export const fr = {
  title: 'Aligne 4',
  summary: 'Faire tomber ses jetons dans la grille et en aligner quatre avant l’autre.',
  learning: 'Anticiper le coup suivant, repérer des alignements et surveiller le jeu de l’autre.',
  rules: [
    'Chacun fait tomber un jeton à son tour dans une colonne de son choix.',
    'Le jeton se pose sur la case libre la plus basse.',
    'Le premier qui aligne quatre jetons gagne : en ligne, en colonne ou en diagonale.',
    'Si la grille est pleine sans alignement, il y a égalité.',
    ['Touche une colonne pour y lâcher un jeton.', 'Au clavier : flèches gauche et droite, puis Entrée.'],
    'En 3D, fais glisser la table pour tourner autour de la grille. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  opponent: { label: 'Adversaire', computer: 'L’ordinateur', two: 'À deux sur cet appareil' },
  level: { label: 'Niveau de l’ordinateur', easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  view: 'Vue',
  set: { label: 'Décor', classic: 'Grille bleue', real: 'Noyer et ivoire' },

  tutorial: {
    drop: ['Touche une colonne : le jeton tombe tout en bas.', 'Au clavier : flèches gauche et droite, puis Entrée.'],
    align: 'Quatre jetons alignés gagnent : complète la ligne.',
    diagonal: 'La diagonale compte aussi, comme la colonne.',
    block: 'Les Croix en ont trois : bloque la colonne.',
  },

  turn: (player: Player): string => `Au tour des ${player === 1 ? 'Ronds' : 'Croix'}.`,
  thinking: 'L’ordinateur réfléchit…',
  yourTurn: 'À toi de jouer, avec les Ronds.',
  full: 'Cette colonne est pleine, il faut en choisir une autre.',
  wins: (player: Player): string => `Les ${player === 1 ? 'Ronds' : 'Croix'} ont aligné quatre jetons.`,
  computerWins: 'L’ordinateur a aligné quatre jetons.',
  youWin: 'Tu as aligné quatre jetons.',
  draw: 'La grille est pleine, sans alignement de quatre jetons.',
  /** Over the 3D view, until the player has turned it or played. */
  help: 'Glisse la table pour tourner autour de la grille.',
};

export const en: typeof fr = {
  title: 'Four in a Row',
  summary: 'Drop your discs into the grid and be the first to line up four.',
  learning: 'Thinking one move ahead, spotting lines and watching what the other player does.',
  rules: [
    'Take turns to drop a disc into any column.',
    'The disc lands on the lowest empty space.',
    'The first to line up four discs wins: across, up and down, or on a diagonal.',
    'If the grid is full and nobody has four in a row, it is a draw.',
    ['Tap a column to drop a disc into it.', 'With the keyboard: left and right arrows, then Enter.'],
    'In 3D, drag the table to turn around the grid. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  opponent: { label: 'Opponent', computer: 'The computer', two: 'Two players, one device' },
  level: { label: 'Computer level', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  view: 'View',
  set: { label: 'Look', classic: 'Blue grid', real: 'Walnut and ivory' },

  tutorial: {
    drop: ['Tap a column: the disc falls to the bottom.', 'With the keyboard: left and right arrows, then Enter.'],
    align: 'Four discs in a row win: complete the line.',
    diagonal: 'A diagonal counts too, and so does a column.',
    block: 'The Crosses have three: block the column.',
  },

  turn: (player) => (player === 1 ? 'Circles to play.' : 'Crosses to play.'),
  thinking: 'The computer is thinking…',
  yourTurn: 'Your turn: you play the Circles.',
  full: 'This column is full. Choose another one.',
  wins: (player) => `The ${player === 1 ? 'Circles' : 'Crosses'} have four in a row.`,
  computerWins: 'The computer has four in a row.',
  youWin: 'You have four in a row.',
  draw: 'The grid is full, and nobody has four in a row.',
  help: 'Drag the table to turn around the grid.',
};

export const texts = spoken({ fr, en });
