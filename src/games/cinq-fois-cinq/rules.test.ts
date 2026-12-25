import { describe, expect, it } from 'vitest';
import { advance, checkTutorial, createTestContext, frenchFaults, press, tap } from '../../core/testing';
import { parseCards } from '../../patience/cards';
import { cinqFoisCinq } from './index';
import { layoutOf, VIEW } from './layout';
import {
  bestSquare, createState, dailySeedOf, dealDeck, evaluateLine, FIGURE_POINTS,
  LEVEL_CONFIG, LEVEL_IDS, measureTargets, parseProgress, parseSave, placeCard,
  spendHint, undoLast, writeProgress, writeSave,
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
    expect(game.saves.value.length).toBeGreaterThan(0);
  });
});
