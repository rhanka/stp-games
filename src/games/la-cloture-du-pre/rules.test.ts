import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme,
  frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { edgeAt, edgeMidpoint, layoutOf, nextEdgeCursor, upright, VIEW } from './layout';
import {
  countSolutions, dailySeed, decodeProgress, decodeSave, edgeBetweenPosts, type EdgeState,
  encodeSave, fallbackPuzzle, findHint, generatePuzzle, gridTopo, hEdgeIndex, isSolved,
  LEVEL_IDS, type LevelId, MAX_HINTS, MAX_SAVE_EDITS, MAX_UNDO, measureDifficulty, mulberry32,
  postPathBetween, PUZZLES_PER_ROUND, recordBest, solvePuzzle, starsForHints, trimHistory,
  tutorialPuzzle, vEdgeIndex,
} from './rules';
import { en, formatTime, texts } from './texts';
import { contrast, lum, P } from './view2d';

it('builds 60 valid unique puzzles per level at the exact difficulty depth under 150 ms', () => {
  for (const level of LEVEL_IDS) {
    for (let s = 1; s <= 60; s++) {
      const seed = s * 137 + 19;
      const t0 = performance.now();
      const p = generatePuzzle(level, seed, s % 3);
      expect(performance.now() - t0).toBeLessThan(150);
      expect(generatePuzzle(level, seed, s % 3).clues).toEqual(p.clues);
      const expectedDiff = level === 'facile' ? 0 : level === 'moyen' ? 1 : 2;
      expect(measureDifficulty(p.size, p.clues)).toBe(expectedDiff);
      const res = countSolutions(p.size, p.clues, 2, 6000);
      expect(res.aborted).toBe(false);
      expect(res.count).toBe(1);
      expect(res.solution).toEqual(p.solution);
      expect(isSolved(p, p.solution)).toBe(true);
    }
  }
});

it('validates all 9 fallback puzzles at their exact level difficulty', () => {
  for (const level of LEVEL_IDS) {
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      const p = fallbackPuzzle(level, i, i + 1);
      const expectedDiff = level === 'facile' ? 0 : level === 'moyen' ? 1 : 2;
      expect(measureDifficulty(p.size, p.clues)).toBe(expectedDiff);
      expect(countSolutions(p.size, p.clues, 2, 8000).count).toBe(1);
      expect(isSolved(p, p.solution)).toBe(true);
      seen.add(p.clues.join(','));
    }
    expect(seen.size).toBe(3);
  }
});

it('rejects a second loop, a branch, a loose end, and a wrong clue count', () => {
  const p = fallbackPuzzle('facile', 0, 1);
  const topo = gridTopo(p.size);
  // Loose end: remove one fence edge from the valid solution.
  const loose = p.solution.slice() as EdgeState[];
  const firstOn = loose.indexOf(1);
  loose[firstOn] = 0;
  expect(isSolved(p, loose)).toBe(false);
  // Branch: add an extra fence edge attached to the loop.
  const branched = p.solution.slice() as EdgeState[];
  const extra = branched.indexOf(0);
  branched[extra] = 1;
  expect(isSolved(p, branched)).toBe(false);
  // Wrong number: keep a valid closed loop that violates a clue.
  const rect = new Array<EdgeState>(topo.numEdges).fill(0);
  rect[hEdgeIndex(5, 0, 0)] = 1;
  rect[vEdgeIndex(5, 0, 0)] = 1;
  rect[hEdgeIndex(5, 1, 0)] = 1;
  rect[vEdgeIndex(5, 0, 1)] = 1;
  expect(isSolved(p, rect)).toBe(false);
  // Two disjoint loops never win even if all degrees are 2.
  const twoLoops = new Array<EdgeState>(topo.numEdges).fill(0);
  for (const [r, c] of [[0, 0], [3, 3]]) {
    twoLoops[hEdgeIndex(5, r, c)] = 1;
    twoLoops[hEdgeIndex(5, r + 1, c)] = 1;
    twoLoops[vEdgeIndex(5, r, c)] = 1;
    twoLoops[vEdgeIndex(5, r, c + 1)] = 1;
  }
  expect(isSolved({ size: 5, clues: new Array<number>(25).fill(-1) }, twoLoops)).toBe(false);
});

it('gives the same daily puzzle within a day and a different one the next day', () => {
  const a1 = dailySeed(new Date('2026-12-26T00:01:00Z'));
  const a2 = dailySeed(new Date('2026-12-26T23:59:00Z'));
  const b = dailySeed(new Date('2026-12-27T00:01:00Z'));
  expect(a1).toBe(a2);
  expect(b).not.toBe(a1);
  expect(generatePuzzle('facile', a1, 0).clues).toEqual(generatePuzzle('facile', a2, 0).clues);
});

