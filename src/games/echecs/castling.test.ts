/** Castling as it is played: by touch, by dragging and with the keyboard, in games that begin at the starting position. */
import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRandom, randomInt } from '../../core/random';
import { ChessGame } from './game';
import module from './index';
import { SQUARE, TAKE_BACK_BUTTON, squarePosition } from './layout';
import {
  BLACK, KING, ROOK, WHITE, Match, castlingRook, isCastle, moveFrom, moveTo, squareFrom, squareName,
  type CastlingRefusal, type Side,
} from './rules';
import { MAX_STATUS, describeCastling, describeRefusal } from './texts';

const { meta } = module;
// The touches and the pictures here are those of the 2D view; view3d.test.ts covers the other one.
const start = (options: Record<string, string> = {}, fen?: string, seed = 1) =>
  new ChessGame(createTestContext({ seed, meta, options: { vue: '2d', ...options } }), fen);

const centre = (game: ChessGame, name: string) => {
  const { x, y } = squarePosition(squareFrom(name), game.bottom);
  return [x + SQUARE / 2, y + SQUARE / 2] as const;
};
/** Slides from the centre of a square to the centre of another, moved by `dx` units. */
const slide = (game: ChessGame, from: string, to: string, dx = 0) => {
  const [x, y] = centre(game, from);
  const [toX, toY] = centre(game, to);
  game.input({ type: 'pointer', phase: 'down', x, y });
  game.input({ type: 'pointer', phase: 'move', x: (x + toX + dx) / 2, y: (y + toY) / 2 });
  game.input({ type: 'pointer', phase: 'move', x: toX + dx, y: toY });
  game.input({ type: 'pointer', phase: 'up', x: toX + dx, y: toY });
};
/** Moves the keyboard cursor to a square and chooses it. */
const chooseWithKeys = (game: ChessGame, name: string) => {
  if (!game.focus) press(game, 'up'); // the first key shows the cursor
  const shown = (square: number) => (game.bottom === WHITE ? square : 63 - square);
  const target = shown(squareFrom(name));
  for (let guard = 0; guard < 20; guard++) {
    const at = shown(game.focus!.square);
    if (at === target) break;
    if (at >> 3 !== target >> 3) press(game, at > target ? 'up' : 'down');
    else press(game, at > target ? 'left' : 'right');
  }
  expect(squareName(game.focus!.square)).toBe(name);
  press(game, 'primary');
};
const tapSquare = (game: ChessGame, name: string) => tap(game, ...centre(game, name));
/** Plays moves such as "e2e4" by touch, and waits for the end of each animation. */
const tapMoves = (game: ChessGame, moves: string) => {
  for (const move of moves.split(' ')) {
    const { length } = game.match.history;
    tapSquare(game, move.slice(0, 2));
    tapSquare(game, move.slice(2));
    expect(game.match.history.length, move).toBe(length + 1);
    advance(game, 0.25);
  }
};
const tapTakeBack = (game: ChessGame) =>
  tap(game, TAKE_BACK_BUTTON.x + TAKE_BACK_BUTTON.width / 2, TAKE_BACK_BUTTON.y + TAKE_BACK_BUTTON.height / 2);

interface Castling {
  king: string;
  rook: string;
  kingTo: string;
  rookTo: string;
  news: string;
}
const castling = (side: Side, short: boolean): Castling => {
  const row = side === WHITE ? '1' : '8';
  return short
    ? { king: `e${row}`, rook: `h${row}`, kingTo: `g${row}`, rookTo: `f${row}`, news: 'Petit roque' }
    : { king: `e${row}`, rook: `a${row}`, kingTo: `c${row}`, rookTo: `d${row}`, news: 'Grand roque' };
};
const cases = [WHITE, BLACK].flatMap((side) => [true, false].map((short) => ({
  name: `${side === WHITE ? 'White' : 'Black'}, ${short ? 'king' : 'queen'} side`, side, short,
})));

