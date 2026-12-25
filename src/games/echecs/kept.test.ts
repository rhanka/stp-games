import { expect, it } from 'vitest';
import { advance, createTestContext, tap } from '../../core/testing';
import { createRandom, randomInt } from '../../core/random';
import { ChessGame } from './game';
import module from './index';
import { LONGEST, readRound, writeRound } from './kept';
import { SQUARE, TAKE_BACK_BUTTON, squarePosition } from './layout';
import { BLACK, Match, PAWN, WHITE, moveFrom, moveTo, squareFrom } from './rules';
import { texts } from './texts';

const start = (options: Record<string, string>, prepared?: string, seed = 1) =>
  new ChessGame({ ...createTestContext({ seed, meta: module.meta, options: { vue: '2d', ...options } }), prepared });
const touch = (game: ChessGame, name: string) => {
  const { x, y } = squarePosition(squareFrom(name), game.bottom);
  tap(game, x + SQUARE / 2, y + SQUARE / 2);
};
const move = (game: ChessGame, ...moves: string[]) => {
  for (const one of moves) {
    touch(game, one.slice(0, 2));
    touch(game, one.slice(2));
    advance(game, 0.25);
  }
};
const position = (game: ChessGame) => game.match.position.key();

it('keeps nothing before the first move, then every move, and goes on with all its rules', () => {
  const game = start({ mode: 'duo' });
  expect(game.saves.value).toBe('');
  move(game, 'g1f3', 'g8f6', 'g2g3', 'g7g6', 'f1g2', 'f8g7', 'e1g1');
  expect(game.saves.value).toBe('1/-/g1f3 g8f6 g2g3 g7g6 f1g2 f8g7 e1g1');
  const again = start({ mode: 'duo' }, game.saves.value);
  expect([position(again), again.status.value]).toEqual([position(game), game.status.value]);
  expect(again.match.history).toEqual(game.match.history);
  expect(again.match.seen).toEqual(game.match.seen);
  // Black castles, then everything is taken back, down to the first move and beyond: the text follows.
  move(again, 'e8g8');
  expect(again.saves.value).toMatch(/ e1g1 e8g8$/);
  for (let i = 0; i < 9; i++) {
    tap(again, TAKE_BACK_BUTTON.x + TAKE_BACK_BUTTON.width / 2, TAKE_BACK_BUTTON.y + TAKE_BACK_BUTTON.height / 2);
    advance(again, 0.25);
  }
  expect(again.saves.value).toBe('1/-/');
  expect(position(start({ mode: 'duo' }, '1/-/'))).toBe(new Match().position.key());
});

it('still counts a position that was seen before the page was closed', () => {
  const twice = 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1';
  const game = start({ mode: 'duo' }, `1/-/${twice}`);
  expect(game.match.ending).toBeNull();
  move(game, 'f6g8');
  expect(game.match.ending).toBe('repetition');
});

it('gives back the side that chance gave', () => {
  for (const [letter, side] of [['w', WHITE], ['b', BLACK]] as const) for (let seed = 1; seed < 6; seed++) {
    const game = start({ mode: 'ordinateur', camp: 'hasard' }, `1/${letter}/e2e4 e7e5`, seed);
    expect([game.bottom, game.robot]).toEqual([side, side === WHITE ? 1 : 0]);
  }
});

it('lets the computer play the turn that it was thinking about, once', () => {
  const game = start({ mode: 'ordinateur' });
  touch(game, 'e2');
  touch(game, 'e4');
  expect(game.saves.value).toBe('1/w/e2e4');
  const again = start({ mode: 'ordinateur' }, game.saves.value);
  expect(again.canTakeBack).toBe(true);
  advance(again, 2);
  expect(again.match.history).toHaveLength(2);
  expect(again.match.turn).toBe(WHITE);
  expect(again.saves.value.split(' ')).toHaveLength(2);
});

it('leaves the pawn where it was when the piece was not chosen yet, and keeps the one that is', () => {
  const before = '1/-/a2a4 b7b5 a4b5 a7a6 b5a6 c8b7 a6b7 b8c6';
  const game = start({ mode: 'duo' }, before);
  touch(game, 'b7');
  touch(game, 'a8');
  expect(game.promotion).not.toBeNull();
  expect(game.saves.value).toBe(before);
  const again = start({ mode: 'duo' }, game.saves.value);
  expect(again.match.position.board[squareFrom('b7')]).toBe(1);
  expect(again.promotion).toBeNull();
  for (const letter of 'qrbn') {
    const text = `${before} b7a8${letter}`, match = new Match();
    expect(readRound(match, text, true)).toBeNull();
    expect(writeRound(match, null)).toBe(text);
  }
});

it('starts anew and says so with a text that it cannot read, and touches nothing on the device before the first move', () => {
  const wrong = ['2/-/e2e4', '1/-/e2e5', '1/-/e2e4 e7e5 e1g1', '1/x/e2e4', 'e2e4', '1/-/e2e4\ne7e5', `1/-/${'g1f3 '.repeat(LONGEST + 1)}`];
  for (const text of wrong) {
    const game = start({ mode: 'duo' }, text);
    expect([text, position(game), game.match.history.length, game.saves.value, game.status.value]).toEqual([text, new Match().position.key(), 0, '', texts.damaged]);
    move(game, 'd2d4');
    expect(game.saves.value).toBe('1/-/d2d4');
  }
  expect(texts.damaged.length).toBeLessThanOrEqual(38);
});

it('starts a round of its own kind, without a word, with the text of the other kind', () => {
  for (const [mode, text] of [['duo', '1/w/e2e4'], ['ordinateur', '1/-/e2e4']]) {
    const game = start({ mode }, text);
    expect([game.match.history.length, game.saves.value, game.status.value]).toEqual([0, '', start({ mode }).status.value]);
  }
});

it('says the end again when the page was closed on it', () => {
  const game = start({ mode: 'duo' }, '1/-/f2f3 e7e5 g2g4 d8h4');
  expect(game.match.ending).toBe('checkmate');
  advance(game, 2);
  expect(game.outcome.value?.result).toBe('finished');
});

it('keeps a longer round as it was at the last half-move that it can hold', () => {
  const match = longRound(LONGEST + 20);
  const text = writeRound(match, WHITE), read = new Match();
  expect(readRound(read, text, false)).toBe(WHITE);
  expect(read.history).toEqual(match.history.slice(0, LONGEST));
  expect(text.length).toBeLessThan(12_000);
});

/** Moves by chance that take nothing when they can, and never end the round: a pawn goes when the fifty moves are near. */
function longRound(length: number): Match {
  for (let seed = 1; seed < 40; seed++) {
    const match = new Match(), random = createRandom(seed);
    for (let tries = 0; match.history.length < length && tries < length * 3; tries++) {
      const { board, halfmove } = match.position;
      const calm = match.legal.filter((one) => !board[moveTo(one)] && (Math.abs(board[moveFrom(one)]) === PAWN) === halfmove > 60);
      const list = calm.length ? calm : match.legal;
      match.play(list[randomInt(random, list.length)]);
      if (match.ending) match.takeBack();
    }
    if (match.history.length === length) return match;
  }
  throw new Error('No round is that long');
}
