import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import { GLYPH_COUNT, GLYPHS, glyphSignature } from './glyphs';
import game from './index';
import { cellMetrics, layoutOf, SPACE_UNIT, upright, VIEW } from './layout';
import {
  ALPHA_SIZE, applyHint, assignLetter, buildMessage, checkPairs, createMessageState, dailySeed, decodeProgress,
  decodeSave, encodeSave, eraseSym, findBestHint, isMessageSolved, makeDerangement, MESSAGES_PER_ROUND, mulberry32,
  nextEmptySym, plainStringOf, recordBest, undoEdit, wrapMessage,
} from './rules';
import { SENTENCES_EN, SENTENCES_FR } from './sentences';
import { formatTime, texts } from './texts';
import { contrast, P } from './view2d';

function polyArea(pts: readonly number[]): number {
  let sum = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
  }
  return Math.abs(sum) * 0.5;
}

it('validates all 160 French and English sentences', () => {
  expect(SENTENCES_FR.length).toBe(80);
  expect(SENTENCES_EN.length).toBe(80);
  const allSeen = new Set<string>();
  for (const list of [SENTENCES_FR, SENTENCES_EN]) {
    for (const entry of list) {
      const plain = plainStringOf(entry.text);
      expect(plain.length, entry.text).toBeGreaterThanOrEqual(22);
      expect(plain.length, entry.text).toBeLessThanOrEqual(44);
      const counts = new Map<string, number>();
      for (const ch of plain) counts.set(ch, (counts.get(ch) ?? 0) + 1);
      expect(counts.size, entry.text).toBeGreaterThanOrEqual(10);
      expect(Math.max(...counts.values()), entry.text).toBeGreaterThanOrEqual(4);
      expect(entry.comment.length, entry.comment).toBeLessThanOrEqual(60);
      expect(allSeen.has(plain), entry.text).toBe(false);
      allSeen.add(plain);
      // Verify upright 10-col wrap keeps every word uncut.
      const rows = wrapMessage(
        [...entry.text].map((ch) => ({ sym: ch === ' ' ? -1 : 0, plain: ch === ' ' ? -1 : 0, ch })),
        10,
      );
      for (const row of rows) expect(row.cells.length).toBeLessThanOrEqual(10);
    }
  }
});

it('builds cipher derangements with no letter mapped to itself', () => {
  for (let seed = 1; seed <= 100; seed++) {
    const cipher = makeDerangement(mulberry32(seed));
    expect(cipher.length).toBe(ALPHA_SIZE);
    expect(new Set(cipher).size).toBe(ALPHA_SIZE);
    for (let i = 0; i < ALPHA_SIZE; i++) expect(cipher[i]).not.toBe(i);
  }
});

it('produces identical daily cipher for a day and changes the next day', () => {
  const day1a = dailySeed(new Date('2026-12-26T01:00:00Z'));
  const day1b = dailySeed(new Date('2026-12-26T23:55:00Z'));
  const day2 = dailySeed(new Date('2026-12-27T00:05:00Z'));
  expect(day1a).toBe(day1b);
  expect(day2).not.toBe(day1a);
  expect(buildMessage('fr', day1a, 0).sentence).toBe(buildMessage('fr', day1b, 0).sentence);
});

it('writes, moves, erases and undoes 200 random steps back to the exact start', () => {
  const st = createMessageState('libre', 'fr', 'difficile', 42, 0);
  const startPairs = st.pairs.slice();
  const rng = mulberry32(999);
  const syms = st.message.usedSyms;
  /** The pairs before each edit: what an undo must give back. */
  const before: number[][] = [];
  for (let i = 0; i < 200; i++) {
    const roll = rng();
    const sym = syms[Math.floor(rng() * syms.length)];
    const pairs = [...st.pairs];
    if (roll < 0.72) {
      const letter = Math.floor(rng() * ALPHA_SIZE);
      const r = assignLetter(st, sym, letter);
      if (r.kind !== 'assigned') continue;
      before.push(pairs);
      if (r.solved) break;
    } else if (eraseSym(st, sym)) {
      before.push(pairs);
    }
  }
  expect(before.length).toBeGreaterThan(100);
  while (st.history.length > 0) {
    undoEdit(st);
    expect(st.pairs).toEqual(before.pop());
  }
  // The history has a limit; a shorter one goes back to the start.
  const short = createMessageState('libre', 'fr', 'difficile', 42, 0);
  for (let i = 0; i < 20; i++) assignLetter(short, syms[Math.floor(rng() * syms.length)], Math.floor(rng() * ALPHA_SIZE));
  while (short.history.length > 0) undoEdit(short);
  expect(short.pairs).toEqual(startPairs);
});

