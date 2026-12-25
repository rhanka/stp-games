import { expect, it } from 'vitest';
import { placeWide } from '../../shell/placeBoard';
import { layoutOf, upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { LEVELS } from './levels';
import { rulesOf } from './rules';
import { evening, facade } from './view2d';

it('keeps the window targets clear of the controls and large enough for a finger', () => {
  for (const row of LEVELS) {
    const h = rulesOf(readBoard(row.split('|')[0]));
    for (const { layout, scale } of [
      { layout: upright, scale: 336/360 },
      ...[[716, 336], [544, 296], [1256, 776]].map(([width, height]) => {
        const place = placeWide({ width, height }, 540, null);
        return { layout: layoutOf(place.shape), scale: place.scale };
      }),
    ]) {
      const eye = facade(layout, h);
      expect(eye.grid.size * scale).toBeGreaterThanOrEqual(44);
      for (const i of h.windows) {
        const b = eye.around(i);
        expect(b.x).toBeGreaterThanOrEqual(layout.board.x);
        expect(b.x + b.width).toBeLessThanOrEqual(layout.board.x + layout.board.width);
        for (const dx of [0.1, 0.5, 0.9]) for (const dy of [0.1, 0.5, 0.9]) {
          expect(eye.pick(b.x + dx*b.width, b.y + dy*b.height)).toBe(i);
        }
      }
    }
  }
});

it('reverses in place and shows the final pose immediately with reduced motion', () => {
  const h = rulesOf(readBoard('*..'));
  const s = evening(h, 1);
  s.state = 0;
  s.update(0.2);
  const before = s.room(0, false);
  expect(before.yawn).toBeGreaterThan(0);
  expect(s.room(0, true)).toEqual({ gap: 0, light: 0, yawn: 0 });
  expect(s.finish(true)).toBe(1);
  s.state = 1;
  expect(s.room(0, false).light).toBe(before.light);
  s.update(0.2);
  expect(s.room(0, false).light).toBe(1);
});