const pieceAt = (game: ChessGame, name: string) => game.match.position.board[squareFrom(name)];
const expectCastled = (game: ChessGame, side: Side, { king, rook, kingTo, rookTo }: Castling) => {
  expect([king, rook, kingTo, rookTo].map((name) => pieceAt(game, name))).toEqual([0, 0, KING * side, ROOK * side]);
  expect(isCastle(game.match.last!.move)).toBe(true);
};

/** Ordinary first moves after which both sides can castle, White first. */
const OPENINGS = {
  short: 'e2e4 e7e5 g1f3 g8f6 f1c4 f8c5',
  long: 'd2d4 d7d5 b1c3 b8c6 c1f4 c8f5 d1d2 d8d7',
};
/** A two-player game from the starting position, with `side` about to castle. */
const beforeCastling = (side: Side, short: boolean, options: Record<string, string> = {}) => {
  const game = start({ mode: 'duo', ...options });
  tapMoves(game, OPENINGS[short ? 'short' : 'long'] + (side === WHITE ? '' : ' a2a3'));
  return game;
};

/** Quiet moves that clear the way to one side. */
const PREPARATION: Record<'short' | 'long', Record<Side, string>> = {
  short: { [WHITE]: 'e2e3 g1f3 g1h3 f1e2 f1d3', [BLACK]: 'e7e6 g8f6 g8h6 f8e7 f8d6' } as Record<Side, string>,
  long: { [WHITE]: 'd2d3 b1c3 b1a3 c1e3 c1f4 c1g5 d1d2', [BLACK]: 'd7d6 b8c6 b8a6 c8e6 c8f5 c8g4 d8d7' } as Record<Side, string>,
};
/** Plays against the computer from the starting position until the player can castle. Tries other seeds when it prevents it. */
const beforeCastlingComputer = (side: Side, short: boolean) => {
  const { king, kingTo } = castling(side, short);
  for (let seed = 1; seed <= 30; seed++) {
    const game = start({ camp: side === WHITE ? 'blancs' : 'noirs' }, undefined, seed);
    advance(game, 0.6);
    for (let turn = 0; turn < 12 && !game.match.ending; turn++) {
      const names = game.match.legal.map((move) => squareName(moveFrom(move)) + squareName(moveTo(move)));
      if (names.includes(king + kingTo)) return game;
      const move = PREPARATION[short ? 'short' : 'long'][side].split(' ').find((name) => names.includes(name));
      if (!move) break;
      tapMoves(game, move);
      advance(game, 0.6);
    }
  }
  throw new Error('the computer always prevented castling');
};

describe('castling with the square two steps away', () => {
  it.each(cases)('two players, fixed board: $name', ({ side, short }) => {
    const game = beforeCastling(side, short);
    const move = castling(side, short);
    tapMoves(game, move.king + move.kingTo);
    expectCastled(game, side, move);
    expect(game.status.value).toBe(`${move.news}. Aux ${side === WHITE ? 'Noirs' : 'Blancs'} !`);
  });

  it.each(cases)('two players, board that turns: $name', ({ side, short }) => {
    const game = beforeCastling(side, short, { plateau: 'tourne' });
    expect(game.bottom).toBe(side);
    const move = castling(side, short);
    tapMoves(game, move.king + move.kingTo);
    expectCastled(game, side, move);
    expect(game.bottom).toBe(-side);
  });

  it.each(cases)('against the computer: $name', ({ side, short }) => {
    const game = beforeCastlingComputer(side, short);
    const move = castling(side, short);
    tapSquare(game, move.king);
    tapSquare(game, move.kingTo);
    expectCastled(game, side, move);
    const { length } = game.match.history;
    advance(game, 0.6);
    expect(game.match.history).toHaveLength(length + 1); // the computer goes on
  });

  it.each(cases)('again after a take-back: $name', ({ side, short }) => {
    const move = castling(side, short);
    for (const game of [beforeCastling(side, short, { plateau: 'tourne' }), beforeCastlingComputer(side, short)]) {
      const before = game.match.position.toFen();
      for (let i = 0; i < 2; i++) {
        tapSquare(game, move.king);
        tapSquare(game, move.kingTo);
        expectCastled(game, side, move);
        advance(game, 0.6);
        tapTakeBack(game);
        expect(game.match.position.toFen()).toBe(before);
      }
      // A king move taken back does not cost the right either.
      const step = game.match.movesFrom(squareFrom(move.king)).find((other) => !isCastle(other))!;
      tapSquare(game, move.king);
      tapSquare(game, squareName(moveTo(step)));
      advance(game, 0.6);
      tapTakeBack(game);
      tapSquare(game, move.king);
      tapSquare(game, move.kingTo);
      expectCastled(game, side, move);
    }
  });
});

