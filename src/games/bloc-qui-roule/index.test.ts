// The rules of Le bloc qui roule on small boards; its levels and its rounds are in src/tiles/tiles.test.ts.
import { expect, it, vi } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { readBoard } from '../../tiles/rules';
import module from './index';
import { blockOf, gardenOf } from './rules';

/** The first level, by the keys: the count after each of them. */
const counts = (...actions: ('up' | 'right' | 'down' | 'left')[]) => {
  vi.stubGlobal('window', { localStorage: { getItem: () => null, setItem: () => undefined } });
  const game = module.create(createTestContext({ meta: module.meta }));
  return actions.map((action) => {
    press(game, action);
    advance(game, 2);
    return Number(/ : (\d+)\.$/.exec(game.status.value)?.[1] ?? 0);
  });
};

it('counts the tips, and nothing when the block only leans over', () => expect(counts('left', 'right')).toEqual([0, 1]));

it('lies on two slabs, then stands on one', () => {
  const garden = gardenOf(readBoard('p..x'));
  const lying = garden.roll(garden.start, 1)!;
  expect(garden.under(lying)).toEqual([1, 2]);
  expect(garden.isDone(garden.roll(lying, 1)!)).toBe(true);
  expect(garden.roll(garden.start, 3)).toBeNull();
});

it('lies on the clay, and cannot stand on it', () => {
  const garden = gardenOf(readBoard('p..~x'));
  const lying = garden.roll(garden.start, 1)!;
  expect(garden.roll(lying, 1)).toBeNull();
  const long = gardenOf(readBoard('p~~x'));
  expect(blockOf(long.roll(long.start, 1)!).pose).toBe('h');
});

it('turns the bridges when the block comes on a button', () => {
  const garden = gardenOf(readBoard('ps.oOx'));
  expect([garden.isOpen(3, false), garden.isOpen(4, false)]).toEqual([false, true]);
  const lying = garden.roll(garden.start, 1)!;
  expect(blockOf(lying).turned).toBe(true);
  expect([garden.isOpen(3, true), garden.isOpen(4, true)]).toEqual([true, false]);
});