it('gives a true hint on every step over 60 puzzles and flags errors', () => {
  for (let i = 0; i < 60; i++) {
    const level: LevelId = LEVEL_IDS[i % 3];
    const p = generatePuzzle(level, 500 + i * 29, i % 3);
    const topo = gridTopo(p.size);
    const edges = new Array<EdgeState>(topo.numEdges).fill(0);
    for (let step = 0; step < topo.numEdges + 5 && !isSolved(p, edges); step++) {
      const h = findHint(p, edges);
      expect(h.isError).toBe(false);
      expect(h.value).toBe(p.solution[h.edge]);
      edges[h.edge] = h.value === 1 ? 1 : 2;
    }
    expect(isSolved(p, edges)).toBe(true);
    // Error framing for wrong fence and wrong cross.
    const wrongFence = p.solution.indexOf(0);
    const errBoard1 = new Array<EdgeState>(topo.numEdges).fill(0);
    errBoard1[wrongFence] = 1;
    const h1 = findHint(p, errBoard1);
    expect(h1.isError).toBe(true);
    expect(h1.edge).toBe(wrongFence);
    const wrongCross = p.solution.indexOf(1);
    const errBoard2 = new Array<EdgeState>(topo.numEdges).fill(0);
    errBoard2[wrongCross] = 2;
    const h2 = findHint(p, errBoard2);
    expect(h2.isError).toBe(true);
    expect(h2.edge).toBe(wrongCross);
  }
});

it('reverts cleanly after 200 random turns, slides, and undos', () => {
  const p = fallbackPuzzle('facile', 0, 1);
  const topo = gridTopo(p.size);
  const saved = encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0,
    edges: new Array<EdgeState>(topo.numEdges).fill(0), history: [],
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: saved }));
  const rng = mulberry32(4242);
  let steps = 0;
  for (let i = 0; i < 120; i++) {
    if (rng() < 0.6) {
      const e = Math.floor(rng() * topo.numEdges);
      const pt = edgeMidpoint(upright.board, p.size, e);
      tap(g, pt.x, pt.y);
      steps++;
    } else {
      const post = Math.floor(rng() * topo.numPosts);
      const r = (post / (p.size + 1)) | 0;
      const c = post % (p.size + 1);
      const next = c < p.size ? post + 1 : post - 1;
      const e = edgeBetweenPosts(p.size, post, next);
      if (e >= 0) {
        const u = upright.board.width / p.size;
        g.input({ type: 'pointer', phase: 'down', x: upright.board.x + c * u, y: upright.board.y + r * u });
        g.input({ type: 'pointer', phase: 'move', x: upright.board.x + (next % (p.size + 1)) * u, y: upright.board.y + ((next / (p.size + 1)) | 0) * u });
        g.input({ type: 'pointer', phase: 'up', x: upright.board.x + (next % (p.size + 1)) * u, y: upright.board.y + ((next / (p.size + 1)) | 0) * u });
        steps++;
      }
    }
    if (g.outcome.value) break;
  }
  const undoBtn = upright.buttons.undo;
  for (let i = 0; i < steps + 2; i++) tap(g, undoBtn.x + undoBtn.width / 2, undoBtn.y + undoBtn.height / 2);
  const back = decodeSave(g.saves!.value)?.saved;
  expect(back?.edges.every((v) => v === 0)).toBe(true);
});

it('round-trips saved text and refuses damaged saves including prototype keys', () => {
  const p = generatePuzzle('moyen', 77, 1);
  const topo = gridTopo(p.size);
  const edges = new Array<EdgeState>(topo.numEdges).fill(0);
  edges[0] = 1;
  edges[3] = 2;
  const saved = {
    level: p.level, mode: 'libre' as const, seed: 77, puzzleIndex: 1, elapsedMs: 125000,
    hintsUsed: 1, starsSum: 3, edges, history: [[{ edge: 0, prev: 0 as EdgeState }], [{ edge: 3, prev: 0 as EdgeState }]],
    shownErrors: [],
  };
  const enc = encodeSave(saved);
  expect(decodeSave(enc)?.saved).toEqual(saved);
  expect(decodeProgress(recordBest('', 'facile', 8, 90000)).facile).toEqual({ stars: 8, ms: 90000 });
  for (const bad of [
    '', 'bad', '1|constructor|l|1|0|0|0|0|0|', '1|__proto__|l|1|0|0|0|0|0|',
    '1|f|toString|1|0|0|0|0|0|', enc.slice(0, -1), enc.replace('1|', '2|'),
  ]) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 2, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull();
  }
});

