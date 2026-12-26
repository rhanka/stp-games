import { describe, expect, it } from 'vitest';
import type { Rect } from '../../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults, freshObjects, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { parseCards } from '../../patience/cards';
import { placeWide } from '../../shell/placeBoard';
import { cinqFoisCinq } from './index';
import { layoutOf, squareAt, VIEW, WIDE } from './layout';
import {
  bestSquare, createState, dailySeedOf, dealDeck, evaluateLine, FIGURE_POINTS,
  LEVEL_CONFIG, LEVEL_IDS, measureTargets, parseProgress, parseSave, placeCard,
  spendHint, todayKey, undoLast, writeProgress, writeSave,
} from './rules';
import { fr } from './texts';

describe('Cinq fois cinq scoring rules', () => {
  it('scores every line figure with the exact scale and never wraps aces', () => {
    expect(evaluateLine(parseCards('7S 2H 5C 9D KH')).figure).toBe('none');
    expect(evaluateLine(parseCards('7S 7H 5C 9D KH'))).toEqual({ figure: 'pair', points: FIGURE_POINTS.pair, complete: true });
    expect(evaluateLine(parseCards('7S 7H 5C 5D KH'))).toEqual({ figure: 'twoPairs', points: FIGURE_POINTS.twoPairs, complete: true });
    expect(evaluateLine(parseCards('7S 7H 7C 5D KH'))).toEqual({ figure: 'three', points: FIGURE_POINTS.three, complete: true });
    expect(evaluateLine(parseCards('AS 2H 3C 4D 5S'))).toEqual({ figure: 'straight', points: FIGURE_POINTS.straight, complete: true });
    expect(evaluateLine(parseCards('TS JH QC KD AS'))).toEqual({ figure: 'straight', points: FIGURE_POINTS.straight, complete: true });
    // Ace never wraps in the middle.
    expect(evaluateLine(parseCards('QS KH AC 2D 3S')).figure).toBe('none');
    expect(evaluateLine(parseCards('2H 5H 7H 9H KH'))).toEqual({ figure: 'flush', points: FIGURE_POINTS.flush, complete: true });
    expect(evaluateLine(parseCards('7S 7H 7C 5D 5H'))).toEqual({ figure: 'full', points: FIGURE_POINTS.full, complete: true });
    expect(evaluateLine(parseCards('7S 7H 7C 7D KH'))).toEqual({ figure: 'four', points: FIGURE_POINTS.four, complete: true });
    expect(evaluateLine(parseCards('9H TH JH QH KH'))).toEqual({ figure: 'straightFlush', points: FIGURE_POINTS.straightFlush, complete: true });
    expect(evaluateLine(parseCards('AD 2D 3D 4D 5D'))).toEqual({ figure: 'straightFlush', points: FIGURE_POINTS.straightFlush, complete: true });
  });

  it('enforces level undo and hint limits', () => {
    const deck = dealDeck(() => 0.37);
    let easy = createState('facile', 'libre', deck);
    for (let i = 0; i < 3; i++) {
      easy = placeCard(easy, i)!;
      expect(easy.canUndo).toBe(true);
      easy = undoLast(easy)!;
      expect(undoLast(easy)).toBeNull();
      easy = placeCard(easy, i)!;
    }
    easy = placeCard(easy, 3)!;
    expect(undoLast(easy)).toBeNull();

    const medium = placeCard(createState('moyen', 'libre', deck), 0)!;
    expect(undoLast(medium)).toBeNull();
    const hard = placeCard(createState('difficile', 'libre', deck), 0)!;
    expect(undoLast(hard)).toBeNull();

    let hinted = createState('moyen', 'libre', deck);
    hinted = spendHint(hinted)!;
    hinted = spendHint(hinted)!;
    expect(spendHint(hinted)).toBeNull();
  });

  it('round-trips valid saves strictly and rejects damaged or forged text', () => {
    const deck = dealDeck((() => {
      let s = 42;
      return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
      };
    })());
    let state = createState('facile', 'jour', deck);
    state = placeCard(state, 4)!;
    state = undoLast(state)!;
    state = placeCard(state, 6)!;
    state = spendHint(state)!;
    const saved = writeSave(state);
    expect(parseSave(saved)).toEqual(state);

    expect(parseSave('')).toBeNull();
    expect(parseSave(saved.slice(0, -1))).toBeNull();
    expect(parseSave(saved.replace('facile', '__proto__'))).toBeNull();
    expect(parseSave(saved.replace('facile', 'constructor'))).toBeNull();
    expect(parseSave(saved.replace('jour', 'other'))).toBeNull();
    expect(parseSave(saved.replace('|6|', '|7|'))).toBeNull();
    expect(parseProgress('v1:f=92,m=108,d=0')).toEqual({ facile: 92, moyen: 108, difficile: 0 });
    expect(parseProgress(writeProgress({ facile: 84, moyen: 100, difficile: 120 }))).toEqual({ facile: 84, moyen: 100, difficile: 120 });
    expect(parseProgress('v1:f=999,m=0,d=0')).toEqual({ facile: 0, moyen: 0, difficile: 0 });
  });

  it('generates stable daily seeds by date key', () => {
    expect(dailySeedOf('2026-12-25')).toBe(dailySeedOf('2026-12-25'));
    expect(dailySeedOf('2026-12-25')).not.toBe(dailySeedOf('2026-12-26'));
  });

  it('checks targets with 200 simulated rounds per level (careful 45-75%, random < 10%)', () => {
    for (const level of LEVEL_IDS) {
      const { carefulRate, randomRate } = measureTargets(level, 200, 101 + LEVEL_IDS.indexOf(level) * 17);
      expect(randomRate, `${level} random rate`).toBeLessThan(0.1);
      expect(carefulRate, `${level} careful rate (target ${LEVEL_CONFIG[level].target})`).toBeGreaterThanOrEqual(0.45);
      expect(carefulRate, `${level} careful rate (target ${LEVEL_CONFIG[level].target})`).toBeLessThanOrEqual(0.75);
    }
  });

  it('finishes below target with result finished (not lost) and still records score', () => {
    const game = cinqFoisCinq.create(createTestContext({ seed: 3, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'difficile' } }));
    const l = layoutOf(VIEW, 1);
    for (let sq = 0; sq < 25; sq++) {
      const r = l.squares[sq];
      tap(game, r.x + r.width / 2, r.y + r.height / 2);
    }
    advance(game, 2);
    expect(game.outcome.value).not.toBeNull();
    expect(['won', 'finished']).toContain(game.outcome.value!.result);
    expect(game.outcome.value!.score).toBe(game.score.value);
    expect(game.outcome.value!.score).toBeGreaterThanOrEqual(0);
  });

  it('passes tutorial, French language checks, keyboard navigation and bestSquare validity', () => {
    expect(checkTutorial(cinqFoisCinq)).toEqual([]);
    expect(frenchFaults(fr)).toEqual([]);
    const state = createState('facile', 'libre', dealDeck(() => 0.21));
    expect(bestSquare(state)).toBeGreaterThanOrEqual(0);
    expect(bestSquare(state)).toBeLessThan(25);

    const game = cinqFoisCinq.create(createTestContext({ seed: 5, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'facile' } }));
    press(game, 'right');
    press(game, 'primary');
    expect(game.saves!.value.length).toBeGreaterThan(0);
  });

  it('publishes the outcome and clears saves immediately on card 25', () => {
    const game = cinqFoisCinq.create(createTestContext({ seed: 3, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'difficile' } }));
    const l = layoutOf(VIEW, 1);
    for (let sq = 0; sq < 24; sq++) {
      const r = l.squares[sq];
      tap(game, r.x + r.width / 2, r.y + r.height / 2);
    }
    expect(game.outcome.value).toBeNull();
    expect(game.saves!.value.length).toBeGreaterThan(0);

    const last = l.squares[24];
    tap(game, last.x + last.width / 2, last.y + last.height / 2);
    expect(game.outcome.value).toBeTruthy();
    expect(game.saves!.value).toBe('');
    expect(game.outcome.value!.score).toBe(game.score.value);
  });

  it('picks unpadded squares before choosing the nearest square in a gap', () => {
    const l = layoutOf(VIEW, 1);
    const midY = l.squares[0].y + l.squares[0].height / 2;
    expect(squareAt(l, l.squares[1].x + 1, midY)).toBe(1);
    expect(squareAt(l, l.squares[0].x + l.squares[0].width - 1, midY)).toBe(0);
    expect(squareAt(l, l.squares[0].x + l.squares[0].width + 1, midY)).toBe(0);
    expect(squareAt(l, l.squares[1].x - 1, midY)).toBe(1);
    expect(squareAt(l, l.squares[0].x - 10, l.squares[0].y - 10)).toBe(-1);

    const lw = layoutOf({ width: 740, height: 360, wide: true, over: { left: 180, right: 160 } }, 1);
    const wideMidY = lw.squares[0].y + lw.squares[0].height / 2;
    expect(squareAt(lw, lw.squares[1].x + 1, wideMidY)).toBe(1);
  });

  it('captures the daily key once at creation and keeps both day and deck in saves', () => {
    expect(todayKey(new Date(2026, 11, 25, 23, 59))).toBe('2026-12-25');
    expect(todayKey(new Date(2026, 11, 26, 0, 1))).toBe('2026-12-26');

    const deck = dealDeck(() => 0.19);
    const state = placeCard(createState('facile', 'jour', deck, '2026-12-25'), 0)!;
    const saved = writeSave(state);
    const parsed = parseSave(saved);
    expect(parsed).toEqual(state);
    expect(parsed!.dayKey).toBe('2026-12-25');
    expect(parseSave(saved.replace('2026-12-25', '2026-13-40'))).toBeNull();

    const resumed = cinqFoisCinq.create(createTestContext({
      seed: 99,
      meta: cinqFoisCinq.meta,
      options: { vue: '2d', niveau: 'facile', mode: 'jour' },
      prepared: saved,
    }));
    const sq1 = layoutOf(VIEW, 1).squares[1];
    tap(resumed, sq1.x + sq1.width / 2, sq1.y + sq1.height / 2);
    const resumedState = parseSave(resumed.saves!.value)!;
    expect(resumedState.deck).toEqual(deck);
    expect(resumedState.dayKey).toBe('2026-12-25');

    const fresh = cinqFoisCinq.create(createTestContext({
      seed: 1,
      meta: cinqFoisCinq.meta,
      options: { vue: '2d', niveau: 'facile', mode: 'jour' },
    }));
    const sq0 = layoutOf(VIEW, 1).squares[0];
    tap(fresh, sq0.x + sq0.width / 2, sq0.y + sq0.height / 2);
    expect(/^\d{4}-\d{2}-\d{2}$/.test(parseSave(fresh.saves!.value)!.dayKey)).toBe(true);
  });

  it('saves active hint squares, reads older saves without them, and reuses hints for free', () => {
    const l = layoutOf(VIEW, 1);
    const hb = l.buttons.hint;
    const game = cinqFoisCinq.create(createTestContext({ seed: 6, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'facile' } }));
    tap(game, hb.x + hb.width / 2, hb.y + hb.height / 2);
    const saved1 = game.saves!.value;
    const s1 = parseSave(saved1)!;
    expect(s1.hintsUsed).toBe(1);
    expect(s1.hintSquare).toBeGreaterThan(-1);
    expect(s1.hintSquare).toBeLessThan(25);

    const resumed = cinqFoisCinq.create(createTestContext({
      seed: 6,
      meta: cinqFoisCinq.meta,
      options: { vue: '2d', niveau: 'facile' },
      prepared: saved1,
    }));
    tap(resumed, hb.x + hb.width / 2, hb.y + hb.height / 2);
    const s2 = parseSave(resumed.saves!.value)!;
    expect(s2.hintsUsed).toBe(1);
    expect(s2.hintSquare).toBe(s1.hintSquare);

    const sq0 = l.squares[0];
    tap(resumed, sq0.x + sq0.width / 2, sq0.y + sq0.height / 2);
    const saved3 = resumed.saves!.value;
    const s3 = parseSave(saved3)!;
    expect(s3.hintSquare).toBe(-1);

    const legacyParts = saved1.slice(0, -1).split('|').slice(0, 10);
    const legacy = `${legacyParts.join('|')}.`;
    expect(parseSave(legacy)!.hintSquare).toBe(-1);
    expect(parseSave(legacy)!.dayKey).toBe('');

    const forgedNoSpend = saved1.slice(0, -1).split('|');
    forgedNoSpend[9] = '0';
    expect(parseSave(`${forgedNoSpend.join('|')}.`)).toBeNull();

    const forgedOccupied = saved3.slice(0, -1).split('|');
    forgedOccupied[10] = '0';
    expect(parseSave(`${forgedOccupied.join('|')}.`)).toBeNull();
  });
});

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;

