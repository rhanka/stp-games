import { expect, it } from 'vitest';
import type { SoundEffect } from '../../core/contract';
import { advance, createEar, createTestContext, press } from '../../core/testing';
import module from './index';
import { emptyGrid, type Grid, type Kind } from './rules';
import { createSession } from './session';

const LETTERS: Record<string, Kind | null> = { '.': null, l: 'leaf', d: 'drop', s: 'sun', o: 'stone' };
/** Reads the bottom rows of a well; the rows above are empty. */
function well(...rows: string[]): Grid {
  const cells = rows.flatMap((row) => [...row].map((letter) => LETTERS[letter]));
  return [...emptyGrid().slice(cells.length), ...cells];
}
function start(grid?: Grid) {
  const ear = createEar();
  const game = createSession(createTestContext({ seed: 1, meta: module.meta, options: { pace: 'calm' }, sound: ear.sound }), grid);
  return { ear, game, drop: () => ear.of(() => { press(game, 'primary'); advance(game, 0.1); }) };
}

it('knocks when a piece lands, not when it moves', () => {
  const { ear, game, drop } = start();
  expect(ear.of(() => { press(game, 'left'); press(game, 'up'); press(game, 'down'); })).toEqual([]);
  expect(drop()).toEqual(['move']);
});

it('is heard at a line, then at a chain', () => {
  const { ear, game, drop } = start(well('l.......', '.dsoldso', 'dsoldsol'));
  expect(drop()).toEqual(['pickup']);
  expect(ear.of(() => advance(game, 1.5))).toEqual(['step']);
  expect(game.state.bestChain).toBe(2);
});

it('warns once when the pile comes near the top, then says that the well is full', () => {
  const rows = Array.from({ length: 10 }, (_, i) => (i % 2 ? 'd.s.o.l.' : 's.d.l.o.'));
  const { game, drop } = start(well(...rows));
  expect(drop()).toEqual(['warn']);
  const heard: SoundEffect[] = [];
  for (let i = 0; i < 30 && game.state.phase !== 'over'; i++) heard.push(...drop());
  expect(heard.at(-1)).toBe('error');
  expect(heard.filter((effect) => effect === 'error')).toHaveLength(1);
  expect(heard).not.toContain('warn');
});
