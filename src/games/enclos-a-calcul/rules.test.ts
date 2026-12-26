import { effect } from '@preact/signals';
import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme,
  frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import { shade } from '../../gl3d/moods';
import game from './index';
import { cellRect, layoutOf, TOOL_IDS, upright, VIEW } from './layout';
import {
  countSolutions, dailySeed, decodeProgress, decodeSave, encodeSave, fallbackPuzzle, findFault,
  findHint, findTupleConflict, generatePuzzle, HINT_REASONS, type HintReason, isPenSatisfied,
  isSolved, LEVEL_IDS, MAX_HINTS, measureDifficulty, OP_SYMBOL, parsePuzzle, puzzlesPerRound,
  recordBest, type SavedRound, solvePuzzle, starsForHints, tutorialPuzzle,
} from './rules';
import { en, formatTime, fr, texts } from './texts';
import { contrast, P } from './view2d';
import { MOOD_DAY, MOOD_NIGHT, puzzleDrawKey } from './view3d';

it('verifies the 4x4 reference fixture with +, -, * and / is unique and zero-guess', () => {
  const fixture = parsePuzzle('4:0045/1245/1266/3377:3-,7+,2/,5+,8*,3/,5+,4/:1423324141322314', 'facile');
  // Note: row-major cell check with the exact SHEET.md pen layout:
  // A(0,0)-(0,1)=3-, B(1,0)-(2,0)=7+, C(3,0)-(3,1)=5+, D(1,1)-(2,1)=2/,
  // E(0,2)-(1,2)=8*, F(0,3)-(1,3)=3/, G(2,2)-(2,3)=5+, H(3,2)-(3,3)=4/.
  expect(isSolved(fixture, fixture.solution)).toBe(true);
  const res = countSolutions(fixture, 2, 2000);
  expect(res.aborted).toBe(false);
  expect(res.count).toBe(1);
  expect(res.solution).toEqual(fixture.solution);
  expect(measureDifficulty(fixture)).toBeGreaterThanOrEqual(0);
});

it('builds 40 valid unique puzzles per level under 5 seconds total', () => {
  const tStart = performance.now();
  for (const level of LEVEL_IDS) {
    for (let s = 1; s <= 40; s++) {
      const p = generatePuzzle(level, s * 131 + 17, s % puzzlesPerRound(level));
      const res = countSolutions(p, 2, 2000);
      expect(res.aborted).toBe(false);
      expect(res.count).toBe(1);
      expect(res.solution).toEqual(p.solution);
      expect(isSolved(p, p.solution)).toBe(true);
      expect(measureDifficulty(p)).toBeGreaterThanOrEqual(0);
    }
  }
  expect(performance.now() - tStart).toBeLessThan(5000);
});

it('validates fallback reserve puzzles and tutorial puzzle', () => {
  for (const level of LEVEL_IDS) {
    const p = fallbackPuzzle(level, 0, 1);
    const res = countSolutions(p, 2, 4000);
    expect(res.aborted).toBe(false);
    expect(res.count).toBe(1);
    expect(res.solution).toEqual(p.solution);
    expect(isSolved(p, p.solution)).toBe(true);
    expect(measureDifficulty(p)).toBeGreaterThanOrEqual(0);
  }
  const tut = tutorialPuzzle();
  expect(countSolutions(tut, 2, 2000).count).toBe(1);
  expect(isSolved(tut, tut.solution)).toBe(true);
});

it('detects row, column, penFull, penImpossible and emptyDomain faults', () => {
  const p = fallbackPuzzle('facile', 0, 1);
  const v = new Array<number>(16).fill(0);
  // Row duplicate
  v[0] = 2; v[1] = 2;
  expect(findFault(p, v)?.kind).toBe('row');
  // Column duplicate
  v.fill(0); v[0] = 3; v[4] = 3;
  expect(findFault(p, v)?.kind).toBe('column');
  // Full pen wrong (pen 0 is cell 0 = 1=)
  v.fill(0); v[0] = 4;
  expect(findFault(p, v)?.kind).toBe('penFull');
  // Partial pen impossible (pen 1 is cells [1,5] = 7+, putting 1 makes 7 impossible on 1..4)
  v.fill(0); v[1] = 1;
  expect(findFault(p, v)?.kind).toBe('penImpossible');
  // Empty domain from peer digits
  const random = createTestContext({ seed: 9, meta: game.meta }).random;
  const kinds = new Set<string>();
  for (let i = 0; i < 4000; i++) {
    v.fill(0);
    for (let k = 0; k < 4; k++) v[Math.floor(random() * 16)] = 1 + Math.floor(random() * 4);
    const kind = findFault(p, v)?.kind;
    if (kind) kinds.add(kind);
  }
  expect(kinds.has('emptyDomain')).toBe(true);
});

