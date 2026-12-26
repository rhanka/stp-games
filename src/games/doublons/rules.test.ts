import { describe, expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, freshObjects, press, tap } from '../../core/testing';
import game from './index';
import { buttonAt, layoutFor, UPRIGHT, VIEW } from './layout';
import { applySlide, bestDirection, DIRS, encodeSave, hasMoves, MAX_HISTORY, newRound, parseRoundSave, parseSave, slideLineRight, stepRound } from './rules';
import { PLINTH_SIZE, STONE_TARGET_3D, STONES } from './stones';
import { drawBoard2d, FELT_DAY, FELT_NIGHT, WELL_DAY, WELL_NIGHT } from './view2d';
import { PLINTH_DAY, PLINTH_NIGHT } from './view3d';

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
    const loaded = parseRoundSave(text)!.state;
    expect(loaded).toEqual(state);
    const move = DIRS.find((dir) => stepRound(state, dir))!;
    expect(stepRound(loaded, move)).toEqual(stepRound(state, move));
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
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: 'v1/moyen/4/0/3/0/9/0000022000000000|' }));
    press(inst, 'left');
    press(inst, 'right');
    expect(inst.status.value).toBe('Deux grenats font un saphir.');
    expect(inst.score.value).toBe(8);
    advance(inst, 0.25);
    expect(inst.saves!.value).not.toBe('');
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

  it('drops the second buffered direction when the first one is blocked', () => {
    const start = 'v1/moyen/4/0/3/0/1/2345345645670890';
    const base = parseSave(start)!;
    const afterLeft = stepRound(base, 'left')!.state;
    expect(stepRound(afterLeft, 'up')).toBeNull();
    expect(stepRound(afterLeft, 'right')).not.toBeNull();
    const afterDown = stepRound(afterLeft, 'down')!.state;
    const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: `${start}|` }));
    press(inst, 'left');
    press(inst, 'up');
    press(inst, 'right');
    advance(inst, 0.25);
    expect(inst.status.value).toBe('Rien ne bouge par là.');
    expect(parseRoundSave(inst.saves!.value)!.state).toEqual(afterLeft);
    press(inst, 'down');
    advance(inst, 0.25);
    expect(parseRoundSave(inst.saves!.value)!.state).toEqual(afterDown);
    inst.dispose();
  });

  it('keeps up to three undo states across resume, preserves undos on empty history, and rejects legacy saves', () => {
    const saved = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, seed: 1 }));
    let moved = 0;
    for (const dir of ['left', 'up', 'right', 'down', 'left', 'up'] as const) {
      const before = saved.saves!.value;
      press(saved, dir);
      advance(saved, 0.25);
      if (saved.saves!.value !== before) moved++;
      if (moved >= 4) break;
    }
    expect(moved).toBe(4);
    expect(saved.saves!.value.split('|')).toHaveLength(1 + MAX_HISTORY);
    const resumed = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: saved.saves!.value }));
    const beforeUndo = parseRoundSave(resumed.saves!.value)!.state;
    for (let i = 1; i <= MAX_HISTORY; i++) {
      press(resumed, 'secondary');
      expect(resumed.status.value).toBe('Geste annulé.');
      expect(parseRoundSave(resumed.saves!.value)!.state.undosLeft).toBe(beforeUndo.undosLeft - i);
    }
    const r = createRecordingRenderer(VIEW);
    resumed.render(r);
    expect(r.texts()).toContain('Annuler (0)');
    expect(parseRoundSave('v1/moyen/4/0/3/0/9/0000022000000000')).toBeNull();
    const easy = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'facile' }, seed: 1 }));
    for (const dir of DIRS) {
      press(easy, dir);
      advance(easy, 0.25);
      if (easy.saves!.value !== '') break;
    }
    press(easy, 'secondary');
    expect(easy.status.value).toBe('Geste annulé.');
    expect(easy.saves!.value.endsWith('|')).toBe(true);
    const easyResumed = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'facile' }, prepared: easy.saves!.value }));
    expect(parseRoundSave(easyResumed.saves!.value)!.state.undosLeft).toBe(2);
    const er = createRecordingRenderer(VIEW);
    easyResumed.render(er);
    expect(er.texts()).toContain('Annuler (2)');
    saved.dispose();
    resumed.dispose();
    easy.dispose();
    easyResumed.dispose();
  });

  it('draws only the upgraded stone during the merge pop phase', () => {
    const res = applySlide([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4, 'right');
    expect(res.anims.filter((a) => a.kind === 'merge')).toHaveLength(1);
    expect(res.anims.filter((a) => a.kind === 'absorbed')).toHaveLength(1);
    const r = createRecordingRenderer(VIEW);
    drawBoard2d(r, UPRIGHT, { ...newRound('moyen', 1), cells: res.cells }, res.anims, 0.8);
    expect(r.texts()).toEqual(['2']);
  });

  it('gives a hint with Enter, then finishes with it once the goal is reached, and says so', () => {
    const keyRule = game.meta.rules.find((rule) => Array.isArray(rule) && rule[0] === '');
    expect(keyRule).toBeDefined();
    expect(Array.isArray(keyRule) ? keyRule[1] : '').toContain('Entrée');
    expect(game.meta.tutorial![2].keys).toContain('Entrée');

    const beforeGoal = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, seed: 2 }));
    press(beforeGoal, 'primary');
    expect(beforeGoal.outcome.value).toBeNull();
    expect(beforeGoal.status.value).not.toBe(game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, seed: 2 })).status.value);
    beforeGoal.dispose();

    const won = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: 'v1/moyen/4/512/3/1/9/9000000000000001|' }));
    press(won, 'primary');
    expect(won.outcome.value).toMatchObject({ result: 'won', score: 512 });
    won.dispose();
  });

  it('keeps readable label sizes, 44 px buttons, and clear tray placement across the four layouts', () => {
    const sizes = [
      [360, 480, false, 1, 0],
      [768, 480, true, 800 / 480, 0],
      [987, 480, true, 360 / 480, 225],
      [852, 480, true, 320 / 480, 200],
    ] as const;
    for (const [w, h, wide, cssScale, minBoardX] of sizes) {
      const inst = game.create(createTestContext({ meta: game.meta, options: { vue: '2d', niveau: 'moyen' }, prepared: 'v1/moyen/4/512/3/1/9/9000000000000001|' }));
      if (wide) inst.fit!({ width: w, height: h, wide: true, over: { left: 0, right: 0 } });
      const layout = layoutFor({ width: w, height: h, wide, over: { left: 0, right: 0 } }, true);
      expect(layout.board.x * cssScale).toBeGreaterThanOrEqual(minBoardX);
      if (wide) {
        expect(layout.buttons.hint.x).toBeGreaterThan(layout.board.x + layout.board.width);
        expect(layout.buttons.undo.x).toBeGreaterThan(layout.board.x + layout.board.width);
      }
      for (const btn of Object.values(layout.buttons)) expect(btn.height * cssScale).toBeGreaterThanOrEqual(44);
      const r = createRecordingRenderer({ width: w, height: h });
      inst.render(r);
      for (const call of r.calls) {
        if (call.method !== 'text') continue;
        const [label, , , size, , opts] = call.args;
        if (label.startsWith('But :') || label.startsWith('Rang') || label.startsWith('Annuler') || label === '(0)' || label === 'Indice' || label === 'Terminer') {
          expect(size * cssScale, `${w}x${h} ${label}`).toBeGreaterThanOrEqual(12);
          const width = r.measureText(label, size, opts);
          if (label === 'Indice') expect(width).toBeLessThanOrEqual(layout.buttons.hint.width);
          else if (label === 'Terminer') expect(width).toBeLessThanOrEqual(layout.buttons.finish.width);
          else if (label.startsWith('Annuler') || label === '(0)') expect(width).toBeLessThanOrEqual(layout.buttons.undo.width);
          else expect(width).toBeLessThanOrEqual(layout.goal.width);
        }
      }
      inst.dispose();
    }
  });
});

