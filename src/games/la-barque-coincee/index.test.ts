import { AGES } from '../../core/ages';
import { resolveOptions } from '../../core/options';
import { expect, it, vi } from 'vitest';
import { withParts } from '../../core/parts';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { flatEye, solidEye } from '../../tiles/eye';
import { upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { fr } from '../../tiles/texts';
import game, { rulesOf } from './index';
import days, { DAYS } from './parts/jour';
import { LEVELS } from './path';
import { REFERENCE_LEVELS } from './reference-levels';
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

it.each(['2d', '3d'])('answers a touch on the water with the advice of the level, in %s', (vue) => {
  const g = game.create(createTestContext({ meta: game.meta, options: { partie: 'chemin', vue } }));
  const before = g.status.value;
  const [x, y] = [game.meta.view.width / 2, game.meta.view.height / 2];
  g.input({ type: 'pointer', phase: 'down', x, y });
  g.input({ type: 'pointer', phase: 'up', x, y });
  advance(g, 0.4);
  expect(g.status.value).not.toBe(before);
});

it.each(['2d', '3d'])('frames the water that is touched, each time, in %s', (vue) => {
  const g = game.create(createTestContext({ meta: game.meta, options: { partie: 'chemin', vue } }));
  const picture = () => {
    const r = createRecordingRenderer(game.meta.view);
    g.render(r);
    return JSON.stringify(r.calls);
  };
  const seen = [picture()];
  for (const y of [0.5, 0.65]) {
    tap(g, game.meta.view.width / 2, game.meta.view.height * y);
    seen.push(picture());
  }
  expect(new Set(seen).size).toBe(3);
});

it('keeps the words of a hint when the water is touched', () => {
  const g = game.create(createTestContext({ meta: game.meta, options: { partie: 'chemin', vue: '2d' } }));
  const { hint } = upright.buttons;
  tap(g, hint.x + hint.width / 2, hint.y + hint.height / 2);
  advance(g, 2);
  const shown = g.status.value;
  expect(shown).toContain('Suis la flèche');
  tap(g, game.meta.view.width / 2, game.meta.view.height / 2);
  advance(g, 0.4);
  expect(g.status.value).toBe(shown);
});

it('deals the first daily harbour on day zero and can finish it by hints', () => {
  expect(days).toBe(DAYS);
  const date = vi.spyOn(Date.prototype, 'toLocaleDateString').mockReturnValue('1970-01-01');
  try {
    const ctx = createTestContext({ meta: game.meta, options: { partie: 'jour', vue: '2d' } });
    const day = withParts(game, value => value === 'jour' ? days : undefined).create(ctx);
    const hulls = (g: typeof day) => {
      const r = createRecordingRenderer(game.meta.view);
      g.render(r);
      return r.calls.filter(c => c.method === 'poly');
    };
    expect(day.chapter!.value.name).toBe(fr.day);
    expect(hulls(day).length).toBeGreaterThan(0);
    expect(hulls(day)).toEqual(hulls(round('2d', DAYS[0]).g));
    expect(hulls(day)).not.toEqual(hulls(round('2d').g));
    const { x, y } = upright.buttons.hint;
    for (let i = 0; i < 40 && !day.outcome.value; i++) {
      tap(day, x + 20, y + 20);
      advance(day, 0.6);
    }
    expect(day.outcome.value?.result).toBe('won');
  } finally {
    date.mockRestore();
  }
});

for (const vue of ['2d', '3d']) {
  it(vue + ' names the whole sailboat under the keyboard cursor', () => {
    const { g } = round(vue);
    press(g, 'left');
    press(g, 'left');
    expect(g.status.value).toContain('barque à voile, gauche ou droite');
  });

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

it('defaults to the little harbour for younger ages and preserves an explicit choice', () => {
  expect([undefined, ...AGES].map(age => resolveOptions(game.meta, {}, age).decor))
    .toEqual(['plaisance', 'petit', 'petit', 'plaisance', 'plaisance']);
  expect(resolveOptions(game.meta, { decor: 'petit' }, '15').decor).toBe('petit');
  expect(resolveOptions(game.meta, { decor: 'plaisance' }, '3-6').decor).toBe('plaisance');
});


it('can start one hinted slide for the wake captures on every reference board', () => {
  for (const n of REFERENCE_LEVELS) for (const vue of ['2d', '3d']) {
    const did = vi.fn();
    const g = game.create(createTestContext({ meta: game.meta, prepared: LEVELS[n-1], options: { vue }, did }));
    advance(g,1.2);
    press(g,'primary');
    press(g,'primary');
    advance(g,1.2);
    expect(did).toHaveBeenCalledWith('hint');
    press(g,'primary');
    expect(did).toHaveBeenCalledWith('move');
  }
});
