import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { cellRect, layoutOf, upright, VIEW } from './layout';
import {
  type Board, BOARDS_PER_ROUND, decodeProgress, decodeSave, encodeSave, findHint, generateBoard, isSolved,
  LEVELS, type LevelId, type MirrorVal, recordBest, solveBoard, traceLight,
} from './rules';
import { en, texts } from './texts';
import { contrast, P } from './view2d';

// Slow independent ray tracer to cross-check rules.ts without sharing traversal code.
function slowTrace(b: Board, mirrors: readonly MirrorVal[]): Set<number> {
  const dirs = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  const slash = [1, 0, 3, 2], back = [3, 2, 1, 0];
  const seen = new Set<string>(), lit = new Set<number>();
  const stack: [number, number, number, number][] = [[b.entryRow, b.entryCol, b.entryDir, 0]];
  while (stack.length) {
    const [r, c, d, col] = stack.pop()!;
    if (r < 0 || r >= b.size || c < 0 || c >= b.size) continue;
    const key = `${r},${c},${d},${col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const i = r * b.size + c, k = b.cells[i];
    if (k === 4) continue;
    if (k === 5 || (k === 6 && col === 1)) lit.add(i);
    if (k === 8) stack.push([r + dirs[d][0], c + dirs[d][1], d, 1]);
    else if (k === 7) {
      stack.push([r + dirs[d][0], c + dirs[d][1], d, col]);
      if (b.prismDir !== (d ^ 2) && b.prismDir !== d) stack.push([r + dirs[b.prismDir][0], c + dirs[b.prismDir][1], b.prismDir, col]);
    } else {
      const mv = k === 2 ? 1 : k === 3 ? 2 : k === 1 ? mirrors[i] : 0;
      const nd = mv === 1 ? slash[d] : mv === 2 ? back[d] : d;
      stack.push([r + dirs[nd][0], c + dirs[nd][1], nd, col]);
    }
  }
  return lit;
}

// Smallest string across all 8 turns and flips of a board.
function canonicalKey(b: Board): string {
  const { size, cells, entryRow, entryCol, entryDir, prismDir } = b;
  const hasPrism = cells.includes(7);
  let best = '';
  for (let flip = 0; flip < 2; flip++) {
    for (let rot = 0; rot < 4; rot++) {
      const isFlip = flip === 1;
      const swap = isFlip !== (rot % 2 === 1);
      const mapRC = (r: number, c: number): [number, number] => {
        let nr = r, nc = isFlip ? size - 1 - c : c;
        for (let k = 0; k < rot; k++) { const t = nc; nc = size - 1 - nr; nr = t; }
        return [nr, nc];
      };
      const mapD = (d: number): number => {
        const nd = isFlip && (d === 1 || d === 3) ? d ^ 2 : d;
        return (nd + rot) % 4;
      };
      const mapped = new Array<number>(size * size);
      for (let i = 0; i < size * size; i++) {
        const [nr, nc] = mapRC(Math.floor(i / size), i % size);
        const k = cells[i];
        mapped[nr * size + nc] = k === 2 ? (swap ? 3 : 2) : k === 3 ? (swap ? 2 : 3) : k;
      }
      const [er, ec] = mapRC(entryRow, entryCol);
      const pd = hasPrism ? mapD(prismDir) : 0;
      const key = `${size}:${er},${ec},${mapD(entryDir)},${pd}:${mapped.join('')}`;
      if (!best || key < best) best = key;
    }
  }
  return best;
}

it('builds 40 valid boards per level under 150 ms with 1..3 solutions and all mirrors needed', () => {
  const expectedStones: Record<LevelId, number> = { facile: 3, moyen: 5, difficile: 7 };
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const cfg = LEVELS[level];
    for (let s = 1; s <= 40; s++) {
      const seed = s * 131 + 17;
      const t0 = performance.now();
      const b = generateBoard(level, seed, s % 5);
      expect(performance.now() - t0).toBeLessThan(150);
      expect(generateBoard(level, seed, s % 5).cells).toEqual(b.cells);
      expect(b.cells.filter((k) => k === 4).length).toBe(expectedStones[level]);
      expect(b.cells.filter((k) => k === 2 || k === 3).length).toBe(cfg.fixed);
      expect(b.cells.includes(7)).toBe(cfg.prism);
      expect(b.cells.includes(8)).toBe(cfg.blue);
      expect(b.cells.includes(6)).toBe(cfg.blue);
      const res = solveBoard(b, 4, 3000);
      expect(res.aborted).toBe(false);
      expect(res.tooFew).toBe(false);
      expect(res.solutions.length).toBeGreaterThanOrEqual(1);
      expect(res.solutions.length).toBeLessThanOrEqual(3);
      const lit = slowTrace(b, res.solutions[0]);
      expect(lit.size).toBe(b.flowers.length);
      expect(traceLight(b, res.solutions[0], false).woken).toBe(b.flowers.length);
    }
  }
});

it('builds distinct boards across 40 seeds and within one round after turns and flips', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    const keys = new Set<string>();
    for (let s = 1; s <= 40; s++) keys.add(canonicalKey(generateBoard(level, s * 131 + 17, s % 5)));
    expect(keys.size).toBeGreaterThanOrEqual(38);
    const roundKeys = new Set<string>();
    for (let i = 0; i < BOARDS_PER_ROUND; i++) roundKeys.add(canonicalKey(generateBoard(level, 777, i)));
    expect(roundKeys.size).toBe(BOARDS_PER_ROUND);
  }
});

it('solves every board by following hints alone from empty and wrong placings', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as LevelId[]) {
    for (const seed of [42, 131, 907]) {
      const b = generateBoard(level, seed, 0);
      for (const wrong of [false, true]) {
        const m: MirrorVal[] = Array<MirrorVal>(b.size * b.size).fill(0);
        if (wrong) for (let k = 0; k < Math.min(b.mirrorsTotal, b.bases.length); k++) m[b.bases[k]] = k % 2 === 0 ? 1 : 2;
        for (let step = 0; step < 30 && !isSolved(b, m); step++) {
          const h = findHint(b, m);
          m[h.cell] = h.val;
        }
        expect(isSolved(b, m)).toBe(true);
      }
    }
  }
});

it('round-trips saves and rejects damaged saves including constructor', () => {
  const b = generateBoard('moyen', 55, 2);
  const mirrors: MirrorVal[] = Array<MirrorVal>(b.size * b.size).fill(0);
  mirrors[b.bases[0]] = 1;
  const saved = { level: b.level, seed: b.seed, boardIndex: 2, elapsedMs: 12345, hintsUsed: 1, mirrors, history: [[{ cell: b.bases[0], prev: 0 as MirrorVal }]] };
  const enc = encodeSave(saved);
  expect(decodeSave(enc)?.saved).toEqual(saved);
  expect(decodeProgress(recordBest('', 'facile', 29000)).facile).toBe(29000);
  for (const bad of ['', 'bad', '1|constructor|1|0|0|0|0|', '1|__proto__|1|0|0|0|0|', '1|toString|1|0|0|0|0|', enc.slice(0, -1)]) {
    expect(decodeSave(bad)).toBeNull();
    const g = game.create(createTestContext({ seed: 2, meta: game.meta, prepared: bad }));
    expect(g.outcome.value).toBeNull(); expect(g.score.value).toBeNull();
  }
});

it('ignores a release outside the base and allocates no fresh objects at rest', () => {
  const b = generateBoard('facile', 1, 0);
  const enc = encodeSave({ level: b.level, seed: b.seed, boardIndex: 0, elapsedMs: 0, hintsUsed: 0, mirrors: Array<MirrorVal>(25).fill(0), history: [] });
  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: enc }));
  const r = cellRect(upright.board, b.size, b.bases[0]);
  g.input({ type: 'pointer', phase: 'down', x: r.x + r.width / 2, y: r.y + r.height / 2 });
  g.input({ type: 'pointer', phase: 'up', x: 5, y: 5 });
  expect(g.status.value).toBe(texts.resumed);
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  press(g, 'right'); press(g, 'primary'); tap(g, 200, 524);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
});

it('keeps layout, 44 px squares, 12 px words, contrasts and tutorial', () => {
  const cases = [
    { width: 360, height: 556, wide: false, pixels: 1, minX: 8, minY: 0 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 225, minY: 185 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 225, minY: 185 / (320 / 360) },
    { width: 576, height: 360, wide: true, pixels: 800 / 360, minX: 0, minY: 0 },
    { width: 480, height: 360, wide: true, pixels: 768 / 360, minX: 0, minY: 0 },
    { width: 432, height: 360, wide: true, pixels: 640 / 360, minX: 0, minY: 0 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    expect(l.board.x).toBeGreaterThanOrEqual(c.minX);
    if (c.minY > 0) expect(l.edge.y).toBeGreaterThanOrEqual(c.minY);
    if (!c.wide) expect((l.board.width / 7) * c.pixels).toBeGreaterThanOrEqual(44);
    for (const btn of Object.values(l.buttons)) expect(btn.height * c.pixels).toBeGreaterThanOrEqual(44);
    if (c.width === 480 || c.width === 432) {
      const boxes = [l.board, l.tray, l.edge, l.buttons.undo, l.buttons.reset, l.buttons.hint];
      for (const b of boxes) {
        expect(b.x).toBeGreaterThanOrEqual(0);
        expect(b.y).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width).toBeLessThanOrEqual(c.width);
        expect(b.y + b.height).toBeLessThanOrEqual(c.height);
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i], b = boxes[j];
          expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
        }
      }
      if (c.width === 480) expect((l.board.width * l.board.height) / (c.width * c.height)).toBeGreaterThanOrEqual(0.45);
      for (const btn of Object.values(l.buttons)) {
        expect(btn.x >= 296 / c.pixels || btn.y >= 165 / c.pixels).toBe(true);
      }
    }
    const g = game.create(createTestContext({ seed: 3, meta: game.meta, options: { niveau: 'difficile', vue: '2d' } }));
    g.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    g.render({ ...rec, pixels: c.pixels } as Renderer);
    for (const call of rec.calls) if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
  }
  expect(testTheme.dark).toBe(false); expect(darkTestTheme.dark).toBe(true);
  for (const bg of [P.stoneADay, P.stoneBDay, P.stoneANight, P.stoneBNight]) {
    for (const fg of [P.rayMoon, P.rayBlue, P.flowerWhiteOpen, P.flowerWhiteClosed, P.flowerBlueOpen, P.flowerBlueClosed]) {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
    }
  }
  expect(contrast(P.panelInkDay, P.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkNight, P.panelNight)).toBeGreaterThanOrEqual(4.5);
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});

it('resumes solved boards, saves elapsed time, focuses the turn lesson mirror, and pluralizes English hints', () => {
  const b = generateBoard('facile', 7, 0);
  const solved = solveBoard(b, 1, 3000).solutions[0];
  const saved = encodeSave({ level: b.level, seed: b.seed, boardIndex: 0, elapsedMs: 5000, hintsUsed: 0, mirrors: solved, history: [] });
  const resumed = game.create(createTestContext({ seed: 7, meta: game.meta, options: { vue: '2d' }, prepared: saved }));
  expect(resumed.status.value).toBe(texts.boardWon(1, BOARDS_PER_ROUND));
  advance(resumed, 1);
  expect(decodeSave(resumed.saves!.value)?.saved.boardIndex).toBe(1);

  advance(resumed, 30);
  resumed.dispose();
  expect(decodeSave(resumed.saves!.value)?.saved.elapsedMs).toBeGreaterThanOrEqual(34_000);

  const actions: string[] = [];
  const tut = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' }, prepared: 'tut-turn', did: (a) => actions.push(a) }));
  press(tut, 'primary');
  expect(actions).toEqual(['turn']);

  expect(en.won(BOARDS_PER_ROUND, 0, 10_000, false)).toContain('(0 hints)');
  expect(en.won(BOARDS_PER_ROUND, 1, 10_000, false)).toContain('(1 hint)');
});
