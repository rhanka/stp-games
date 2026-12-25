import { expect, it } from 'vitest';
import { readBoard } from '../../tiles/rules';
import { harbour } from './rules';

const h = harbour(readBoard('...../...b./aa.b./...../.....'));

it('clamps even a single fast pull and ignores crosswise travel', () => {
  expect(h.slide(h.start, 0, 99, 0)).toBe('11a');
  expect(h.slide(h.start, 0, 0, 3)).toBe(h.start);
  expect(h.slide(h.start, 1, 99, -99)).toBe('00b');
  expect(h.slide(h.start, 1, 0, 99)).toBe('03b');
  const rock = harbour(readBoard('aa.#./.....'));
  expect(rock.slide(rock.start, 0, 9, 0)).toBe('1a');
});

it('only ends with the sail at the gate and offers all distances', () => {
  expect(h.next('00b')).toEqual(expect.arrayContaining(['10a', '20a', '30a']));
  expect(h.isDone('00b')).toBe(false);
  expect(h.isDone('30a')).toBe(true);
  expect(h.next('30a')).toEqual([]);
  expect(h.key('00b')).toBe(h.key('00a'));
});

it('rejects broken hulls and saves with collisions or missing boats', () => {
  for (const text of ['a.a', 'aaa', '.a/.a', 'aa.b', 'aa./..b/b..']) expect(() => harbour(readBoard(text))).toThrow();
  for (const state of ['21a', '40a', '04b', '00z', '00', '0xb']) expect(h.isState(state)).toBe(false);
  expect(h.next(h.start).every(h.isState)).toBe(true);
});

it('finds the hull before and after a slide and again after undo', () => {
  for (const state of [h.start, '00b', '03b', '00b', h.start]) {
    expect(h.at(state, 13)).toBe(state === h.start ? 1 : -2);
    expect(h.at(state, 3)).toBe(state === '00b' ? 1 : -2);
  }
});
