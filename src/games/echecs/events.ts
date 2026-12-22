/**
 * Describes what a move of the rules did, as events for the views and the sounds. Two notes are words of this game:
 * `castled`, after the two `moved` of a king and a rook, and `checked`, on the king that must be saved.
 */
import type { BoardEvent } from '../../gl3d/board/events';
import {
  KNIGHT, ROOK, castlingRook, isEnPassant, kindOf, movePromotion, moveFrom, moveTo,
  type Match, type PlayedMove,
} from './rules';

export const COLUMNS = 8;

/** A pawn taken en passant is not on the square where the other pawn lands. */
const captureSquare = ({ move, piece }: PlayedMove) => moveTo(move) + (isEnPassant(move) ? COLUMNS * Math.sign(piece) : 0);

/** The move that `match` has just played. `dropped` is the square where the player dragged the piece, or -1. */
export function eventsOfMove(match: Match, dropped = -1): BoardEvent[] {
  const played = match.last!;
  const { move, piece, captured } = played;
  const [from, to, side] = [moveFrom(move), moveTo(move), Math.sign(piece)];
  const events: BoardEvent[] = [];
  if (captured) events.push({ type: 'captured', piece: captured, at: captureSquare(played) });
  events.push({ type: 'moved', piece, from, to, jumps: kindOf(piece) === KNIGHT, ...(dropped >= 0 && { dropped }) });
  const rook = castlingRook(move);
  if (rook) events.push({ type: 'moved', piece: ROOK * side, ...rook, jumps: true }, { type: 'noted', what: 'castled', at: to });
  const promotion = movePromotion(move);
  if (promotion) events.push({ type: 'promoted', at: to, piece, into: promotion * side });
  const king = match.position.kingSquare(match.turn);
  if (match.check) events.push({ type: 'noted', what: 'checked', at: king, hops: true });
  if (match.ending) events.push({ type: 'ended', reason: match.ending, fallen: match.ending === 'checkmate' ? king : -1 });
  return events;
}

/** The same move, taken back. */
export function eventsOfTakeBack(played: PlayedMove): BoardEvent[] {
  const { move, piece, captured } = played;
  const [from, to, side] = [moveFrom(move), moveTo(move), Math.sign(piece)];
  const events: BoardEvent[] = [{ type: 'undone' }];
  const promotion = movePromotion(move);
  if (promotion) events.push({ type: 'promoted', at: to, piece: promotion * side, into: piece });
  events.push({ type: 'moved', piece, from: to, to: from, jumps: kindOf(piece) === KNIGHT });
  const rook = castlingRook(move);
  if (rook) events.push({ type: 'moved', piece: ROOK * side, from: rook.to, to: rook.from, jumps: true });
  if (captured) events.push({ type: 'placed', piece: captured, at: captureSquare(played) });
  return events;
}