it('picks the nearest edge at every grid point within 0.45 with no gaps', () => {
  for (const size of [5, 6, 7]) {
    const topo = gridTopo(size);
    const u = upright.board.width / size;
    for (let gy = 0; gy <= size; gy += 0.25) {
      for (let gx = 0; gx <= size; gx += 0.25) {
        const px = upright.board.x + gx * u;
        const py = upright.board.y + gy * u;
        let minD = Infinity;
        for (let e = 0; e < topo.numEdges; e++) {
          const info = topo.edgeInfo[e];
          const d = info.horiz
            ? Math.hypot(gx - Math.max(info.c, Math.min(info.c + 1, gx)), gy - info.r)
            : Math.hypot(gx - info.c, gy - Math.max(info.r, Math.min(info.r + 1, gy)));
          if (d < minD) minD = d;
        }
        const got = edgeAt(upright.board, size, px, py);
        if (minD > 0.45) {
          expect(got).toBe(-1);
        } else {
          expect(got).toBeGreaterThanOrEqual(0);
          const info = topo.edgeInfo[got];
          const gotD = info.horiz
            ? Math.hypot(gx - Math.max(info.c, Math.min(info.c + 1, gx)), gy - info.r)
            : Math.hypot(gx - info.c, gy - Math.max(info.r, Math.min(info.r + 1, gy)));
          expect(gotD).toBeCloseTo(minD, 5);
        }
      }
    }
  }
});

it('keeps layout, edge lengths, 12 px words, contrasts, zero fresh objects, tutorial and French', () => {
  const cases = [
    { width: 360, height: 556, wide: false, pixels: 1, minX: 8, minY: 0 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 240, minY: 185 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 225, minY: 178 / (320 / 360) },
    { width: 576, height: 360, wide: true, pixels: 800 / 360, minX: 0, minY: 0 },
    { width: 480, height: 360, wide: true, pixels: 1, minX: 0, minY: 0 },
    { width: 432, height: 360, wide: true, pixels: 1, minX: 0, minY: 0 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    expect(l.board.x).toBeGreaterThanOrEqual(c.minX);
    expect(l.board.x + l.board.width).toBeLessThanOrEqual(c.width);
    expect(l.board.y + l.board.height).toBeLessThanOrEqual(c.height);
    if (c.minY > 0) expect(l.buttons.undo.y).toBeGreaterThanOrEqual(c.minY);
    if (!c.wide) {
      expect((l.board.width / 5) * c.pixels).toBeGreaterThanOrEqual(44);
      expect((l.board.width / 6) * c.pixels).toBeGreaterThanOrEqual(44);
      expect((l.board.width / 7) * c.pixels).toBeGreaterThanOrEqual(40);
    }
    for (const btn of Object.values(l.buttons)) {
      expect(btn.x).toBeGreaterThanOrEqual(0);
      expect(btn.x + btn.width).toBeLessThanOrEqual(c.width);
      expect(btn.y).toBeGreaterThanOrEqual(0);
      expect(btn.y + btn.height).toBeLessThanOrEqual(c.height);
      expect(btn.height * c.pixels).toBeGreaterThanOrEqual(44);
    }
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, options: { niveau: 'difficile', vue: '2d' } }));
    g.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    advance(g, 0.3);
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    g.render({ ...rec, pixels: c.pixels } as Renderer);
    for (const call of rec.calls) if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
  }
  expect(testTheme.dark).toBe(false);
  expect(darkTestTheme.dark).toBe(true);
  // Plaque & panel contrasts in day and evening (>= 4.5:1)
  expect(contrast(P.plaqueInkDay, P.plaqueDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.plaqueDoneDay, P.plaqueDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.plaqueErrDay, P.plaqueDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.plaqueInkNight, P.plaqueNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.plaqueDoneNight, P.plaqueNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.plaqueErrNight, P.plaqueNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkDay, P.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkNight, P.panelNight)).toBeGreaterThanOrEqual(4.5);
  // Fence rail luminance contrast with meadow grass (>= 3:1 by day and evening, normal and won)
  for (const g of [P.grassDayA, P.grassDayB, P.grassDayC]) {
    expect(contrast(P.railLight, g)).toBeGreaterThanOrEqual(3);
    expect(contrast(P.railMid, g)).toBeGreaterThanOrEqual(3);
  }
  for (const g of [P.grassWinDayA, P.grassWinDayB, P.grassWinDayC]) {
    expect(contrast(P.railLight, g)).toBeGreaterThanOrEqual(3);
  }
  for (const g of [P.grassNightA, P.grassNightB, P.grassNightC]) {
    expect(contrast(P.railLight, g)).toBeGreaterThanOrEqual(3);
    expect(contrast(P.railMid, g)).toBeGreaterThanOrEqual(3);
    expect(lum(g)).toBeGreaterThan(lum(P.hillNight) * 2.5);
  }
  for (const g of [P.grassWinNightA, P.grassWinNightB, P.grassWinNightC]) {
    expect(contrast(P.railLight, g)).toBeGreaterThanOrEqual(3);
  }
  // Zero fresh objects per frame
  const g0 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const rec0 = createRecordingRenderer(VIEW);
  expect(freshObjects(rec0, (ren) => g0.render(ren))).toEqual([]);
  press(g0, 'right');
  press(g0, 'primary');
  expect(freshObjects(rec0, (ren) => g0.render(ren))).toEqual([]);
  // Time formatting, solver helper, tutorial & French checks
  expect(formatTime(45_000)).toBe('45 s');
  expect(formatTime(125_000)).toBe('2 min 05');
  expect(solvePuzzle(fallbackPuzzle('facile', 0, 1))).not.toBeNull();
  expect(en.won(3, 1, 10_000, false)).toContain('1 star');
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});