it('round-trips saves strictly and refuses damaged strings', () => {
  const st = createMessageState('jour', 'en', 'moyen', 1234, 1, 140);
  const free = st.message.usedSyms.find((s) => !st.locked[s])!;
  assignLetter(st, free, (st.message.plainOf[free] + 1) % ALPHA_SIZE);
  const enc = encodeSave(st);
  const dec = decodeSave(enc);
  expect(dec).not.toBeNull();
  expect(dec!.mode).toBe('jour');
  expect(dec!.lang).toBe('en');
  expect(dec!.level).toBe('moyen');
  expect(dec!.msgIndex).toBe(1);
  expect(dec!.score).toBe(140);
  expect(dec!.pairs).toEqual(st.pairs);
  expect(dec!.history).toEqual(st.history);

  expect(decodeProgress(recordBest('', 'facile', 420)).facile).toBe(420);
  expect(decodeProgress(recordBest(recordBest('', 'facile', 420), 'facile', 300)).facile).toBe(420);

  for (const bad of [
    '',
    'bad',
    '1|j|e|constructor|a|0|3|3|0||--------------------------|',
    '1|__proto__|e|f|a|0|3|3|0||--------------------------|',
    '1|l|f|f|a|9|3|3|0||--------------------------|',
    enc.slice(0, -2),
  ]) {
    expect(decodeSave(bad)).toBeNull();
  }
});

it('always gives a right hint and never picks a pair that is already right', () => {
  for (const level of ['facile', 'moyen', 'difficile'] as const) {
    const st = createMessageState('libre', 'fr', level, 17, 0);
    for (let k = 0; k < 3; k++) {
      const h = findBestHint(st);
      expect(h).not.toBeNull();
      expect(st.pairs[h!.sym]).not.toBe(st.message.plainOf[h!.sym]);
      expect(h!.letter).toBe(st.message.plainOf[h!.sym]);
      applyHint(st);
      expect(st.pairs[h!.sym]).toBe(h!.letter);
    }
    expect(st.hintsLeft).toBe(0);
    expect(isMessageSolved(st)).toBe(false);
  }
});

it('keeps all 26 glyph stroke definitions pairwise distinct', () => {
  expect(GLYPHS.length).toBe(GLYPH_COUNT);
  expect(GLYPH_COUNT).toBe(26);
  const sigs = new Set<string>();
  for (let i = 0; i < GLYPH_COUNT; i++) sigs.add(glyphSignature(i));
  expect(sigs.size).toBe(GLYPH_COUNT);
});