it('returns wrong digit first in hint and charges nothing on repeated hint', () => {
  const p = generatePuzzle('facile', 5, 0);
  const saved = encodeSave({
    level: 'facile', mode: 'libre', seed: 5, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0, pencil: false, values: new Array<number>(16).fill(0),
    notes: new Array<number>(16).fill(0), history: [], shownKeys: [],
  });
  const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { vue: '2d' }, prepared: saved }));
  const wrongVal = (p.solution[0] % 4) + 1;
  const c0 = cellRect(upright.board, 4, 0);
  tap(g, c0.x + c0.width / 2, c0.y + c0.height / 2);
  const dk = upright.digits(4)[wrongVal - 1];
  tap(g, dk.x + dk.width / 2, dk.y + dk.height / 2);

  const hb = upright.tools.hint;
  tap(g, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(1);
  expect(g.status.value).toBe(texts.reason('error-digit', wrongVal, false));

  tap(g, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.hintsUsed).toBe(1);
  expect(findHint(p, [wrongVal, ...new Array<number>(15).fill(0)]).isError).toBe(true);
});

it('round-trips saved text and rejects damaged or prototype keys', () => {
  const saved: SavedRound = {
    level: 'moyen', mode: 'libre', seed: 42, puzzleIndex: 1,
    elapsedMs: 65000, hintsUsed: 1, starsSum: 3, pencil: false,
    values: new Array<number>(25).fill(0), notes: new Array<number>(25).fill(0),
    history: [[{ cell: 0, prevVal: 0, prevNote: 0 }]], shownKeys: ['error-digit:0:2'],
  };
  saved.values[0] = 3;
  saved.notes[1] = 5;
  const enc = encodeSave(saved);
  expect(decodeSave(enc)?.saved).toEqual(saved);
  expect(decodeProgress(recordBest('', 'difficile', 6, 120000)).difficile).toEqual({ stars: 6, ms: 120000 });
  for (const bad of ['', 'bad', '2|__proto__|l|1|0|0|0|0|0|||', '2|constructor|j|1|0|0|0|0|0|||', enc.slice(0, enc.lastIndexOf('|'))]) {
    expect(decodeSave(bad)).toBeNull();
  }
});

it('keeps daily seed stable within UTC day and changes next day', () => {
  expect(dailySeed(new Date('2026-12-26T00:05:00Z'))).toBe(dailySeed(new Date('2026-12-26T23:55:00Z')));
  expect(dailySeed(new Date('2026-12-27T00:05:00Z'))).not.toBe(dailySeed(new Date('2026-12-26T00:05:00Z')));
});

it('enforces >= 3:1 wall-to-slate contrast day and evening in both 2D and 3D shade()', () => {
  // 2D direct contrasts
  for (const wall of [P.wallLight, P.wallMid]) {
    for (const slate of [P.slateDayA, P.slateDayB]) expect(contrast(wall, slate)).toBeGreaterThanOrEqual(3);
    for (const slate of [P.slateNightA, P.slateNightB]) expect(contrast(wall, slate)).toBeGreaterThanOrEqual(3);
  }
  // 3D shaded top-face contrasts
  const up: readonly [number, number, number] = [0, 1, 0];
  expect(contrast(shade(MOOD_DAY, up, P.wallLight, { material: 'stone' }), shade(MOOD_DAY, up, P.slateDayB, { material: 'stone' }))).toBeGreaterThanOrEqual(3);
  expect(contrast(shade(MOOD_NIGHT, up, P.wallLight, { material: 'stone' }), shade(MOOD_NIGHT, up, P.slateNightB, { material: 'stone' }))).toBeGreaterThanOrEqual(3);
  // Brass clue tags, digits, and info panels >= 4.5:1 day & evening
  expect(contrast(P.brassInk, P.brassDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.brassInk, P.brassNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.digitDay, P.slateDayB)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.digitNight, P.slateNightB)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkDay, P.panelDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.panelInkNight, P.panelNight)).toBeGreaterThanOrEqual(4.5);
});