it('connects all edges in both directions with arrows on 5x5, 6x6 and 7x7 and returns near on reverse', () => {
  const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
  for (const size of [5, 6, 7]) {
    const topo = gridTopo(size);
    const mid = (e: number) => {
      const info = topo.edgeInfo[e];
      return info.horiz ? [info.c + 0.5, info.r] : [info.c, info.r + 0.5];
    };
    for (let start = 0; start < topo.numEdges; start++) {
      const seen = new Uint8Array(topo.numEdges);
      const q = [start];
      seen[start] = 1;
      for (let head = 0; head < q.length; head++) {
        const cur = q[head];
        for (const [dx, dy] of dirs) {
          const next = nextEdgeCursor(size, cur, dx, dy);
          if (next >= 0 && !seen[next]) { seen[next] = 1; q.push(next); }
        }
      }
      expect(q.length).toBe(topo.numEdges);
    }
    for (let e = 0; e < topo.numEdges; e++) {
      const [x0, y0] = mid(e);
      for (const [dx, dy] of dirs) {
        const e2 = nextEdgeCursor(size, e, dx, dy);
        if (e2 < 0) continue;
        const e3 = nextEdgeCursor(size, e2, -dx, -dy);
        if (e3 < 0) continue;
        const [x3, y3] = mid(e3);
        expect(Math.hypot(x3 - x0, y3 - y0)).toBeLessThanOrEqual(1);
      }
    }
  }
});

it('handles slide backtracking over pre-placed edges, fast inline jumps, diagonal jumps, cancel rollback and single end win', () => {
  const size = 5;
  const w = size + 1;
  const u = upright.board.width / size;
  const px = (post: number) => upright.board.x + (post % w) * u;
  const py = (post: number) => upright.board.y + ((post / w) | 0) * u;
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(size);
  const eAB = edgeBetweenPosts(size, 0, 1);
  const eBC = edgeBetweenPosts(size, 1, 2);

  // Pre-place B-C, then slide A-B-C-B: backtracking restores B-C and keeps A-B.
  const init1 = new Array<EdgeState>(topo.numEdges).fill(0);
  init1[eBC] = 1;
  const g1 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({ level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0, edges: init1, history: [] }),
  }));
  g1.input({ type: 'pointer', phase: 'down', x: px(0), y: py(0) });
  g1.input({ type: 'pointer', phase: 'move', x: px(1), y: py(1) });
  g1.input({ type: 'pointer', phase: 'move', x: px(2), y: py(2) });
  g1.input({ type: 'pointer', phase: 'move', x: px(1), y: py(1) });
  g1.input({ type: 'pointer', phase: 'up', x: px(1), y: py(1) });
  const s1 = decodeSave(g1.saves!.value)!.saved;
  expect(s1.edges[eAB]).toBe(1);
  expect(s1.edges[eBC]).toBe(1);
  expect(s1.history.length).toBe(1);
  tap(g1, upright.buttons.undo.x + upright.buttons.undo.width / 2, upright.buttons.undo.y + upright.buttons.undo.height / 2);
  const s1After = decodeSave(g1.saves!.value)!.saved;
  expect(s1After.edges[eAB]).toBe(0);
  expect(s1After.edges[eBC]).toBe(1);

  // Fast inline jump A-C skipping B lays both edges as one undoable stroke.
  const g2 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({ level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0, edges: new Array<EdgeState>(topo.numEdges).fill(0), history: [] }),
  }));
  g2.input({ type: 'pointer', phase: 'down', x: px(0), y: py(0) });
  g2.input({ type: 'pointer', phase: 'move', x: px(2), y: py(2) });
  g2.input({ type: 'pointer', phase: 'up', x: px(2), y: py(2) });
  const s2 = decodeSave(g2.saves!.value)!.saved;
  expect(s2.edges[eAB]).toBe(1);
  expect(s2.edges[eBC]).toBe(1);
  expect(s2.history.length).toBe(1);

  // Diagonal jump follows orthogonal cell-crossing segment.
  const diag = postPathBetween(size, 0, w + 2);
  expect(diag).toEqual([1, 2, w + 2]);
  let prevP = 0;
  for (const nextP of diag) {
    expect(edgeBetweenPosts(size, prevP, nextP)).toBeGreaterThanOrEqual(0);
    prevP = nextP;
  }

  // Cancelling a closing stroke rolls back and awards no win; releasing awards once.
  const almost = p.solution.slice() as EdgeState[];
  const lastE = almost.indexOf(1);
  almost[lastE] = 0;
  const g3 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({ level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0, edges: almost, history: [] }),
  }));
  const [pA, pB] = topo.edgePosts[lastE];
  g3.input({ type: 'pointer', phase: 'down', x: px(pA), y: py(pA) });
  g3.input({ type: 'pointer', phase: 'move', x: px(pB), y: py(pB) });
  expect(g3.status.value).toBe(texts.slid);
  g3.input({ type: 'pointer', phase: 'cancel', x: px(pB), y: py(pB) });
  const afterCancel = decodeSave(g3.saves!.value)!.saved;
  expect(afterCancel.edges[lastE]).toBe(0);
  expect(afterCancel.starsSum).toBe(0);
  expect(afterCancel.history).toEqual([]);
  g3.input({ type: 'pointer', phase: 'down', x: px(pA), y: py(pA) });
  g3.input({ type: 'pointer', phase: 'move', x: px(pB), y: py(pB) });
  expect(g3.status.value).toBe(texts.slid);
  g3.input({ type: 'pointer', phase: 'up', x: px(pB), y: py(pB) });
  expect(g3.status.value).toBe(texts.puzzleWon(1, PUZZLES_PER_ROUND, 3));
});