describe('castling by the computer', () => {
  /** True when the computer castles during a game in which the player only makes small pawn moves. */
  const castles = (camp: string, niveau: string, seed: number) => {
    const game = start({ camp, niveau }, undefined, seed);
    const pawns = camp === 'noirs' ? 'a7a6 h7h6 b7b6 g7g6 c7c6 a6a5 h6h5 b6b5 d7d6 e7e6' : 'a2a3 h2h3 b2b3 g2g3 c2c3 a3a4 h3h4 b3b4 d2d3 e2e3';
    advance(game, 0.6);
    for (const move of pawns.split(' ')) {
      if (game.match.ending) break;
      const legal = game.match.legal.some((other) => squareName(moveFrom(other)) + squareName(moveTo(other)) === move);
      if (!legal) continue;
      tapMoves(game, move);
      advance(game, 0.6);
      const { last } = game.match;
      if (last && isCastle(last.move) && Math.sign(last.piece) === (camp === 'noirs' ? WHITE : BLACK)) return true;
    }
    return false;
  };

  it.each(['facile', 'moyen', 'difficile'].flatMap((niveau) => ['blancs', 'noirs'].map((camp) => ({ niveau, camp }))))(
    'happens from the starting position: $niveau, player with $camp', ({ niveau, camp }) => {
      const seeds = Array.from({ length: 12 }, (_, i) => i + 1);
      expect(seeds.some((seed) => castles(camp, niveau, seed))).toBe(true);
    }, 30_000);
});

/** The king, then the rook: three ways to say it. */
const GESTURES = {
  'two taps': (game: ChessGame, king: string, rook: string) => {
    tapSquare(game, king);
    tapSquare(game, rook);
  },
  'dragging the king': (game: ChessGame, king: string, rook: string) => slide(game, king, rook),
  keyboard: (game: ChessGame, king: string, rook: string) => {
    chooseWithKeys(game, king);
    chooseWithKeys(game, rook);
  },
};
const gestures = Object.entries(GESTURES).map(([gesture, play]) => ({ gesture, play }));

describe('castling with the king, then the rook', () => {
  describe.each(gestures)('$gesture', ({ play }) => {
    it.each(cases)('$name', ({ side, short }) => {
      const move = castling(side, short);
      const games = [beforeCastling(side, short), beforeCastling(side, short, { plateau: 'tourne' }), beforeCastlingComputer(side, short)];
      for (const game of games) {
        const { length } = game.match.history;
        play(game, move.king, move.rook);
        expectCastled(game, side, move);
        expect(game.match.history).toHaveLength(length + 1);
        expect(game.selected).toBe(-1);
      }
    });
  });

  it('still selects the rook when it is touched first', () => {
    const game = beforeCastling(WHITE, true);
    tapSquare(game, 'h1');
    expect([squareName(game.selected), game.status.value]).toEqual(['h1', 'Tour en h1 : 2 cases possibles.']);
    tapSquare(game, 'e1');
    expect(squareName(game.selected)).toBe('e1');
    expect(game.match.history).toHaveLength(6);
  });

  it('lets the rook be dragged elsewhere while the king is selected', () => {
    const game = beforeCastling(WHITE, true);
    tapSquare(game, 'e1');
    slide(game, 'h1', 'f1');
    expect([pieceAt(game, 'e1'), pieceAt(game, 'f1'), pieceAt(game, 'h1')]).toEqual([KING, ROOK, 0]);
  });

  it('accepts a finger that slips a little on the rook, even over its edge', () => {
    const [x, y] = centre(beforeCastling(WHITE, true), 'h1');
    for (const [from, to] of [[0, -12], [-18, -23]]) {
      const game = beforeCastling(WHITE, true);
      tapSquare(game, 'e1');
      game.input({ type: 'pointer', phase: 'down', x: x + from, y });
      game.input({ type: 'pointer', phase: 'move', x: x + to, y });
      game.input({ type: 'pointer', phase: 'up', x: x + to, y });
      expectCastled(game, WHITE, castling(WHITE, true));
    }
  });
});

