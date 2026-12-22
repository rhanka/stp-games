import { describe, expect, it } from 'vitest';
import {
  BISHOP, BLACK, KNIGHT, QUEEN, ROOK, START, WHITE,
  Match, Position, isCastle, isEnPassant, moveFrom, movePromotion, moveTo, perft, squareFrom, squareName,
} from './rules';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

const find = (match: Match, text: string, promotion = 0) =>
  match.legal.find(
    (move) =>
      squareName(moveFrom(move)) + squareName(moveTo(move)) === text && movePromotion(move) === promotion,
  );
/** Plays moves such as "e2e4" and fails on an illegal one. */
const play = (match: Match, moves: string) => {
  for (const text of moves.split(' ')) {
    const move = find(match, text);
    if (move === undefined || !match.play(move)) throw new Error(`illegal move ${text}`);
  }
  return match;
};

describe('move generation', () => {
  it.each([
    ['initial position', START, [20, 400, 8902]],
    ['castling, en passant and pins', KIWIPETE, [48, 2039, 97862]],
    ['en passant that would uncover the king', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['promotion with capture', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ])('counts the known number of positions: %s', (_, fen, counts) => {
    const position = Position.fromFen(fen);
    expect(counts.map((__, i) => perft(position, i + 1))).toEqual(counts);
    expect(position.toFen()).toBe(fen);
  });

  it('restores the exact position when a move is taken back', () => {
    const position = Position.fromFen(KIWIPETE);
    for (const move of position.legalMoves()) {
      position.make(move);
      position.unmake(move);
      expect(position.toFen()).toBe(KIWIPETE);
      expect(position.kingSquare(WHITE)).toBe(squareFrom('e1'));
    }
  });
});

describe('special moves', () => {
  const castles = (fen: string) => new Match(fen).legal.filter(isCastle).map((move) => squareName(moveTo(move))).sort();

  it('castles on both sides and moves the rook', () => {
    expect(castles('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1')).toEqual(['c1', 'g1']);
    expect(play(new Match('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'), 'e1g1 e8c8').position.toFen()).toBe(
      '2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2',
    );
  });

  it('refuses castling out of, through or into check, and after a rook or king move', () => {
    expect(castles('4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual([]); // out of check
    expect(castles('5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual(['c1']); // through f1
    expect(castles('6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual(['c1']); // into g1
    expect(castles('1r4k1/8/8/8/8/8/8/R3K2R w KQ - 0 1')).toEqual(['c1', 'g1']); // b1 may be attacked
    const moved = play(new Match('4k3/p7/8/8/8/8/8/R3K2R w KQ - 0 1'), 'h1h2 a7a6 h2h1 a6a5');
    expect(moved.legal.filter(isCastle).map((move) => squareName(moveTo(move)))).toEqual(['c1']);
  });

  it('loses the castling right when the rook is taken', () => {
    const match = play(new Match('4k2r/8/8/8/8/8/6n1/4K2R b Kk - 0 1'), 'h8h1');
    expect(match.position.castling & 1).toBe(0);
  });

  it('allows en passant only just after the double step', () => {
    const match = play(new Match(), 'e2e4 a7a6 e4e5 d7d5');
    const capture = find(match, 'e5d6')!;
    expect(isEnPassant(capture)).toBe(true);
    match.play(capture);
    expect(match.last).toMatchObject({ captured: -1 });
    expect(match.position.board[squareFrom('d5')]).toBe(0);
    match.takeBack();
    play(match, 'b1c3 a6a5');
    expect(find(match, 'e5d6')).toBeUndefined();
  });

  it('offers four promotions', () => {
    const match = new Match('8/P6k/8/8/8/8/8/K7 w - - 0 1');
    const kinds = match.movesFrom(squareFrom('a7')).map(movePromotion);
    expect(kinds).toEqual([QUEEN, ROOK, BISHOP, KNIGHT]);
    match.play(find(match, 'a7a8', KNIGHT)!);
    expect(match.position.board[squareFrom('a8')]).toBe(KNIGHT);
    match.takeBack();
    expect(match.position.toFen()).toBe('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  });
});

describe('end of the game', () => {
  it('detects checkmate', () => {
    const match = play(new Match(), 'f2f3 e7e5 g2g4 d8h4');
    expect(match.ending).toBe('checkmate');
    expect(match.turn).toBe(WHITE);
    expect(match.play(0)).toBe(false);
  });

  it('detects stalemate', () => {
    const match = play(new Match('7k/8/6K1/8/8/8/8/5Q2 w - - 0 1'), 'f1f7');
    expect([match.ending, match.check, match.turn]).toEqual(['stalemate', false, BLACK]);
  });

  it('detects the third repetition, not the second', () => {
    const match = play(new Match(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1');
    expect(match.ending).toBeNull();
    play(match, 'f6g8');
    expect(match.ending).toBe('repetition');
    match.takeBack();
    expect(match.ending).toBeNull();
  });

  it('distinguishes repeated positions by castling rights and by a legal en passant', () => {
    const key = (fen: string) => Position.fromFen(fen).key();
    expect(key('4k3/8/8/8/8/8/8/4K2R w K - 0 1')).not.toBe(key('4k3/8/8/8/8/8/8/4K2R w - - 0 1'));
    expect(key('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')).not.toBe(key('4k3/8/8/3pP3/8/8/8/4K3 w - - 0 1'));
    // The pawn is pinned on the e file, so the capture is not legal and does not count.
    expect(key('k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 1')).toBe(key('k3r3/8/8/3pP3/8/8/8/4K3 w - - 0 1'));
  });

  it('applies the fifty-move rule, after checkmate', () => {
    expect(play(new Match('7k/8/8/8/8/8/R7/K7 w - - 98 80'), 'a2b2').ending).toBeNull();
    expect(play(new Match('7k/8/8/8/8/8/R7/K7 w - - 99 80'), 'a2b2').ending).toBe('fifty');
    expect(play(new Match('7k/8/6K1/8/8/8/8/R7 w - - 99 80'), 'a1a8').ending).toBe('checkmate');
  });

  it.each([
    ['8/8/4k3/8/8/3K4/8/8 w - - 0 1', true],
    ['8/8/4k3/8/8/3KN3/8/8 w - - 0 1', true],
    ['8/8/4k3/8/8/3KB3/8/8 w - - 0 1', true],
    ['8/5b2/4k3/8/8/3K4/2B5/8 w - - 0 1', true], // both bishops on light squares
    ['8/4b3/4k3/8/8/3K4/2B5/8 w - - 0 1', false],
    ['8/8/4k3/8/8/3KNN2/8/8 w - - 0 1', false],
    ['8/4n3/4k3/8/8/3KN3/8/8 w - - 0 1', false],
    ['8/8/4k3/8/8/3KP3/8/8 w - - 0 1', false],
  ])('judges the remaining material: %s', (fen, insufficient) => {
    expect(new Match(fen).ending).toBe(insufficient ? 'material' : null);
  });
});