it('gives every tutorial puzzle a unique solution and keeps the hint lesson true', () => {
  for (let step = 0; step < 4; step++) {
    const p = tutorialPuzzle(step);
    const res = countSolutions(p.size, p.clues, 2, 8000);
    expect(res.aborted).toBe(false);
    expect(res.count).toBe(1);
    expect(res.solution).toEqual(p.solution);
    expect(isSolved(p, p.solution)).toBe(true);
    const edges = new Array<EdgeState>(gridTopo(p.size).numEdges).fill(0);
    edges[hEdgeIndex(p.size, 1, 0)] = 1;
    expect(findHint(p, edges).isError).toBe(false);
  }
});

it('charges nothing when Hint repeats the same error without edits', () => {
  const p = fallbackPuzzle('facile', 0, 1);
  const topo = gridTopo(p.size);
  const wrongEdge = p.solution.indexOf(0);
  const initSave = encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0,
    edges: new Array<EdgeState>(topo.numEdges).fill(0), history: [],
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: initSave }));
  const pt = edgeMidpoint(upright.board, p.size, wrongEdge);
  tap(g, pt.x, pt.y);
  const hintBtn = upright.buttons.hint;
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(1);
  expect(g.status.value).toBe(texts.reason('error-fence'));
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(1);
  expect(g.status.value).toBe(texts.reason('error-fence'));

  const maxedEdges = new Array<EdgeState>(topo.numEdges).fill(0);
  maxedEdges[wrongEdge] = 1;
  const maxedSave = encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: MAX_HINTS - 1, starsSum: 0,
    edges: maxedEdges, history: [],
  });
  const g2 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: maxedSave }));
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(g2.status.value).toBe(texts.reason('error-fence'));
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(g2.status.value).toBe(texts.reason('error-fence'));
});

it('matches star bounds and keeps Free and Daily bests comparable over 3 puzzles', () => {
  expect(starsForHints(0)).toBe(3);
  expect(starsForHints(1)).toBe(2);
  expect(starsForHints(2)).toBe(1);
  expect(starsForHints(3)).toBe(1);
  expect(starsForHints(10)).toBe(1);
  // Reviewer case: a 4-star Free round can be beaten by a perfect 3-puzzle Daily (9 stars).
  const afterFree = recordBest('', 'facile', 4, 90_000);
  const afterDaily = recordBest(afterFree, 'facile', PUZZLES_PER_ROUND * 3, 120_000);
  expect(decodeProgress(afterDaily).facile).toEqual({ stars: 9, ms: 120_000 });
  const dailySave = encodeSave({
    level: 'facile', mode: 'jour', seed: 1, puzzleIndex: PUZZLES_PER_ROUND - 1, elapsedMs: 1000,
    hintsUsed: 0, starsSum: PUZZLES_PER_ROUND * 3,
    edges: new Array<EdgeState>(gridTopo(5).numEdges).fill(0), history: [],
  });
  expect(decodeSave(dailySave)?.saved.mode).toBe('jour');
});

