/** What every game of the family says. The sentences of one game are in its own texts.ts. */
import { spoken } from '../core/i18n';
import type { Words } from '../core/words';
import type { Side } from './types';

export const fr = {
  opponent: { label: 'Adversaire', computer: 'L’ordinateur', two: 'À deux sur cet appareil' },
  level: { label: 'Niveau de l’ordinateur', easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  first: { label: 'Qui commence', turns: 'Chacun son tour', you: 'Toi', computer: 'L’ordinateur' },
  view: 'Vue',
  rules: [
    ['« Indice » montre un bon coup. « Annuler » reprend le dernier.', '« Indice » (en bas du plateau) montre un bon coup. « Annuler », ou X, reprend le dernier.'],
    ['', 'Au clavier : flèches pour viser, Entrée pour jouer.'],
    'En 3D, fais glisser la table pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],

  you: 'Toi',
  computer: 'Ordinateur',
  sides: ['Noirs', 'Blancs'] as readonly string[],
  yourTurn: (what: string) => `À toi : ${what}.`,
  sideTurn: (side: Side, what: string) => `${side === 0 ? 'Noirs' : 'Blancs'} : ${what}.`,
  thinking: 'L’ordinateur réfléchit…',
  searching: 'Je cherche un bon coup…',
  hint: 'Regarde les cases marquées.',
  notHere: 'Pas ici : essaie une autre case.',
  /** For the screen readers: the eyes have the mark, and count otherwise on a board with places left out. */
  notAt: (row: number, column: number) => `Pas ici (ligne ${row}, colonne ${column}) : essaie une autre case.`,
  damaged: 'Ta partie était abîmée. On en commence une neuve !',
  earlier: 'Ta partie reprend un peu plus tôt.',

  youWin: 'Tu gagnes',
  computerWins: 'L’ordinateur gagne',
  sideWins: (side: Side) => `Les ${side === 0 ? 'Noirs' : 'Blancs'} gagnent`,
  draw: 'Partie nulle',
  because: (verdict: string, reason: string) => `${verdict} : ${reason}.`,

  // On the canvas
  hintButton: 'Indice',
  help: 'Glisse la table pour tourner autour du plateau.',
};

export const en: typeof fr = {
  opponent: { label: 'Opponent', computer: 'The computer', two: 'Two players, one device' },
  level: { label: 'Computer level', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  first: { label: 'Who starts', turns: 'Take turns', you: 'You', computer: 'The computer' },
  view: 'View',
  rules: [
    ['“Hint” shows a good move. “Undo” takes the last one back.', '“Hint” (under the board) shows a good move. “Undo”, or X, takes the last one back.'],
    ['', 'With the keyboard: arrow keys to aim, Enter to play.'],
    'In 3D, drag the table to turn around the board. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],

  you: 'You',
  computer: 'Computer',
  sides: ['Black', 'White'],
  yourTurn: (what) => `Your turn: ${what}.`,
  sideTurn: (side, what) => `${side === 0 ? 'Black' : 'White'}: ${what}.`,
  thinking: 'The computer is thinking…',
  searching: 'Looking for a good move…',
  hint: 'Look at the marked places.',
  notHere: 'Not here: try another place.',
  notAt: (row, column) => `Not here (row ${row}, column ${column}): try another place.`,
  damaged: 'Your game was damaged. Let’s start a new one!',
  earlier: 'Your game picks up a little earlier.',

  youWin: 'You win',
  computerWins: 'The computer wins',
  sideWins: (side) => `${side === 0 ? 'Black' : 'White'} wins`,
  draw: 'A draw',
  because: (verdict, reason) => `${verdict}: ${reason}.`,

  hintButton: 'Hint',
  help: 'Drag the table to turn around the board.',
};

export const texts = spoken({ fr, en });
