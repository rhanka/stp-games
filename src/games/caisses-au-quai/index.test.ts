// The rules of Les caisses au quai on small boards; its levels and its rounds are in src/tiles/tiles.test.ts.
import { expect, it, vi } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { readBoard } from '../../tiles/rules';
import module from './index';
import { quayOf } from './rules';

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

it('counts the pushes, not the steps', () => expect(counts('up', 'down', 'right')).toEqual([0, 0, 1]));

it('pushes one crate, never two, and never pulls', () => {
  const alone = quayOf(readBoard('pc.x'));
  const pushed = alone.step(alone.start, 1)!;
  expect(alone.isDone(alone.step(pushed, 1)!)).toBe(true);
  expect(alone.step(alone.step(pushed, 1)!, 1)).toBeNull(); // the edge
  const back = alone.step(pushed, 3)!;
  expect(back.slice(1)).toBe(pushed.slice(1)); // the crate stays
  const two = quayOf(readBoard('pccxx'));
  expect(two.step(two.start, 1)).toBeNull();
});

it('knows a crate that can no longer leave its corner', () => {
  const quay = quayOf(readBoard('..../.cp./...x'));
  expect(quay.isLost!(quay.start)).toBe(false);
  expect(quay.isLost!(quay.step(quay.start, 3)!)).toBe(true); // against the left edge, where no mark is
});