it('caps live history at both MAX_UNDO and MAX_SAVE_EDITS to match saved undo', () => {
  const h: { edge: number; prev: EdgeState }[][] = [];
  for (let i = 0; i < 8; i++) h.push(Array.from({ length: 100 }, (_, k) => ({ edge: k, prev: 0 as EdgeState })));
  trimHistory(h);
  expect(h.length).toBe(6);
  expect(h.reduce((s, g) => s + g.length, 0)).toBe(MAX_SAVE_EDITS);

  const many: { edge: number; prev: EdgeState }[][] = [];
  for (let i = 0; i < MAX_UNDO + 15; i++) many.push([{ edge: 0, prev: 0 }]);
  trimHistory(many);
  expect(many.length).toBe(MAX_UNDO);

  const p = fallbackPuzzle('difficile', 0, 1);
  const size = p.size;
  const w = size + 1;
  const u = upright.board.width / size;
  const px = (post: number) => upright.board.x + (post % w) * u;
  const py = (post: number) => upright.board.y + ((post / w) | 0) * u;
  const initSave = encodeSave({
    level: 'difficile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0, hintsUsed: 0, starsSum: 0,
    edges: new Array<EdgeState>(gridTopo(size).numEdges).fill(0), history: [],
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { niveau: 'difficile', vue: '2d' }, prepared: initSave }));
  const snake: number[] = [];
  for (let r = 0; r <= size; r++) {
    for (let i = 0; i <= size; i++) snake.push(r * w + (r % 2 === 0 ? i : size - i));
  }
  const resetBtn = upright.buttons.reset;
  for (let round = 0; round < 6; round++) {
    g.input({ type: 'pointer', phase: 'down', x: px(snake[0]), y: py(snake[0]) });
    for (let i = 1; i < snake.length; i++) g.input({ type: 'pointer', phase: 'move', x: px(snake[i]), y: py(snake[i]) });
    g.input({ type: 'pointer', phase: 'up', x: px(snake[snake.length - 1]), y: py(snake[snake.length - 1]) });
    tap(g, resetBtn.x + resetBtn.width / 2, resetBtn.y + resetBtn.height / 2);
  }
  const savedAfter = decodeSave(g.saves!.value)!.saved;
  const savedEdits = savedAfter.history.reduce((s, grp) => s + grp.length, 0);
  expect(savedEdits).toBeLessThanOrEqual(MAX_SAVE_EDITS);
  expect(savedAfter.history.length).toBeLessThan(MAX_UNDO);
  const undoBtn = upright.buttons.undo;
  let liveUndos = 0;
  for (let i = 0; i < MAX_UNDO; i++) {
    tap(g, undoBtn.x + undoBtn.width / 2, undoBtn.y + undoBtn.height / 2);
    if (g.status.value === texts.nothingUndo) break;
    liveUndos++;
  }
  expect(liveUndos).toBe(savedAfter.history.length);
});

it('keeps board right of message band at 1280x360, 1024x360 and 740x360 and maps tutorial targets on wide screens', () => {
  expect(layoutOf({ width: 1280, height: 360, wide: true, over: { left: 0, right: 0 } }).board.x).toBeGreaterThanOrEqual(296);
  expect(layoutOf({ width: 1024, height: 360, wide: true, over: { left: 0, right: 0 } }).board.x).toBeGreaterThanOrEqual(296);
  expect(layoutOf({ width: 740, height: 360, wide: true, over: { left: 0, right: 0 } }).board.x).toBeGreaterThanOrEqual(240);
  for (const w of [740, 1280]) {
    const l = layoutOf({ width: w, height: 360, wide: true, over: { left: 0, right: 0 } });
    const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: 'tut', did: () => {} }));
    g.fit?.({ width: w, height: 360, wide: true, over: { left: 0, right: 0 } });
    for (const step of game.meta.tutorial!) {
      const rect = g.target3d!(step.target!);
      expect(rect).not.toBeNull();
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.y).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(w);
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(360);
    }
    const first = g.target3d!(game.meta.tutorial![0].target!)!;
    expect(edgeAt(l.board, 5, first.x + first.width / 2, first.y + first.height / 2)).toBe(0);
  }
});

it('never saves an unfinished closing stroke across a one-second boundary', () => {
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(p.size);
  const w = p.size + 1;
  const u = upright.board.width / p.size;
  const px = (post: number) => upright.board.x + (post % w) * u;
  const py = (post: number) => upright.board.y + ((post / w) | 0) * u;
  const almost = p.solution.slice() as EdgeState[];
  const lastE = almost.indexOf(1);
  almost[lastE] = 0;
  const g = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 0, starsSum: 0, edges: almost, history: [],
    }),
  }));
  const [pA, pB] = topo.edgePosts[lastE];
  g.input({ type: 'pointer', phase: 'down', x: px(pA), y: py(pA) });
  g.input({ type: 'pointer', phase: 'move', x: px(pB), y: py(pB) });
  advance(g, 1.2);
  const mid = decodeSave(g.saves!.value)!.saved;
  expect(mid.edges[lastE]).toBe(0);
  expect(mid.history).toEqual([]);
  expect(mid.starsSum).toBe(0);
  const reloaded = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: g.saves!.value }));
  expect(reloaded.status.value).toBe(texts.resumed);
  g.input({ type: 'pointer', phase: 'up', x: px(pB), y: py(pB) });
  expect(g.status.value).toBe(texts.puzzleWon(1, PUZZLES_PER_ROUND, 3));
  const after = decodeSave(g.saves!.value)!.saved;
  expect(after.edges[lastE]).toBe(1);
  expect(after.history.length).toBe(1);
});

