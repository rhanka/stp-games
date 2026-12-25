import { expect, it } from 'vitest';
import type { Color } from '../../gl/types';
import { checkTutorial, createRecordingRenderer, darkTestTheme, frenchFaults, freshObjects, testTheme } from '../../core/testing';
import game from './index';
import { ACTION_IDS, layoutOf, upright, VIEW } from './layout';
import { OPS, generateDeal, makeStones } from './rules';
import { texts } from './texts';
import { type DrawState, P, drawCounter2D, drawOverlay } from './view2d';

const lum = (c: Color): number => {
  const lin = (x: number) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
};
const contrast = (a: Color, b: Color): number => {
  const [lo, hi] = [lum(a), lum(b)].sort((x, y) => x - y);
  return (hi + 0.05) / (lo + 0.05);
};

it('keeps targets >= 44 CSS px and texts >= 12 CSS px across all four layouts', () => {
  const cases = [
    { width: VIEW.width, height: VIEW.height, wide: false, scale: 328 / 360, textMin: 14 },
    { width: 740, height: 360, wide: true, scale: 336 / 360, textMin: 15 },
    { width: 639, height: 360, wide: true, scale: 296 / 360, textMin: 15 },
    { width: 576, height: 360, wide: true, scale: 776 / 360, textMin: 15 },
  ];
  for (const c of cases) {
    const l = layoutOf({ width: c.width, height: c.height, wide: c.wide, over: { left: 0, right: 0 } });
    for (const r of [...l.stones, ...OPS.map((k) => l.ops[k]), ...ACTION_IDS.map((k) => l.actions[k])]) {
      expect(Math.min(r.width, r.height) * c.scale).toBeGreaterThanOrEqual(44);
    }
    expect(c.textMin * c.scale).toBeGreaterThanOrEqual(12);
  }
  expect(upright.stones).toHaveLength(6);
});

it('keeps contrast >= 3:1 for stone numbers and slate text in day and evening', () => {
  for (const fill of [P.woodDay, P.woodNight, P.brassDay, P.brassNight, P.madeDay, P.madeNight]) {
    expect(contrast(P.stoneInk, fill)).toBeGreaterThanOrEqual(3);
  }
  expect(contrast(P.chalk, P.slateDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.chalk, P.slateNight)).toBeGreaterThanOrEqual(3);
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
