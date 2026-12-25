import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import game from './index';
import {
  type LevelId, LEVELS, type Op, OPS, applyMove, decodeSave, encodeSave, evalOp,
  generateDeal, makeStones, opBlockReason, scoreFor, solve,
} from './rules';

// Naive unmemoized exhaustive counter for four stones to cross-check the solver.
function naiveReachable(values: number[], target: number): number {
  if (values.includes(target)) return 0;
  let best = 99;
  for (let i = 0; i < values.length; i++) for (let j = i + 1; j < values.length; j++) {
    const a = Math.max(values[i], values[j]), b = Math.min(values[i], values[j]);
    const rest = values.filter((_, k) => k !== i && k !== j);
    for (const op of OPS) {
      const v = evalOp(a, op, b);
      if (v === null) continue;
      if (v === target) best = Math.min(best, 1);
      else if (rest.length > 0) best = Math.min(best, 1 + naiveReachable([...rest, v], target));
    }
  }
  return best;
}

it('builds 30 exact deals per level with required minimum operations and seed determinism', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const cfg = LEVELS[level];
    const start = performance.now();
    for (let s = 1; s <= 30; s++) {
      const d = generateDeal(level, s * 131 + 7);
      expect(d.stones.length).toBe(cfg.count);
      expect(d.target).toBeGreaterThanOrEqual(cfg.minTarget);
      expect(d.target).toBeLessThanOrEqual(cfg.maxTarget);
      expect(generateDeal(level, s * 131 + 7)).toEqual(d);
      const r = solve(d.stones, d.target);
      expect(r.exact).toBe(true);
      expect(r.steps.length).toBeGreaterThanOrEqual(cfg.minOps);
      if (level === 'facile') {
        expect(solve(d.stones, d.target, { allowMul: !d.addSubOnly, allowDiv: false }).exact).toBe(true);
      }
    }
    expect(performance.now() - start).toBeLessThan(30 * 120);
  }
});

it('matches a naive exhaustive count on four stones', () => {
  const cases = [[2, 5, 7, 9], [1, 3, 4, 8], [2, 4, 6, 10]];
  for (const stones of cases) for (const target of [11, 23, 29, 37, 40]) {
    const naive = naiveReachable(stones, target);
    const r = solve(stones, target);
    expect(r.exact).toBe(naive < 99);
    if (r.exact) expect(r.steps.length).toBe(naive);
  }
});

it('always reaches the exact total by following the hint alone', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const d = generateDeal(level, 42);
    let cur = d.stones.slice();
    for (let step = 0; step < d.stones.length && !cur.includes(d.target); step++) {
      const r = solve(cur, d.target);
      expect(r.exact).toBe(true);
      const st = r.steps[0];
      const iA = cur.indexOf(st.a);
      const iB = cur.findIndex((v, i) => i !== iA && v === st.b);
      cur = cur.filter((_, i) => i !== iA && i !== iB).concat(st.result);
    }
    expect(cur).toContain(d.target);
  }
});

it('refuses non-positive subtraction and non-exact division, and scores tiers', () => {
  expect(opBlockReason(4, 'sub', 9)).toBe('sub');
  expect(opBlockReason(5, 'sub', 5)).toBe('sub');
  expect(evalOp(4, 'sub', 9)).toBeNull();
  expect(opBlockReason(10, 'div', 4)).toBe('div');
  expect(evalOp(10, 'div', 4)).toBeNull();
  expect(evalOp(12, 'div', 4)).toBe(3);
  expect([scoreFor(100, 100).points, scoreFor(99, 100).points, scoreFor(96, 100).points, scoreFor(50, 100).points]).toEqual([10, 7, 4, 1]);
  const s = makeStones([6, 4]);
  expect(applyMove(s, 1, 0, 'sub' as Op, 2)).toBeNull();
});

it('round-trips saved text and starts fresh on damaged text', () => {
  const saved = { level: 'moyen' as LevelId, chrono: true, seed: 77, index: 1, phase: 'playing' as const, elapsedMs: 12345, scores: [10], moves: [{ a: 0, b: 1, op: 'add' as Op }] };
  const text = encodeSave(saved);
  expect(decodeSave(text)?.saved).toEqual(saved);
  for (const bad of ['', 'bad', '2|m|0|1|0|p|0|-|-', text.slice(0, -1), '1|x|0|1|0|p|0|-|-', '1|f|0|1|0|p|0|-|9-9-a']) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
    expect(g.status.value).not.toBe('');
    g.dispose();
  }
});