it('reverses postPathBetween exactly on ties and plays pointer-up position like a move', () => {
  for (const size of [5, 6, 7]) {
    const w = size + 1;
    const pairs: [number, number][] = [
      [0, w + 1],
      [0, 2 * w + 2],
      [0, w + 2],
      [2, 2 * w],
      [w + 1, 3 * w + 3],
      [0, 2 * w + 4],
    ];
    for (const [a, b] of pairs) {
      const fwd = [a, ...postPathBetween(size, a, b)];
      const bwd = [b, ...postPathBetween(size, b, a)];
      expect(bwd).toEqual([...fwd].reverse());
    }
  }
  const size = 5;
  const w = size + 1;
  const u = upright.board.width / size;
  const px = (post: number) => upright.board.x + (post % w) * u;
  const py = (post: number) => upright.board.y + ((post / w) | 0) * u;
  const emptySave = () => encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0, edges: new Array<EdgeState>(gridTopo(size).numEdges).fill(0), history: [],
  });

  // Fast diagonal forward and back removes every laid edge.
  const g1 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: emptySave() }));
  g1.input({ type: 'pointer', phase: 'down', x: px(0), y: py(0) });
  g1.input({ type: 'pointer', phase: 'move', x: px(w + 1), y: py(w + 1) });
  g1.input({ type: 'pointer', phase: 'move', x: px(0), y: py(0) });
  g1.input({ type: 'pointer', phase: 'up', x: px(0), y: py(0) });
  const s1 = decodeSave(g1.saves!.value)!.saved;
  expect(s1.edges.every((v) => v === 0)).toBe(true);
  expect(s1.history).toEqual([]);

  // Pointer up plays its final position even without a preceding move event there.
  const g2 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: emptySave() }));
  g2.input({ type: 'pointer', phase: 'down', x: px(0), y: py(0) });
  g2.input({ type: 'pointer', phase: 'move', x: px(1), y: py(1) });
  g2.input({ type: 'pointer', phase: 'up', x: px(2), y: py(2) });
  const s2 = decodeSave(g2.saves!.value)!.saved;
  expect(s2.edges[edgeBetweenPosts(size, 0, 1)]).toBe(1);
  expect(s2.edges[edgeBetweenPosts(size, 1, 2)]).toBe(1);
  expect(s2.history.length).toBe(1);

  const g3 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: emptySave() }));
  g3.input({ type: 'pointer', phase: 'down', x: px(0), y: py(0) });
  g3.input({ type: 'pointer', phase: 'up', x: px(1), y: py(1) });
  const s3 = decodeSave(g3.saves!.value)!.saved;
  expect(s3.edges[edgeBetweenPosts(size, 0, 1)]).toBe(1);
  expect(s3.history.length).toBe(1);
});

it('keeps a paid hint error free across unrelated edits and reload while the edge stays wrong', () => {
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(p.size);
  const wrongEdge = p.solution.indexOf(0);
  const otherEdge = p.solution.indexOf(1);
  const initSave = encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: MAX_HINTS - 1, starsSum: 0,
    edges: new Array<EdgeState>(topo.numEdges).fill(0), history: [],
  });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: initSave }));
  const wrongPt = edgeMidpoint(upright.board, p.size, wrongEdge);
  const otherPt = edgeMidpoint(upright.board, p.size, otherEdge);
  const hintBtn = upright.buttons.hint;

  tap(g, wrongPt.x, wrongPt.y);
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(g.status.value).toBe(texts.reason('error-fence'));

  // Unrelated edit clears the visible highlight but keeps the error free.
  tap(g, otherPt.x, otherPt.y);
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(g.status.value).toBe(texts.reason('error-fence'));

  // Reloading keeps the paid error in the saved round so it stays free even at MAX_HINTS.
  const gReload = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: g.saves!.value }));
  tap(gReload, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(gReload.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(gReload.status.value).toBe(texts.reason('error-fence'));

  // Fixing the error and later breaking it again charges a new hint.
  const freshSave = encodeSave({
    level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0,
    edges: new Array<EdgeState>(topo.numEdges).fill(0), history: [],
  });
  const g2 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: freshSave }));
  tap(g2, wrongPt.x, wrongPt.y);
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(1);
  tap(g2, wrongPt.x, wrongPt.y); // 1 -> 2 (not wrong)
  tap(g2, wrongPt.x, wrongPt.y); // 2 -> 0 (not wrong)
  tap(g2, wrongPt.x, wrongPt.y); // 0 -> 1 (wrong again)
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(2);
});

it('treats pressing at 40% and lifting at 70% along the same crossed edge without a move as a tap', () => {
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(p.size);
  const e = 0;
  const edges = new Array<EdgeState>(topo.numEdges).fill(0);
  edges[e] = 2;
  const g = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 0, starsSum: 0, edges, history: [],
    }),
  }));
  const u = upright.board.width / p.size;
  const y = upright.board.y;
  g.input({ type: 'pointer', phase: 'down', x: upright.board.x + 0.4 * u, y });
  g.input({ type: 'pointer', phase: 'up', x: upright.board.x + 0.7 * u, y });
  const saved = decodeSave(g.saves!.value)!.saved;
  expect(saved.edges[e]).toBe(0);
  expect(saved.history).toEqual([[{ edge: e, prev: 2 }]]);
  expect(g.status.value).toBe(texts.cleared);
});

