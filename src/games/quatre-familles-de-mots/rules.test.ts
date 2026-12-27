import { expect, it } from 'vitest';
import {
  advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme,
  frenchFaults, freshObjects, press, tap, testTheme,
} from '../../core/testing';
import type { Renderer } from '../../gl/types';
import game from './index';
import { bannerRect, layoutOf, slotRect, upright, VIEW } from './layout';
import {
  applyHint, BOARDS_PER_LEVEL, BOARDS_PER_ROUND, boardsFor, countPartitions, createBoardState,
  currentBoardStars, dailySeed, decodeProgress, decodeSave, encodeSave, hintPairOf, MAX_SEALS,
  MAX_WORD_CHARS, mulberry32, normalizeWord, recordBoardStars, remainingWordIndices,
  shuffleRemaining, submitSelection, summarizeProgress, toggleWord, undoSelection,
} from './rules';
import { texts } from './texts';
import { contrast, P, TIER_COLORS } from './view2d';
import { BOARDS_EN, BOARDS_FR } from './words';

function polyArea(pts: readonly number[]): number {
  let sum = 0;
  const n = pts.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sum += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1];
  }
  return Math.abs(sum) * 0.5;
}

it('validates all 60 boards for shape, lengths, duplicates, declared decoys and exact-cover uniqueness', () => {
  expect(BOARDS_FR.length).toBe(30);
  expect(BOARDS_EN.length).toBe(30);
  const easyFrWords = new Set<string>();
  const easyEnWords = new Set<string>();

  for (const [lang, list] of [['fr', BOARDS_FR], ['en', BOARDS_EN]] as const) {
    const counts = { facile: 0, moyen: 0, difficile: 0 };
    const ids = new Set<string>();
    for (const board of list) {
      expect(ids.has(board.id), board.id).toBe(false);
      ids.add(board.id);
      counts[board.level]++;
      expect(board.families.length, board.id).toBe(4);
      const seen = new Set<string>();
      const tiers = new Set<number>();
      let hasTrap = false;

      for (let f = 0; f < 4; f++) {
        const fam = board.families[f];
        expect(fam.title.length, `${board.id}:${fam.title}`).toBeGreaterThan(2);
        expect(fam.title.length, `${board.id}:${fam.title}`).toBeLessThanOrEqual(42);
        tiers.add(fam.tier);
        expect(fam.words.length, `${board.id}:${f}`).toBe(4);
        for (const word of fam.words) {
          expect([...word.text].length, `${board.id}:${word.text}`).toBeGreaterThanOrEqual(2);
          expect([...word.text].length, `${board.id}:${word.text}`).toBeLessThanOrEqual(MAX_WORD_CHARS);
          expect(word.text.includes(' '), `${board.id}:${word.text}`).toBe(false);
          const norm = normalizeWord(word.text);
          expect(seen.has(norm), `dup ${board.id}:${word.text}`).toBe(false);
          seen.add(norm);
          if (board.level === 'facile') {
            if (lang === 'fr') easyFrWords.add(word.text);
            else easyEnWords.add(word.text);
          }
          if (word.also) {
            expect(word.also.length, `${board.id}:${word.text}`).toBeGreaterThan(0);
            hasTrap = true;
            for (const other of word.also) {
              expect(other).toBeGreaterThanOrEqual(0);
              expect(other).toBeLessThanOrEqual(3);
              expect(other).not.toBe(f);
            }
          }
        }
      }
      expect(seen.size, board.id).toBe(16);
      expect(tiers.size, board.id).toBe(4);
      if (board.level === 'difficile') expect(hasTrap, `${board.id} must declare a trap`).toBe(true);
      expect(countPartitions(board), `${board.id} exact cover must be unique`).toBe(1);
    }
    expect(counts.facile).toBe(BOARDS_PER_LEVEL);
    expect(counts.moyen).toBe(BOARDS_PER_LEVEL);
    expect(counts.difficile).toBe(BOARDS_PER_LEVEL);
  }
  // Ensure no identical >=3-letter word leaks across FR & EN Easy boards (bothLanguages.test.ts).
  for (const w of easyEnWords) {
    if ([...w].length >= 3) expect(easyFrWords.has(w), `shared easy word ${w}`).toBe(false);
  }
});

