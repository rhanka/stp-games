import { expect, it, vi } from 'vitest';
import { createTestContext, press } from '../core/testing';
import * as picking from '../gl3d/picking';
import { createTileGame } from './game';

it('lands a direct pull before the next input, with one undo for a continued pull', () => {
  let across = 0;
  const module = createTileGame({
    meta: { id: 'sur-la-glace', title: '', summary: '', learning: '', rules: [] },
    levels: ['..../..../..../....|3'], days: [], chapters: [], advice: [], counted: 'Moves', aim: '',
    cursor: true, reward() {},
    rulesOf: () => ({
      start: '0', isState: () => true, isDone: s => s === '3', next: s => [String(+s + 1)],
      steps: () => [], pointer: () => [0, 1], tap: () => null,
      pull(state, cell, dx) {
        across = dx;
        return {
          offset: dx, destination: cell + 1, blocked: false,
          step: dx > 0.5 ? { to: String(+state + 1), counts: state === '0', time: 0.2 } : null,
        };
      },
    }),
    viewOf: () => ({ rim: 0, high: 0, draw2d() {}, ground2d() {}, draw3d() {} }),
  });
  const game = module.create({ ...createTestContext({ meta: module.meta, options: { vue: '2d' } }), did() {} });
  for (let i = 0; i < 2; i++) {
    game.input({ type: 'pointer', phase: 'down', x: 50, y: 200 });
    game.input({ type: 'pointer', phase: 'up', x: 140, y: 200 });
    expect(game.status.value).toMatch(/1\.$/);
  }
  press(game, 'secondary');
  expect(game.status.value).toMatch(/0\.$/);
  const solid = module.create(createTestContext({ meta: module.meta, did() {} }));
  solid.input({ type: 'pointer', phase: 'down', x: 70, y: 180 });
  solid.input({ type: 'pointer', phase: 'move', x: 70, y: 390 });
  expect(across).toBe(0);
  const pick = vi.spyOn(picking, 'pickGround').mockReturnValueOnce(false);
  try {
    solid.input({ type: 'pointer', phase: 'up', x: 260, y: 180 });
    expect(pick).toHaveBeenCalled();
    expect(across).toBe(0);
  } finally {
    pick.mockRestore();
  }
});

it('lands both the walk and the push of a hint before the next input', () => {
  const actions: string[] = [];
  const module = createTileGame({
    meta: { id: 'sur-la-glace', title: '', summary: '', learning: '', rules: [] },
    levels: ['..../..../..../....|1'], days: [], chapters: [], advice: [], counted: 'Moves', aim: '',
    cursor: true, reward() {},
    rulesOf: () => ({
      start: '0', isState: () => true, isDone: s => s === '2', next: () => ['2'],
      steps: () => [{ to: '1', counts: false, time: 0.1 }, { to: '2', counts: true, time: 0.2 }],
      pointer: () => [0, 1], tap: () => null, pull: () => null,
    }),
    viewOf: () => ({ rim: 0, high: 0, draw2d() {}, ground2d() {}, draw3d() {} }),
  });
  const game = module.create(createTestContext({ meta: module.meta, did: a => actions.push(a) }));
  game.update(1 / 60);
  press(game, 'primary');
  press(game, 'primary');
  press(game, 'primary');
  expect(actions).toEqual(['hint', 'done', 'move']);
});
