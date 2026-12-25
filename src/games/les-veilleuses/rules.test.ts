import { expect, it } from 'vitest';
import {
  checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { cellRect, layoutOf, upright, VIEW } from './layout';
import {
  type Board, type CellMark, decodeProgress, decodeSave, encodeSave, findHint, generateBoard, isSolved,
  type LevelId, recordBest, solvedBySimpleRules,
} from './rules';
import { texts } from './texts';
import { contrast, P } from './view2d';

// Independent bounded backtracking counter using direct orthogonal ray casts.
function independentCount(b: Board, limit: number, maxSteps: number): { count: number; aborted: boolean } {
  const { size, walls, clues } = b;
  const m = size * size;
  const marks: CellMark[] = Array<CellMark>(m).fill(0);
  let count = 0, steps = 0, aborted = false;
  const sees = (a: number, c: number): boolean => {
    const ar = Math.floor(a / size), ac = a % size, cr = Math.floor(c / size), cc = c % size;
    if (ar !== cr && ac !== cc) return false;
    const dr = Math.sign(cr - ar), dc = Math.sign(cc - ac);
    let r = ar + dr, col = ac + dc;
    while (r !== cr || col !== cc) { if (walls[r * size + col]) return false; r += dr; col += dc; }
    return true;
  };
  const isLit = (c: number): boolean => {
    for (let i = 0; i < m; i++) if (marks[i] === 1 && sees(i, c)) return true;
    return false;
  };
  const wallsOk = (strict: boolean): boolean => {
    for (let w = 0; w < m; w++) {
      if (clues[w] < 0) continue;
      let lamps = 0, free = 0;
      const wr = Math.floor(w / size), wc = w % size;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nr = wr + dr, nc = wc + dc;
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const idx = nr * size + nc;
        if (walls[idx]) continue;
        if (marks[idx] === 1) lamps++;
        else if (marks[idx] === 0 && !isLit(idx)) free++;
      }
      if (strict ? lamps !== clues[w] : (lamps > clues[w] || lamps + free < clues[w])) return false;
    }
    return true;
  };
  const go = () => {
    if (count >= limit || aborted) return;
    if (++steps > maxSteps) { aborted = true; return; }
    if (!wallsOk(false)) return;
    let pick = -1;
    for (let i = 0; i < m; i++) if (!walls[i] && marks[i] === 0 && !isLit(i)) { pick = i; break; }
    if (pick < 0) { if (wallsOk(true) && walls.every((wall, i) => wall || isLit(i))) count++; return; }
    marks[pick] = 1; go(); marks[pick] = 0;
    if (count < limit && !aborted) { marks[pick] = 2; go(); marks[pick] = 0; }
  };
  go();
  return { count, aborted };
}

it('builds 25 unique boards per level under the time budget, easy solved by simple rules', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    for (let seed = 1; seed <= 25; seed++) {
      const s = seed * 97 + 13;
      const t0 = performance.now();
      const b = generateBoard(level, s);
      expect(performance.now() - t0).toBeLessThan(150);
      expect(isSolved(b, b.solution)).toBe(true);
      expect(generateBoard(level, s).clues).toEqual(b.clues);
      expect(generateBoard(level, s).walls).toEqual(b.walls);
      if (level === 'facile') expect(solvedBySimpleRules(b.size, b.walls, b.clues)).toBe(true);
      expect(independentCount(b, 2, 250000)).toEqual({ count: 1, aborted: false });
    }
  }
});

it('gives true hints and finishes every level by following hints alone', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const b = generateBoard(level, 42);
    const marks: CellMark[] = Array<CellMark>(b.size * b.size).fill(0);
    for (let step = 0; step < b.size * b.size && !isSolved(b, marks); step++) {
      const h = findHint(b, marks);
      expect(h.mark).toBe(b.solution[h.cell]);
      marks[h.cell] = h.mark;
    }
    expect(isSolved(b, marks)).toBe(true);
  }
});

it('keeps lamps, crosses and best time, and starts fresh on damaged saves', () => {
  const b = generateBoard('moyen', 77);
  const marks: CellMark[] = Array<CellMark>(b.size * b.size).fill(0);
  const free = b.walls.map((w, i) => (w ? -1 : i)).filter((i) => i >= 0);
  marks[free[0]] = 1; marks[free[1]] = 2;
  const saved = { level: b.level, seed: b.seed, elapsedMs: 12345, hintsUsed: 2, marks, history: [[{ cell: free[0], prev: 0 as CellMark }]] };
  const text = encodeSave(saved);
  expect(decodeSave(text)?.saved).toEqual(saved);
  const p = recordBest(recordBest('', 'facile', 45000), 'facile', 31000);
  expect(decodeProgress(p).facile).toBe(31000);
  expect(game.kept?.(p)).toContain('0:31');
  const badSaves = ['', 'bad', '2|m|1|0|0|0', '1|__proto__|1|0|0|0', '1|__proto__|1|0|0|0|', '1|toString|1|0|0|0|',
    text.slice(0, -1), text.replace('1|', '1|x|')];
  for (const bad of badSaves) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
    expect(g.score.value).toBeNull();
    expect(g.status.value).not.toBe('');
  }
});

