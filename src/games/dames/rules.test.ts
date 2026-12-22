import { describe, expect, it } from 'vitest';
import {
  type Move, type Side, type State,
  BLACK, KING, MAN, WHITE, applyMove, columnOf, createState, destination, distinctMoves, endgameLimit, initialState, isCapture, isKing, legalMoves,
  notation, resultOf, rowOf, squareAtCell,
} from './rules';

/** Builds a position from square numbers 1 to 50; a `K` prefix marks a king. */
function position(turn: Side, white: string, black: string): State {
  const board = Array<number>(50).fill(0);
  const put = (list: string, side: Side) => {
    for (const item of list.split(' ').filter(Boolean)) {
      const king = item.startsWith('K');
      board[Number(king ? item.slice(1) : item) - 1] = side * (king ? KING : MAN);
    }
  };
  put(white, WHITE);
  put(black, BLACK);
  return createState(board, turn);
}

const names = (moves: Move[]) => moves.map(notation).sort();
const numbers = (squares: readonly number[]) => squares.map((square) => square + 1);
const cell = (state: State, square: number) => state.board[square - 1];

function perft(state: State, depth: number): number {
  const moves = distinctMoves(legalMoves(state));
  if (depth === 1) return moves.length;
  return moves.reduce((total, move) => total + perft(applyMove(state, move), depth - 1), 0);
}

describe('board', () => {
  it('numbers the dark squares row by row', () => {
    for (let square = 0; square < 50; square++) expect(squareAtCell(rowOf(square), columnOf(square))).toBe(square);
    expect(squareAtCell(9, 0)).toBe(45); // dark corner on the left of white
    expect(squareAtCell(0, 0)).toBeNull();
    expect(squareAtCell(10, 1)).toBeNull();
  });

  it('starts with 20 men each and white to move', () => {
    const state = initialState();
    expect(state.board.filter((c) => c === MAN)).toHaveLength(20);
    expect(state.board.filter((c) => c === -MAN)).toHaveLength(20);
    expect(state.turn).toBe(WHITE);
    expect(names(legalMoves(state))).toEqual(['31-26', '31-27', '32-27', '32-28', '33-28', '33-29', '34-29', '34-30', '35-30']);
  });

  it('matches the published move counts from the starting position', () => {
    expect([1, 2, 3, 4, 5].map((depth) => perft(initialState(), depth))).toEqual([9, 81, 658, 4265, 27117]);
  });

  it('leaves the position untouched when listing moves', () => {
    const state = position(WHITE, 'K46 32', '28 19 10');
    const before = [...state.board];
    legalMoves(state);
    expect(state.board).toEqual(before);
  });
});

describe('men', () => {
  it('move forward only but capture backwards too', () => {
    expect(names(legalMoves(position(WHITE, '28', '1')))).toEqual(['28-22', '28-23']);
    expect(names(legalMoves(position(BLACK, '50', '23')))).toEqual(['23-28', '23-29']);
    expect(names(legalMoves(position(WHITE, '28', '33')))).toEqual(['28×39']);
    expect(names(legalMoves(position(BLACK, '18', '23')))).toEqual(['23×12']);
  });

  it('must capture when they can', () => {
    expect(names(legalMoves(position(WHITE, '28 50', '23')))).toEqual(['28×19']);
  });

  it('cannot jump two pieces in a row or their own side', () => {
    expect(names(legalMoves(position(WHITE, '28', '23 19')))).toEqual(['28-22']);
    expect(names(legalMoves(position(WHITE, '28 23', '1')))).not.toContain('28×19');
  });
});