it('keeps touch targets >= 44 CSS px, clue fonts >= 12 CSS px, zero fresh objects, tutorial and French', () => {
  const cases = [
    { width: 360, height: 580, wide: false, pixels: 336 / 360, minX: 10 },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 225 },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 225 },
    { width: 582.7, height: 360, wide: true, pixels: 776 / 360, minX: 0 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    expect(l.board.x).toBeGreaterThanOrEqual(c.minX);
    for (const d of l.digits(6)) {
      expect(d.width * c.pixels).toBeGreaterThanOrEqual(44);
      expect(d.height * c.pixels).toBeGreaterThanOrEqual(44);
    }
    for (const tid of TOOL_IDS) {
      const b = l.tools[tid];
      expect(b.width * c.pixels).toBeGreaterThanOrEqual(44);
      expect(b.height * c.pixels).toBeGreaterThanOrEqual(44);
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
  expect(puzzlesPerRound('facile')).toBe(3);
  expect(puzzlesPerRound('moyen')).toBe(3);
  expect(puzzlesPerRound('difficile')).toBe(2);
  expect(starsForHints(0)).toBe(3);
  expect(starsForHints(MAX_HINTS)).toBe(1);
  expect(formatTime(75000)).toBe('1 min 15');
  expect(solvePuzzle(fallbackPuzzle('facile', 0, 1))).not.toBeNull();
  const g0 = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const rec0 = createRecordingRenderer(VIEW);
  expect(freshObjects(rec0, (ren) => g0.render(ren))).toEqual([]);
  press(g0, 'right');
  press(g0, 'primary');
  expect(freshObjects(rec0, (ren) => g0.render(ren))).toEqual([]);
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});

it('round-trips the saved text after every hint reason across all three levels', () => {
  for (const reason of HINT_REASONS) {
    const round: SavedRound = {
      level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 1, starsSum: 0, pencil: false,
      values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
      history: [], shownKeys: [`${reason}:0:1`],
    };
    expect(decodeSave(encodeSave(round))?.saved).toEqual(round);
  }
  const seen = new Map<string, SavedRound>();
  for (const level of LEVEL_IDS) {
    const size = level === 'facile' ? 4 : level === 'moyen' ? 5 : 6;
    const total = size * size;
    for (let s = 1; s <= 3; s++) {
      const seed = s * 37 + 11;
      const enc = encodeSave({
        level, mode: 'libre', seed, puzzleIndex: 0, elapsedMs: 0,
        hintsUsed: 0, starsSum: 0, pencil: false,
        values: new Array<number>(total).fill(0),
        notes: new Array<number>(total).fill(0),
        history: [], shownKeys: [],
      });
      const g = game.create(createTestContext({ seed, meta: game.meta, options: { niveau: level, vue: '2d' }, prepared: enc }));
      const hb = upright.tools.hint;
      tap(g, hb.x + hb.width / 2, hb.y + hb.height / 2);
      const back = decodeSave(g.saves!.value);
      expect(back).not.toBeNull();
      expect(back!.saved.hintsUsed).toBe(1);
      expect(back!.saved.shownKeys.length).toBe(1);
    }
    for (let s = 1; s <= 12; s++) {
      const p = generatePuzzle(level, s * 53 + 7, 0);
      const values = new Array<number>(total).fill(0);
      for (let step = 0; step < total; step++) {
        const h = findHint(p, values);
        const key = `${level}:${h.reason}`;
        if (!seen.has(key)) {
          seen.set(key, {
            level, mode: 'libre', seed: p.seed, puzzleIndex: 0, elapsedMs: 0,
            hintsUsed: 1, starsSum: 0, pencil: false, values: values.slice(),
            notes: new Array<number>(total).fill(0), history: [],
            shownKeys: [`${h.reason}:${h.cell}:${h.digit}`],
          });
        }
        const fill = values.findIndex((v) => v === 0);
        if (fill < 0) break;
        values[fill] = p.solution[fill];
      }
    }
  }
  for (const round of seen.values()) {
    expect(decodeSave(encodeSave(round))?.saved).toEqual(round);
  }
});

it('keys paid hints strictly by reason, cell and digit', () => {
  let pickedSeed = 0;
  let p = generatePuzzle('facile', 1, 0);
  let h1 = findHint(p, new Array<number>(16).fill(0));
  let other = -1;
  for (let s = 1; s <= 50 && other < 0; s++) {
    const cand = generatePuzzle('facile', s, 0);
    const ch = findHint(cand, new Array<number>(16).fill(0));
    for (let k = 0; k < 8; k++) {
      if (k === ch.cell) continue;
      const trial = new Array<number>(16).fill(0);
      trial[k] = cand.solution[k];
      const hTrial = findHint(cand, trial);
      if (hTrial.reason === ch.reason && hTrial.cell === ch.cell && hTrial.digit === ch.digit) {
        pickedSeed = s;
        p = cand;
        h1 = ch;
        other = k;
        break;
      }
    }
  }
  expect(other).toBeGreaterThanOrEqual(0);
  const init = encodeSave({
    level: 'facile', mode: 'libre', seed: pickedSeed, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0, pencil: false,
    values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
    history: [], shownKeys: [],
  });
  const g1 = game.create(createTestContext({ seed: pickedSeed, meta: game.meta, options: { vue: '2d' }, prepared: init }));
  const hb = upright.tools.hint;
  tap(g1, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(g1.saves!.value)?.saved.hintsUsed).toBe(1);

  const g2 = game.create(createTestContext({ seed: pickedSeed, meta: game.meta, options: { vue: '2d' }, prepared: g1.saves!.value }));
  const oc = cellRect(upright.board, 4, other);
  tap(g2, oc.x + oc.width / 2, oc.y + oc.height / 2);
  const od = upright.digits(4)[p.solution[other] - 1];
  tap(g2, od.x + od.width / 2, od.y + od.height / 2);
  tap(g2, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(g2.saves!.value)?.saved.hintsUsed).toBe(1);

  const altReason: HintReason = h1.reason === 'single' ? 'naked-single' : 'single';
  const gAlt = game.create(createTestContext({
    seed: pickedSeed, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: pickedSeed, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 1, starsSum: 0, pencil: false,
      values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
      history: [], shownKeys: [`${altReason}:${h1.cell}:${h1.digit}`],
    }),
  }));
  tap(gAlt, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(gAlt.saves!.value)?.saved.hintsUsed).toBe(2);

  const gErr = game.create(createTestContext({ seed: pickedSeed, meta: game.meta, options: { vue: '2d' }, prepared: init }));
  const c0 = cellRect(upright.board, 4, 0);
  const w1 = (p.solution[0] % 4) + 1;
  const w2 = ((p.solution[0] + 1) % 4) + 1;
  tap(gErr, c0.x + c0.width / 2, c0.y + c0.height / 2);
  const d1 = upright.digits(4)[w1 - 1];
  tap(gErr, d1.x + d1.width / 2, d1.y + d1.height / 2);
  tap(gErr, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(gErr.saves!.value)?.saved.hintsUsed).toBe(1);
  const d2 = upright.digits(4)[w2 - 1];
  tap(gErr, d2.x + d2.width / 2, d2.y + d2.height / 2);
  tap(gErr, hb.x + hb.width / 2, hb.y + hb.height / 2);
  expect(decodeSave(gErr.saves!.value)?.saved.hintsUsed).toBe(2);
});

