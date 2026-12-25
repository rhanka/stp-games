import { describe, expect, it } from 'vitest';
import { replay } from '../../boards/game';
import { createBoardGame } from '../../boards/module';
import { texts as common } from '../../boards/texts';
import { createTestContext } from '../../core/testing';
import { board } from './family';
import { LINES, Morris, NEXT, POINTS, QUIET_MOVES, isPoint, partsOf } from './rules';

const after = (text: string) => {
  const position = new Morris();
  replay(position, text);
  return position;
};
const ways = (position: Morris) => position.moves().map((move) => position.steps(move).map(({ cell }) => cell).join('-'));
/** Nine pieces each, no line closed, Black to play. */
const PLACED = '31 32 22 48 40 27 26 45 30 0 3 18 38 12 17 10 21 23';

it('a kept round cut in the middle of a mill goes on from before that move', () => {
  const create = (prepared: string) => createBoardGame(board).create(createTestContext({ meta: createBoardGame(board).meta, options: { mode: 'duo' }, prepared }));
  // 18 closes the line, and says no piece to take.
  const game = create('17 0 16 48 18');
  expect([game.saves!.value, game.status.value]).toEqual(['17 0 16 48', common.earlier]);
  expect(create('17 0 16 48 18-0').saves!.value).toBe('17 0 16 48 18-0');
});

describe('the board', () => {
  it('has 24 points, 16 lines, and 32 ways from a point to the next', () => {
    expect([POINTS.length, LINES.length, NEXT.flat().length / 2]).toEqual([24, 16, 32]);
    // Every point is on two lines, and on the grid each line is straight.
    for (let point = 0; point < 24; point++) expect(LINES.filter((line) => line.includes(point)).length).toBe(2);
    for (const line of LINES) {
      const cells = line.map((point) => POINTS[point]);
      expect(new Set(cells.map((cell) => cell % 7)).size === 1 || new Set(cells.map((cell) => Math.floor(cell / 7))).size === 1).toBe(true);
    }
    expect(isPoint(24)).toBe(false);
  });
});

describe('a move', () => {
  it('places nine pieces each, one after the other', () => {
    const position = new Morris();
    expect(position.moves().length).toBe(24);
    const placed = after(PLACED);
    expect([placed.hands, placed.counts, placed.turn]).toEqual([[0, 0], [9, 9], 0]);
  });

  it('takes a piece when three are in line, and only then', () => {
    const position = after('17 0 16 48');
    expect(ways(position).filter((way) => way.startsWith('18')).sort()).toEqual(['18-0', '18-48']);
    expect(ways(position).filter((way) => way.includes('-')).length).toBe(2);
    replay(position, '18-0');
    expect([position.board[0], position.counts]).toEqual([0, [3, 1]]);
  });

  it('spares the pieces of a mill while there are others, and not when there are no others', () => {
    // White has a mill on the top line, and one piece outside of it.
    const position = after('17 0 8 3 48 6-48 45 38 16');
    expect(position.closes(2, 2)).toBe(true);
    replay(position, '21');
    expect(ways(position).filter((way) => way.startsWith('18-')).sort()).toEqual(['18-21', '18-38']);
    // The mill alone: any piece of it can go.
    const alone = after('17 0 16 3 48 6-48');
    expect(ways(alone).filter((way) => way.startsWith('18-')).sort()).toEqual(['18-0', '18-3', '18-6']);
  });

  it('takes one piece only when two lines are closed at once', () => {
    // 17 closes the line 16 17 18 and the line 3 10 17.
    const position = after('16 48 18 27 3 22 10 45');
    expect(ways(position).filter((way) => way.startsWith('17')).sort()).toEqual(['17-22', '17-27', '17-45', '17-48']);
    replay(position, '17-22');
    expect([position.counts, position.turn]).toEqual([[5, 3], 1]);
  });

  it('shows the free points as long as there is a piece to place', () => {
    expect(['', '17', '17 0 16 48', PLACED.split(' ').slice(0, 17).join(' ')].map((text) => board.shows!(after(text)))).toEqual([true, true, true, true]);
    expect(board.shows!(after(PLACED))).toBe(false);
  });

  it('does not fly with four pieces', () => {
    const position = new Morris();
    position.hands.fill(0);
    for (const [cell, piece] of [[0, 1], [10, 1], [48, 1], [30, 1], [3, 2], [17, 2], [38, 2], [42, 2]]) (position as unknown as { put(point: number, piece: number): void }).put(POINTS.indexOf(cell), piece);
    expect(position.counts[0]).toBe(4);
    const moves = position.moves().map(partsOf);
    expect(moves.length).toBeGreaterThan(0);
    for (const { from, to } of moves) expect(NEXT[from]).toContain(to);
  });

  it('slides to a next point, and flies with three pieces', () => {
    const position = after(PLACED);
    for (const move of position.moves()) {
      const { from, to } = partsOf(move);
      expect(NEXT[from]).toContain(to);
    }
    const few = new Morris();
    few.hands.fill(0);
    for (const [cell, piece] of [[0, 1], [10, 1], [48, 1], [3, 2], [17, 2], [38, 2], [42, 2]]) (few as unknown as { put(point: number, piece: number): void }).put(POINTS.indexOf(cell), piece);
    expect(few.moves().map(partsOf).filter(({ from }) => from === 0).length).toBe(17);
    expect(few.end()).toBeNull();
  });
});

describe('the end', () => {
  it('comes with two pieces, or when nothing can move', () => {
    const position = new Morris();
    position.hands.fill(0);
    const put = (cell: number, piece: number) => (position as unknown as { put(point: number, piece: number): void }).put(POINTS.indexOf(cell), piece);
    for (const cell of [0, 3]) put(cell, 1);
    for (const cell of [10, 21, 6, 48]) put(cell, 2);
    expect(position.end()).toEqual({ winner: 1, reason: 'two' });
    // Four pieces in the upper corners, closed in.
    for (const cell of [6, 48]) put(cell, 0);
    put(6, 1);
    put(8, 1);
    for (const cell of [27, 22]) put(cell, 2);
    expect(position.end()).toEqual({ winner: 1, reason: 'blocked' });
  });

  it('has no winner after thirty moves each without a capture', () => {
    const position = after(PLACED);
    const quiet = () => position.moves().filter((move) => partsOf(move).taken === POINTS.length);
    for (let i = 1; i < QUIET_MOVES; i++) {
      // Any move that does not end the round: the pieces wander, and no position comes three times.
      const next = quiet().find((move) => {
        position.play(move);
        const goes = position.end() === null && quiet().length > 0;
        position.undo();
        return goes;
      });
      expect(next, `move ${i}`).toBeDefined();
      position.play(next!);
    }
    expect(position.end()).toBeNull();
    position.play(quiet()[0]);
    expect(position.end()).toEqual({ winner: null, reason: 'quiet' });
  });

  it('has no winner when the same position comes three times', () => {
    // One piece of each side goes to the next point and comes back, twice.
    const around = '3-6 10-8 6-3 8-10';
    expect(after([PLACED, around].join(' ')).end()).toBeNull();
    const position = after([PLACED, around, around].join(' '));
    expect(position.end()).toEqual({ winner: null, reason: 'again' });
  });
});