it('detects one-away, misses, free duplicates, auto-completes 4th family, and handles hints & stars', () => {
  const st = createBoardState('libre', 'fr', 'difficile', 42, 0);
  // Pick 3 from family 0 and 1 from family 1 -> one-away, costs 1 seal.
  toggleWord(st, 0); toggleWord(st, 1); toggleWord(st, 2); toggleWord(st, 4);
  const r1 = submitSelection(st);
  expect(r1.kind).toBe('one-away');
  expect(st.sealsLeft).toBe(MAX_SEALS - 1);

  // Submit exact same 4 words in reversed order -> duplicate, 0 seals lost!
  st.selected = [];
  toggleWord(st, 4); toggleWord(st, 2); toggleWord(st, 1); toggleWord(st, 0);
  const rDup = submitSelection(st);
  expect(rDup.kind).toBe('duplicate');
  expect(st.sealsLeft).toBe(MAX_SEALS - 1);

  // Pick 2 from family 2 and 2 from family 3 -> miss, costs 1 seal.
  st.selected = [];
  toggleWord(st, 8); toggleWord(st, 9); toggleWord(st, 12); toggleWord(st, 13);
  expect(submitSelection(st).kind).toBe('miss');
  expect(st.sealsLeft).toBe(MAX_SEALS - 2);

  // Hint costs 1 star and links 2 words from an unsolved family.
  const beforeStars = currentBoardStars(st.sealsLeft, st.hintsUsed);
  const h = applyHint(st);
  expect(h.kind).toBe('hinted');
  expect(currentBoardStars(st.sealsLeft, st.hintsUsed)).toBe(beforeStars - 1);

  // Solve 3 families; 4th resolves automatically.
  for (const f of [0, 1, 2]) {
    st.selected = [];
    for (let k = 0; k < 4; k++) toggleWord(st, f * 4 + k);
    const rs = submitSelection(st);
    expect(rs.kind).toBe('solved');
  }
  expect(st.boardWon).toBe(true);
  expect(st.solvedMask).toBe(15);
  expect(st.solvedOrder.length).toBe(4);
});

it('keeps random-quartet guesser win rate far below 1/3', () => {
  const rng = mulberry32(2026);
  let wins = 0;
  const trials = 400;
  for (let t = 0; t < trials; t++) {
    const st = createBoardState('libre', 'fr', 'facile', t + 1, 0);
    while (!st.boardWon && !st.boardLost) {
      const rem = remainingWordIndices(st);
      const picks = new Set<number>();
      while (picks.size < 4) picks.add(rem[Math.floor(rng() * rem.length)]);
      st.selected = [...picks];
      submitSelection(st);
    }
    if (st.boardWon) wins++;
  }
  expect(wins / trials).toBeLessThan(0.05);
});

