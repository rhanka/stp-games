/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Player } from './rules';

export const fr = {
  title: 'Reversi',
  summary: 'Place tes disques, retourne ceux de l’adversaire et termine avec le plus de disques.',
  learning: 'Anticipation spatiale : prévoir les lignes, les coins et la mobilité de l’adversaire.',
  rules: [
    'Chaque joueur place un disque sur une case vide qui retourne au moins un disque adverse.',
    'Les disques sont retournés en ligne droite : horizontale, verticale ou diagonale.',
    'Si un joueur n’a aucun coup possible, il passe son tour.',
    'La partie se termine quand les deux joueurs sont bloqués : le plus de disques l’emporte.',
    ['', 'Au clavier : flèches pour viser, Entrée pour jouer, X pour aller au coup légal suivant.'],
    'En 3D, fais glisser la table pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  opponent: { label: 'Adversaire', computer: 'L’ordinateur', two: 'À deux sur cet appareil' },
  level: { label: 'Niveau de l’ordinateur', easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  view: 'Vue',
  set: { label: 'Décor', classic: 'Plateau de bois', real: 'Ébène et ivoire' },

  yourTurn: 'À toi de jouer.',
  thinking: 'L’ordinateur réfléchit…',
  turn: (player: Player): string => `Au tour du Joueur ${player + 1} · ${player === 0 ? 'point' : 'losange'}.`,
  passes: (player: Player): string => `Joueur ${player + 1} passe : aucun coup.`,
  youPass: 'Tu passes : aucun coup.',
  computerPasses: 'Ordinateur passe : aucun coup.',
  computerFlips: (count: number): string => `L’ordinateur retourne ${count} ${count === 1 ? 'disque' : 'disques'}.`,
  flipped: (count: number): string => (count === 1 ? '1 disque retourné.' : `${count} disques retournés.`),
  draw: (each: number) => `Match nul : ${each} partout.`,
  wins: (player: Player, first: number, second: number): string => `Joueur ${player + 1} gagne : ${first} à ${second}.`,
  youWin: (first: number, second: number) => `Victoire : ${first} à ${second}.`,
  youLose: (first: number, second: number) => `Défaite : ${first} à ${second}.`,
  illegal: 'Coup illégal : case non marquée.',

  // On the canvas
  player: (player: Player) => `Joueur ${player + 1}`,
  you: 'Toi',
  computer: 'Ordinateur',
  discs: ['Disque point', 'Disque losange'] as readonly string[],
  helpFlat: ['Touche une case marquée pour jouer.', 'Flèches + Entrée · X : coup légal suivant.'] as Words,
  help: 'Glisse la table pour tourner autour du plateau.',
};

export const en: typeof fr = {
  title: 'Reversi',
  summary: 'Place your discs, turn over the other player’s, and finish with the most discs.',
  learning: 'Thinking ahead in space: lines, corners, and the moves left to the other player.',
  rules: [
    'Place a disc on an empty square so that it turns over at least one disc of the other player.',
    'Discs are turned over in straight lines: across, up and down, or on a diagonal.',
    'If you have no possible move, you miss a turn.',
    'The game ends when neither player can move. The one with the most discs wins.',
    ['', 'With the keyboard: arrow keys to aim, Enter to play, X to go to the next possible move.'],
    'In 3D, drag the table to turn around the board. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  opponent: { label: 'Opponent', computer: 'The computer', two: 'Two players, one device' },
  level: { label: 'Computer level', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  view: 'View',
  set: { label: 'Look', classic: 'Wooden board', real: 'Ebony and ivory' },

  yourTurn: 'Your turn.',
  thinking: 'The computer is thinking…',
  turn: (player) => `Player ${player + 1} to play · ${player === 0 ? 'dot' : 'diamond'}.`,
  passes: (player) => `Player ${player + 1} has no move: turn missed.`,
  youPass: 'You have no move: turn missed.',
  computerPasses: 'The computer has no move.',
  computerFlips: (count) => `The computer turns over ${count} ${count === 1 ? 'disc' : 'discs'}.`,
  flipped: (count) => `${count} ${count === 1 ? 'disc' : 'discs'} turned over.`,
  draw: (each) => `A draw: ${each} each.`,
  wins: (player, first, second) => `Player ${player + 1} wins: ${first} to ${second}.`,
  youWin: (first, second) => `You win: ${first} to ${second}.`,
  youLose: (first, second) => `You lose: ${first} to ${second}.`,
  illegal: 'Play on a square that is marked.',

  player: (player) => `Player ${player + 1}`,
  you: 'You',
  computer: 'Computer',
  discs: ['Dot disc', 'Diamond disc'],
  helpFlat: ['Tap a marked square to play.', 'Arrows + Enter · X: next possible move.'],
  help: 'Drag the table to turn around the board.',
};

export const texts = spoken({ fr, en });
