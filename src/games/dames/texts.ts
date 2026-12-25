/** Every text of the game, in French and in English. Each status fits on one line at 360 px. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { WHITE, type Result, type Side } from './rules';

type Draw = Extract<Result, { winner: null }>['reason'];

const side = (one: Side): string => (one === WHITE ? 'blancs' : 'noirs');
const pieces = (count: number): string => `${count} pièce${count > 1 ? 's' : ''}`;

export const fr = {
  title: 'Grand damier',
  summary: 'Le jeu de dames à dix cases de côté, à deux ou contre l’ordinateur.',
  learning: 'Anticiper plusieurs coups, comparer les prises et accepter un sacrifice pour en préparer une meilleure.',
  rules: [
    'Chaque camp a 20 pions sur les cases foncées. Les blancs commencent.',
    'Un pion avance d’une case en diagonale. Il prend vers l’avant et vers l’arrière.',
    'Prendre est obligatoire, et il faut prendre le plus de pièces possible. Les pièces concernées sont encadrées.',
    'Une prise à plusieurs sauts se joue case par case. Les pièces prises sont retirées à la fin.',
    'Un pion qui termine son coup sur la dernière rangée devient dame. S’il ne fait qu’y passer, il reste pion.',
    'La dame se déplace et prend à distance, sur toute la diagonale libre.',
    'Un joueur qui n’a plus de pièce ou qui ne peut plus jouer a perdu.',
    'La partie est nulle si la même position apparaît trois fois, après 25 coups chacun sans prise ni pion avancé, ou si une dame seule résiste assez longtemps en fin de partie.',
    ['', 'Au clavier : flèches pour viser, Entrée pour choisir, Retour arrière pour annuler.'],
    'En 3D, fais glisser la table ou une case vide pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où, même d’une pièce.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  opponent: { label: 'Adversaire', computer: 'Ordinateur', two: 'Deux joueurs' },
  level: { label: 'Niveau de l’ordinateur', easy: 'Facile', medium: 'Moyen', hard: 'Difficile' },
  side: { label: 'Ta couleur', white: 'Blancs', black: 'Noirs' },
  board: { label: 'Plateau', still: 'Fixe', turns: 'Tourne à chaque coup' },
  view: 'Vue',
  set: { label: 'Décor', classic: 'Plateau de bois', real: 'Ivoire et ébène' },

  // Where nothing can be done
  unfinished: 'La prise n’est pas finie.',
  framed: 'Joue une pièce encadrée.',
  blocked: 'Cette pièce est bloquée.',
  forbidden: 'Cette case n’est pas permise.',
  playOne: (turn: Side): string => `Joue une pièce ${turn === WHITE ? 'blanche' : 'noire'}.`,
  playYours: (turn: Side): string => `Joue une de tes pièces ${turn === WHITE ? 'blanche' : 'noire'}s.`,

  thinking: 'L’ordinateur réfléchit…',
  /** `only`: the number of the only square that is left. */
  choose: (only: number | null): string => (only === null ? 'Choisis la case.' : `Valide la case ${only}.`),
  capture: (at: number, of: number, only: number | null): string => `Prise ${at} sur ${of} : ${only === null ? 'choisis la case.' : `valide la case ${only}.`}`,
  /** The move of the computer, then what is asked of the player: `count` pieces to take, or 0. */
  answer: (move: string, count: number): string => `Ordinateur : ${move}. ${count > 0 ? `Prends ${pieces(count)}.` : 'À toi de jouer.'}`,
  yourTurn: (count: number): string => (count > 0 ? `À toi : prends ${pieces(count)}.` : 'À toi de jouer.'),
  sideTurn: (turn: Side, count: number): string => (count > 0 ? `Aux ${side(turn)} : prends ${pieces(count)}.` : `Aux ${side(turn)} de jouer.`),
  square: (square: number, piece: 'man' | 'king' | null, of: Side, playable: boolean): string => {
    const content = piece === null ? 'vide' : piece === 'king' ? `dame ${of === WHITE ? 'blanche' : 'noire'}` : `pion ${of === WHITE ? 'blanc' : 'noir'}`;
    return `Case ${square} : ${content}${playable ? ', jouable' : ''}.`;
  },

  draw: 'Partie nulle',
  sideWins: (winner: Side): string => `Les ${side(winner)} gagnent`,
  computerWins: 'L’ordinateur gagne',
  youWin: 'Tu gagnes',
  /** A verdict, then its reason. */
  because: (verdict: string, why: string): string => `${verdict} : ${why}.`,
  drawReasons: {
    repetition: 'la même position est apparue trois fois',
    kings: '25 coups chacun sans prise ni pion avancé',
    endgame: 'il reste trop peu de pièces pour gagner',
  } as Record<Draw, string>,
  sideLost: (loser: Side, captured: boolean): string => `les ${side(loser)} ${captured ? 'n’ont plus de pièce' : 'ne peuvent plus jouer'}`,
  computerLost: (captured: boolean): string => `l’ordinateur ${captured ? 'n’a plus de pièce' : 'ne peut plus jouer'}`,
  youLost: (captured: boolean): string => (captured ? 'tu n’as plus de pièce' : 'tu ne peux plus jouer'),

  /** Under the board, beside a small piece. */
  taken: (count: number) => `Prises : ${count}`,
  help: 'Glisse la table pour tourner autour du plateau.',
};