it('round-trips saves and progress strictly and rejects damaged or prototype-key strings', () => {
  const b0 = createBoardState('jour', 'en', 'moyen', 1234, 0);
  toggleWord(b0, 8); toggleWord(b0, 9); toggleWord(b0, 10); toggleWord(b0, 11);
  submitSelection(b0); // solve family 2 first
  toggleWord(b0, 0); toggleWord(b0, 1); toggleWord(b0, 2); toggleWord(b0, 3);
  submitSelection(b0); // solve family 0 second
  toggleWord(b0, 4); toggleWord(b0, 5); toggleWord(b0, 6); toggleWord(b0, 12);
  submitSelection(b0); // wrong guess
  applyHint(b0);
  shuffleRemaining(b0, mulberry32(99));
  for (const i of [...b0.selected]) toggleWord(b0, i); // a miss keeps the four words picked
  toggleWord(b0, 14); toggleWord(b0, 13); // non-sorted selection order
  b0.elapsedMs = 4567;
  const enc = encodeSave(b0);
  const dec = decodeSave(enc);
  expect(dec).not.toBeNull();
  expect(dec!.mode).toBe('jour');
  expect(dec!.lang).toBe('en');
  expect(dec!.level).toBe('moyen');
  expect(dec!.solvedOrder).toEqual([2, 0]);
  expect(dec!.selected).toEqual([14, 13]);
  expect(dec!.sealsLeft).toBe(b0.sealsLeft);
  expect(dec!.hintsUsed).toBe(b0.hintsUsed);
  expect(dec!.hintMask).toBe(b0.hintMask);
  expect(dec!.order).toEqual(b0.order);
  expect(dec!.tried).toEqual(b0.tried);
  expect(dec!.elapsedMs).toBe(4567);
  expect(encodeSave(dec!)).toBe(enc);
  expect(undoSelection(dec!)).toBe(dec!.words[13].text);
  expect(dec!.selected).toEqual([14]);

  // Saving board 1 keeps board 0's earned stars and produces the same final rating.
  const b1 = createBoardState('libre', 'fr', 'facile', 5, 1, 0);
  const saveB1 = encodeSave(b1);
  expect(decodeSave(saveB1)!.board0Stars).toBe(0);
  expect(decodeSave(encodeSave(createBoardState('libre', 'fr', 'facile', 5, 1, 3)))!.board0Stars).toBe(3);
  const g1 = game.create(createTestContext({ meta: game.meta, prepared: saveB1, options: { vue: '2d' } }));
  const stPlay = decodeSave(saveB1)!;
  for (let f = 0; f < 3; f++) {
    const rem = remainingWordIndices(stPlay);
    for (let k = 0; k < 4; k++) {
      const pos = rem.indexOf(f * 4 + k);
      const r = slotRect(upright, stPlay.solvedOrder.length, pos);
      tap(g1, r.x + r.width / 2, r.y + r.height / 2);
      toggleWord(stPlay, f * 4 + k);
    }
    const sb = upright.buttons.submit;
    tap(g1, sb.x + sb.width / 2, sb.y + sb.height / 2);
    submitSelection(stPlay);
  }
  const lastTitle = stPlay.board.families[stPlay.solvedOrder[3]].title;
  expect(g1.outcome.value?.result).toBe('won');
  expect(g1.outcome.value?.message).toBe(texts.won(2, 0, lastTitle));

  // Saving a won board 0 preserves board0Stars.
  const won0 = createBoardState('libre', 'fr', 'facile', 5, 0);
  applyHint(won0);
  applyHint(won0);
  for (const f of [0, 1, 2]) {
    won0.selected = [f * 4, f * 4 + 1, f * 4 + 2, f * 4 + 3];
    submitSelection(won0);
  }
  won0.board0Stars = currentBoardStars(won0.sealsLeft, won0.hintsUsed);
  const won0Enc = encodeSave(won0);
  expect(decodeSave(won0Enc)!.board0Stars).toBe(1);

  const p1 = recordBoardStars('', 'fr', 'facile', 2, 3);
  const p2 = recordBoardStars(p1, 'fr', 'facile', 2, 1);
  expect(summarizeProgress(decodeProgress(p2), 'fr').stars).toBe(3);

  const clean = createBoardState('libre', 'fr', 'facile', 12, 0);
  const cleanEnc = encodeSave(clean);
  const otherBoard = boardsFor('fr', 'facile').find((b) => b.id !== clean.board.id)!.id;
  const withField = (raw: string, idx: number, val: string): string => {
    const p = raw.split('|');
    p[idx] = val;
    return p.join('|');
  };

  for (const bad of [
    '',
    'bad',
    withField(cleanEnc, 3, 'constructor'),
    withField(cleanEnc, 1, '__proto__'),
    withField(cleanEnc, 5, '9'),
    cleanEnc.slice(0, -2),
    // True family listed among wrong guesses.
    withField(withField(cleanEnc, 7, '3'), 14, '0,1,2,3'),
    // Wrong guess repeated or not 4 distinct sorted words.
    withField(withField(cleanEnc, 7, '2'), 14, '0,1,2,4;0,1,2,4'),
    withField(withField(cleanEnc, 7, '3'), 14, '0,1,2'),
    withField(withField(cleanEnc, 7, '3'), 14, '0,1,2,4,5'),
    withField(withField(cleanEnc, 7, '3'), 14, '0,0,1,2'),
    withField(withField(cleanEnc, 7, '3'), 14, '0,2,1,4'),
    // Impossible found families (3 found, duplicate, out of bounds).
    withField(cleanEnc, 10, '0,1,2'),
    withField(cleanEnc, 10, '0,0'),
    withField(cleanEnc, 10, '4'),
    // Tries out of range or mismatched with sealsLeft.
    withField(cleanEnc, 7, '5'),
    withField(cleanEnc, 14, '0,1,2,4'),
    withField(cleanEnc, 7, '3'),
    withField(withField(cleanEnc, 7, '0'), 14, '0,1,2,4;0,1,2,5;0,1,2,6;0,1,2,7;0,1,2,8'),
    // Stars out of bounds or wrong for board state.
    withField(cleanEnc, 9, '4'),
    withField(cleanEnc, 9, '-1'),
    withField(cleanEnc, 9, '2'),
    withField(saveB1, 9, '4'),
    withField(saveB1, 9, '-1'),
    withField(won0Enc, 9, '3'),
    // Save for another board.
    withField(cleanEnc, 6, otherBoard),
    withField(cleanEnc, 2, 'e'),
    // Hint count / selection / won-with-zero-seals inconsistencies.
    withField(cleanEnc, 8, '1'),
    withField(withField(cleanEnc, 10, '0'), 12, '0'),
    withField(cleanEnc, 12, '5,5'),
    withField(withField(cleanEnc, 10, '0,1,2,3'), 7, '0'),
  ]) {
    expect(decodeSave(bad), bad).toBeNull();
  }
});

