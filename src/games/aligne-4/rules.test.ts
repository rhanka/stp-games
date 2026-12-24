import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createThinker, SLICES, type Level } from './computer';
import type { GameInstance } from '../../core/contract';
import module from './index';
import { COLUMNS, drop, emptyBoard, isFull, landingRow, LINES, newRound, play, roundOf, ROWS, winningCells, type Board, type Cell, type Player } from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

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

type Chooser = (board: Board, player: Player, random: () => number) => number;

/** Same slices as in the game. */
const computer = (level: Level): Chooser => (board, player, random) => {
  const thinker = createThinker(board, player, level, random);
  for (let i = 1; i < SLICES; i++) expect(thinker.think()).toBeNull();
  return thinker.think()!;
};

/** Plays a whole game; `drop` throws on a full column. Gives the index of the winner, or null for a draw. */
function playGame(sides: readonly [Chooser, Chooser], seed: number): 0 | 1 | null {
  const { random } = createTestContext({ seed });
  let board = emptyBoard();
  for (let turn = 0; !isFull(board); turn++) {
    const side = (turn % 2) as 0 | 1;
    const player: Player = side === 0 ? 1 : 2;
    board = drop(board, sides[side](board, player, random), player);
    if (winningCells(board).length > 0) return side;
  }
  return null;
}

/** Seeded series; each side starts every other game. */
function playSeries(a: Chooser, b: Chooser, games: number) {
  const result = { won: 0, lost: 0, drawn: 0 };
  for (let seed = 1; seed <= games; seed++) {
    const aStarts = seed % 2 === 1;
    const winner = playGame(aStarts ? [a, b] : [b, a], seed);
    if (winner === null) result.drawn++;
    else if ((winner === 0) === aStarts) result.won++;
    else result.lost++;
  }
  return result;
}

describe('computer', () => {
  const choose = (level: Level, board: Board, seed = 5) => computer(level)(board, 2, createTestContext({ seed }).random);
  const seeds = Array.from({ length: 40 }, (_, index) => index + 1);

  it.each(['facile', 'moyen', 'difficile'] as const)('takes a win at level %s', (level) => {
    expect(choose(level, boardOf('2......', '2......', '2.111..'))).toBe(0);
  });

  it.each(['moyen', 'difficile'] as const)('blocks a threat at level %s', (level) => {
    expect(choose(level, boardOf('2......', '2111...'))).toBe(4);
  });

  it('blocks some threats and misses others at the easy level', () => {
    const blocked = seeds.filter((seed) => choose('facile', boardOf('2......', '2111...'), seed) === 4).length;
    expect(blocked).toBeGreaterThan(seeds.length / 4);
    expect(blocked).toBeLessThan(seeds.length * 3 / 4);
  });

  it('does not offer a win at the medium level', () => {
    // A piece in column 3 would let the other side complete the second row.
    const board = boardOf('111....', '221.2..');
    for (const seed of seeds) expect(choose('moyen', board, seed)).not.toBe(3);
  });

  it('prevents an open row of three at the hard level', () => {
    expect([1, 4]).toContain(choose('difficile', boardOf('..11...')));
  });

  it('loses at the easy level to a beginner who only sees their own wins', () => {
    const beginner: Chooser = (board, player, random) => {
      const free = [0, 1, 2, 3, 4, 5, 6].filter((column) => landingRow(board, column) >= 0);
      return free.find((column) => winningCells(drop(board, column, player)).length > 0) ?? free[Math.floor(random() * free.length)];
    };
    expect(playSeries(beginner, computer('facile'), 40).won).toBeGreaterThanOrEqual(8);
  });

  it.each([['moyen', 'facile'], ['difficile', 'moyen']] as const)('wins a clear majority of games at level %s against %s', (above, below) => {
    expect(playSeries(computer(above), computer(below), 12).won).toBeGreaterThanOrEqual(9);
  }, 20_000);
});

describe.each(['2d', '3d'])('game in %s', (vue) => {
  const start = (mode: string) => module.create(createTestContext({ meta: module.meta, options: { mode, vue } }));
  /** Crosses on the grid, read on the 2D picture, whichever view is played. */
  const crosses = (game: GameInstance) => {
    const r = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
    const { shown } = game.view!;
    const played = shown.peek();
    game.view!.show('2d');
    game.render(r);
    if (played === '3d') game.view!.show('3d');
    return r.calls.filter((call) => call.method === 'line').length / 2;
  };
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
    expect(game.status.value).toContain('À toi');
    game.input({ type: 'pointer', phase: 'up', x: x(3), y: 200 });
    advance(game, 1);
    expect(game.status.value).toContain('À toi');
  });

  it.each(['facile', 'moyen', 'difficile'])('answers within 300 ms at level %s', (niveau) => {
    const game = module.create(createTestContext({ meta: module.meta, options: { niveau, vue } }));
    tap(game, x(0), 200);
    while (!game.status.value.includes('réfléchit')) game.update(STEP);
    let steps = 0;
    for (; crosses(game) === 0; steps++) game.update(STEP);
    expect(steps * STEP).toBeLessThanOrEqual(0.3);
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
    game.input({ type: 'pointer', phase: 'down', x: 24, y: 200 });
    game.input({ type: 'pointer', phase: 'up', x: -20, y: 200 });
    advance(game, 1);
    expect(game.status.value).toContain('À toi');
    tap(game, 24, 200);
    advance(game, 0.6);
    expect(game.status.value).toContain('réfléchit');
    tap(game, 72, 200);
    advance(game, 1.2);
    expect(crosses(game)).toBe(1);
    expect(game.status.value).toContain('À toi');
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(toCard(module).meta)).toBe('calm');
});

describe('round', () => {
  const WON = [0, 1, 0, 1, 0, 1, 0];

  it('gives the turn to the other side, and keeps the moves', () => {
    const round = play(newRound(2), 2, 3);
    expect(round).toMatchObject({ moves: [3], turn: 1, end: null });
  });

  it.each([
    ['the other side', newRound(), 2, 3, 'turn'],
    ['a round that is over', roundOf(1, WON)!, 2, 3, 'over'],
    ['a full column', roundOf(1, [0, 0, 0, 0, 0, 0])!, 1, 0, 'full'],
    ...[-1, 7, 2.5, NaN, undefined as unknown as number].map((column) => [`column ${column}`, newRound(), 1, column, 'column'] as const),
  ] as const)('refuses %s', (_, round, player, column, refusal) => {
    expect(play(round, player, column)).toBe(refusal);
  });

  it('ends with the move that makes a line, not before', () => {
    expect(roundOf(1, WON.slice(0, -1))!.end).toBeNull();
    expect(roundOf(1, WON)!.end).toEqual({ kind: 'line', winner: 1, cells: expect.arrayContaining([14, 21, 28, 35]) });
    expect(roundOf(2, WON)!.end).toMatchObject({ winner: 2 });
  });

  it('ends with the move that fills the grid', () => {
    expect(roundOf(1, DRAWN_GAME.slice(0, -1))!.end).toBeNull();
    expect(roundOf(1, DRAWN_GAME)!.end).toEqual({ kind: 'full' });
  });

  it('cannot be built from a move that does not count', () => {
    expect(roundOf(1, [...WON, 2])).toBeNull();
    expect(roundOf(1, [0, 9])).toBeNull();
  });
});
