import { expect, it } from 'vitest';
import { createTestContext } from '../../core/testing';
import game from './index';
import { areAdjacent, type Board, decodeSave, encodeSave, findHint, generateBoard, isSolved, type LevelId, LEVELS } from './rules';

// Independent bounded backtracking counter using only raw 8-neighbour adjacency.
function independentCount(b: Board, limit: number, maxSteps: number): { count: number; aborted: boolean } {
  const m = b.size * b.size;
  const g = b.givens.slice();
  const pos = Array<number>(b.stones + 1).fill(-1);
  for (let i = 0; i < m; i++) if (g[i] > 0) pos[g[i]] = i;
  let count = 0, steps = 0, aborted = false;
  const distOk = (c: number, v: number): boolean => {
    const r = Math.floor(c / b.size), col = c % b.size;
    for (let lo = v - 1; lo >= 1; lo--) if (pos[lo] >= 0) {
      const d = Math.max(Math.abs(r - Math.floor(pos[lo] / b.size)), Math.abs(col - (pos[lo] % b.size)));
      if (d > v - lo) return false; break;
    }
    for (let hi = v + 1; hi <= b.stones; hi++) if (pos[hi] >= 0) {
      const d = Math.max(Math.abs(r - Math.floor(pos[hi] / b.size)), Math.abs(col - (pos[hi] % b.size)));
      if (d > hi - v) return false; break;
    }
    return true;
  };
  const go = () => {
    if (count >= limit || aborted) return;
    if (++steps > maxSteps) { aborted = true; return; }
    let bestV = -1, bestC: number[] = [];
    for (let v = 1; v <= b.stones; v++) {
      if (pos[v] >= 0) continue;
      const cands: number[] = [];
      for (let c = 0; c < m; c++) {
        if (b.holes[c] || g[c] > 0) continue;
        if (v > 1 && pos[v - 1] >= 0 && !areAdjacent(b.size, c, pos[v - 1])) continue;
        if (v < b.stones && pos[v + 1] >= 0 && !areAdjacent(b.size, c, pos[v + 1])) continue;
        if (distOk(c, v)) cands.push(c);
      }
      if (cands.length === 0) return;
      if (bestV < 0 || cands.length < bestC.length) { bestV = v; bestC = cands; if (cands.length === 1) break; }
    }
    if (bestV < 0) { count++; return; }
    for (const c of bestC) {
      g[c] = bestV; pos[bestV] = c;
      go();
      g[c] = 0; pos[bestV] = -1;
      if (count >= limit || aborted) return;
    }
  };
  go();
  return { count, aborted };
}

it('builds 25 unique boards per level under the clue cap and time budget', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const start = performance.now();
    for (let seed = 1; seed <= 25; seed++) {
      const b = generateBoard(level, seed * 97 + 13);
      expect(b.givens.includes(1)).toBe(true);
      expect(b.givens.includes(b.stones)).toBe(true);
      expect(isSolved(b, b.solution)).toBe(true);
      const clues = b.givens.filter((v) => v > 0).length;
      expect(clues).toBeLessThanOrEqual(Math.floor(b.stones * LEVELS[level].maxRatio));
      expect(independentCount(b, 2, 250000)).toEqual({ count: 1, aborted: false });
      expect(generateBoard(level, seed * 97 + 13).givens).toEqual(b.givens);
    }
    expect(performance.now() - start).toBeLessThan(25 * 200);
  }
});

it('always gives a true hint and finishes the round with hints alone', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const b = generateBoard(level, 42);
    const cells = b.givens.slice();
    for (let i = 0; i < b.stones && !isSolved(b, cells); i++) {
      const h = findHint(b, cells);
      expect(h.value).toBe(b.solution[h.cell]);
      cells[h.cell] = h.value;
    }
    expect(isSolved(b, cells)).toBe(true);
  }
});

it('round-trips saved text and rejects damaged saves into a fresh round', () => {
  const b = generateBoard('moyen', 77);
  const cells = b.givens.slice();
  const empty = cells.indexOf(0);
  cells[empty] = b.solution[empty];
  const saved = { level: b.level, seed: b.seed, elapsedMs: 12345, checksUsed: 1, hintsUsed: 2, cells };
  const text = encodeSave(saved);
  expect(decodeSave(text)?.saved).toEqual(saved);
  for (const bad of ['', 'bad', '2|m|1|0|0|0|x', text.slice(0, -1), text.replace('1|', '1|x|')]) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
    expect(g.status.value).not.toBe('');
  }
});