describe('contrast', () => {
  // Smallest WCAG 2 contrast helper (src/core/testing.ts does not export one).
  const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = (c: readonly number[]) => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
  const contrast = (a: readonly number[], b: readonly number[]) => {
    const first = luminance(a);
    const second = luminance(b);
    return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
  };

  it('keeps eleven distinct stone shapes with legible rank ink and clear day and evening tray contrast', () => {
    expect(STONES).toHaveLength(11);
    expect(new Set(STONES.map((stone) => stone.sides)).size).toBe(11);
    const trays = [FELT_DAY, WELL_DAY, FELT_NIGHT, WELL_NIGHT];
    for (const stone of STONES) {
      expect(contrast(stone.ink, stone.table), `rank ${stone.rank} ink on table`).toBeGreaterThanOrEqual(4.5);
      for (const tray of trays) {
        expect(contrast(stone.crown, tray), `rank ${stone.rank} crown on tray`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(contrast(STONES[0].fill, PLINTH_DAY)).toBeGreaterThanOrEqual(3);
    expect(contrast(STONES[0].fill, PLINTH_NIGHT)).toBeGreaterThanOrEqual(3);
    expect(PLINTH_SIZE).toBeCloseTo(0.9, 5);
    expect(STONE_TARGET_3D).toBeCloseTo(0.9 * 0.86, 5);
  });
});