describe('majority rule', () => {
  it('keeps only the capture that takes the most pieces', () => {
    // 32 can take two pieces, 40 only one.
    const [move, ...others] = legalMoves(position(WHITE, '32 40', '28 19 35 34'));
    expect(others).toEqual([]);
    expect(numbers([move.from, ...move.path])).toEqual([32, 23, 14]);
    expect(numbers(move.captured)).toEqual([28, 19]);
  });

  it('applies to the routes of a single piece', () => {
    // From 28, going through 23 takes one piece; going through 22 takes two.
    const moves = legalMoves(position(WHITE, '28', '23 22 12'));
    expect(moves.map((move) => numbers(move.path))).toEqual([[17, 8]]);
  });

  it('counts pieces, not their value: a king is worth a man', () => {
    const moves = legalMoves(position(WHITE, '32 36', '28 19 K31'));
    expect(names(moves)).toEqual(['32×14']);
  });

  it('leaves the choice between equal captures', () => {
    expect(names(legalMoves(position(WHITE, '28', '22 23')))).toEqual(['28×17', '28×19']);
  });
});

describe('flying king', () => {
  it('moves any distance until a piece blocks the way', () => {
    const moves = legalMoves(position(WHITE, 'K46 23', '1'));
    expect(names(moves.filter((move) => move.from === 45))).toEqual(['46-28', '46-32', '46-37', '46-41']);
  });

  it('captures from a distance and lands on any free square behind', () => {
    expect(names(legalMoves(position(WHITE, 'K46', '28 5')))).toEqual(['46×10', '46×14', '46×19', '46×23']);
  });

  it('must land where the capture can go on', () => {
    // After 28, only landing on 19 gives a second piece on 13.
    const moves = legalMoves(position(WHITE, 'K46', '28 13'));
    expect(moves.every((move) => move.captured.length === 2 && move.path[0] === 18)).toBe(true);
    expect(names(moves)).toEqual(['46×2', '46×8']);
  });

  it('is blocked by a piece it has already jumped', () => {
    // The king jumps 28, 13 and 7. From 11 it could take 39 if 28 had already left the board.
    const moves = legalMoves(position(WHITE, 'K46', '28 13 7 39'));
    expect(names(moves)).toEqual(['46×11', '46×16']);
    for (const move of moves) expect(numbers(move.captured)).toEqual([28, 13, 7]);
    expect(names(legalMoves(position(WHITE, 'K11', '39')))).toEqual(['11×44', '11×50']);
  });

  it('removes the captured pieces only after the whole capture', () => {
    const state = position(WHITE, '32', '28 19');
    const [move] = legalMoves(state);
    expect(cell(state, 28)).toBe(-MAN);
    const after = applyMove(state, move);
    expect([cell(after, 32), cell(after, 28), cell(after, 19), cell(after, 14)]).toEqual([0, 0, 0, MAN]);
    expect(after.turn).toBe(BLACK);
  });
});

describe('circular capture', () => {
  it('may end on its starting square and takes each piece once', () => {
    const state = position(WHITE, '28', '22 12 13 23 1');
    const moves = legalMoves(state);
    expect(names(moves)).toEqual(['28×28', '28×28']);
    for (const move of moves) expect(numbers(move.captured).sort()).toEqual([12, 13, 22, 23]);
    expect(distinctMoves(moves)).toHaveLength(1);
    expect(cell(applyMove(state, moves[0]), 28)).toBe(MAN);
  });
});

describe('promotion', () => {
  it('happens when the move ends on the last row', () => {
    const state = position(WHITE, '7', '45');
    const move = legalMoves(state).find((m) => destination(m) === 0)!;
    expect(cell(applyMove(state, move), 1)).toBe(KING);
    const black = position(BLACK, '5', '44');
    expect(cell(applyMove(black, legalMoves(black)[0]), destination(legalMoves(black)[0]) + 1)).toBe(-KING);
  });

  it('does not happen when a capture only passes through the last row', () => {
    // 13 takes 8, touches the last row on 2, and must go on by taking 7 backwards.
    const state = position(WHITE, '13', '8 7 45');
    const moves = legalMoves(state);
    expect(moves).toHaveLength(1);
    expect(numbers(moves[0].path)).toEqual([2, 11]);
    const after = applyMove(state, moves[0]);
    expect(cell(after, 11)).toBe(MAN);
    expect(after.board.filter((c) => c === -MAN)).toHaveLength(1);
  });

  it('does not give the powers of a king during the capture', () => {
    // After reaching 2, a king could take 11 from a distance; a man stops there and is promoted.
    const state = position(WHITE, '13', '8 11');
    const moves = legalMoves(state);
    expect(moves.map((move) => numbers(move.path))).toEqual([[2]]);
    expect(cell(applyMove(state, moves[0]), 2)).toBe(KING);
  });
});

