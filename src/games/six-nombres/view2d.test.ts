import { expect, it } from 'vitest';
import type { Color } from '../../gl/types';
import { checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, frenchFaults, freshObjects, press, tap, testTheme } from '../../core/testing';
import game from './index';
import { ACTION_IDS, layoutOf, upright, VIEW } from './layout';
import { type Move, OPS, applyMove, deriveSeed, encodeSave, formatStep, generateDeal, makeStones, pairForStep, solve } from './rules';
import { en, fr, texts } from './texts';
import { type DrawState, P, drawCounter2D, drawOverlay, drawPanelText } from './view2d';

const lum = (c: Color): number => {
  const lin = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
};
const contrast = (a: Color, b: Color): number => {
  const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
};

it('keeps targets >= 44 CSS px and texts >= 12 CSS px across all four layouts', () => {
  const d = generateDeal('difficile', 5);
  const state: DrawState = {
    stones: makeStones(d.stones), target: d.target, roundIndex: 0, roundTotal: 5, totalScore: 0, showTimer: true,
    elapsedMs: 5000, history: [], selA: -1, selB: -1, selOp: null, hintA: -1, hintB: -1, hintOp: null, hintUndo: false,
    cursor: -1, focusBtn: null, pressed: null, dragFrom: -1, dragMoved: false, dragX: 0, dragY: 0,
    exactHit: false, bellT: 0, parcelT: 0, review: null,
  };
  const cases = [
    { width: VIEW.width, height: VIEW.height, wide: false, scale: 328 / 360 },
    { width: 767, height: 360, wide: true, scale: 336 / 360 },
    { width: 661, height: 360, wide: true, scale: 296 / 360 },
    { width: 583, height: 360, wide: true, scale: 776 / 360 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    for (const r of [...l.stones, ...OPS.map((k) => l.ops[k]), ...ACTION_IDS.map((k) => l.actions[k])]) {
      expect(Math.min(r.width, r.height) * c.scale).toBeGreaterThanOrEqual(44);
    }
    const pen = Object.assign(createRecordingRenderer({ width: c.width, height: c.height }), { pixels: c.scale });
    drawOverlay(pen, l, state, false);
    for (const call of pen.calls) if (call.method === 'text') expect(call.args[3] * c.scale).toBeGreaterThanOrEqual(12 - 1e-6);
  }
  expect(upright.stones).toHaveLength(6);
});

it('keeps counter and history panel clear of page status on flat phones', () => {
  const flat740 = { shape: { width: 767, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 336 / 360, minX: 225 };
  const flat568 = { shape: { width: 661, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 296 / 360, minX: 200 };
  for (const { shape, scale, minX } of [flat740, flat568]) {
    const l = layoutOf(shape);
    expect(l.slate.x * scale).toBeGreaterThanOrEqual(minX);
    expect(l.counter.x * scale).toBeGreaterThanOrEqual(minX);
    expect(l.expr.y * scale).toBeGreaterThanOrEqual(185);
    expect(l.expr.x + l.expr.width).toBeLessThanOrEqual(l.counter.x);
  }
});

it('keeps contrast >= 3:1 for stones and >= 4.5:1 for panels and buttons in day and evening', () => {
  for (const fill of [P.woodDay, P.woodNight, P.brassDay, P.brassNight, P.madeDay, P.madeNight]) {
    expect(contrast(P.stoneInk, fill)).toBeGreaterThanOrEqual(3);
  }
  expect(contrast(P.chalk, P.slateDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.chalk, P.slateNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.stoneInk, P.paperDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.chalk, P.paperNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.stoneInk, P.btnDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.chalk, P.btnNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.btnOffInkDay, P.btnOffDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.btnOffInkNight, P.btnOffNight)).toBeGreaterThanOrEqual(4.5);
});

it('plays by actions alone without direct keyboard listeners', () => {
  const events: string[] = [];
  const round = game.create(createTestContext({ meta: game.meta, options: { vue: '2d' }, prepared: 'tutorial', did: (a) => events.push(a) }));
  press(round, 'right');
  press(round, 'primary');
  press(round, 'down');
  press(round, 'down');
  press(round, 'right');
  press(round, 'right');
  press(round, 'primary');
  press(round, 'up');
  press(round, 'primary');
  expect(events).toContain('pick');
  expect(events).toContain('op');
  press(round, 'secondary');
  expect(round.status.value).toBe(texts.undone);
  round.dispose();
});

it('allocates no fresh objects in idle 2D frames and passes tutorial and French checks', () => {
  const d = generateDeal('difficile', 5);
  const state: DrawState = {
    stones: makeStones(d.stones), target: d.target, roundIndex: 0, roundTotal: 5, totalScore: 0, showTimer: true,
    elapsedMs: 5000, history: [], selA: -1, selB: -1, selOp: null, hintA: -1, hintB: -1, hintOp: null, hintUndo: false,
    cursor: -1, pressed: null, dragFrom: -1, dragMoved: false, dragX: 0, dragY: 0, exactHit: false, bellT: 0, parcelT: 0, review: null,
  };
  for (const theme of [testTheme, darkTestTheme]) {
    const r = Object.assign(createRecordingRenderer(VIEW), { theme });
    expect(freshObjects(r, (pen) => { drawCounter2D(pen, upright, state); drawOverlay(pen, upright, state, false); })).toEqual([]);
  }
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});

it('recomputes exactness on resume and after combining the target stone with another stone', () => {
  let deal = generateDeal('facile', deriveSeed(1, 0));
  let base = 1;
  let steps = solve(deal.stones, deal.target).steps;
  for (let seed = 2; seed <= 30 && steps.length >= deal.stones.length - 1; seed++) {
    deal = generateDeal('facile', deriveSeed(seed, 0));
    base = seed;
    steps = solve(deal.stones, deal.target).steps;
  }
  expect(steps.length).toBeLessThan(deal.stones.length - 1);
  let cur = makeStones(deal.stones);
  let nextId = cur.length;
  const moves: Move[] = [];
  for (const st of steps) {
    const pair = pairForStep(cur, st)!;
    moves.push({ a: pair[0], b: pair[1], op: st.op });
    cur = applyMove(cur, pair[0], pair[1], st.op, nextId++)!.stones;
  }
  const exactSave = encodeSave({ level: 'facile', chrono: false, seed: base, index: 0, phase: 'playing', elapsedMs: 0, scores: [], moves });
  const g = game.create(createTestContext({ meta: game.meta, options: { niveau: 'facile', vue: '2d' }, prepared: exactSave }));
  tap(g, upright.actions.hint.x + 10, upright.actions.hint.y + 10);
  expect(g.status.value).toBe(texts.exactReady);
  const targetIdx = cur.findIndex((s) => s.value === deal.target);
  const otherIdx = targetIdx === 0 ? 1 : 0;
  const sa = upright.stones[targetIdx], sb = upright.stones[otherIdx];
  tap(g, sa.x + sa.width / 2, sa.y + sa.height / 2);
  tap(g, upright.ops.add.x + 10, upright.ops.add.y + 10);
  tap(g, sb.x + sb.width / 2, sb.y + sb.height / 2);
  tap(g, upright.actions.hint.x + 10, upright.actions.hint.y + 10);
  expect(g.status.value).not.toBe(texts.exactReady);
  g.dispose();
});

it('requires releasing a tap on the same stone', () => {
  const g = game.create(createTestContext({ meta: game.meta, options: { niveau: 'facile', vue: '2d' }, seed: 1 }));
  const s0 = upright.stones[0];
  g.input({ type: 'pointer', phase: 'down', x: s0.x + s0.width - 3, y: s0.y + s0.height / 2 });
  g.input({ type: 'pointer', phase: 'up', x: s0.x + s0.width + 3, y: s0.y + s0.height / 2 });
  expect(g.status.value).toBe(texts.start);
  g.dispose();
});

it('keeps calculation panel lines inside the panel across all four sizes and both languages', () => {
  const cases = [
    { width: VIEW.width, height: VIEW.height, wide: false, scale: 328 / 360 },
    { width: 767, height: 360, wide: true, scale: 336 / 360 },
    { width: 661, height: 360, wide: true, scale: 296 / 360 },
    { width: 583, height: 360, wide: true, scale: 776 / 360 },
  ];
  const longest = formatStep({ a: 10000, b: 100, op: 'mul', result: 1000000 });
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const pen = Object.assign(createRecordingRenderer({ width: c.width, height: c.height }), { pixels: c.scale });
    const minFont = 12.2 / c.scale;
    const padX = l.expr.width < 120 ? 6 : 10;
    const maxW = l.expr.width - padX * 2;
    const maxBottom = l.expr.y + l.expr.height - 12;
    const fs = Math.max(l.wide ? 15 : 16, minFont);
    for (const line of [fr.historyEmpty, en.historyEmpty, longest]) {
      pen.reset();
      drawPanelText(pen, line, l.expr.x + padX, l.expr.y + 18, maxW, maxBottom, fs, minFont, P.stoneInk);
      for (const call of pen.calls) {
        if (call.method !== 'text') continue;
        const [val, x, , size, , opts] = call.args;
        expect(x + pen.measureText(val, size, opts)).toBeLessThanOrEqual(l.expr.x + l.expr.width);
        expect(size * c.scale).toBeGreaterThanOrEqual(12 - 1e-6);
      }
    }
  }
});

it('draws the bell and parcel to the right of the target number on the slate', () => {
  const d = generateDeal('difficile', 5);
  const state: DrawState = {
    stones: makeStones(d.stones), target: d.target, roundIndex: 0, roundTotal: 5, totalScore: 0, showTimer: true,
    elapsedMs: 5000, history: [], selA: -1, selB: -1, selOp: null, hintA: -1, hintB: -1, hintOp: null, hintUndo: false,
    cursor: -1, focusBtn: null, pressed: null, dragFrom: -1, dragMoved: false, dragX: 0, dragY: 0,
    exactHit: true, bellT: 0, parcelT: 1, review: null,
  };
  const cases = [
    { width: VIEW.width, height: VIEW.height, wide: false, scale: 328 / 360 },
    { width: 767, height: 360, wide: true, scale: 336 / 360 },
    { width: 661, height: 360, wide: true, scale: 296 / 360 },
    { width: 583, height: 360, wide: true, scale: 776 / 360 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    const pen = Object.assign(createRecordingRenderer({ width: c.width, height: c.height }), { pixels: c.scale });
    drawOverlay(pen, l, state, false);
    const bell = pen.calls.find((call) => call.method === 'circle' && call.args[3] === P.brassDay);
    const parcel = pen.calls.find((call) => call.method === 'rect' && call.args[4] === P.parcel);
    expect(bell && bell.method === 'circle' ? bell.args[0] : -1).toBeGreaterThan(l.slate.x + l.slate.width / 2);
    expect(parcel && parcel.method === 'rect' ? parcel.args[0] : -1).toBeGreaterThan(l.slate.x + l.slate.width / 2);
    expect(parcel && parcel.method === 'rect' ? parcel.args[0] + parcel.args[2] : Infinity).toBeLessThanOrEqual(l.slate.x + l.slate.width);
  }
});
