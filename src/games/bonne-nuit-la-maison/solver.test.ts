import { expect, it } from 'vitest';
import { nameOfBoard, readBoard } from '../../tiles/rules';
import { DAYS, LEVELS } from './levels';
import { rulesOf } from './rules';
import { solver } from './solver';

it('agrees with independent distances even with dependent switches', () => {
  for (const shape of ['.../.../...', '..../..../....', 'o.#/.../..O']) {
    const h = rulesOf(readBoard(shape));
    const solve = solver(h);
    const distances = new Map([[0, 0]]);
    for (const [bits, d] of distances) for (const i of h.switches) {
      const next = h.press(bits, i);
      if (!distances.has(next)) distances.set(next, d + 1);
    }
    for (let s = 0; s < 2 ** h.board.tiles.length; s++) {
      expect(solve(s)?.length).toBe(distances.get(s));
    }
  }
});

it('settles every house by shortest hints and can recover after any extra press', () => {
  const names = new Set<string>();
  let last = 0;
  expect(LEVELS.length).toBe(90);
  expect(DAYS.length).toBe(60);
  for (const row of [...LEVELS, ...DAYS]) {
    const [text, par] = row.split('|');
    const h = rulesOf(readBoard(text));
    const solve = solver(h);
    names.add(nameOfBoard(h.board));
    if (LEVELS.includes(row)) {
      expect(Number(par)).toBeGreaterThanOrEqual(last);
      last = Number(par);
    }
    let state = h.start;
    for (let n = Number(par); n > 0; n--) {
      const way = solve(state)!;
      expect(way.length).toBe(n);
      for (const i of h.switches) {
        const changed = h.press(state, i);
        expect(solve(changed)!.reduce(h.press, changed)).toBe(0);
      }
      state = h.press(state, way[0]);
    }
    expect(state).toBe(0);
  }
  expect(names.size).toBe(150);
});
