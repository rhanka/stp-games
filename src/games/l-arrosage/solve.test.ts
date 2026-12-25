import { expect, it } from 'vitest';
import jet from './parts/jet';
import bords from './parts/bords';
import pierres from './parts/pierres';
import potager from './parts/potager';
import { read, turn, won } from './rules';
import { count, solve } from './solve';

it('counts distinct placements, ignoring a half turn of a straight pipe', () => {
  for (const text of ['4x3:liTo/lotl/oilo:001221200012:2,0', '4x4:olil/llot/lITt/oolo:0000110001102312:2,2']) {
    expect(solve(read(text))).not.toBeNull();
    expect(count(read(text))).toBe(1);
  }
  const ambiguous = read('4x4:oloo/lttL/otxl/oloo:2100300322023333:3,1');
  expect(count(ambiguous)).toBe(2);
  expect(solve(ambiguous)).toBeNull();
  expect(count(read('2x1:Oo:03:0,0'))).toBe(0);
});

it('proves every garden in order and finishes it by single clockwise turns', () => {
  let last = 0;
  const seen = new Set<string>();
  for (const group of [jet, bords, pierres, potager]) {
    expect(group).toHaveLength(16);
    for (const text of group) {
      const g = read(text);
      const proof = solve(g)!;
      expect(count(g), text).toBe(1);
      expect(proof.effort).toBeGreaterThanOrEqual(last);
      last = proof.effort;
      seen.add(proof.solution.join());
      let state = g.initial;
      expect(proof.taps.filter(Boolean).length).toBeGreaterThanOrEqual(4);
      for (const { at } of proof.order) for (let i = 0; i < proof.taps[at]; i++) {
        expect(won(g, state)).toBe(false);
        state = turn(g, state, at)!;
      }
      expect(won(g, state)).toBe(true);
    }
  }
  expect(last).toBeGreaterThan(20000);
  expect(seen.size).toBe(64);
});
