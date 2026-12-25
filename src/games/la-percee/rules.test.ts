import { describe, expect, it } from 'vitest';
import { replay } from '../../boards/game';
import { createBoardGame } from '../../boards/module';
import { Thinker } from '../../boards/search';
import { faultsOf } from '../../boards/testing';
import { texts as common } from '../../boards/texts';
import type { LevelName } from '../../boards/types';
import { createRandom, randomInt } from '../../core/random';
import { createTestContext } from '../../core/testing';
import { board } from './index';
import { Breakthrough, potential } from './rules';

function custom(dark: readonly number[], light: readonly number[]): Breakthrough {
  const position = new Breakthrough();
  position.board.fill(0);
  for (const cell of dark) position.board[cell] = 1;
  for (const cell of light) position.board[cell] = 2;
  position.count[0] = dark.length;
  position.count[1] = light.length;
  return position;
}

describe('rules', () => {
  it('starts with 16 pawns each and 22 legal opening moves', () => {
    const position = new Breakthrough();
    expect(position.count).toEqual([16, 16]);
    expect(position.moves().length).toBe(22);
    expect(position.end()).toBeNull();
  });

  it('blocks straight moves onto occupied squares and never forces captures', () => {
    const blocked = custom([43], [35, 34]);
    expect(blocked.moves().map((m) => m & 63).sort((a, b) => a - b)).toEqual([34, 36]);
    const optional = custom([43], [34]);
    expect(optional.moves().map((m) => m & 63).sort((a, b) => a - b)).toEqual([34, 35, 36]);
  });

  it('wins by reaching the last row or capturing all opponent pawns', () => {
    const goal = custom([11], [20]);
    goal.play((11 << 6) | 3);
    expect(goal.end()).toEqual({ winner: 0, reason: 'breakthrough', cells: [3] });
    const wiped = custom([43], [34]);
    wiped.play((43 << 6) | 34);
    expect(wiped.end()).toEqual({ winner: 0, reason: 'captured' });
  });

  it('always has a move and never reaches a draw', () => {
    expect(faultsOf(() => new Breakthrough(), 30)).toEqual([]);
    const random = createRandom(19);
    for (let round = 0; round < 40; round++) {
      const position = new Breakthrough();
      let moves = 0;
      while (!position.end()) {
        const legal = position.moves();
        expect(legal.length).toBeGreaterThan(0);
        const before = potential(position);
        position.play(legal[randomInt(random, legal.length)]);
        expect(potential(position)).toBeLessThan(before);
        moves++;
      }
      expect(position.end()!.winner).not.toBeNull();
      expect(moves).toBeLessThan(208);
    }
  });

  it('values unstoppable pawns, side-by-side protection and empty home rows', () => {
    const unstoppable = custom([24, 63], [6, 7]);
    const intercepted = custom([24, 63], [2, 7]);
    expect(unstoppable.isUnstoppable(24, 0)).toBe(true);
    expect(intercepted.isUnstoppable(24, 0)).toBe(false);
    expect(unstoppable.value()).toBeGreaterThan(intercepted.value());

    const phalanx = custom([35, 36, 56, 63], [3, 4]);
    const split = custom([34, 37, 56, 63], [3, 4]);
    expect(phalanx.value()).toBeGreaterThan(split.value());

    const emptyHome = custom([48, 49], [0, 1]);
    const guardedHome = custom([56, 57], [0, 1]);
    expect(emptyHome.value()).toBeLessThan(guardedHome.value());
  });

  it('replays tutorial positions and refuses a damaged kept round', () => {
    const demo = new Breakthrough();
    replay(demo, '51-43 11-19 43-35 19-26 35-27 3-11 27-19 11-18 19-11 18-27 11-3');
    expect(demo.end()?.winner).toBe(0);
    const module = createBoardGame(board);
    const create = (prepared: string) => module.create(createTestContext({ meta: module.meta, options: { mode: 'duo' }, prepared }));
    expect([create('999').saves!.value, create('999').status.value]).toEqual(['', common.damaged]);
    expect([create('51-43 51-42').saves!.value, create('51-43 51-42').status.value]).toEqual(['51-43', common.earlier]);
  });
});

function match(high: LevelName, low: LevelName, games: number): number {
  let points = 0;
  for (let i = 0; i < games; i++) {
    const position = new Breakthrough();
    const random = createRandom(101 + i);
    const highSide = i % 2;
    while (!position.end()) {
      const level = position.turn === highSide ? high : low;
      const strength = board.levels[level] as { depth: number; nodes: number; spread: number; slip: number };
      const thinker = new Thinker(position, strength, random);
      while (!thinker.run(10_000));
      position.play(thinker.choice);
    }
    points += position.end()!.winner === highSide ? 1 : 0;
  }
  return points;
}

describe('levels', () => {
  it('ranks levels in order (short proof)', () => {
    expect(match('moyen', 'facile', 10)).toBeGreaterThanOrEqual(6.5);
    expect(match('difficile', 'moyen', 10)).toBeGreaterThanOrEqual(6.5);
  });

  it.runIf(process.env.WHOLE)('wins at least 65 rounds of 100 across 100 rounds', () => {
    expect(match('moyen', 'facile', 100)).toBeGreaterThanOrEqual(65);
    expect(match('difficile', 'moyen', 100)).toBeGreaterThanOrEqual(65);
  });
});
