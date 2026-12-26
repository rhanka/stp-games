import { expect, it } from 'vitest';
import { checkTutorial, createRecordingRenderer, darkTestTheme, frenchFaults, freshObjects, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import game from './index';
import { BUTTON_IDS, layoutOf, upright, VIEW } from './layout';
import { generateBoard } from './rules';
import { texts } from './texts';
import { type DrawState, drawOverlay, drawPond2D, P } from './view2d';

it('keeps stones >= 44 CSS px on 7x7 upright and all texts >= 12 CSS px across four viewports', () => {
  const board = generateBoard('moyen', 5);
  const state: DrawState = {
    board, cells: board.givens, wrong: new Set<number>(), anchor: Math.max(0, board.givens.indexOf(1)), dir: 1, canUndo: false,
    nextVal: 2, cursor: -1, hintCell: -1, eraseMode: false, pressed: null, checksLeft: 3, elapsedMs: 5000,
    frogX: 0, frogY: 0, frogZ: 0, walking: false, time: 0.5,
  };
  expect((upright.board.width / 7) * (336 / VIEW.width)).toBeGreaterThanOrEqual(44);
  const cases = [
    { shape: { width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } }, scale: 336 / VIEW.width },
    { shape: { width: 767, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 336 / 360 },
    { shape: { width: 661, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 296 / 360 },
    { shape: { width: 583, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 776 / 360 },
  ];
  for (const { shape, scale } of cases) {
    const l = layoutOf(shape);
    for (const id of BUTTON_IDS) expect(l.buttons[id].height * scale).toBeGreaterThanOrEqual(44);
    const r = Object.assign(createRecordingRenderer({ width: shape.width, height: shape.height }), { pixels: scale });
    drawOverlay(r, l, state, false);
    for (const call of r.calls) if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12 - 1e-6);
  }
});

it('keeps board and Next panel clear of page status on flat phones', () => {
  const flat740 = { shape: { width: 767, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 336 / 360, minX: 225 };
  const flat568 = { shape: { width: 661, height: 360, wide: true, over: { left: 0, right: 0 } }, scale: 296 / 360, minX: 200 };
  for (const { shape, scale, minX } of [flat740, flat568]) {
    const l = layoutOf(shape);
    expect(l.board.x * scale).toBeGreaterThanOrEqual(minX);
    expect(l.edge.y * scale).toBeGreaterThanOrEqual(185);
    expect(l.edge.x + l.edge.width).toBeLessThanOrEqual(l.board.x);
  }
});

it('keeps >= 3:1 contrast on stone numbers and >= 4.5:1 on panels in day and evening', () => {
  expect(contrast(P.ink, P.givenDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.ink, P.stoneDay)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.white, P.givenNight)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.ink, P.stoneNight)).toBeGreaterThanOrEqual(3);
  expect(contrast(P.ink, P.btnDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.white, P.btnNight)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.stoneRimDay, P.btnDay)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(P.givenRimNight, P.btnNight)).toBeGreaterThanOrEqual(4.5);
});

it('allocates no fresh objects in idle 2D frames', () => {
  const board = generateBoard('facile', 5);
  const state: DrawState = {
    board, cells: board.givens, wrong: new Set<number>(), anchor: Math.max(0, board.givens.indexOf(1)), dir: 1, canUndo: false,
    nextVal: 2, cursor: -1, hintCell: -1, eraseMode: false, pressed: null, checksLeft: Infinity, elapsedMs: 5000,
    frogX: 0, frogY: 0, frogZ: 0, walking: false, time: 0.5,
  };
  for (const theme of [testTheme, darkTestTheme]) {
    const r = Object.assign(createRecordingRenderer(VIEW), { theme });
    expect(freshObjects(r, (pen) => {
      drawPond2D(pen, upright, state);
      drawOverlay(pen, upright, state, false);
    })).toEqual([]);
  }
});

it('passes the tutorial check and French text check', () => {
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});
