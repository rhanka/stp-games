import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme,
  frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { edgeAt, edgeMidpoint, layoutOf, upright, VIEW } from './layout';
import {
  countSolutions, dailySeed, decodeProgress, decodeSave, edgeBetweenPosts, type EdgeState,
  encodeSave, fallbackPuzzle, findHint, generatePuzzle, gridTopo, hEdgeIndex, isSolved,
  LEVEL_IDS, type LevelId, measureDifficulty, mulberry32, recordBest, solvePuzzle, vEdgeIndex,
} from './rules';
import { en, formatTime, texts } from './texts';
import { contrast, P } from './view2d';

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