const colour = (one: Side): string => (one === WHITE ? 'White' : 'Black');
const count = (n: number): string => `${n} piece${n > 1 ? 's' : ''}`;

export const en: typeof fr = {
  title: 'Hundred Squares',
  summary: 'Draughts, or checkers, on a big board of ten by ten, for two players or against the computer.',
  learning: 'Thinking several moves ahead, comparing captures and giving up a piece to win more later.',
  rules: [
    'Each side has 20 pieces on the dark squares. White starts.',
    'A piece moves one square forward on a diagonal. It can capture forward and backward.',
    'You must capture when you can, and take as many pieces as possible. The pieces that can do it have a frame.',
    'Play a capture of several jumps square by square. The captured pieces leave the board at the end.',
    'A piece that ends its move on the last row becomes a king. If it only passes through, it stays as it is.',
    'A king moves and captures from afar, all along a free diagonal.',
    'You lose when you have no piece left, or when none of your pieces can move.',
    'It is a draw if the same position comes up three times, after 25 moves each with no capture and only kings moving, or if a king all alone holds out long enough at the end.',
    ['', 'With the keyboard: arrow keys to aim, Enter to choose, Backspace to undo.'],
    'In 3D, drag the table or an empty square to turn around the board. With two fingers, you can start anywhere, even on a piece.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  opponent: { label: 'Opponent', computer: 'Computer', two: 'Two players' },
  level: { label: 'Computer level', easy: 'Easy', medium: 'Medium', hard: 'Hard' },
  side: { label: 'Your colour', white: 'White', black: 'Black' },
  board: { label: 'Board', still: 'Stays still', turns: 'Turns after each move' },
  view: 'View',
  set: { label: 'Look', classic: 'Wooden board', real: 'Ivory and ebony' },

  unfinished: 'The capture is not over yet.',
  framed: 'Play a piece with a frame.',
  blocked: 'This piece cannot move.',
  forbidden: 'You cannot go to this square.',
  playOne: (turn) => `Play a ${turn === WHITE ? 'white' : 'black'} piece.`,
  playYours: (turn) => `Play one of your ${turn === WHITE ? 'white' : 'black'} pieces.`,

  thinking: 'The computer is thinking…',
  choose: (only) => (only === null ? 'Choose the square.' : `Confirm square ${only}.`),
  capture: (at, of, only) => `Capture ${at} of ${of}: ${only === null ? 'choose the square.' : `confirm square ${only}.`}`,
  answer: (move, n) => `Computer: ${move}. ${n > 0 ? `Take ${count(n)}.` : 'Your turn.'}`,
  yourTurn: (n) => (n > 0 ? `Your turn: take ${count(n)}.` : 'Your turn.'),
  sideTurn: (turn, n) => (n > 0 ? `${colour(turn)} to play: take ${count(n)}.` : `${colour(turn)} to play.`),
  square: (square, piece, of, playable) =>
    `Square ${square}: ${piece === null ? 'empty' : `${colour(of).toLowerCase()} ${piece === 'king' ? 'king' : 'piece'}`}${playable ? ', can play' : ''}.`,

  draw: 'A draw',
  sideWins: (winner) => `${colour(winner)} wins`,
  computerWins: 'The computer wins',
  youWin: 'You win',
  because: (verdict, why) => `${verdict}: ${why}.`,
  drawReasons: {
    repetition: 'the same position came up three times',
    kings: '25 moves each with no capture and only kings moving',
    endgame: 'there are too few pieces left to win',
  },
  sideLost: (loser, captured) => `${colour(loser)} ${captured ? 'has no piece left' : 'cannot move any more'}`,
  computerLost: (captured) => `the computer ${captured ? 'has no piece left' : 'cannot move any more'}`,
  youLost: (captured) => (captured ? 'you have no piece left' : 'you cannot move any more'),

  taken: (n) => `Taken: ${n}`,
  help: 'Drag the table to turn around the board.',
};

export const texts = spoken({ fr, en });
