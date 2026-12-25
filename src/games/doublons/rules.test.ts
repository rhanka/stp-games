import { describe, expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, press, tap } from '../../core/testing';
import game from './index';
import { buttonAt, layoutFor, VIEW } from './layout';
import { bestDirection, DIRS, encodeSave, hasMoves, newRound, parseSave, slideLineRight, stepRound } from './rules';

describe('slideLineRight', () => {
  it('merges once per gesture, rightmost first, and caps at rank 11', () => {
    expect(slideLineRight([0, 0, 0, 0]).line).toEqual([0, 0, 0, 0]);
    expect(slideLineRight([1, 0, 0, 0]).line).toEqual([0, 0, 0, 1]);
    expect(slideLineRight([1, 1, 1, 0])).toMatchObject({ line: [0, 0, 1, 2], gained: 4, merges: [2] });
    expect(slideLineRight([1, 1, 1, 1])).toMatchObject({ line: [0, 0, 2, 2], gained: 8, merges: [2, 2] });
    expect(slideLineRight([2, 1, 1, 0])).toMatchObject({ line: [0, 0, 2, 2], gained: 4, merges: [2] });
    expect(slideLineRight([2, 2, 1, 1])).toMatchObject({ line: [0, 0, 3, 2], gained: 12, merges: [2, 3] });
    expect(slideLineRight([1, 0, 0, 1])).toMatchObject({ line: [0, 0, 0, 2], gained: 4, merges: [2] });
    expect(slideLineRight([1, 2, 1, 2])).toMatchObject({ line: [1, 2, 1, 2], gained: 0, merges: [] });
    expect(slideLineRight([11, 11, 0, 0])).toMatchObject({ line: [0, 0, 11, 11], gained: 0, merges: [] });
  });
});

describe('saves', () => {
  it('round-trips a round with its random state and rejects damaged text', () => {
    let state = newRound('moyen', 42);
    for (const dir of DIRS) {
      const next = stepRound(state, dir);
      if (next) state = next.state;
    }
    const text = encodeSave(state);
    const loaded = parseSave(text);
    expect(loaded).toEqual(state);
    const move = DIRS.find((dir) => stepRound(state, dir))!;
    expect(stepRound(loaded!, move)).toEqual(stepRound(state, move));
    for (const bad of ['', 'v2/moyen/4/0/3/0/1/0000000000000001', 'v1/moyen/4/-1/3/0/1/0000000000000001', 'v1/moyen/4/0/3/0/1/0000']) {
      expect(parseSave(bad)).toBeNull();
    }
    expect(parseSave('v1/moyen/4/0/3/0/1/000000000000000z')).toBeNull();
    expect(parseSave('v1/moyen/4/0/3/1/1/0000000000000001')).toBeNull();
    expect(parseSave('v1/moyen/4/0/3/0/1/0000000000000000')).toBeNull();
    const fresh = game.create(createTestContext({ meta: game.meta, seed: 7, prepared: 'broken' }));
    expect(fresh.score.value).toBe(0);
    expect(fresh.outcome.value).toBeNull();
    fresh.dispose();
  });
});

describe('bots', () => {
  const playEasy = (seed: number, choose: (cells: readonly number[], size: number) => (typeof DIRS)[number] | null) => {
    let state = newRound('facile', seed);
    let moves = 0;
    while (hasMoves(state.cells, state.size) && !state.reached && moves < 500) {
      const dir = choose(state.cells, state.size);
      if (!dir) break;
      const next = stepRound(state, dir);
      if (!next) break;
      state = next.state;
      moves++;
    }
    return state.reached;
  };

  it('first legal direction wins under one easy round in three', () => {
    let wins = 0;
    for (let seed = 1; seed <= 12; seed++) {
      if (playEasy(seed, (cells, size) => DIRS.find((dir) => stepRound({ ...newRound('facile', seed), cells, size }, dir)) ?? null)) wins++;
    }
    expect(wins).toBeLessThan(4);
  });

  it('hint bot wins at least 8 easy rounds of 10 within 30 ms per move', () => {
    let wins = 0;
    for (let seed = 1; seed <= 10; seed++) {
      if (playEasy(seed, (cells, size) => {
        const start = performance.now();
        const dir = bestDirection(cells, size);
        expect(performance.now() - start).toBeLessThan(30);
        return dir;
      })) wins++;
    }
    expect(wins).toBeGreaterThanOrEqual(8);
  });
});

describe('session and rendering', () => {
  it('announces merges, supports buffering, undo limits, and passes tutorial check', () => {
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: 'v1/moyen/4/0/3/0/9/0000022000000000' }));
    press(inst, 'left');
    press(inst, 'right');
    expect(inst.status.value).toBe('Deux grenats font un saphir.');
    expect(inst.score.value).toBe(8);
    advance(inst, 0.25);
    expect(inst.saves.value).not.toBe('');
    const hard = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'difficile' } }));
    press(hard, 'left');
    press(hard, 'secondary');
    expect(hard.status.value).toBe('Pas d’annulation à ce niveau.');
    hard.dispose();
    inst.dispose();
    expect(checkTutorial(game)).toEqual([]);
  });

  it('draws cleanly in day and evening without allocating per frame', () => {
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d' } }));
    const r = createRecordingRenderer(VIEW);
    expect(freshObjects(r, (pen) => inst.render(pen))).toEqual([]);
    const dark = Object.assign(createRecordingRenderer(VIEW), { theme: darkTestTheme });
    inst.render(dark);
    for (const [w, h, wide] of [[360, 480, false], [987, 480, true], [852, 480, true], [768, 480, true]] as const) {
      const l = layoutFor({ width: w, height: h, wide, over: { left: 0, right: 0 } }, true);
      expect(buttonAt(l, l.buttons.hint.x + 5, l.buttons.hint.y + 5, true)).toBe('hint');
    }
    tap(inst, 12 + 162 + 12 + 10, 430);
    expect(inst.status.value).toContain('Indice');
    inst.dispose();
  });
});