it('produces deterministic daily seeds per UTC day', () => {
  const a = dailySeed(new Date('2026-12-26T01:00:00Z'));
  const b = dailySeed(new Date('2026-12-26T23:59:00Z'));
  const c = dailySeed(new Date('2026-12-27T00:01:00Z'));
  expect(a).toBe(b);
  expect(c).not.toBe(a);
});

it('meets layout bounds, 44 px targets, 12 px text, contrasts, wide share, tutorial and French style', () => {
  const cases = [
    { width: 360, height: 544, wide: false, pixels: 1, minX: 0, checkShare: false },
    { width: 767, height: 360, wide: true, pixels: 336 / 360, minX: 241, checkShare: false },
    { width: 662, height: 360, wide: true, pixels: 296 / 360, minX: 243, checkShare: false },
    { width: 650, height: 360, wide: true, pixels: 696 / 360, minX: 153, checkShare: true },
    { width: 583, height: 360, wide: true, pixels: 776 / 360, minX: 137, checkShare: true },
    { width: 484, height: 360, wide: true, pixels: 744 / 360, minX: 143, checkShare: true },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    expect(l.tray.x).toBeGreaterThanOrEqual(c.minX);
    expect(l.tray.x + l.tray.width).toBeLessThanOrEqual(c.width);
    expect(l.plaqueH * c.pixels).toBeGreaterThanOrEqual(44);
    for (const b of Object.values(l.buttons)) {
      expect(b.height * c.pixels).toBeGreaterThanOrEqual(44);
    }
    if (!c.wide) expect(l.tray.width / c.width).toBeGreaterThanOrEqual(0.94);
    if (c.checkShare) expect(polyArea(l.field) / (c.width * c.height)).toBeGreaterThanOrEqual(0.47);

    const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
    g.fit?.({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const rec = createRecordingRenderer({ width: c.width, height: c.height });
    g.render({ ...rec, pixels: c.pixels } as Renderer);
    for (const call of rec.calls) {
      if (call.method === 'text') expect(call.args[3] * c.pixels).toBeGreaterThanOrEqual(12);
    }
  }

  expect(contrast(P.ivoryInk, P.ivoryDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.ivoryInk, P.ivoryNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.selInk, P.selDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.selInk, P.selNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.headerInk, P.headerDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.headerInk, P.headerNight)).toBeGreaterThanOrEqual(4.5);
  for (const tc of TIER_COLORS) {
    expect(contrast(tc.ink, tc.bgDay)).toBeGreaterThanOrEqual(4.5);
    expect(contrast(tc.ink, tc.bgNight)).toBeGreaterThanOrEqual(4.5);
  }
  expect(testTheme.dark).toBe(false);
  expect(darkTestTheme.dark).toBe(true);
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);

  expect(bannerRect(upright, 0)).toBe(bannerRect(upright, 0));
  expect(slotRect(upright, 1, 2)).toBe(slotRect(upright, 1, 2));
  expect(slotRect(upright, 0, 4)).toBe(slotRect(upright, 1, 0));
  expect(hintPairOf(0)).toBe(hintPairOf(0));

  const g = game.create(createTestContext({ seed: 1, meta: game.meta, options: { vue: '2d' } }));
  const rec = createRecordingRenderer(VIEW);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);
  press(g, 'right');
  tap(g, 180, 200);
  advance(g, 0.2);
  expect(freshObjects(rec, (ren) => g.render(ren))).toEqual([]);

  const live = createBoardState('libre', 'fr', 'facile', 1, 0);
  live.selected = [0, 1, 2, 3];
  submitSelection(live);
  applyHint(live);
  toggleWord(live, 8);
  const gLive = game.create(createTestContext({ meta: game.meta, prepared: encodeSave(live), options: { vue: '2d' } }));
  expect(freshObjects(rec, (ren) => gLive.render(ren))).toEqual([]);
});

