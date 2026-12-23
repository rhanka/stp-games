/**
 * What the rules say of a move that has just been played, for the lessons. Nothing here is an opinion: each fact follows from the legal moves, or from
 * looking at every one of them.
 */
import type { Basis, Fact as AnyFact, Ref, Told } from '../../core/teacher';
import {
  KING, kindOf, moveFrom, moveTo, squareName,
  type Match, type Move, type Position, type Side,
} from './rules';

/** The ways to answer a check: there is no fourth one. */
export type Way = 'take' | 'block' | 'flee';

export type Kind =
  | 'mate' | 'stalemate' | 'check' | 'no-check' | 'takes' | 'no-take' | Way
  /** Another way than the one that was asked for. */
  | 'other-way'
  /** The other side can take this piece and win by it. `value` 1: nothing could take back. */
  | 'taken'
  /** Squares where the king can go. */
  | 'exits'
  /** A reply that avoids the mate. */
  | 'escape'
  | 'forks' | 'one-target'
  /** Points won since the beginning of the exercise. */
  | 'wins'
  /** A piece that could be taken, and was not. */
  | 'left'
  | 'late'
  /** Of the next move, the three helps: its piece, what it aims at, itself. */
  | 'where' | 'aim' | 'move';
export type Fact = AnyFact<Kind>;

export type Goal =
  /** Take a piece, or give check, without losing anything. */
  | { readonly do: 'take' | 'check' }
  /** Answer the check without losing anything, in this way if one is given. */
  | { readonly do: 'parry'; readonly way?: Way }
  | { readonly do: 'mate'; readonly moves: number }
  /** Attack two pieces at once, then be this many points ahead. */
  | { readonly do: 'fork'; readonly gain: number };

/** Up to this number of moves, each reply is looked at. */
const PROVED = 2;
const VALUES = [0, 1, 3, 3, 5, 9, 0] as const;
const LETTERS = ' PNBRQK';

const enemyOf = (side: Side) => -side as Side;
export const place = (square: number): Ref => ({ kind: 'place', id: squareName(square) });
/** "Rd4", "nf6": the letter of the piece, small for Black, then its square. */
export const piece = ({ board }: Position, square: number): Ref => {
  const letter = LETTERS[Math.abs(board[square])];
  return { kind: 'piece', id: (board[square] < 0 ? letter.toLowerCase() : letter) + squareName(square) };
};
export const moved = (move: Move): Ref => ({ kind: 'move', id: squareName(moveFrom(move)) + squareName(moveTo(move)) });
export const fact = (kind: Kind, refs: readonly Ref[] = [], value?: number, basis: Basis = 'rule', reveals: Told = 0): Fact => ({ kind, refs, value, basis, reveals });

function after<T>(position: Position, move: Move, look: () => T): T {
  position.make(move);
  const seen = look();
  position.unmake(move);
  return seen;
}

/** The best that the side to move wins by taking on this square, in points: both sides stop when they want. */
export function exchange(position: Position, square: number): { gain: number; move: Move } {
  let best = { gain: 0, move: 0 };
  const victim = VALUES[Math.abs(position.board[square])];
  if (!victim) return best;
  for (const move of position.legalMoves()) {
    if (moveTo(move) !== square) continue;
    const gain = victim - after(position, move, () => exchange(position, square).gain);
    if (gain > best.gain) best = { gain, move };
  }
  return best;
}

/** What the side to move can win at once, by taking the piece that costs the most. */
export function prize(position: Position): { gain: number; move: Move } {
  let best = { gain: 0, move: 0 };
  for (let square = 0; square < 64; square++) {
    if (position.board[square] * position.turn >= 0) continue;
    const found = exchange(position, square);
    if (found.gain > best.gain) best = found;
  }
  return best;
}

export const material = ({ board }: Position): number => board.reduce((sum, piece) => sum + VALUES[Math.abs(piece)] * Math.sign(piece), 0);

/** Every piece that the one on `from` attacks: the king, one that is worth more, or one that nothing defends well enough. */
export function targetsOf(position: Position, from: number): number[] {
  const { board, turn } = position;
  const side = Math.sign(board[from]) as Side;
  const moves: Move[] = [];
  position.turn = side;
  position.generate(moves, true);
  const found = [...new Set(moves.filter((move) => moveFrom(move) === from).map(moveTo))].filter((square) => {
    const [target, own] = [Math.abs(board[square]), Math.abs(board[from])];
    return target === KING || VALUES[target] > VALUES[own] || exchange(position, square).gain > 0;
  });
  position.turn = turn;
  return found;
}

