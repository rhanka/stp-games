import { describe, expect, it } from 'vitest';
import { BoardRound, replay } from '../../boards/game';
import { createBoardGame } from '../../boards/module';
import { advance, createTestContext, press, tap } from '../../core/testing';
import { board } from './family';
import { Chase, EATEN, EATEN_EASY, FOX, GEESE, GOOSE, MORE, PLACES, QUIET_MOVES, isPlace } from './rules';
import { en, fr } from './texts';

const module = createBoardGame(board);
/** A round whose last move is two jumps. */
const CHAIN = '24-23 18-25 23-22 16-23 22-24-26'.split(' ');
const after = (text: string) => {
  const position = new Chase();
  replay(position, text);
  return position;
};
const ways = (position: Chase) => position.moves().map((move) => position.steps(move).map(({ cell }) => cell).join('-'));
/** A position made by hand: the fox, the geese, and who plays. The search never makes one. */
const at = (fox: number, geese: readonly number[], turn: 0 | 1 = 0) => {
  const position = new Chase();
  const inside = position as unknown as { put(place: number, piece: number): void; at: Int8Array };
  PLACES.forEach((_, place) => inside.at[place] && inside.put(place, 0));
  for (const cell of geese) inside.put(PLACES.indexOf(cell), GOOSE);
  inside.put(PLACES.indexOf(fox), FOX);
  position.fox = PLACES.indexOf(fox);
  position.turn = turn;
  return position;
};

describe('the board', () => {
  it('is a cross of 33 places, with seventeen geese at the top and the fox in the middle', () => {
    expect([PLACES.length, GEESE, new Chase().geese]).toEqual([33, 17, 17]);
    expect([0, 1, 8, 13, 35, 48, -1, 49].some(isPlace)).toBe(false);
    expect(new Chase().board[24]).toBe(FOX);
    expect(ways(new Chase())).toEqual(['24-31', '24-23', '24-25']);
  });
});

describe('a goose', () => {
  it('goes forward or aside, never back, and never jumps', () => {
    expect(ways(at(44, [24], 1)).sort()).toEqual(['24-23', '24-25', '24-31']);
    expect(ways(at(31, [24], 1)).sort()).toEqual(['24-23', '24-25']);
  });

  it('is lost for the round when it is at the bottom with no place aside', () => {
    expect(at(24, [44, 45, 46], 1).end()).toEqual({ winner: 0, reason: 'few' });
    // Every place of the two lower rows and of the row above is taken.
    expect(at(2, [28, 29, 30, 31, 32, 33, 34, 37, 38, 39, 44, 45, 46], 1).end()).toEqual({ winner: 0, reason: 'stuck' });
  });
});