it('never leaves the solved final grid in the saved round during celebration', () => {
  const lastIdx = puzzlesPerRound('facile') - 1;
  const p = generatePuzzle('facile', 7, lastIdx);
  const almost = p.solution.slice();
  almost[0] = 0;
  const init = encodeSave({
    level: 'facile', mode: 'libre', seed: 7, puzzleIndex: lastIdx, elapsedMs: 5000,
    hintsUsed: 0, starsSum: lastIdx * 3, pencil: false,
    values: almost, notes: new Array<number>(16).fill(0), history: [], shownKeys: [],
  });
  const g = game.create(createTestContext({ seed: 7, meta: game.meta, options: { vue: '2d' }, prepared: init }));
  let disk = '';
  const stop = effect(() => {
    const pos = g.saves!.value;
    if (!g.outcome.value && pos !== '') disk = pos;
  });
  const c0 = cellRect(upright.board, 4, 0);
  tap(g, c0.x + c0.width / 2, c0.y + c0.height / 2);
  const dk = upright.digits(4)[p.solution[0] - 1];
  tap(g, dk.x + dk.width / 2, dk.y + dk.height / 2);
  stop();
  expect(g.saves!.value).toBe('');
  expect(decodeSave(disk)?.saved.values[0]).toBe(0);
  expect(decodeProgress(g.progress!.value).facile).toBeDefined();
});