/** The first move that mates in `moves` at most, whatever the other side plays; 0 for none. Every case is looked at. */
export function mateIn(position: Position, moves: number): Move {
  return position.legalMoves().find((move) => after(position, move, () => !dodge(position, moves - 1))) ?? 0;
}
/** The first reply after which there is no mate in `moves`; -1 when the side to move is not even in danger, 0 when nothing helps. */
export function dodge(position: Position, moves: number): Move {
  const replies = position.legalMoves();
  if (!replies.length) return position.inCheck() ? 0 : -1;
  return moves < 1 ? replies[0] : replies.find((reply) => after(position, reply, () => !mateIn(position, moves))) ?? 0;
}

export interface Verdict {
  /** 'on': right so far, the other side replies. */
  readonly result: 'done' | 'on' | 'wrong';
  readonly fact: Fact;
}

/** What the last move of `match` has done for this goal. `before`: the points at the beginning of the exercise. `left`: the moves that are left after it. */
export function judge(match: Match, goal: Goal, left: number, before: number): Verdict {
  const { position, last } = match;
  const { move, piece: mover, captured } = last!;
  const [to, side] = [moveTo(move), Math.sign(mover) as Side];
  const own = piece(position, to);
  const done = (kind: Kind, refs: readonly Ref[] = [own], value?: number, basis?: Basis): Verdict => ({ result: 'done', fact: fact(kind, refs, value, basis) });
  const wrong = (kind: Kind, refs: readonly Ref[] = [own], value?: number, basis?: Basis): Verdict => ({ result: 'wrong', fact: fact(kind, refs, value, basis) });

  if (goal.do === 'mate') {
    if (match.ending === 'checkmate') return done('mate');
    if (match.ending === 'stalemate') return wrong('stalemate');
    if (goal.moves <= PROVED) {
      if (!left && !match.check) return wrong('no-check');
      const reply = dodge(position, left);
      if (reply) return wrong('escape', [moved(reply), piece(position, moveFrom(reply))], left, 'proof');
    }
  }
  const loss = prize(position);
  const gain = (material(position) - before) * side;
  // Counted once the other side has taken what it can.
  if (goal.do === 'fork' && gain - loss.gain >= goal.gain) return done('wins', [own], gain - loss.gain);
  if (loss.gain && !(goal.do === 'mate' && goal.moves <= PROVED)) {
    const alone = after(position, loss.move, () => !position.legalMoves().some((back) => moveTo(back) === moveTo(loss.move)));
    return wrong('taken', [piece(position, moveTo(loss.move)), piece(position, moveFrom(loss.move)), moved(loss.move)], Number(alone));
  }
  switch (goal.do) {
    case 'take': return captured ? done('takes', [own]) : wrong('no-take');
    case 'check': return match.check ? done('check') : wrong('no-check');
    case 'parry': {
      const way: Way = captured ? 'take' : kindOf(mover) === KING ? 'flee' : 'block';
      return goal.way && goal.way !== way ? wrong('other-way') : done(way);
    }
    case 'mate': {
      if (!left) return wrong('late');
      return { result: 'on', fact: fact('exits', match.movesFrom(position.kingSquare(enemyOf(side))).map((exit) => place(moveTo(exit)))) };
    }
    case 'fork': {
      if (!left) {
        const missed = missedBy(match, goal.gain, before);
        return missed.length ? wrong('left', missed) : wrong('late');
      }
      const targets = targetsOf(position, to).map((square) => piece(position, square));
      return targets.length > 1 ? { result: 'on', fact: fact('forks', [own, ...targets]) } : wrong('one-target', [own, ...targets]);
    }
  }
}

/** What the last move could have taken instead, to be `needed` points ahead. Never what it has just taken. */
function missedBy(match: Match, needed: number, before: number): Ref[] {
  const { position } = match;
  const { move } = match.last!;
  position.unmake(move);
  const { move: better } = prize(position);
  const points = (): number => (material(position) - before) * -position.turn - prize(position).gain;
  const refs = better && after(position, better, points) >= needed && moveTo(better) !== moveTo(move) ? [piece(position, moveTo(better))] : [];
  position.make(move);
  return refs;
}

/** A move that reaches the goal, or goes on towards it, with what it does; null when none does. */
export function solve(match: Match, goal: Goal, left: number, before: number): { move: Move; verdict: Verdict } | null {
  let best: { move: Move; verdict: Verdict; worth: number } | null = null;
  for (const move of match.legal) {
    match.play(move);
    const verdict = judge(match, goal, left, before);
    const refs = verdict.fact.refs.slice(1);
    match.takeBack();
    if (verdict.result === 'wrong') continue;
    const worth = verdict.result === 'done' ? 1000 + (verdict.fact.value ?? 0) : refs.reduce((sum, { id }) => sum + (id[0].toLowerCase() === 'k' ? 10 : VALUES[LETTERS.indexOf(id[0].toUpperCase())] ?? 0), 0);
    if (!best || worth > best.worth) best = { move, verdict, worth };
  }
  return best;
}

/** Where the piece on this square can go. */
export const reachOf = (match: Match, square: number): number[] => [...new Set(match.movesFrom(square).map(moveTo))];
