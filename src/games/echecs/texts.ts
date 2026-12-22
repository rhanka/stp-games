/** French sentences shown and announced to the players. */
import {
  KING, PROMOTIONS, WHITE,
  isCastle, kindOf, movePromotion, moveTo, squareName,
  type Ending, type Kind, type PlayedMove, type Side,
} from './rules';

const PIECE_NAMES: Record<Kind, string> = { 1: 'Pion', 2: 'Cavalier', 3: 'Fou', 4: 'Tour', 5: 'Dame', 6: 'Roi' };

export const pieceName = (piece: number): string => PIECE_NAMES[kindOf(piece)];
export const promotionNames = PROMOTIONS.map((kind) => PIECE_NAMES[kind]);
export const sideName = (side: Side): string => (side === WHITE ? 'Blancs' : 'Noirs');

/** For example "Cavalier en f3", "Dame prend Pion en d5", "petit roque". */
export function describeMove({ move, piece, captured }: PlayedMove): string {
  if (isCastle(move)) return (moveTo(move) & 7) === 6 ? 'petit roque' : 'grand roque';
  const target = squareName(moveTo(move));
  const action = captured ? `${pieceName(piece)} prend ${pieceName(captured)} en ${target}` : `${pieceName(piece)} en ${target}`;
  const promotion = movePromotion(move);
  return promotion ? `${action}, promotion en ${pieceName(promotion)}` : action;
}

export function describeSelection(piece: number, square: number, moves: number, check: boolean): string {
  const name = `${pieceName(piece)} en ${squareName(square)}`;
  if (moves) return `${name} : ${moves} ${moves > 1 ? 'cases possibles' : 'case possible'}.`;
  if (check) return `${name} : aucun coup possible, le roi est en échec.`;
  return `${name} : aucun coup possible${kindOf(piece) === KING ? ' sans danger' : ' pour l’instant'}.`;
}

/** `human` is null when two players share the device. */
export function describeEnding(ending: Ending, loser: Side, human: Side | null): string {
  switch (ending) {
    case 'checkmate':
      if (human === null) return `Échec et mat : les ${sideName(-loser as Side)} gagnent la partie.`;
      return human === loser ? 'Échec et mat : l’ordinateur gagne cette partie.' : 'Échec et mat : tu gagnes la partie.';
    case 'stalemate':
      return `Pat : les ${sideName(loser)} n’ont plus de coup possible. Partie nulle.`;
    case 'material':
      return 'Partie nulle : il ne reste pas assez de pièces pour faire mat.';
    case 'repetition':
      return 'Partie nulle : la même position est apparue trois fois.';
    case 'fifty':
      return 'Partie nulle : cinquante coups sans prise ni coup de pion.';
  }
}
