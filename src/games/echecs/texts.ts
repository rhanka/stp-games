/**
 * What the chess says, in French and in English. The page loads one of them before the game (src/shell/build/languages.ts): so nothing else is exported
 * here, and only types are imported. The sentences are put together in sentences.ts.
 */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { CastlingRefusal, Ending, Kind, Side } from './rules';

const WHITE: Side = 1;
const capitalized = (text: string): string => text[0].toUpperCase() + text.slice(1);
const camp = (side: Side): string => (side === WHITE ? 'Blancs' : 'Noirs');

export const fr = {
  title: 'Échecs',
  summary: 'Mets le roi adverse en échec et mat, à deux ou contre l’ordinateur, ou apprends en cinq leçons.',
  learning: 'Anticiper, comparer plusieurs coups avant de choisir et tenir compte des intentions de l’autre.',
  rules: [
    'Touche une pièce, puis une case marquée : un point pour avancer, un anneau pour prendre. Tu peux aussi faire glisser la pièce.',
    ['', 'Au clavier : les flèches déplacent le cadre, Entrée choisit, Retour arrière annule le choix.'],
    'En 3D, fais glisser la table ou une case vide pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où, même d’une pièce.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
    'Un roi attaqué est en échec : il faut le protéger tout de suite. S’il ne peut plus l’être, c’est échec et mat.',
    'Roque : touche le roi puis la tour, ou fais glisser le roi sur elle. Le roi avance de deux cases et la tour passe de l’autre côté. Toucher la case d’arrivée du roi marche aussi.',
    'Deux flèches opposées marquent la tour et la case d’arrivée quand le roque est possible. Il faut que ni le roi ni la tour n’aient bougé, qu’aucune pièce ne les sépare, et que ni le roi, ni la case qu’il traverse, ni celle où il arrive ne soient attaqués.',
    'Prise en passant : un pion qui vient d’avancer de deux cases peut être pris comme s’il n’avait avancé que d’une.',
    'Un pion arrivé au bout devient une dame, une tour, un fou ou un cavalier, au choix.',
    'Partie nulle : pat, position répétée trois fois, cinquante coups sans prise ni coup de pion, ou trop peu de pièces pour faire mat.',
    'Dans Apprendre, chaque leçon montre une idée, puis te la fait trouver sur d’autres positions. Elle reprend là où tu l’as laissée.',
    'Le bouton Annuler enlève le dernier coup. Contre l’ordinateur, il annule ton dernier coup et sa réponse.',
  ] as Words[],
  opponent: { label: 'Adversaire', computer: 'Ordinateur', two: 'Deux joueurs' },
  level: { label: 'Échelon : 1 pour débuter' },
  learn: { mode: 'Apprendre', lesson: 'Leçon', next: 'Continuer' },
  /** In the order of the path. The rest of what the school says is loaded with it: stories/school.ts. */
  lessons: { tour: 'La tour', parer: 'Parer l’échec', couloir: 'Le couloir', echelle: 'Deux tours', fourchette: 'La fourchette' },
  side: { label: 'Tes pièces', white: 'Blancs (commencent)', black: 'Noirs', chance: 'Au hasard' },
  board: { label: 'Plateau', still: 'Fixe', turns: 'Tourne à chaque coup' },
  set: { label: 'Décor', classic: 'Bois peint', real: 'Buis et ébène', emo: 'Cendres et minuit' },
  view: 'Vue',
  camera: { label: 'Caméra', seated: 'Assis', high: 'Haut' },

  pieces: { 1: 'pion', 2: 'cavalier', 3: 'fou', 4: 'tour', 5: 'dame', 6: 'roi' } as Record<Kind, string>,
  becomes: 'Le pion devient…',
  choosePromotion: 'Choisis la nouvelle pièce.',
  damaged: 'Partie abîmée. En voici une neuve !',
  nothingToTakeBack: 'Rien à reprendre pour l’instant.',
  promotion: (piece: string) => `Promotion : ${piece}.`,

  // The last move
  shortCastling: 'Petit roque',
  longCastling: 'Grand roque',
  passing: 'Pion pris en passant',
  promoted: (piece: string, feminine: boolean, square: string) => `${feminine ? 'Nouvelle' : 'Nouveau'} ${piece} en ${square}`,
  taken: (piece: string, feminine: boolean, square: string) => `${capitalized(piece)} ${feminine ? 'prise' : 'pris'} en ${square}`,
  moved: (piece: string, square: string) => `${capitalized(piece)} en ${square}`,
  tookBack: 'Coup repris',
  // Then whose turn it is
  check: 'Échec !',
  thinking: 'L’ordinateur réfléchit.',
  next: (side: Side) => `Aux ${camp(side)} !`,
  you: 'À toi !',
  turn: (side: Side) => `Aux ${camp(side)} de jouer.`,
  yourTurn: (side: Side) => `À toi de jouer avec les ${camp(side)}.`,

  /** After "Cavalier en f3". */
  choices: (piece: string, moves: number) => `${piece} : ${moves} ${moves > 1 ? 'cases possibles' : 'case possible'}.`,
  kingFirst: (piece: string) => `${piece} : le roi est en échec.`,
  noMove: (piece: string) => `${piece} : aucun coup possible.`,
  castling: (rooks: number): string => `Roque possible : touche ${rooks > 1 ? 'une' : 'la'} tour.`,
  refusals: {
    'king-moved': 'Pas de roque : le roi a déjà bougé.',
    'rook-moved': 'Pas de roque : la tour a déjà bougé.',
    check: 'Pas de roque : le roi est en échec.',
    blocked: 'Pas de roque : une pièce les sépare.',
    crossing: 'Pas de roque : le passage est attaqué.',
    arrival: 'Pas de roque : le roi serait en échec.',
  } as Record<CastlingRefusal, string>,
  protect: 'Protège le roi : il est en échec.',
  protectYours: 'Protège ton roi : il est en échec.',
  choose: (side: Side) => `Choisis une pièce ${side === WHITE ? 'blanche' : 'noire'}.`,
  chooseYours: (side: Side) => `Choisis une de tes pièces ${side === WHITE ? 'blanche' : 'noire'}s.`,

  mate: (winner: Side) => `Échec et mat : les ${camp(winner)} gagnent.`,
  mateLost: 'Échec et mat : l’ordinateur gagne.',
  mateWon: 'Échec et mat : tu gagnes !',
  draws: {
    stalemate: 'Pat : plus aucun coup, partie nulle.',
    material: 'Partie nulle : trop peu de pièces.',
    repetition: 'Partie nulle : triple répétition.',
    fifty: 'Partie nulle : 50 coups sans prise.',
  } as Record<Exclude<Ending, 'checkmate'>, string>,

  /** Over the 3D board, until the player has turned it or played. */
  help: 'Fais glisser la table pour tourner autour du plateau.',
};

