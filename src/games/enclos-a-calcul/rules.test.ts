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
  findHint, generatePuzzle, isSolved, LEVEL_IDS, MAX_HINTS, measureDifficulty, parsePuzzle,
  puzzlesPerRound, recordBest, solvePuzzle, starsForHints, tutorialPuzzle,
} from './rules';
import { formatTime, texts } from './texts';
import { contrast, P } from './view2d';
import { MOOD_DAY, MOOD_NIGHT } from './view3d';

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
    hintsUsed: 0, starsSum: 0, values: new Array<number>(16).fill(0),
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
  const saved = {
    level: 'moyen' as const, mode: 'libre' as const, seed: 42, puzzleIndex: 1,
    elapsedMs: 65000, hintsUsed: 1, starsSum: 3,
    values: new Array<number>(25).fill(0), notes: new Array<number>(25).fill(0),
    history: [[{ cell: 0, prevVal: 0, prevNote: 0 }]], shownKeys: ['e:0:2'],
  };
  saved.values[0] = 3;
  saved.notes[1] = 5;
  const enc = encodeSave(saved);
  expect(decodeSave(enc)?.saved).toEqual(saved);
  expect(decodeProgress(recordBest('', 'difficile', 6, 120000)).difficile).toEqual({ stars: 6, ms: 120000 });
  for (const bad of ['', 'bad', '1|__proto__|l|1|0|0|0|0|||', '1|constructor|j|1|0|0|0|0|||', enc.slice(0, enc.lastIndexOf('|'))]) {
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
