import { it, expect } from 'vitest';
import { nameOfBoard, readBoard, solve } from '../../tiles/rules';
import { DAYS, LEVELS } from './levels';
import { harbour } from './rules';

it('orders four chapters and keeps rocks for the last', () => {
  const pars = LEVELS.map(s => Number(s.split('|')[1]));
  expect(pars).toEqual([...pars].sort((a, b) => a - b));
  expect(pars[0]).toBe(2);
  expect(pars.at(-1)).toBeGreaterThanOrEqual(19);
  LEVELS.forEach((s, i) => expect(s.includes('#')).toBe(i >= 45));
  const shapes = [...LEVELS, ...DAYS].map(s => nameOfBoard(readBoard(s.split('|')[0].replace(/[a-z]/g, 'x'))));
  expect(new Set(shapes).size).toBe(120);
});

it('cannot finish a first chapter level with any boat fixed', () => {
  for (const level of LEVELS.slice(0, 15)) {
    const h = harbour(readBoard(level.split('|')[0]));
    for (const { letter } of h.boats) {
      expect(solve({ ...h, next: s => h.next(s).filter(t => !t.endsWith(letter)) })).toBeNull();
    }
  }
});