it('keeps board 1 save until Next, then publishes won without score on board 2', () => {
  const g = game.create(createTestContext({ seed: 3, meta: game.meta, options: { niveau: 'facile', vue: '2d' } }));
  const st0 = createBoardState('libre', 'fr', 'facile', 3, 0);
  const save0 = encodeSave(st0);
  const g0 = game.create(createTestContext({ meta: game.meta, prepared: save0, options: { vue: '2d' } }));
  for (let f = 0; f < 3; f++) {
    const rem = remainingWordIndices(st0);
    for (let k = 0; k < 4; k++) {
      const pos = rem.indexOf(f * 4 + k);
      const r = slotRect(upright, st0.solvedOrder.length, pos);
      tap(g0, r.x + r.width / 2, r.y + r.height / 2);
      toggleWord(st0, f * 4 + k);
    }
    const sb = upright.buttons.submit;
    tap(g0, sb.x + sb.width / 2, sb.y + sb.height / 2);
    submitSelection(st0);
  }
  expect(g0.status.value).toBe(texts.boardSolved(1, BOARDS_PER_ROUND));
  expect(g0.saves!.value).not.toBe('');

  const nb = upright.nextBtn;
  tap(g0, nb.x + nb.width / 2, nb.y + nb.height / 2);
  const st1 = decodeSave(g0.saves!.value)!;
  expect(st1.boardIndex).toBe(1);

  for (let f = 0; f < 3; f++) {
    const rem = remainingWordIndices(st1);
    for (let k = 0; k < 4; k++) {
      const pos = rem.indexOf(f * 4 + k);
      const r = slotRect(upright, st1.solvedOrder.length, pos);
      tap(g0, r.x + r.width / 2, r.y + r.height / 2);
      toggleWord(st1, f * 4 + k);
    }
    const sb = upright.buttons.submit;
    tap(g0, sb.x + sb.width / 2, sb.y + sb.height / 2);
    submitSelection(st1);
  }
  expect(g0.outcome.value?.result).toBe('won');
  expect(g0.outcome.value?.score).toBeUndefined();
  expect(g0.saves!.value).toBe('');
  expect(g.score.value).toBeNull();
});