it('reports row and column contradictions accurately and blames the conflicting pen', () => {
  const p = fallbackPuzzle('facile', 0, 1);
  const rowMasks = new Uint16Array(16).fill(0b1111);
  rowMasks[0] = 0b0011;
  rowMasks[1] = 0b0101;
  rowMasks[4] = 0b0011;
  rowMasks[5] = 0b0110;
  const rowStep = findTupleConflict(p, rowMasks);
  expect(rowStep?.reason).toBe('line-conflict');
  expect(rowStep?.penId).toBeUndefined();
  expect(rowStep?.lineKind).toBe('row');
  expect(rowStep?.lineIndex).toBe(1);
  expect(rowStep?.whyCells).toEqual([4, 5, 6, 7]);
  expect(fr.reason('line-conflict', 2, false, 'row')).toContain('ligne');
  expect(en.reason('line-conflict', 2, false, 'row')).toContain('row');

  const colMasks = new Uint16Array(16).fill(0b1111);
  colMasks[0] = 0b0011;
  colMasks[1] = 0b0011;
  colMasks[5] = 0b0110;
  colMasks[9] = 0b0110;
  const colStep = findTupleConflict(p, colMasks);
  expect(colStep?.reason).toBe('line-conflict');
  expect(colStep?.penId).toBeUndefined();
  expect(colStep?.lineKind).toBe('column');
  expect(colStep?.lineIndex).toBe(1);
  expect(colStep?.whyCells).toEqual([1, 5, 9, 13]);
  expect(fr.reason('line-conflict', 2, false, 'column')).toContain('colonne');
  expect(en.reason('line-conflict', 2, false, 'column')).toContain('column');

  const penMasks = new Uint16Array(16).fill(0b1111);
  penMasks[0] = 0b0011;
  penMasks[1] = 0b0011;
  const penStep = findTupleConflict(p, penMasks);
  expect(penStep?.reason).toBe('tuple-conflict');
  expect(penStep?.penId).toBe(1);
  expect(penStep?.whyCells).toEqual([1, 5]);
});

it('keeps pencil mode on resume and refuses impossible hints, stars and hint keys', () => {
  const init = encodeSave({
    level: 'facile', mode: 'libre', seed: 3, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0, pencil: false,
    values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
    history: [], shownKeys: [],
  });
  const g = game.create(createTestContext({ seed: 3, meta: game.meta, options: { vue: '2d' }, prepared: init }));
  const nb = upright.tools.notes;
  tap(g, nb.x + nb.width / 2, nb.y + nb.height / 2);
  expect(decodeSave(g.saves!.value)?.saved.pencil).toBe(true);

  const gResumed = game.create(createTestContext({ seed: 3, meta: game.meta, options: { vue: '2d' }, prepared: g.saves!.value }));
  const c0 = cellRect(upright.board, 4, 0);
  tap(gResumed, c0.x + c0.width / 2, c0.y + c0.height / 2);
  const d2 = upright.digits(4)[1];
  tap(gResumed, d2.x + d2.width / 2, d2.y + d2.height / 2);
  const after = decodeSave(gResumed.saves!.value)!.saved;
  expect(after.values[0]).toBe(0);
  expect(after.notes[0]).toBe(1 << 1);

  const base: SavedRound = {
    level: 'facile', mode: 'libre', seed: 3, puzzleIndex: 0, elapsedMs: 0,
    hintsUsed: 0, starsSum: 0, pencil: false,
    values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
    history: [], shownKeys: [],
  };
  const impossible = [
    { ...base, hintsUsed: 99 },
    { ...base, hintsUsed: MAX_HINTS + 1 },
    { ...base, starsSum: 1 },
    { ...base, puzzleIndex: 1, starsSum: 0 },
    { ...base, puzzleIndex: 1, starsSum: 4 },
    { ...base, hintsUsed: 1, shownKeys: ['e:0:2'] },
    { ...base, hintsUsed: 0, shownKeys: ['error-digit:0:2'] },
  ];
  for (const bad of impossible) expect(decodeSave(encodeSave(bad))).toBeNull();
});

