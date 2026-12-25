import { expect, it } from 'vitest';
import { checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { flatEye, solidEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { fr } from '../../tiles/texts';
import game, { rulesOf } from './index';
import { LEVELS } from './path';
import { harbourView } from './view3d';

function round(vue: string, prepared = LEVELS[0]) {
  const g = game.create(createTestContext({ meta: game.meta, prepared, options: { vue } }));
  const board = readBoard(prepared.split('|')[0]);
  const view = harbourView(rulesOf(board));
  const eye = (vue === '3d' ? solidEye : flatEye)(upright, board.width, board.height, view);
  const point = (cell: number) => {
    const p = { x: 0, y: 0 };
    eye.spot(cell, p);
    return p;
  };
  const drag = (from: number, to: number) => {
    g.input({ type: 'pointer', phase: 'down', ...point(from) });
    g.input({ type: 'pointer', phase: 'move', ...point(to) });
    g.input({ type: 'pointer', phase: 'up', ...point(to) });
  };
  const count = () => {
    const r = createRecordingRenderer(game.meta.view);
    g.render(r);
    return r.texts().find(t => t.startsWith('Coups '));
  };
  return { g, drag, count, point };
}

it('can complete the lesson by its targets', () => expect(checkTutorial(game)).toEqual([]));

for (const vue of ['2d', '3d']) {
  it(vue + ' counts two slides to the gate and keeps a longer solution a win', () => {
    for (const extra of [false,true]) {
      const { g, drag, count } = round(vue);
      if (extra) drag(10,14);
      drag(13,12); // perpendicular
      drag(13,8);
      drag(extra ? 11 : 10,14);
      expect(count()).toBe(extra ? 'Coups 3' : 'Coups 2');
      expect(g.status.value).toBe(fr.solved[extra ? 1 : 2]);
    }
  });

  it(vue + ' cannot tunnel through the next hull even in one event', () => {
    const { drag, count } = round(vue, '...../..b../aab../...../.....|2');
    drag(10,14);
    expect(count()).toBe('Coups 0');
  });

  it(vue + ' joins drags and key presses into one undo, even without a frame between them', () => {
    const { drag, count, g, point } = round(vue);
    drag(8,13);
    drag(13,18);
    const p = point(18);
    tap(g,p.x,p.y);
    press(g,'up');
    press(g,'up');
    expect(count()).toBe('Coups 1');
    press(g,'secondary');
    expect(count()).toBe('Coups 0');
    drag(13,8);
    drag(10,14);
    expect(g.status.value).toBe(fr.solved[2]);
  });

  it(vue + ' reaches the gate in two moves by the keys alone', () => {
    const { g, count } = round(vue);
    for (const key of ['right','right','primary','up','primary','down','left','left','primary','right','right','right'] as const) press(g,key);
    expect(count()).toBe('Coups 2');
    expect(g.status.value).toBe(fr.solved[2]);
  });
}