it('keeps layout inside bounds, 44 px keys, 12 px text, contrasts, tutorial and French style', () => {
  const cases = [
    { width: 360, height: 556, wide: false, pixels: 1, minX: 0, checkHelp: false, checkShare: false },
    { width: 740, height: 360, wide: true, pixels: 1, minX: 240, checkHelp: true, checkShare: false },
    { width: 639, height: 360, wide: true, pixels: 320 / 360, minX: 225, checkHelp: true, checkShare: false },
    { width: 640, height: 360, wide: true, pixels: 2, minX: 148, checkHelp: true, checkShare: true },
    { width: 576, height: 360, wide: true, pixels: 1280 / 576, minX: 133, checkHelp: true, checkShare: true },
    { width: 480, height: 360, wide: true, pixels: 1024 / 480, minX: 138, checkHelp: true, checkShare: true },
    { width: 583, height: 360, wide: true, pixels: 776 / 360, minX: 138, checkHelp: true, checkShare: true },
    { width: 484, height: 360, wide: true, pixels: 744 / 360, minX: 143, checkHelp: true, checkShare: true },
    { width: 432, height: 360, wide: true, pixels: 1, minX: 0, checkHelp: false, checkShare: false },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } }, true);
    expect(l.strip.x).toBeGreaterThanOrEqual(c.minX);
    expect(l.strip.x + l.strip.width).toBeLessThanOrEqual(c.width);
    expect(l.kbd.x).toBeGreaterThanOrEqual(0);
    expect(l.kbd.x + l.kbd.width).toBeLessThanOrEqual(c.width);
    expect(l.wheel.r * 2).toBeGreaterThanOrEqual(34);
    if (c.checkHelp) {
      expect(l.strip.x + l.strip.width).toBeLessThanOrEqual(c.width - 60 / c.pixels);
    }
    if (c.checkShare) {
      expect(polyArea(l.field) / (c.width * c.height)).toBeGreaterThanOrEqual(0.45);
    }
    if (c.width === 360 || c.width >= 639) {
      for (const k of l.keys) {
        expect(k.width * c.pixels).toBeGreaterThanOrEqual(44);
        expect(k.height * c.pixels).toBeGreaterThanOrEqual(44);
      }
      for (const b of Object.values(l.buttons)) expect(b.height * c.pixels).toBeGreaterThanOrEqual(44);
    }
    const g = game.create(createTestContext({ seed: 5, meta: game.meta, options: { niveau: 'difficile', vue: '2d' } }));
    g.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    g.render({ ...rec, pixels: c.pixels } as Renderer);
    for (const call of rec.calls) if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
  }

  // Upright strip uses the recovered top height so 5 and 6 rows remain large and clear.
  const up = layoutOf({ width: 360, height: 556, wide: false, over: { left: 0, right: 0 } }, false);
  expect(up.strip.width / up.width).toBeGreaterThanOrEqual(0.94);
  expect(cellMetrics(up.strip, 5, 10).cellH).toBeGreaterThanOrEqual(48);
  expect(cellMetrics(up.strip, 6, 10).cellH).toBeGreaterThanOrEqual(40);

  // Desktop/tablet undo button is wide enough for "Annuler" with comfortable margin.
  const desk = layoutOf({ width: 576, height: 360, wide: true, over: { left: 0, right: 0 } }, false);
  expect(desk.buttons.undo.width).toBeGreaterThanOrEqual(120);

  expect(contrast(P.inkSignNight, P.paperNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.inkHandNight, P.paperNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.inkSignDay, P.paperDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.inkHandDay, P.paperDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.ivoryInk, P.ivoryNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.ivoryInkUsed, P.ivoryUsedNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.ivoryInk, P.ivoryDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.ivoryInkUsed, P.ivoryUsedDay)).toBeGreaterThanOrEqual(4.5);
  expect(testTheme.dark).toBe(false);
  expect(darkTestTheme.dark).toBe(true);
  expect(formatTime(45_000)).toBe('45 s');
  expect(formatTime(125_000)).toBe('2 min 05');
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);

  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  press(g, 'right');
  tap(g, 180, 200);
  advance(g, 0.2);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
});

it('cleans undo history on hint and survives 300 random rounds saved and read back', () => {
  const repro = createMessageState('libre', 'fr', 'difficile', 42, 0);
  const hint = findBestHint(repro)!;
  const other = repro.message.usedSyms.find((s) => s !== hint.sym)!;
  expect(assignLetter(repro, other, hint.letter).kind).toBe('assigned');
  expect(eraseSym(repro, other)).toBe(true);
  expect(applyHint(repro)?.letter).toBe(hint.letter);
  undoEdit(repro);
  expect(repro.pairs[hint.sym]).toBe(hint.letter);
  expect(repro.pairs[other]).toBe(-1);
  expect(repro.pairs.filter((l) => l === hint.letter).length).toBe(1);
  expect(decodeSave(encodeSave(repro))).not.toBeNull();

  const rng = mulberry32(2026);
  const levels = ['facile', 'moyen', 'difficile'] as const;
  const langs = ['fr', 'en'] as const;
  const noDup = (pairs: readonly number[]) => {
    const seen = new Set<number>();
    for (const p of pairs) {
      if (p < 0) continue;
      expect(seen.has(p)).toBe(false);
      seen.add(p);
    }
  };
  for (let roundIdx = 0; roundIdx < 300; roundIdx++) {
    const st = createMessageState('libre', langs[roundIdx % 2], levels[roundIdx % 3], roundIdx + 1, roundIdx % MESSAGES_PER_ROUND);
    const syms = st.message.usedSyms;
    for (let step = 0; step < 20; step++) {
      if (st.msgWon) break;
      const roll = rng();
      const sym = syms[Math.floor(rng() * syms.length)];
      if (roll < 0.4) assignLetter(st, sym, Math.floor(rng() * ALPHA_SIZE));
      else if (roll < 0.55) eraseSym(st, sym);
      else if (roll < 0.72) undoEdit(st);
      else if (roll < 0.86) applyHint(st);
      else checkPairs(st);
      st.elapsedMs += Math.floor(rng() * 5000);
      noDup(st.pairs);
      const dec = decodeSave(encodeSave(st));
      expect(dec).not.toBeNull();
      noDup(dec!.pairs);
      expect(dec!.pairs).toEqual(st.pairs);
      expect(dec!.locked).toEqual(st.locked);
      expect(dec!.wrong).toEqual(st.wrong);
      expect(dec!.history).toEqual(st.history);
      expect(dec!.hintsLeft).toBe(st.hintsLeft);
      expect(dec!.checksLeft).toBe(st.checksLeft);
      expect(dec!.score).toBe(st.score);
      expect(dec!.elapsedMs).toBe(st.elapsedMs);
      expect(dec!.msgWon).toBe(isMessageSolved(st));
    }
  }
});

