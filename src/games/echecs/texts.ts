/**
 * French sentences shown and announced to the players.
 * Each one fits on one line of the status area of a 360 px wide phone: MAX_STATUS characters at most.
 */
import {
  KING, PROMOTIONS, QUEEN, ROOK, WHITE,
  isCastle, isEnPassant, kindOf, movePromotion, moveTo, squareName,
  type CastlingRefusal, type Ending, type Kind, type Match, type PlayedMove, type Side,
} from './rules';

export const MAX_STATUS = 38;

const PIECE_NAMES: Record<Kind, string> = { 1: 'pion', 2: 'cavalier', 3: 'fou', 4: 'tour', 5: 'dame', 6: 'roi' };

const capitalized = (text: string): string => text[0].toUpperCase() + text.slice(1);
const isFeminine = (piece: number): boolean => kindOf(piece) === ROOK || kindOf(piece) === QUEEN;

export const pieceName = (piece: number): string => PIECE_NAMES[kindOf(piece)];
/** Labels of the promotion choices. */
export const promotionNames = PROMOTIONS.map((kind) => capitalized(PIECE_NAMES[kind]));
export const sideName = (side: Side): string => (side === WHITE ? 'Blancs' : 'Noirs');

/** For example "Cavalier en f3", "Dame prise en d5", "Nouvelle dame en e8", "Petit roque". */
function describeMove({ move, piece, captured }: PlayedMove): string {
  if (isCastle(move)) return (moveTo(move) & 7) === 6 ? 'Petit roque' : 'Grand roque';
  if (isEnPassant(move)) return 'Pion pris en passant';
  const target = squareName(moveTo(move));
  const promotion = movePromotion(move);
  if (promotion) return `${isFeminine(promotion) ? 'Nouvelle' : 'Nouveau'} ${pieceName(promotion)} en ${target}`;
  if (captured) return `${capitalized(pieceName(captured))} ${isFeminine(captured) ? 'prise' : 'pris'} en ${target}`;
  return `${capitalized(pieceName(piece))} en ${target}`;
}

/**
 * The last move, then check or whose turn it is. `human` is null when two players share the device.
 * Against the computer, only its moves are described: the player knows their own.
 */
export function describeTurn({ last, check, turn }: Match, human: Side | null, tookBack: boolean): string {
  if (human !== null && turn !== human) return `${check ? 'Échec ! ' : ''}L’ordinateur réfléchit.`;
  const news = tookBack ? 'Coup repris' : last && describeMove(last);
  if (news) return `${news}. ${check ? 'Échec !' : human === null ? `Aux ${sideName(turn)} !` : 'À toi !'}`;
  if (check) return 'Échec !';
  return human === null ? `Aux ${sideName(turn)} de jouer.` : `À toi de jouer avec les ${sideName(human)}.`;
}

export function describeSelection(piece: number, square: number, moves: number, check: boolean): string {
  const name = `${capitalized(pieceName(piece))} en ${squareName(square)}`;
  if (moves) return `${name} : ${moves} ${moves > 1 ? 'cases possibles' : 'case possible'}.`;
  return check && kindOf(piece) !== KING ? `${name} : le roi est en échec.` : `${name} : aucun coup possible.`;
}

/** The king is selected and can castle with this number of rooks. */
export const describeCastling = (rooks: number): string => `Roque possible : touche ${rooks > 1 ? 'une' : 'la'} tour.`;

const REFUSALS: Record<CastlingRefusal, string> = {
  'king-moved': 'le roi a déjà bougé.',
  'rook-moved': 'la tour a déjà bougé.',
  check: 'le roi est en échec.',
  blocked: 'une pièce les sépare.',
  crossing: 'le passage est attaqué.',
  arrival: 'le roi serait en échec.',
};
/** The king, then a rook with which it cannot castle. */
export const describeRefusal = (refusal: CastlingRefusal): string => `Pas de roque : ${REFUSALS[refusal]}`;

/** What to do, after a touch on a square where nothing can start. `human` is null when two players share the device. */
export function describeHint({ check, turn }: Match, human: Side | null): string {
  if (check) return `${human === null ? 'Protège le roi' : 'Protège ton roi'} : il est en échec.`;
  const colour = turn === WHITE ? 'blanche' : 'noire';
  return human === null ? `Choisis une pièce ${colour}.` : `Choisis une de tes pièces ${colour}s.`;
}

/** `human` is null when two players share the device. */
export function describeEnding(ending: Ending, loser: Side, human: Side | null): string {
  switch (ending) {
    case 'checkmate':
      if (human === null) return `Échec et mat : les ${sideName(-loser as Side)} gagnent.`;
      return human === loser ? 'Échec et mat : l’ordinateur gagne.' : 'Échec et mat : tu gagnes !';
    case 'stalemate':
      return 'Pat : plus aucun coup, partie nulle.';
    case 'material':
      return 'Partie nulle : trop peu de pièces.';
    case 'repetition':
      return 'Partie nulle : triple répétition.';
    case 'fifty':
      return 'Partie nulle : 50 coups sans prise.';
  }
}

/** The lessons, in the order of the path. The rest of what the school says is loaded with it: schoolTexts.ts. */
export const lessonNames = { tour: 'La tour', parer: 'Parer l’échec', couloir: 'Le couloir', echelle: 'Deux tours', fourchette: 'La fourchette' };
export const learn = { mode: 'Apprendre', lesson: 'Leçon', next: 'Continuer' };

/** Over the 3D board, until the player has turned it or played. */
export const HELP = 'Fais glisser la table pour tourner autour du plateau.';
