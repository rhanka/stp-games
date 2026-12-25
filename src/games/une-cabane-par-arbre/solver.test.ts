import { expect, it } from 'vitest';
import { createRandom, shuffled } from '../../core/random';
import { bit, hintFor, LEVELS, masksOf } from '../../grids/logic';
import { solutions } from './count';
import { PATH } from './levels';
import { read } from './rules';
import { deductions, proof } from './solver';
import { en, fr } from './texts';

it('proves every clearing by deduction and independently counts hut sets', () => {
  for (const [level, name] of LEVELS.entries()) {
    let last = 0;
    expect(PATH[name]).toHaveLength(24);
    for (const text of PATH[name]) {
      const p = read(text);
      const result = proof(p);
      expect(result, text).toMatchObject({ done: true, level });
      expect(result.steps).toBeGreaterThanOrEqual(last);
      last = result.steps;
      expect(solutions(p), text).toBe(1);
    }
  }
});

it('refuses a guess between opposite corners', () => {
  const p = read('h../t.t/..h:101:101');
  expect(solutions(p)).toBe(2);
  expect(proof(p).done).toBe(false);
});

it('names a correct move after children mark squares in their own order', () => {
  const random = createRandom(22045);
  const languages = [deductions(fr.why), deductions(en.why)];
  for (const text of Object.values(PATH).flat()) {
    const p = read(text);
    const cells = p.given.flatMap((tree, i) => tree ? [] : [i]);
    for (let turn = 0; turn < 8; turn++) {
      const values = p.given.map<number>(tree => tree ? 0 : -1);
      let missing = p.trees.length;
      for (const next of shuffled(random, cells)) {
        const masks = masksOf(p, 2, values);
        const hint = hintFor(p, languages[turn % 2], masks);
        if (!hint?.cells.length) throw Error(`No hint for ${text} at ${values}`);
        const action = /croix|cross/i.test(hint.text) ? 0 : /cabane|hut/i.test(hint.text) ? 1 : -1;
        for (const { at, mask } of hint.cells) {
          if (values[at] !== -1 || action !== p.solution[at] || mask !== bit(action))
            throw Error(`${hint.text} at ${at} for ${text} at ${values}`);
        }
        // Sometimes use one framed square at a time, to reach the harder deductions too.
        const i = turn < 6 ? next : hint.cells[Math.floor(random() * hint.cells.length)].at;
        values[i] = p.solution[i];
        missing -= values[i];
        if (!missing) break;
      }
    }
  }
});
