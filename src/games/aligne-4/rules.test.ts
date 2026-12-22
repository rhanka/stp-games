import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { chooseColumn } from './computer';
import module from './index';
import { COLUMNS, drop, emptyBoard, isFull, landingRow, LINES, ROWS, winningCells, type Board, type Cell, type Player } from './rules';

/** Reads rows from top to bottom; missing rows above are empty. */
function boardOf(...rows: string[]): Board {
  const text = rows.join('').padStart(COLUMNS * ROWS, '.');
  return [...text].map((char) => (char === '.' ? 0 : Number(char)) as Cell);
}

const at = (row: number, column: number) => row * COLUMNS + column;

/** Fills the grid without any line of four, with alternating players. */
const DRAWN_GAME = [2, 3].flatMap((c) => Array<number>(6).fill(c))
  .concat(6, [0, 1, 4, 5].flatMap((c) => Array<number>(6).fill(c)), Array<number>(5).fill(6));

describe('rules', () => {
  it('knows the 69 lines of the grid', () => {
    expect(LINES).toHaveLength(69);
  });

  it('stacks pieces from the bottom', () => {
    const board = drop(drop(emptyBoard(), 2, 1), 2, 2);
    expect(board[at(5, 2)]).toBe(1);
    expect(board[at(4, 2)]).toBe(2);
    expect(landingRow(board, 2)).toBe(3);
  });

  it('refuses a full column', () => {
    let board = emptyBoard();
    for (let i = 0; i < ROWS; i++) board = drop(board, 0, i % 2 ? 1 : 2);
    expect(landingRow(board, 0)).toBe(-1);
    expect(() => drop(board, 0, 1)).toThrow('full');
    expect(landingRow(board, 1)).toBe(5);
  });

  it.each([
    ['a row', boardOf('222....', '1111...'), [at(5, 0), at(5, 1), at(5, 2), at(5, 3)]],
    ['a column', boardOf('......1', '......1', '.....21', '....221'), [at(2, 6), at(3, 6), at(4, 6), at(5, 6)]],
    ['a falling diagonal', boardOf('1......', '21.....', '221....', '2121...'), [at(2, 0), at(3, 1), at(4, 2), at(5, 3)]],
    ['a rising diagonal', boardOf('......1', '.....12', '....122', '...1212'), [at(2, 6), at(3, 5), at(4, 4), at(5, 3)]],
  ])('detects %s of four', (_, board, cells) => {
    expect(winningCells(board).sort((a, b) => a - b)).toEqual(cells.sort((a, b) => a - b));
  });

  it('does not join a line across the edge of the grid, nor count three', () => {
    expect(winningCells(boardOf('.....11', '11.....'))).toEqual([]);
    expect(winningCells(boardOf('111.222'))).toEqual([]);
  });

  it('recognises a draw', () => {
    let board = emptyBoard();
    DRAWN_GAME.forEach((column, turn) => {
      expect(isFull(board)).toBe(false);
      board = drop(board, column, turn % 2 ? 2 : 1);
      expect(winningCells(board)).toEqual([]);
    });
    expect(isFull(board)).toBe(true);
  });
});

describe('computer', () => {
  const random = () => createTestContext({ seed: 5 }).random;

  it.each(['facile', 'difficile'] as const)('takes a win at level %s', (level) => {
    expect(chooseColumn(boardOf('2......', '2......', '2.111..'), 2, level, random())).toBe(0);
  });

  it('blocks a threat at the hard level', () => {
    expect(chooseColumn(boardOf('2......', '2111...'), 2, 'difficile', random())).toBe(4);
  });

  it('prevents an open row of three at the hard level', () => {
    expect([1, 4]).toContain(chooseColumn(boardOf('..11...'), 2, 'difficile', random()));
  });

  it('only plays free columns up to the end of the game', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { random } = createTestContext({ seed });
      let board = emptyBoard();
      for (let player: Player = 1; !isFull(board) && winningCells(board).length === 0; player = player === 1 ? 2 : 1) {
        board = drop(board, chooseColumn(board, player, 'facile', random), player);
      }
    }
  });

  it('wins most games at the hard level against the easy one', () => {
    let wins = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const { random } = createTestContext({ seed });
      let board = emptyBoard();
      let player: Player = 1;
      while (!isFull(board) && winningCells(board).length === 0) {
        board = drop(board, chooseColumn(board, player, player === 2 ? 'difficile' : 'facile', random), player);
        player = player === 1 ? 2 : 1;
      }
      if (winningCells(board).length > 0 && player === 1) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  });
});