function layoutItems(l: ReturnType<typeof layoutOf>): readonly (readonly [string, Rect])[] {
  const first = l.squares[0];
  const last = l.squares[l.squares.length - 1];
  const gridBox: Rect = {
    x: first.x,
    y: first.y,
    width: last.x + last.width - first.x,
    height: last.y + last.height - first.y,
  };
  return [
    ['pack', l.pack],
    ['hand', l.hand],
    ...l.previews.map((r, i): [string, Rect] => [`preview ${i}`, r]),
    ['grid', gridBox],
    ...l.rowPlates.map((r, i): [string, Rect] => [`row plate ${i}`, r]),
    ...l.colPlates.map((r, i): [string, Rect] => [`col plate ${i}`, r]),
    ['total', l.scoreBox],
    ['undo', l.buttons.undo],
    ['hint', l.buttons.hint],
  ];
}

describe('Cinq fois cinq layout and rendering measures', () => {
  it('keeps pack, hand, next cards, grid, plates, total and buttons apart at 336 x 494', () => {
    const l = layoutOf({ ...VIEW, wide: false, over: { left: 0, right: 0 } }, 1);
    expect(l.cardW).toBeGreaterThanOrEqual(52);
    expect(l.gridW / VIEW.width).toBeGreaterThan(0.94);
    expect(l.hand.width).toBeGreaterThanOrEqual(60);
    const items = layoutItems(l);
    for (let i = 0; i < items.length; i++) {
      const [nameA, a] = items[i];
      expect(a.x, `${nameA} left`).toBeGreaterThanOrEqual(0);
      expect(a.y, `${nameA} top`).toBeGreaterThanOrEqual(0);
      expect(a.x + a.width, `${nameA} right`).toBeLessThanOrEqual(VIEW.width);
      expect(a.y + a.height, `${nameA} bottom`).toBeLessThanOrEqual(VIEW.height);
      for (let j = i + 1; j < items.length; j++) {
        const [nameB, b] = items[j];
        expect(overlaps(a, b), `${nameA} overlaps ${nameB}`).toBe(false);
      }
    }
  });

  it.each([[740, 360], [639, 360], [576, 360]])('keeps every element apart on wide %i x %i (direct and placeWide)', (across, tall) => {
    const cases = [
      { shape: { width: across, height: tall, wide: true, over: { left: 180, right: 160 } }, pixels: 1 },
      (() => {
        const placed = placeWide({ width: across - 24, height: tall - 24 }, WIDE.height, null, true, WIDE.paper);
        return { shape: placed.shape, pixels: placed.scale };
      })(),
    ];
    for (const { shape, pixels } of cases) {
      const l = layoutOf(shape, pixels);
      expect(l.gridY).toBeLessThanOrEqual(14);
      expect(shape.height - (l.gridY + l.gridH)).toBeLessThanOrEqual(14);
      expect(l.scoreBox.y * pixels).toBeGreaterThanOrEqual(159.9);
      const items = layoutItems(l);
      for (let i = 0; i < items.length; i++) {
        const [nameA, a] = items[i];
        expect(a.x, `${nameA} left`).toBeGreaterThanOrEqual(0);
        expect(a.y, `${nameA} top`).toBeGreaterThanOrEqual(0);
        expect(a.x + a.width, `${nameA} right`).toBeLessThanOrEqual(shape.width);
        expect(a.y + a.height, `${nameA} bottom`).toBeLessThanOrEqual(shape.height);
        for (let j = i + 1; j < items.length; j++) {
          const [nameB, b] = items[j];
          expect(overlaps(a, b), `${nameA} overlaps ${nameB} at ${across}x${tall}`).toBe(false);
        }
      }
    }
  });

  it('keeps cards >= 52 px at 360 x 640 and omits player camera controls', () => {
    const game2d = cinqFoisCinq.create(createTestContext({ seed: 2, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'facile' } }));
    const game3d = cinqFoisCinq.create(createTestContext({ seed: 2, meta: cinqFoisCinq.meta, options: { vue: '3d', niveau: 'facile' } }));
    expect(game2d.view).toBeUndefined();
    expect(game2d.render3d).toBeUndefined();
    expect(game3d.view).toBeUndefined();
    expect(game3d.render3d).toBeDefined();
    // At 360 x 640 the stage is 336 wide, so one logical unit of VIEW is one CSS px.
    expect(layoutOf({ ...VIEW, wide: false }, 336 / VIEW.width).cardW * (336 / VIEW.width)).toBeGreaterThanOrEqual(52);
  });

  it('draws no text under 12 CSS px in 2D or 3D overlays and allocates no fresh objects per frame', () => {
    const screens = [
      { shape: { ...VIEW, wide: false, over: { left: 0, right: 0 } }, pixels: 1 },
      { shape: { width: 740, height: 360, wide: true, over: { left: 180, right: 160 } }, pixels: 1 },
      { shape: { width: 639, height: 360, wide: true, over: { left: 180, right: 160 } }, pixels: 1 },
      { shape: { width: 576, height: 360, wide: true, over: { left: 180, right: 160 } }, pixels: 1 },
      (() => {
        const placed = placeWide({ width: 1256, height: 776 }, WIDE.height, null, true, WIDE.paper);
        return { shape: placed.shape, pixels: placed.scale };
      })(),
    ];
    for (const vue of ['2d', '3d'] as const) {
      const game = cinqFoisCinq.create(createTestContext({ seed: 4, meta: cinqFoisCinq.meta, options: { vue, niveau: 'facile' } }));
      const base = layoutOf(VIEW, 1);
      for (let sq = 0; sq < 6; sq++) {
        const r = base.squares[sq];
        tap(game, r.x + r.width / 2, r.y + r.height / 2);
      }
      advance(game, 0.5);
      for (const { shape, pixels } of screens) {
        game.fit!(shape);
        const r = Object.assign(createRecordingRenderer(shape), { pixels });
        game.render(r);
        for (const call of r.calls) {
          if (call.method !== 'text') continue;
          const size = call.args[3] as number;
          expect(size * pixels, `${vue} ${shape.width}x${shape.height} "${call.args[0]}"`).toBeGreaterThanOrEqual(11.99);
        }
      }
    }

    const game2d = cinqFoisCinq.create(createTestContext({ seed: 4, meta: cinqFoisCinq.meta, options: { vue: '2d', niveau: 'facile' } }));
    const r = createRecordingRenderer(VIEW);
    expect(freshObjects(r, (renderer) => game2d.render(renderer))).toEqual([]);
  });

  it('stays under 25,000 triangles at plain 3D quality with a full grid', () => {
    const game = cinqFoisCinq.create(createTestContext({ seed: 9, meta: cinqFoisCinq.meta, options: { vue: '3d', niveau: 'facile' } }));
    const l = layoutOf(VIEW, 1);
    for (let sq = 0; sq < 24; sq++) {
      const r = l.squares[sq];
      tap(game, r.x + r.width / 2, r.y + r.height / 2);
    }
    advance(game, 1);
    const r3 = createRecordingRenderer3D({ ...VIEW, level: 'plain' });
    r3.record(game);
    expect(r3.stats().triangles).toBeLessThanOrEqual(25_000);
  });
});
