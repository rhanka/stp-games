import { describe, expect, it } from 'vitest';
import { replay } from '../../boards/game';
import { createBoardGame } from '../../boards/module';
import { Thinker } from '../../boards/search';
import { texts as common } from '../../boards/texts';
import type { LevelName } from '../../boards/types';
import { createRandom } from '../../core/random';
import { createTestContext } from '../../core/testing';
import { board } from './index';
import { Nested, SUB_CELLS, subOf } from './rules';

const after = (text: string) => {
  const position = new Nested();
  replay(position, text);
  return position;
};

/** Fills small grid `sub` according to a 9-entry owner pattern (0/1/2). */
const fillSub = (position: Nested, sub: number, pattern: readonly number[], owner: number) => {
  pattern.forEach((p, loc) => { position.board[SUB_CELLS[sub][loc]] = p; });
  position.fills[sub] = pattern.filter((p) => p !== 0).length;
  position.subs[sub] = owner;
  if (owner === 1 || owner === 2) position.won[owner - 1]++;
};

const DRAW_PATTERN = [1, 2, 1, 1, 2, 2, 2, 1, 1];
const WIN_1 = [1, 1, 1, 0, 0, 0, 0, 0, 0];
const WIN_2 = [2, 2, 2, 0, 0, 0, 0, 0, 0];

describe('rules', () => {
  it('forces the opponent into the matching small grid', () => {
    const position = after('40');
    expect(position.forced).toBe(4);
    const moves = position.moves();
    expect(moves.length).toBe(8);
    expect(moves.every((cell) => subOf(cell) === 4)).toBe(true);
  });

  it('gives free choice when the target small grid is already won or full', () => {
    const wonTarget = after('0 10 30 11 34 3 1 4 5 6 2 15 27');
    expect(wonTarget.subs[0]).toBe(1);
    expect(wonTarget.forced).toBe(-1);
    expect(wonTarget.moves().every((cell) => subOf(cell) !== 0)).toBe(true);
    const fullTarget = new Nested();
    fillSub(fullTarget, 0, DRAW_PATTERN, 3);
    fullTarget.play(SUB_CELLS[4][0]);
    expect(fullTarget.subs[0]).toBe(3);
    expect(fullTarget.forced).toBe(-1);
    expect(fullTarget.moves().every((cell) => subOf(cell) !== 0)).toBe(true);
  });

  it('handles all three endings: line, more grids, and draw', () => {
    const line = after('9 27 10 30 11 34 12 28 13 31 14 35 15 29 16 32 17');
    expect(line.end()?.winner).toBe(0);
    expect(line.end()?.reason).toBe('line');

    const more = new Nested();
    [1, 1, 2, 2, 2, 1, 1, 1, 2].forEach((owner, s) => fillSub(more, s, owner === 1 ? WIN_1 : WIN_2, owner));
    expect(more.end()).toEqual({ winner: 0, reason: 'more' });

    const draw = new Nested();
    [1, 1, 2, 2, 3, 1, 1, 2, 2].forEach((owner, s) => fillSub(draw, s, owner === 1 ? WIN_1 : owner === 2 ? WIN_2 : DRAW_PATTERN, owner));
    expect(draw.end()).toEqual({ winner: null, reason: 'draw' });
  });

  it('refuses a damaged kept round', () => {
    const module = createBoardGame(board);
    const create = (prepared: string) => module.create(createTestContext({ meta: module.meta, options: { mode: 'duo' }, prepared }));
    const broken = create('999');
    expect([broken.saves!.value, broken.status.value]).toEqual(['', common.damaged]);
    const illegal = create('40 0');
    expect([illegal.saves!.value, illegal.status.value]).toEqual(['40', common.earlier]);
  });
});

function match(high: LevelName, low: LevelName, games: number): number {
  let points = 0;
  for (let i = 0; i < games; i++) {
    const position = new Nested();
    const random = createRandom(101 + i);
    const highSide = i % 2;
    while (!position.end()) {
      const level = position.turn === highSide ? high : low;
      const strength = board.levels[level] as { depth: number; nodes: number; spread: number; slip: number };
      const thinker = new Thinker(position, strength, random);
      while (!thinker.run(10_000));
      position.play(thinker.choice);
    }
    const { winner } = position.end()!;
    points += winner === null ? 0.5 : winner === highSide ? 1 : 0;
  }
  return points;
}

describe('levels', () => {
  it('ranks levels in order (short proof)', () => {
    expect(match('moyen', 'facile', 10)).toBeGreaterThanOrEqual(6.5);
    expect(match('difficile', 'moyen', 10)).toBeGreaterThanOrEqual(6.5);
  });

  it.runIf(process.env.WHOLE)('wins at least 65 points of 100 across 100 rounds', () => {
    expect(match('moyen', 'facile', 100)).toBeGreaterThanOrEqual(65);
    expect(match('difficile', 'moyen', 100)).toBeGreaterThanOrEqual(65);
  });
});
