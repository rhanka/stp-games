import { expect, it } from 'vitest';
import { createTestContext, press, tap } from '../../core/testing';
import game from './index';
import { cellRect, upright } from './layout';
import { areAdjacent, type Board, decodeSave, encodeSave, findHint, generateBoard, isSolved, type LevelId, LEVELS } from './rules';
import { texts } from './texts';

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
  for (const bad of ['', 'bad', '2|m|1|0|0|0|x', '1|__proto__|1|0|0|0|0', '1|toString|1|0|0|0|0', text.slice(0, -1), text.replace('1|', '1|x|')]) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
    expect(g.status.value).not.toBe('');
  }
});

function findStartAndEmpty(): { board: Board; start: number; empty: number } {
  for (let seed = 1; seed <= 50; seed++) {
    const board = generateBoard('facile', seed);
    if (board.givens.includes(2)) continue;
    const start = board.givens.indexOf(1);
    const empty = board.adj[start].find((c) => board.givens[c] === 0);
    if (empty !== undefined) return { board, start, empty };
  }
  throw new Error('No suitable easy board found');
}

it('updates the save after retracing a dragged number back to the starting stone', () => {
  const { board, start, empty } = findStartAndEmpty();
  const prepared = encodeSave({ level: board.level, seed: board.seed, elapsedMs: 0, checksUsed: 0, hintsUsed: 0, cells: board.givens.slice() });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
  const sr = cellRect(upright.board, board.size, start);
  const er = cellRect(upright.board, board.size, empty);
  const sx = sr.x + sr.width / 2, sy = sr.y + sr.height / 2;
  const ex = er.x + er.width / 2, ey = er.y + er.height / 2;
  g.input({ type: 'pointer', phase: 'down', x: sx, y: sy });
  g.input({ type: 'pointer', phase: 'move', x: ex, y: ey });
  expect(decodeSave(g.saves!.value)?.saved.cells[empty]).toBe(2);
  g.input({ type: 'pointer', phase: 'move', x: sx, y: sy });
  g.input({ type: 'pointer', phase: 'up', x: sx, y: sy });
  expect(decodeSave(g.saves!.value)?.saved.cells[empty]).toBe(0);
  g.dispose();
});

it('binds X to Undo, reaches buttons with arrows, and names X instead of Backspace in help', () => {
  const { board, empty } = findStartAndEmpty();
  const prepared = encodeSave({ level: board.level, seed: board.seed, elapsedMs: 0, checksUsed: 0, hintsUsed: 0, cells: board.givens.slice() });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
  const er = cellRect(upright.board, board.size, empty);
  tap(g, er.x + er.width / 2, er.y + er.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.cells[empty]).toBe(2);
  press(g, 'primary');
  press(g, 'secondary');
  expect(g.status.value).toBe(texts.undone);
  expect(decodeSave(g.saves!.value)?.saved.cells[empty]).toBe(0);
  for (let i = 0; i < board.size; i++) press(g, 'down');
  const startIdx = Math.min(3, Math.floor(((empty % board.size) * 4) / board.size));
  const steps = (1 - startIdx + 4) % 4;
  for (let i = 0; i < steps; i++) press(g, 'right');
  press(g, 'primary');
  expect(g.status.value).toBe(texts.eraseOn);
  const help = JSON.stringify({ rules: texts.rules, tutorial: texts.tutorial });
  expect(help).not.toContain('Retour arrière');
  expect(help).not.toContain('Backspace');
  expect(help).toContain('X');
  g.dispose();
});
