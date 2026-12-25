/**
 * Sentences shown and announced to the players, made of what words.ts holds in French and in English.
 * Each status fits on one line of the status area of a 360 px wide phone: MAX_STATUS characters at most.
 */
import {
  KING, PROMOTIONS, QUEEN, ROOK,
  isCastle, isEnPassant, kindOf, movePromotion, moveTo, squareName,
  type CastlingRefusal, type Ending, type Match, type PlayedMove, type Side,
} from './rules';
import { texts } from './words';

export const MAX_STATUS = 38;

const capitalized = (text: string): string => text[0].toUpperCase() + text.slice(1);
const isFeminine = (piece: number): boolean => kindOf(piece) === ROOK || kindOf(piece) === QUEEN;

export { texts };
export const lessonNames = texts.lessons;

export const pieceName = (piece: number): string => texts.pieces[kindOf(piece)];
/** Labels of the promotion choices. */
export const promotionNames = PROMOTIONS.map((kind) => capitalized(texts.pieces[kind]));

/** For example "Cavalier en f3", "Dame prise en d5", "Nouvelle dame en e8", "Petit roque". */
function describeMove({ move, piece, captured }: PlayedMove): string {
  if (isCastle(move)) return (moveTo(move) & 7) === 6 ? texts.shortCastling : texts.longCastling;
  if (isEnPassant(move)) return texts.passing;
  const target = squareName(moveTo(move));
  const promotion = movePromotion(move);
  if (promotion) return texts.promoted(pieceName(promotion), isFeminine(promotion), target);
  if (captured) return texts.taken(pieceName(captured), isFeminine(captured), target);
  return texts.moved(pieceName(piece), target);
}

/**
 * The last move, then check or whose turn it is. `human` is null when two players share the device.
 * Against the computer, only its moves are described: the player knows their own.
 */
export function describeTurn({ last, check, turn }: Match, human: Side | null, tookBack: boolean): string {
  if (human !== null && turn !== human) return check ? `${texts.check} ${texts.thinking}` : texts.thinking;
  const news = tookBack ? texts.tookBack : last && describeMove(last);
  if (news) return `${news}. ${check ? texts.check : human === null ? texts.next(turn) : texts.you}`;
  if (check) return texts.check;
  return human === null ? texts.turn(turn) : texts.yourTurn(human);
}

export function describeSelection(piece: number, square: number, moves: number, check: boolean): string {
  const name = texts.moved(pieceName(piece), squareName(square));
  if (moves) return texts.choices(name, moves);
  return check && kindOf(piece) !== KING ? texts.kingFirst(name) : texts.noMove(name);
}

/** The king is selected and can castle with this number of rooks. */
export const describeCastling = (rooks: number): string => texts.castling(rooks);
/** The king, then a rook with which it cannot castle. */
export const describeRefusal = (refusal: CastlingRefusal): string => texts.refusals[refusal];

/** What to do, after a touch on a square where nothing can start. `human` is null when two players share the device. */
export function describeHint({ check, turn }: Match, human: Side | null): string {
  if (check) return human === null ? texts.protect : texts.protectYours;
  return human === null ? texts.choose(turn) : texts.chooseYours(turn);
}

/** `human` is null when two players share the device. */
export function describeEnding(ending: Ending, loser: Side, human: Side | null): string {
  if (ending !== 'checkmate') return texts.draws[ending];
  if (human === null) return texts.mate(-loser as Side);
  return human === loser ? texts.mateLost : texts.mateWon;
}