describe('end of the game', () => {
  it('is lost without pieces or without a legal move', () => {
    expect(resultOf(position(BLACK, '28', ''))).toEqual({ winner: WHITE, reason: 'captured' });
    expect(resultOf(position(WHITE, '35', '30 24'))).toEqual({ winner: BLACK, reason: 'blocked' });
    expect(resultOf(initialState())).toBeNull();
  });

  const shuffle = (state: State, plan: string[]) => plan.reduce((current, name) => {
    const move = legalMoves(current).find((m) => notation(m) === name);
    if (!move) throw new Error(`illegal move ${name}`);
    return applyMove(current, move);
  }, state);

  it('is a draw at the third occurrence of a position', () => {
    const start = position(WHITE, 'K46 K47 K48', 'K5 K4 45');
    const cycle = ['47-41', '4-10', '41-47', '10-4'];
    const twice = shuffle(start, cycle);
    expect(resultOf(twice)).toBeNull();
    expect(resultOf(shuffle(twice, cycle))).toEqual({ winner: null, reason: 'repetition' });
  });

  it('is a draw after 25 king moves each without a capture', () => {
    const state = { ...position(WHITE, 'K46 K47 K48', 'K5 K4 45'), kingRun: 49 };
    expect(resultOf(state)).toBeNull();
    expect(resultOf(shuffle(state, ['47-41']))).toEqual({ winner: null, reason: 'kings' });
    expect(shuffle(position(WHITE, 'K46 40', 'K5'), ['40-34']).kingRun).toBe(0);

    // Played through: two king moves count, then a capture by a king starts again from zero.
    const quiet = shuffle(position(WHITE, 'K46 K47 K48', 'K5 K4 45'), ['47-41', '4-10']);
    expect(quiet.kingRun).toBe(2);
    const taking = { ...position(WHITE, 'K46 K47 K48', '28 6'), kingRun: 30 };
    const [capture] = legalMoves(taking);
    expect(isCapture(capture) && isKing(taking.board[capture.from])).toBe(true);
    expect(applyMove(taking, capture).kingRun).toBe(0);
  });

  it('limits endgames against a lone king', () => {
    expect(endgameLimit(position(WHITE, 'K46 K47 K48', 'K5').board)).toBe(32);
    expect(endgameLimit(position(WHITE, '31 32 K48', 'K5').board)).toBe(32);
    expect(endgameLimit(position(WHITE, 'K3', 'K5 6').board)).toBe(10);
    expect(endgameLimit(position(WHITE, 'K3', 'K5').board)).toBe(10);
    expect(endgameLimit(position(WHITE, 'K3', '5 6').board)).toBeNull();
    expect(endgameLimit(position(WHITE, 'K1 K2 K3 K4', 'K46').board)).toBeNull();
    const state = { ...position(WHITE, 'K47 K48', 'K4'), endgameRun: 9 };
    expect(resultOf(state)).toBeNull();
    expect(resultOf(shuffle(state, ['47-41']))).toEqual({ winner: null, reason: 'endgame' });

    // Played through: the capture that leaves the king alone opens the count, and the next moves add to it.
    const before = position(WHITE, 'K46 K47 K48', '28 K1');
    expect(endgameLimit(before.board)).toBeNull();
    const entered = shuffle(before, ['46×10']);
    expect(endgameLimit(entered.board)).toBe(32);
    expect(entered.endgameRun).toBe(0);
    expect(shuffle(entered, ['1-7']).endgameRun).toBe(1);
  });
});