describe('game', () => {
  const start = (mode: string) => module.create(createTestContext({ meta: module.meta, options: { mode } }));
  const x = (column: number) => column * 48 + 24;

  it('is won by two players with taps', () => {
    const game = start('duo');
    expect(game.status.value).toContain('Ronds');
    for (const column of [0, 1, 0, 1, 0, 1, 0]) {
      expect(game.outcome.value).toBeNull();
      tap(game, x(column), 200);
      advance(game, 1);
    }
    advance(game, 1);
    expect(game.outcome.value).toEqual({ result: 'won', message: 'Les Ronds ont aligné quatre jetons.' });
  });

  it('is played with the keyboard, and a full column keeps the turn', () => {
    const game = start('duo');
    for (let i = 0; i < 9; i++) press(game, 'left');
    for (let i = 0; i < 6; i++) {
      press(game, 'primary');
      advance(game, 1);
    }
    expect(game.status.value).toContain('Ronds');
    press(game, 'primary');
    expect(game.status.value).toContain('pleine');
    press(game, 'right');
    press(game, 'primary');
    advance(game, 1);
    expect(game.status.value).toContain('Croix');
  });

  it('drops the full column message when another column is chosen', () => {
    const game = start('duo');
    for (let i = 0; i < 6; i++) {
      tap(game, x(0), 200);
      advance(game, 1);
    }
    tap(game, x(0), 200);
    expect(game.status.value).toContain('pleine');
    press(game, 'right');
    expect(game.status.value).toBe('Au tour des Ronds.');
  });

  it('ignores a press made during the turn of the computer, even when released later', () => {
    const game = start('ordinateur');
    tap(game, x(0), 200);
    advance(game, 0.2);
    game.input({ type: 'pointer', phase: 'down', x: x(3), y: 200 });
    advance(game, 2);
    expect(game.status.value).toContain('À vous');
    game.input({ type: 'pointer', phase: 'up', x: x(3), y: 200 });
    advance(game, 1);
    expect(game.status.value).toContain('À vous');
  });

  it('gives the turn back within half a second, the longest fall', () => {
    const game = start('duo');
    tap(game, x(0), 200);
    advance(game, 0.5);
    expect(game.status.value).toContain('Croix');
  });

  it('ends in a draw when the grid is full', () => {
    const game = start('duo');
    for (const column of DRAWN_GAME) {
      tap(game, x(column), 200);
      advance(game, 1);
    }
    advance(game, 1);
    expect(game.outcome.value?.result).toBe('draw');
  });

  it('ignores moves during the turn of the computer and a release outside the board', () => {
    const game = start('ordinateur');
    const pieces = () => {
      const r = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
      game.render(r);
      return r.calls.filter((call) => call.method === 'line').length / 2;
    };
    game.input({ type: 'pointer', phase: 'down', x: 24, y: 200 });
    game.input({ type: 'pointer', phase: 'up', x: -20, y: 200 });
    advance(game, 1);
    expect(game.status.value).toContain('À vous');
    tap(game, 24, 200);
    advance(game, 0.6);
    expect(game.status.value).toContain('réfléchit');
    tap(game, 72, 200);
    advance(game, 1.2);
    expect(pieces()).toBe(1);
    expect(game.status.value).toContain('À vous');
  });
});