describe('the fox', () => {
  it('catches by a jump over a goose, with an empty place behind it', () => {
    const position = after('24-31 16-23 31-24 28-29');
    expect(ways(position)).toEqual(['24-22', '24-31', '24-25']);
    expect(position.threats()).toBe(1);
    replay(position, '24-22');
    expect([position.eaten, position.board[23], position.board[22]]).toEqual([1, 0, FOX]);
    position.undo();
    expect([position.eaten, position.board[23], position.board[24]]).toEqual([0, GOOSE, FOX]);
  });

  it('jumps on as long as it can, and chooses its way', () => {
    // Over 31, then over 37 or 39: it cannot stop on 38.
    const geese = [31, 37, 39, 2, 3, 4, 9, 10, 11];
    expect(ways(at(24, geese)).filter((way) => way.startsWith('24-38'))).toEqual(['24-38']);
    const round = at(24, [23, 15, 9, 2, 3, 4, 10, 11]);
    expect(ways(round)).toContain('24-22');
    // Around a square and back to where it was.
    const square = at(24, [25, 33, 31, 23, 2, 3, 4, 10]);
    for (const way of ways(square)) expect(way.split('-').length).toBeGreaterThanOrEqual(2);
    // Over 17, over 9, and there the way ends.
    expect(ways(at(24, [17, 9, 45, 46, 44, 39, 38, 37]))).toContain('24-10');
  });

  it('jumps sixteen times when sixteen geese are on its way, the most that there can be', () => {
    const longest = (position: Chase) => ways(position).reduce((a, b) => (b.split('-').length > a.split('-').length ? b : a)).split('-').length - 1;
    // A tenth jump, over 25 to 18.
    expect(longest(at(30, [23, 17, 11, 3, 9, 15, 21, 29, 31, 25]))).toBe(10);
    // Between the twelve places that it can reach by jumps from a corner of the middle.
    const between = [3, 9, 11, 15, 17, 19, 21, 23, 25, 27, 29, 31, 33, 37, 39, 45];
    const position = at(30, between);
    expect(longest(position)).toBe(16);
    const move = position.moves().find((each) => position.steps(each).length === 17)!;
    const before = JSON.stringify([...position.board]);
    expect(new Set(position.steps(move).slice(1).map(({ over }) => over)).size).toBe(16);
    position.play(move);
    expect(position.geese).toBe(0);
    position.undo();
    expect(JSON.stringify([...position.board])).toBe(before);
  });

  it.each(['2d', '3d'])('takes each goose away as it jumps it, before the next jump: %s', (vue) => {
    const start = () => new BoardRound(board, createTestContext({ meta: module.meta, options: { mode: 'duo', vue }, prepared: CHAIN.slice(0, -1).join(' ') }));
    const game = start();
    const shown = game as unknown as { shown: number[]; scene(): { plates: string[]; pieces: { piece: number }[] } };
    const geese = () => shown.shown.filter((piece) => piece === GOOSE).length;
    const [, first, second] = CHAIN.at(-1)!.split('-').map(Number);
    const touch = (cell: number) => {
      const { x, y } = game.centre(cell);
      tap(game, x, y);
      advance(game, 2);
    };
    advance(game, 2);
    const before = geese();
    touch(first);
    expect([geese(), shown.scene().pieces.filter(({ piece }) => piece === GOOSE).length, game.turn.value]).toEqual([before - 1, before - 1, 0]);
    expect(shown.scene().plates).toEqual([fr.eaten(GEESE - before + 1, EATEN), fr.geese(before - 1)]);
    // Taken back in the middle, the goose is there again.
    press(game, 'secondary');
    advance(game, 2);
    expect(geese()).toBe(before);
    touch(first);
    touch(second);
    expect([geese(), game.turn.value]).toEqual([before - 2, 1]);
    expect(game.saves.value).toBe(CHAIN.join(' '));
  });

  it('goes back in all four ways', () => {
    expect(ways(at(24, [2, 3, 4, 9, 10, 11, 44, 45])).sort()).toEqual(['24-17', '24-23', '24-25', '24-31']);
  });

  it('is trapped when it can neither move nor jump', () => {
    // In the corner 46 of the lower arm: 45 and 39 beside it, 44 and 32 behind them.
    expect(at(46, [45, 39, 44, 32, 2, 3, 4, 9]).end()).toEqual({ winner: 1, reason: 'caught' });
    expect(at(46, [45, 39, 44, 31, 2, 3, 4, 9]).end()).toBeNull();
  });

  it('wins with ten geese caught', () => {
    expect(at(24, PLACES.slice(0, GEESE - EATEN)).end()).toEqual({ winner: 0, reason: 'few' });
    expect(at(24, PLACES.slice(0, GEESE - EATEN + 1)).end()).toBeNull();
    for (const [texts, number] of [[fr, 'dix'], [en, 'ten']] as const) expect(texts.rules.join(' ')).toContain(number);
  });

  it('gets away after twenty turns without a goose that goes forward', () => {
    const position = after('24-31 21-22 31-24 22-21');
    const around = ['24-31', '27-26', '31-24', '26-27'];
    for (let i = 4; i < QUIET_MOVES; i++) {
      expect(position.end()).toBeNull();
      replay(position, around[i % 4]);
    }
    expect(position.end()).toEqual({ winner: 0, reason: 'quiet' });
    expect(QUIET_MOVES / 2).toBe(20);
  });
});

it('is easier at the first level, on the side of the player only, and says so', () => {
  const [fox, geese] = [board.start({ level: 'facile', side: 1 }), board.start({ level: 'facile', side: 0 })];
  expect([fox.geese, fox.enough, geese.geese, geese.enough]).toEqual([GEESE, EATEN_EASY, GEESE + MORE.length, EATEN]);
  for (const rival of [undefined, { level: 'moyen', side: 0 }, { level: 'difficile', side: 1 }] as const) expect([board.start(rival).geese, board.start(rival).enough]).toEqual([GEESE, EATEN]);
  expect([fr, en].map(({ rules }) => rules.at(-1))).toEqual([expect.stringMatching(/dix-neuf .*dix-sept.* sept oies/), expect.stringMatching(/nineteen .*seventeen.* seven geese/)]);
});

it('counts the last five turns aloud before the fox gets away', () => {
  const position = after('24-31 21-22 31-24 22-21');
  const around = ['24-31', '27-26', '31-24', '26-27'];
  const asked: string[] = [];
  for (let i = 4; i < QUIET_MOVES; i++) {
    asked.push(board.ask(position, []));
    replay(position, around[i % 4]);
  }
  expect(asked.slice(0, -10).every((text) => !/\d/.test(text))).toBe(true);
  expect(asked.slice(-10)).toEqual([5, 4, 3, 2, 1].flatMap((turns) => [fr.hold(turns), fr.hurry(turns)]));
});

it('is played by two sides that do not have the same strength at a level', () => {
  for (const level of Object.values(board.levels)) expect(level).toHaveLength(2);
});