it('restores edges, hint highlight, and status when a stroke is backtracked completely', () => {
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(p.size);
  const w = p.size + 1;
  const u = upright.board.width / p.size;
  const px = (post: number) => upright.board.x + (post % w) * u;
  const py = (post: number) => upright.board.y + ((post / w) | 0) * u;
  const wrongEdge = p.solution.indexOf(0);
  const edges = new Array<EdgeState>(topo.numEdges).fill(0);
  edges[wrongEdge] = 1;
  const g = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 0, starsSum: 0, edges, history: [],
    }),
  }));
  const hintBtn = upright.buttons.hint;
  tap(g, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  const beforeStatus = g.status.value;
  expect(beforeStatus).toBe(texts.reason('error-fence'));
  const hasHintRect = () => {
    const rec = createRecordingRenderer(VIEW);
    g.render(rec);
    return rec.calls.some((c) => c.method === 'rect' && c.args[4] === P.hintErr);
  };
  expect(hasHintRect()).toBe(true);

  const slideEdge = edges.findIndex((st, i) => i !== wrongEdge && st === 0);
  const [sA, sB] = topo.edgePosts[slideEdge];
  g.input({ type: 'pointer', phase: 'down', x: px(sA), y: py(sA) });
  g.input({ type: 'pointer', phase: 'move', x: px(sB), y: py(sB) });
  expect(g.status.value).toBe(texts.slid);
  expect(hasHintRect()).toBe(false);
  g.input({ type: 'pointer', phase: 'move', x: px(sA), y: py(sA) });
  expect(g.status.value).toBe(beforeStatus);
  expect(hasHintRect()).toBe(true);
  g.input({ type: 'pointer', phase: 'up', x: px(sA), y: py(sA) });
  expect(g.status.value).toBe(beforeStatus);
  expect(hasHintRect()).toBe(true);
  const saved = decodeSave(g.saves!.value)!.saved;
  expect(saved.edges).toEqual(edges);
  expect(saved.history).toEqual([]);
});

it('shows a still-wrong paid error for free when no hint is left instead of noHint, and still charges new errors when hints remain', () => {
  const p = generatePuzzle('facile', 1);
  const topo = gridTopo(p.size);
  const paidError = p.solution.indexOf(1);
  const newError = p.solution.indexOf(0);
  const hintBtn = upright.buttons.hint;

  const edges1 = new Array<EdgeState>(topo.numEdges).fill(0);
  edges1[paidError] = 2;
  const g1 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: MAX_HINTS - 1, starsSum: 0, edges: edges1, history: [],
    }),
  }));
  tap(g1, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g1.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(g1.status.value).toBe(texts.reason('error-cross'));

  const newErrPt = edgeMidpoint(upright.board, p.size, newError);
  tap(g1, newErrPt.x, newErrPt.y);
  tap(g1, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g1.saves!.value)?.saved.hintsUsed).toBe(MAX_HINTS);
  expect(g1.status.value).toBe(texts.reason('error-cross'));
  const rec = createRecordingRenderer(VIEW);
  g1.render(rec);
  expect(rec.calls.some((c) => c.method === 'rect' && c.args[4] === P.hintErr)).toBe(true);

  const edges2 = new Array<EdgeState>(topo.numEdges).fill(0);
  edges2[paidError] = 2;
  const g2 = game.create(createTestContext({
    seed: 1, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 0, starsSum: 0, edges: edges2, history: [],
    }),
  }));
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(1);
  expect(g2.status.value).toBe(texts.reason('error-cross'));
  tap(g2, newErrPt.x, newErrPt.y);
  tap(g2, hintBtn.x + hintBtn.width / 2, hintBtn.y + hintBtn.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(2);
  expect(g2.status.value).toBe(texts.reason('error-fence'));
});

it('takes a finger that moves along one edge, from no post to another, for a tap', () => {
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  for (let i = 0; i < 40; i++) advance(g, 0.1);
  const u = upright.board.width / 5;
  const y = upright.board.y;
  g.input({ type: 'pointer', phase: 'down', x: upright.board.x + 0.51 * u, y });
  g.input({ type: 'pointer', phase: 'move', x: upright.board.x + 0.78 * u, y });
  g.input({ type: 'pointer', phase: 'up', x: upright.board.x + 0.78 * u, y });
  expect(g.status.value).toBe(texts.placed);
  expect(g.saves!.value, 'the round is kept').not.toBe('');
  expect(decodeSave(g.saves!.value)?.saved.edges[hEdgeIndex(5, 0, 0)]).toBe(1);
});
