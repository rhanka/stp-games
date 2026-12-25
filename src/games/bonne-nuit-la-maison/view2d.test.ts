import { expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects } from '../../core/testing';
import { luminance } from '../../gl/color';
import { placeWide } from '../../shell/placeBoard';
import { layoutOf, upright } from '../../tiles/layout';
import { readBoard } from '../../tiles/rules';
import { LEVELS } from './levels';
import { rulesOf } from './rules';
import { C, drawFlat, evening, facade, marks } from './view2d';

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
      if (layout.wide) {
        expect(layout.buttons.hint.height * scale).toBeGreaterThanOrEqual(44);
        expect(layout.size * scale).toBeGreaterThanOrEqual(12);
      }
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

it('keeps reduced-motion colours close and caps rapid reversals to two per second', () => {
  expect(Math.abs(luminance(C.quietGlass) - luminance(C.quietCloth))).toBeLessThan(0.06);
  for (const still of [false, true]) {
    const h = rulesOf(readBoard('*..'));
    const s = evening(h, 1);
    let last = s.room(0, still).light;
    let dir = 0;
    let turns = 0;
    for (let step = 0; step < 60; step++) {
      if (step % 15 === 0) s.state = step % 30 === 0 ? 0 : 1;
      s.update(1 / 60);
      const now = s.room(0, still).light;
      const next = Math.sign(now - last);
      if (next && next !== dir) {
        turns++;
        dir = next;
      }
      last = now;
    }
    expect(turns).toBeLessThanOrEqual(2);
  }
});

it('keeps the roof, chimney, moon and lantern on screen and clear of the controls', () => {
  const h = rulesOf(readBoard('.../.../...'));
  for (const layout of [
    upright,
    ...[[716, 336], [544, 296], [1256, 776]].map(([width, height]) => layoutOf(placeWide({ width, height }, 540, null).shape)),
  ]) {
    const eye = facade(layout, h);
    expect(eye.grid.y - 0.53 * eye.grid.size).toBeGreaterThanOrEqual(0);
    const r = createRecordingRenderer({ width: layout.width, height: layout.height });
    const s = evening(h, 0);
    s.rest = 1;
    marks(r, eye, h, s, [], -1, layout);
    const [mx, my, mr] = r.calls.find(c => c.method === 'circle' && c.args[2] === 31)!.args as unknown as [number, number, number];
    expect(my - mr).toBeGreaterThanOrEqual(0);
    expect(my + mr).toBeLessThanOrEqual(layout.height);
    const blocks = layout.wide && layout.low ? [layout.head, ...Object.values(layout.buttons)]
      : layout.wide ? Object.values(layout.buttons) : [layout.head];
    for (const b of blocks) expect(mx + mr > b.x && mx - mr < b.x + b.width && my + mr > b.y && my - mr < b.y + b.height).toBe(false);
    const [lx, ly, lr] = r.calls.find(c => c.method === 'circle' && c.args[2] === 26)!.args as unknown as [number, number, number];
    for (const b of layout.wide ? Object.values(layout.buttons) : []) {
      expect(lx + lr > b.x && lx - lr < b.x + b.width && ly + lr > b.y && ly - lr < b.y + b.height).toBe(false);
    }
  }
});

it('allocates no fresh objects or colours when drawing its own 2D frame (excluding shared eye.outline)', () => {
  const h = rulesOf(readBoard('.../.../...'));
  const eye = facade(upright, h);
  const s = evening(h, h.start);
  const r = createRecordingRenderer(upright);
  const ownEye = { ...eye, outline() {} };
  expect(freshObjects(r, pen => {
    drawFlat(pen, ownEye, h, s);
    marks(pen, ownEye, h, s, [0], 4, upright);
  })).toEqual([]);
});

it('previews only net changes for held switches and gives nurseries their own outline', () => {
  const h = rulesOf(readBoard('o../...'));
  const eye = facade(upright, h);
  const s = evening(h, h.start);
  const r = createRecordingRenderer(upright);
  const outlines: number[] = [];
  const spyEye = { ...eye, outline(_pen: typeof r, i: number) { outlines.push(i); } };
  const mintDots = (target: typeof eye) => r.calls.filter(c => c.method === 'circle' && c.args[3] === C.mint)
    .map(c => target.pick(c.args[0] as number, c.args[1] as number));

  marks(r, spyEye, h, s, [0], -1, upright);
  expect(outlines).toEqual([]);
  expect(mintDots(eye)).toEqual([]);
  expect(r.calls.some(c => c.method === 'line' && c.args[5] === C.milk)).toBe(true);

  r.reset();
  outlines.length = 0;
  const h2 = rulesOf(readBoard('.../...'));
  const eye2 = facade(upright, h2);
  const s2 = evening(h2, h2.start);
  const spyEye2 = { ...eye2, outline(_pen: typeof r, i: number) { outlines.push(i); } };
  marks(r, spyEye2, h2, s2, [0, 2], -1, upright);
  expect(outlines).toEqual([0, 2]);
  expect([...new Set(mintDots(eye2))].sort()).toEqual([3, 5]);
});