const colour = (side: Side): string => (side === WHITE ? 'White' : 'Black');

export const en: typeof fr = {
  title: 'Chess',
  summary: 'Checkmate the other king, against a friend or the computer, or learn in five lessons.',
  learning: 'Thinking ahead, comparing several moves before choosing, and working out what the other player is planning.',
  rules: [
    'Tap a piece, then a marked square: a dot to move there, a ring to capture. You can also drag the piece.',
    ['', 'With the keyboard: the arrow keys move the frame, Enter chooses, Backspace cancels the choice.'],
    'In 3D, drag the table or an empty square to turn around the board. With two fingers, you can start anywhere, even on a piece.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
    'A king under attack is in check: protect it at once. If nothing can protect it, it is checkmate.',
    'Castling: tap the king and then the rook, or drag the king onto the rook. The king moves two squares and the rook goes to its other side. You can also tap the square where the king will land.',
    'Two opposite arrows mark the rook and the landing square when castling is possible. The king and the rook must not have moved, there must be no piece between them, and the king must not be in check, cross a square under attack or land on one.',
    'En passant: a pawn that has just moved two squares can be captured as if it had moved only one.',
    'A pawn that reaches the far end becomes a queen, a rook, a bishop or a knight. You choose.',
    'Draw: stalemate, the same position three times, fifty moves with no capture and no pawn move, or too few pieces left for a checkmate.',
    'In Learn, each lesson shows an idea, then lets you find it in other positions. It starts again where you left it.',
    'The Undo button takes back the last move. Against the computer, it takes back your last move and the reply.',
  ],
  opponent: { label: 'Opponent', computer: 'Computer', two: 'Two players' },
  level: { label: 'Rung: 1 for beginners' },
  learn: { mode: 'Learn', lesson: 'Lesson', next: 'Continue' },
  lessons: { tour: 'The rook', parer: 'Stop the check', couloir: 'The back rank', echelle: 'Two rooks', fourchette: 'The fork' },
  side: { label: 'Your pieces', white: 'White (plays first)', black: 'Black', chance: 'Surprise me' },
  board: { label: 'Board', still: 'Stays still', turns: 'Turns after each move' },
  set: { label: 'Look', classic: 'Painted wood', real: 'Boxwood and ebony', emo: 'Ash and midnight' },
  view: 'View',
  camera: { label: 'Camera', seated: 'Seated', high: 'High' },

  pieces: { 1: 'pawn', 2: 'knight', 3: 'bishop', 4: 'rook', 5: 'queen', 6: 'king' },
  becomes: 'The pawn becomes…',
  choosePromotion: 'Choose the new piece.',
  damaged: 'Your round was damaged. A new one!',
  nothingToTakeBack: 'Nothing to take back yet.',
  promotion: (piece) => `Promotion: ${piece}.`,

  shortCastling: 'Castled kingside',
  longCastling: 'Castled queenside',
  passing: 'Pawn taken en passant',
  promoted: (piece, _, square) => `New ${piece} on ${square}`,
  taken: (piece, _, square) => `${capitalized(piece)} taken on ${square}`,
  moved: (piece, square) => `${capitalized(piece)} on ${square}`,
  tookBack: 'Move taken back',
  check: 'Check!',
  thinking: 'The computer is thinking.',
  next: (side) => `${colour(side)} to play!`,
  you: 'Your turn!',
  turn: (side) => `${colour(side)} to play.`,
  yourTurn: (side) => `Your turn: you play ${colour(side)}.`,

  choices: (piece, moves) => `${piece}: ${moves} possible ${moves > 1 ? 'squares' : 'square'}.`,
  kingFirst: (piece) => `${piece}: the king is in check.`,
  noMove: (piece) => `${piece}: no possible move.`,
  castling: (rooks) => `You can castle: tap ${rooks > 1 ? 'a' : 'the'} rook.`,
  refusals: {
    'king-moved': 'No castling: the king has moved.',
    'rook-moved': 'No castling: the rook has moved.',
    check: 'No castling: the king is in check.',
    blocked: 'No castling: a piece is in the way.',
    crossing: 'No castling: the way is under attack.',
    arrival: 'No castling: it would be in check.',
  },
  protect: 'Protect the king: it is in check.',
  protectYours: 'Protect your king: it is in check.',
  choose: (side) => `Choose a ${colour(side).toLowerCase()} piece.`,
  chooseYours: (side) => `Choose one of your ${colour(side).toLowerCase()} pieces.`,

  mate: (winner) => `Checkmate: ${colour(winner)} wins.`,
  mateLost: 'Checkmate: the computer wins.',
  mateWon: 'Checkmate: you win!',
  draws: {
    stalemate: 'Stalemate: no move left, a draw.',
    material: 'A draw: too few pieces left.',
    repetition: 'A draw: same position three times.',
    fifty: 'A draw: 50 moves with no capture.',
  },

  help: 'Drag the table to turn around the board.',
};

export const texts = spoken({ fr, en });