describe('sign of a possible castling', () => {
  /** Squares that hold the two arrow heads of the sign, whatever its colour. */
  const signs = (game: ChessGame) => {
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    const heads = r.calls.flatMap((call) => (call.method === 'poly' && call.args[0].length === 6 ? [call.args[0]] : []));
    return Array.from({ length: 64 }, (_, square) => squareName(square)).filter((name) => {
      const { x, y } = squarePosition(squareFrom(name), game.bottom);
      const within = heads.filter((points) => points.every((value, i) => {
        const near = i % 2 ? y : x;
        return value >= near && value <= near + SQUARE;
      }));
      // Two heads that point to opposite sides: other triangles of the pieces do not.
      const ways = within.filter((p) => p[2] === p[4]).map((p) => Math.sign(p[0] - p[2]));
      return ways.includes(1) && ways.includes(-1);
    });
  };

  it.each(cases)('marks the arrival square and the rook: $name', ({ side, short }) => {
    const { king, kingTo, rook } = castling(side, short);
    for (const plateau of ['fixe', 'tourne']) {
      const game = beforeCastling(side, short, { plateau });
      expect(signs(game)).toEqual([]);
      tapSquare(game, king);
      expect(signs(game).sort()).toEqual([kingTo, rook].sort());
      expect(game.status.value).toBe('Roque possible : touche la tour.');
      tapSquare(game, king);
      expect(signs(game)).toEqual([]);
    }
  });

  it('marks both sides, and only the one that is legal', () => {
    const both = start({ mode: 'duo' }, 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    tapSquare(both, 'e1');
    expect(signs(both)).toEqual(['a1', 'c1', 'g1', 'h1']);
    expect(both.status.value).toBe('Roque possible : touche une tour.');
    const one = start({ mode: 'duo' }, '5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    tapSquare(one, 'e1');
    expect(signs(one)).toEqual(['a1', 'c1']);
  });

  it('is absent when castling is not legal', () => {
    const game = start({ mode: 'duo' }, '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    tapSquare(game, 'e1');
    expect(signs(game)).toEqual([]);
    expect(game.status.value).toMatch(/^Roi en e1 : /);
  });
});

describe('king then rook when castling is not legal', () => {
  const refused: { reason: CastlingRefusal; text: string; king: string; rook: string; fen?: string; moves?: string }[] = [
    { reason: 'king-moved', text: 'Pas de roque : le roi a déjà bougé.', king: 'e1', rook: 'h1', moves: `${OPENINGS.short} e1e2 a7a6 e2e1 a6a5` },
    { reason: 'king-moved', text: 'Pas de roque : le roi a déjà bougé.', king: 'g1', rook: 'f1', moves: `${OPENINGS.short} e1g1 a7a6` },
    { reason: 'rook-moved', text: 'Pas de roque : la tour a déjà bougé.', king: 'e8', rook: 'h8', moves: `${OPENINGS.short} a2a3 h8g8 a3a4 g8h8 a4a5` },
    { reason: 'rook-moved', text: 'Pas de roque : la tour a déjà bougé.', king: 'e1', rook: 'g1', moves: `${OPENINGS.short} h1g1 a7a6` },
    { reason: 'blocked', text: 'Pas de roque : une pièce les sépare.', king: 'e1', rook: 'h1', moves: 'e2e4 e7e5' },
    { reason: 'blocked', text: 'Pas de roque : une pièce les sépare.', king: 'e8', rook: 'a8', fen: 'rn2k3/8/8/8/8/8/8/4K3 b q - 0 1' }, // only b8
    { reason: 'check', text: 'Pas de roque : le roi est en échec.', king: 'e1', rook: 'h1', fen: '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1' },
    { reason: 'crossing', text: 'Pas de roque : le passage est attaqué.', king: 'e1', rook: 'h1', fen: '5rk1/8/8/8/8/8/8/R3K2R w KQ - 0 1' },
    { reason: 'crossing', text: 'Pas de roque : le passage est attaqué.', king: 'e8', rook: 'a8', fen: 'r3k3/8/8/8/8/8/8/3RK3 b q - 0 1' },
    { reason: 'arrival', text: 'Pas de roque : le roi serait en échec.', king: 'e1', rook: 'h1', fen: '6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1' },
    { reason: 'arrival', text: 'Pas de roque : le roi serait en échec.', king: 'e8', rook: 'a8', fen: 'r3k3/8/8/8/8/8/8/2R1K3 b q - 0 1' },
  ];

  describe.each(gestures)('$gesture', ({ play }) => {
    it.each(refused)('says why, then selects the rook: $reason, $king $rook', ({ text, king, rook, fen, moves }) => {
      const game = start({ mode: 'duo' }, fen);
      if (moves) tapMoves(game, moves);
      const { length } = game.match.history;
      play(game, king, rook);
      expect(game.status.value).toBe(text);
      expect(squareName(game.selected)).toBe(rook);
      expect(game.match.history).toHaveLength(length);
      advance(game, 1);
      expect(game.status.value).toBe(text);
    });
  });

  it('plays the rook with the next touch, or by dragging it at once', () => {
    const fen = '6rk/8/8/8/8/8/8/R3K2R w KQ - 0 1';
    const game = start({ mode: 'duo' }, fen);
    tapSquare(game, 'e1');
    tapMoves(game, 'h1h5');
    expect(pieceAt(game, 'h5')).toBe(ROOK);
    const dragged = start({ mode: 'duo' }, fen);
    tapSquare(dragged, 'e1');
    slide(dragged, 'h1', 'h5');
    expect(pieceAt(dragged, 'h5')).toBe(ROOK);
  });

  it('says nothing about castling for another piece', () => {
    const game = start({ mode: 'duo' });
    tapSquare(game, 'e1');
    tapSquare(game, 'g1');
    expect(game.status.value).toBe('Cavalier en g1 : 2 cases possibles.');
  });

  it('forgets a king move that was taken back', () => {
    const game = beforeCastling(WHITE, true);
    tapMoves(game, 'e1e2');
    tapTakeBack(game);
    expect(game.match.castlingRefusal(squareFrom('h1'))).toBeNull();
  });

  it('gives a reason exactly when the rules refuse, during whole games', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const match = new Match();
      const random = createRandom(seed);
      for (let turn = 0; turn < 80 && !match.ending; turn++) {
        const allowed = match.legal.flatMap((move) => castlingRook(move)?.from ?? []);
        match.position.board.forEach((piece, square) => {
          if (piece !== ROOK * match.turn) return;
          const refusal = match.castlingRefusal(square);
          seen.add(String(refusal));
          expect(refusal === null, `${match.position.toFen()} ${squareName(square)} ${refusal}`).toBe(allowed.includes(square));
        });
        match.play(match.legal[randomInt(random, match.legal.length)]);
      }
    }
    expect([...seen].sort()).toEqual(['arrival', 'blocked', 'check', 'crossing', 'king-moved', 'null', 'rook-moved']);
  });
});

describe('castling texts', () => {
  it('fit on the status line', () => {
    const reasons: CastlingRefusal[] = ['king-moved', 'rook-moved', 'check', 'blocked', 'crossing', 'arrival'];
    const texts = [describeCastling(1), describeCastling(2), ...reasons.map(describeRefusal)];
    expect(texts.filter((text) => text.length > MAX_STATUS)).toEqual([]);
  });

  it('describe the gesture and its sign in the rules', () => {
    const rules = meta.rules.join('\n');
    expect(rules).toContain('touche le roi puis la tour');
    expect(rules).toContain('fais glisser le roi sur elle');
    expect(rules).toContain('Deux flèches opposées');
  });
});