it('saves a solved message until Next and clears the save after the third', () => {
  const almost = createMessageState('libre', 'fr', 'facile', 42, 0, 0);
  const last = almost.message.usedSyms.find((s) => !almost.locked[s])!;
  for (const s of almost.message.usedSyms) {
    if (s !== last && !almost.locked[s]) almost.pairs[s] = almost.message.plainOf[s];
  }
  const g = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(almost), options: { vue: '2d' } }));
  const k = upright.keys[almost.message.plainOf[last]];
  tap(g, k.x + k.width / 2, k.y + k.height / 2);
  expect(g.status.value).toBe(texts.msgSolved(1, MESSAGES_PER_ROUND));
  expect(g.saves!.value).not.toBe('');

  const g2 = game.create(createTestContext({ meta: game.meta, prepared: g.saves!.value, options: { vue: '2d' } }));
  expect(g2.status.value).toBe(texts.msgSolved(1, MESSAGES_PER_ROUND));
  expect(g2.score.value).toBe(g.score.value);
  expect(g2.saves!.value).not.toBe('');
  const nb = upright.nextBtn;
  tap(g2, nb.x + nb.width / 2, nb.y + nb.height / 2);
  expect(g2.status.value).toBe(texts.start);
  expect(g2.score.value).toBe(g.score.value);
  expect(decodeSave(g2.saves!.value)!.msgIndex).toBe(1);

  const almost3 = createMessageState('libre', 'fr', 'facile', 42, MESSAGES_PER_ROUND - 1, g2.score.value!);
  const last3 = almost3.message.usedSyms.find((s) => !almost3.locked[s])!;
  for (const s of almost3.message.usedSyms) {
    if (s !== last3 && !almost3.locked[s]) almost3.pairs[s] = almost3.message.plainOf[s];
  }
  const g3 = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(almost3), options: { vue: '2d' } }));
  const k3 = upright.keys[almost3.message.plainOf[last3]];
  tap(g3, k3.x + k3.width / 2, k3.y + k3.height / 2);
  expect(g3.outcome.value?.result).toBe('won');
  expect(g3.saves!.value).toBe('');
});

it('keeps the paper clear of the 296x165 upper-left band on wide screens', () => {
  for (const [sw, sh] of [[1280, 1000], [1280, 960], [1024, 768], [1280, 800], [1280, 720]] as const) {
    const pixels = (sh - 24) / 360;
    const w = (sw - 24) / pixels;
    const l = layoutOf({ width: w, height: 360, wide: true, over: { left: 0, right: 0 } }, true);
    expect(l.strip.x * pixels >= 296 || l.strip.y * pixels >= 165, `${sw}x${sh}`).toBe(true);
    expect(l.strip.x + l.strip.width).toBeLessThanOrEqual(w);
  }
  const l432 = layoutOf({ width: 432, height: 360, wide: true, over: { left: 0, right: 0 } }, true);
  expect(l432.strip.x * (1000 / 432)).toBeGreaterThanOrEqual(296);
  expect(l432.strip.x + l432.strip.width).toBeLessThanOrEqual(432);
});

