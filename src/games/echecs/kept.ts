/**
 * The round that stays on the device, as one text without a word of any language: `1/<side>/<moves>`.
 * `1` is the form, `<side>` that of the player (`w`, `b`, or `-` for two players), and each move is written `e2e4`, or `e7e8q` for a promotion; a king
 * that castles is written as the king alone. All the moves, not the position: taking back, repetition, the fifty moves and castling stay right.
 * This form does not change any more. Another one takes another number, and reads this one.
 * A text that this version cannot read stays on the device until the first move of the new round. A version of the site older than this file offers
 * "Reprendre" and starts a new round, without touching the text: accepted, since only a site that goes back meets it.
 */
import { BISHOP, BLACK, type Match, type Move, QUEEN, ROOK, type Side, WHITE, moveFrom, movePromotion, moveTo, squareName } from './rules';

/** Half-moves, about 10 kB: far beyond the longest rounds ever played (some 540). A longer one, which only a wager can give, stays kept as it was at this one. */
export const LONGEST = 2000;

const SIDES: readonly (readonly [string, Side | null])[] = [['w', WHITE], ['b', BLACK], ['-', null]];

const moveText = (move: Move): string => {
  const kind = movePromotion(move);
  return squareName(moveFrom(move)) + squareName(moveTo(move)) + (kind ? (kind === QUEEN ? 'q' : kind === ROOK ? 'r' : kind === BISHOP ? 'b' : 'n') : '');
};

export const writeRound = ({ history }: Match, human: Side | null): string =>
  `1/${SIDES.find(([, side]) => side === human)![0]}/${history.slice(0, LONGEST).map(({ move }) => moveText(move)).join(' ')}`;

/** Plays the moves of `text`, and gives the side of the player. Undefined when it cannot be read to its end, 'other' when it is not a round for `two`: the match is then a new one. */
export function readRound(match: Match, text: string, two: boolean): Side | null | 'other' | undefined {
  const [, letter, moves] = /^1\/([wb-])\/([a-h1-8qrbn ]*)$/.exec(text) ?? [];
  const list = moves?.split(' ').filter(Boolean);
  if (!list || list.length > LONGEST) return undefined;
  if ((letter === '-') !== two) return 'other';
  if (!list.every((one) => match.play(match.legal.find((move) => moveText(move) === one) ?? -1))) {
    while (match.takeBack());
    return undefined;
  }
  return SIDES.find(([name]) => name === letter)![1];
}
