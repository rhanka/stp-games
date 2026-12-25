// The rules of Sur la glace on small boards; its levels and its rounds are in src/tiles/tiles.test.ts.
import { expect, it, vi } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { readBoard } from '../../tiles/rules';
import module from './index';
import { iceOf } from './rules';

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

it('counts a slide, and nothing when the penguin cannot move', () => expect(counts('up', 'up')).toEqual([1, 1]));

it('slides up to a tree, the edge or the snow, and takes the fish on its way', () => {
  const ice = iceOf(readBoard('pf.#x/..s../.....'));
  const [taken] = ice.slide(ice.start, 1).slice(-1);
  expect(taken.cell).toBe(2); // before the tree
  expect(ice.isGone(taken.state, 1)).toBe(true);
  expect(ice.slide(taken.state, 2).at(-1)!.cell).toBe(7); // the snow
  expect(ice.slide(ice.start, 0)).toEqual([]);
});

it('breaks the thin ice behind the penguin', () => {
  const ice = iceOf(readBoard('p.t.x'));
  const home = ice.slide(ice.start, 1).at(-1)!;
  expect(home.cell).toBe(4);
  expect(ice.isGone(home.state, 2)).toBe(true);
  expect(ice.slide(home.state, 3).at(-1)!.cell).toBe(3); // the hole stops it
});

it('opens the igloo once every fish is taken', () => {
  const ice = iceOf(readBoard('p.x/f..'));
  expect(ice.isDone(ice.slide(ice.start, 1).at(-1)!.state)).toBe(false);
});