it('refuses writing with a locked sign chosen and ignores taps far on blank paper', () => {
  const st = createMessageState('libre', 'fr', 'facile', 5, 0, 0);
  const lockedSym = st.message.usedSyms.find((s) => st.locked[s])!;
  const unused = Array.from({ length: ALPHA_SIZE }, (_, i) => i).find((l) => !st.pairs.includes(l))!;
  const rows = wrapMessage(st.message.cells, upright.cols);
  const maxRowLen = rows.reduce((m, rw) => Math.max(m, rw.cells.length), 1);
  const { cellW, cellH, startY } = cellMetrics(upright.strip, rows.length, maxRowLen);
  let lockedPt: { x: number; y: number } | null = null;
  const centers: { x: number; y: number }[] = [];
  for (let r = 0; r < rows.length; r++) {
    let units = 0;
    for (const cell of rows[r].cells) units += cell.ch === ' ' ? SPACE_UNIT : 1;
    let left = upright.strip.x + (upright.strip.width - units * cellW) / 2;
    for (const cell of rows[r].cells) {
      const cx = left + 0.5 * cellW;
      const cy = startY + r * cellH + 0.5 * cellH;
      left += (cell.ch === ' ' ? SPACE_UNIT : 1) * cellW;
      if (cell.sym < 0) continue;
      centers.push({ x: cx, y: cy });
      if (cell.sym === lockedSym && !lockedPt) lockedPt = { x: cx, y: cy };
    }
  }
  expect(lockedPt).not.toBeNull();
  const g = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(st), options: { vue: '2d' } }));
  tap(g, lockedPt!.x, lockedPt!.y);
  expect(g.status.value).toBe(texts.lockedSym);
  const uk = upright.keys[unused];
  tap(g, uk.x + uk.width / 2, uk.y + uk.height / 2);
  expect(g.status.value).toBe(texts.lockedSym);
  expect(decodeSave(g.saves!.value)!.pairs).toEqual(st.pairs);

  let blankPt: { x: number; y: number } | null = null;
  for (let y = upright.strip.y + 4; y < upright.strip.y + upright.strip.height - 4 && !blankPt; y += 6) {
    for (let x = upright.strip.x + 4; x < upright.strip.x + upright.strip.width - 4; x += 6) {
      if (centers.every((c) => Math.hypot((c.x - x) / cellW, (c.y - y) / cellH) > 0.75)) {
        blankPt = { x, y };
        break;
      }
    }
  }
  expect(blankPt).not.toBeNull();
  const g2 = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(st), options: { vue: '2d' } }));
  tap(g2, blankPt!.x, blankPt!.y);
  expect(g2.status.value).toBe(texts.resumed);
});

it('keeps checks free on empty board and persists wrong marks and elapsed time', () => {
  const st = createMessageState('libre', 'fr', 'difficile', 19, 0, 0);
  expect(checkPairs(st)).toBe(-2);
  expect(st.checksLeft).toBe(1);

  const g = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(st), options: { vue: '2d' } }));
  const cb = upright.buttons.check;
  tap(g, cb.x + cb.width / 2, cb.y + cb.height / 2);
  expect(g.status.value).toBe(texts.nothingCheck);
  expect(decodeSave(g.saves!.value)!.checksLeft).toBe(1);

  const sym = nextEmptySym(st);
  const wrongLetter = (st.message.plainOf[sym] + 1) % ALPHA_SIZE;
  const wk = upright.keys[wrongLetter];
  tap(g, wk.x + wk.width / 2, wk.y + wk.height / 2);
  tap(g, cb.x + cb.width / 2, cb.y + cb.height / 2);
  expect(g.status.value).toBe(texts.checkWrong(1));
  advance(g, 12);
  g.dispose?.();
  const saved = decodeSave(g.saves!.value);
  expect(saved).not.toBeNull();
  expect(saved!.checksLeft).toBe(0);
  expect(saved!.wrong[sym]).toBe(true);
  expect(saved!.elapsedMs).toBeGreaterThanOrEqual(12_000);

  const g2 = game.create(createTestContext({ meta: game.meta, prepared: g.saves!.value, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  g2.render(rec);
  expect(rec.calls.some((c) => c.method === 'text' && c.args[0] === formatTime(saved!.elapsedMs))).toBe(true);
});