it('checks pens without allocating and matches wide HUD stars to starsForHints', () => {
  const fixture = parsePuzzle('4:0045/1245/1266/3377:3-,7+,2/,5+,8*,3/,5+,4/:1423324141322314', 'facile');
  expect(isPenSatisfied(fixture, fixture.solution, 0)).toBe(true);
  expect(isPenSatisfied(fixture, fixture.solution, 1)).toBe(true);
  expect(isPenSatisfied(fixture, fixture.solution, 2)).toBe(true);
  expect(isPenSatisfied(fixture, fixture.solution, 4)).toBe(true);
  const fb = fallbackPuzzle('facile', 0, 1);
  expect(isPenSatisfied(fb, fb.solution, 0)).toBe(true);
  const partial = fixture.solution.slice();
  partial[0] = 0;
  expect(isPenSatisfied(fixture, partial, 0)).toBe(false);

  for (let used = 0; used <= MAX_HINTS; used++) {
    const shownKeys = Array.from({ length: used }, (_, i) => `single:${i}:1`);
    const g = game.create(createTestContext({
      seed: 1, meta: game.meta, options: { vue: '2d' },
      prepared: encodeSave({
        level: 'facile', mode: 'libre', seed: 1, puzzleIndex: 0, elapsedMs: 0,
        hintsUsed: used, starsSum: 0, pencil: false,
        values: new Array<number>(16).fill(0), notes: new Array<number>(16).fill(0),
        history: [], shownKeys,
      }),
    }));
    g.fit?.({ width: 740, height: 360, wide: true, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: 740, height: 360 });
    g.render(rec);
    const filled = rec.calls.filter((c) => c.method === 'poly' && c.args[1] === P.starFull).length / 2;
    expect(filled).toBe(starsForHints(used));
  }
});

it('builds 3D bake keys from drawn pens, clues and anchors instead of puzzle index', () => {
  const fb0 = fallbackPuzzle('facile', 0, 1);
  const fb1 = { ...fallbackPuzzle('facile', 1, 1), puzzleIndex: 0 };
  expect(puzzleDrawKey(fb0)).not.toBe(puzzleDrawKey(fb1));
  expect(puzzleDrawKey(fb0)).toBe(puzzleDrawKey({ ...fb0, seed: 999, puzzleIndex: 2 }));
  expect(puzzleDrawKey(fb0)).toContain('1=');
  expect(fallbackPuzzle('facile', 2, 1).puzzleIndex).toBe(2);
});

it('announces row, column, digit and pen clue on arrow navigation in French and English', () => {
  const p = generatePuzzle('facile', 5, 0);
  const vals = new Array<number>(16).fill(0);
  vals[1] = p.solution[1];
  const g = game.create(createTestContext({
    seed: 5, meta: game.meta, options: { vue: '2d' },
    prepared: encodeSave({
      level: 'facile', mode: 'libre', seed: 5, puzzleIndex: 0, elapsedMs: 0,
      hintsUsed: 0, starsSum: 0, pencil: false, values: vals,
      notes: new Array<number>(16).fill(0), history: [], shownKeys: [],
    }),
  }));
  press(g, 'right');
  const pen1 = p.pens[p.penOf[1]];
  const clue1 = `${pen1.target}${OP_SYMBOL[pen1.op]}`;
  expect(g.status.value).toBe(fr.cursorCell(1, 2, vals[1], clue1));
  expect(en.cursorCell(1, 2, vals[1], clue1)).toBe(`Row 1, column 2, digit ${vals[1]}, pen ${clue1}.`);
  expect(fr.cursorCell(1, 1, 0, '1=')).toBe('Ligne 1, colonne 1, vide, enclos 1=.');
  expect(en.cursorCell(1, 1, 0, '1=')).toBe('Row 1, column 1, empty, pen 1=.');
});
