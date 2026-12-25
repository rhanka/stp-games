import { expect, it } from 'vitest';
import { checkTutorial, createRecordingRenderer, frenchFaults, freshObjects } from '../../core/testing';
import game from './index';
import { layoutOf, upright, VIEW } from './layout';
import { generateBoard } from './rules';
import { texts } from './texts';
import { type DrawState, drawOverlay, drawPond2D } from './view2d';

it('keeps stones >= 44 CSS px on 7x7 at 360x640 and numbers >= 14 CSS px', () => {
  const scale = 336 / VIEW.width;
  expect((upright.board.width / 7) * scale).toBeGreaterThanOrEqual(44);
  expect(Math.max(15, (upright.board.width / 7) * 0.42) * scale).toBeGreaterThanOrEqual(14);
  for (const [width, height] of [[716, 336], [544, 296], [1256, 776]] as const) {
    const l = layoutOf({ width, height: 360, wide: true, over: { left: 0, right: 0 } });
    expect(l.board.width).toBe(340);
  }
});

it('allocates no fresh objects in idle 2D frames', () => {
  const board = generateBoard('facile', 5);
  const state: DrawState = {
    board, cells: board.givens, wrong: new Set<number>(), anchor: Math.max(0, board.givens.indexOf(1)), dir: 1,
    nextVal: 2, cursor: -1, hintCell: -1, eraseMode: false, pressed: null, checksLeft: Infinity, elapsedMs: 5000,
    frogX: 0, frogY: 0, frogZ: 0, walking: false, time: 0.5,
  };
  const r = createRecordingRenderer(VIEW);
  expect(freshObjects(r, (pen) => {
    drawPond2D(pen, upright, state);
    drawOverlay(pen, upright, state, false);
  })).toEqual([]);
});

it('passes the tutorial check and French text check', () => {
  expect(checkTutorial(game)).toEqual([]);
  expect(frenchFaults(texts)).toEqual([]);
});