it('allocates no fresh objects per frame when idle', () => {
  const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { vue: '2d' } }));
  const r = createRecordingRenderer(VIEW);
  expect(freshObjects(r, (ren) => g.render(ren))).toEqual([]);
  press(g, 'right'); press(g, 'primary'); tap(g, 180, 526);
  expect(freshObjects(r, (ren) => g.render(ren))).toEqual([]);
});

it('keeps board clear of status, squares large enough, and all words at least 12 CSS px', () => {
  const cases = [
    { width: 360, height: 556, wide: false, pixels: 1, minX: 8, minEdgeY: 0 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 225, minEdgeY: 185 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 225, minEdgeY: 185 / (320 / 360) },
    { width: 576, height: 360, wide: true, pixels: 800 / 360, minX: 0, minEdgeY: 0 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    expect(l.board.x).toBeGreaterThanOrEqual(c.minX);
    if (c.minEdgeY > 0) expect(l.edge.y).toBeGreaterThanOrEqual(c.minEdgeY);
    if (!c.wide) expect(l.board.width / 8 * c.pixels).toBeGreaterThanOrEqual(40);
    for (const btn of Object.values(l.buttons)) expect(btn.height * c.pixels).toBeGreaterThanOrEqual(44);
    const g = game.create(createTestContext({ seed: 9, meta: game.meta, options: { niveau: 'difficile', vue: '2d' } }));
    g.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    const r: Renderer = { ...rec, pixels: c.pixels };
    g.render(r);
    for (const call of rec.calls) if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
  }
});

it('meets 3:1 contrast on wall numbers and 4.5:1 on panels day and evening', () => {
  expect(testTheme.dark).toBe(false); expect(darkTestTheme.dark).toBe(true);
  expect(contrast(P.inkWallDay, P.wallCapDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.inkWallNight, P.wallCapNight)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.okDay, P.wallCapDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.okNight, P.wallCapNight)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.badDay, P.wallCapDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.badNight, P.wallCapNight)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.panelInkDay, P.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkNight, P.panelNight)).toBeGreaterThanOrEqual(4.5);
});

it('restores undo groups when resuming after placing a lamp', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { niveau: 'facile', vue: '2d' } }));
  press(g, 'right');
  press(g, 'primary');
  expect(g.saves!.value).not.toBe('');
  const resumed = game.create(createTestContext({ seed: 2, meta: game.meta, options: { niveau: 'facile', vue: '2d' }, prepared: g.saves!.value }));
  press(resumed, 'secondary');
  expect(resumed.status.value).toBe(texts.undone);
  press(resumed, 'secondary');
  expect(resumed.status.value).toBe(texts.nothingUndo);
  g.dispose();
  resumed.dispose();
});

it('ignores a tap on an edge square when released outside the board', () => {
  const b = generateBoard('facile', 1);
  const edgeCell = b.walls.findIndex((wall, i) => {
    if (wall) return false;
    const r = Math.floor(i / b.size), c = i % b.size;
    return r === 0 || r === b.size - 1 || c === 0 || c === b.size - 1;
  });
  expect(edgeCell).toBeGreaterThanOrEqual(0);
  const prepared = encodeSave({ level: b.level, seed: b.seed, elapsedMs: 0, hintsUsed: 0, marks: Array<CellMark>(b.size * b.size).fill(0), history: [] });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
  const r = Math.floor(edgeCell / b.size), c = edgeCell % b.size;
  const cr = cellRect(upright.board, b.size, edgeCell);
  const outX = c === 0 ? upright.board.x - 10 : c === b.size - 1 ? upright.board.x + upright.board.width + 10 : cr.x + cr.width / 2;
  const outY = r === 0 ? upright.board.y - 10 : r === b.size - 1 ? upright.board.y + upright.board.height + 10 : cr.y + cr.height / 2;
  g.input({ type: 'pointer', phase: 'down', x: cr.x + cr.width / 2, y: cr.y + cr.height / 2 });
  g.input({ type: 'pointer', phase: 'up', x: outX, y: outY });
  expect(g.status.value).toBe(texts.resumed);
  expect(decodeSave(g.saves!.value)?.saved.marks[edgeCell]).toBe(0);
  g.dispose();
});

it('passes the tutorial check and French wording rules', () => {
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});
