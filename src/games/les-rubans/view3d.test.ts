import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { DAY, EVENING, shade } from '../../gl3d/moods';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { cellRect, UPRIGHT, VIEW } from '../../grids/layout';
import { middleOf } from '../../grids/testing';
import { placeWide } from '../../shell/placeBoard';
import game from './index';
import { indexOf, plan } from './layout';
import nine from './parts/9';
import { read } from './rules';
import { ivory, type Needle, shineAt, sign, silk } from './view';

it('gives each pair a distinct silhouette without using its colour', () => {
  const shapes = silk.map((color, i) => {
    expect(contrast(color, ivory)).toBeGreaterThan(4.5);
    for (const mood of [DAY, EVENING]) {
      const cap = shade(mood, [0, 1, 0], color, { material: 'enamel' });
      expect(contrast(cap, shade(mood, [0, 1, 0], ivory, { material: 'matte' }))).toBeGreaterThan(3);
    }
    const marks: number[][] = [];
    const pen: Needle = {
      bar(x, y, w, d, angle) { marks.push([x, y, w, d, angle]); },
      dot(x, y, r) { marks.push([x, y, r]); },
      fold() {}, shine() {},
    };
    sign(pen, i, 0, 0, 1, 0);
    expect(marks.length).toBeGreaterThan(0);
    return JSON.stringify(marks);
  });
  expect(new Set(shapes).size).toBe(9);
  expect(new Set(silk.map(c => c.join(','))).size).toBe(9);
});

it('picks every square after a change of view or screen size', () => {
  const grid = read(9, nine[0]);
  for (const vue of ['3d', '2d'] as const) {
    const table = plan(9);
    table.orbit.show(vue, true);
    for (const [width, height] of [[360, 640], [568, 320], [740, 360], [1280, 800]]) {
      const wide = placeWide({ width: width - 24, height: height - 24 }, VIEW.height, { width: 100, height: 228 });
      if (width > height) table.fit(wide.shape);
      const scale = width > height ? wide.scale : 336 / VIEW.width;
      const l = table.layout;
      for (const b of [...l.buttons, ...l.panelButtons, l.brushes(2)[1]]) {
        expect(Math.min(b.width, b.height) * scale).toBeGreaterThanOrEqual(44);
      }
      expect((l.letter || 15) * scale).toBeGreaterThanOrEqual(12);
      for (let at = 0; at < 81; at++) {
        const [x, y] = middleOf(table.target(cellRect(table.board, at)));
        expect(indexOf(9, table.pick(x, y, grid))).toBe(at);
      }
    }
  }
});

it('shows the whole board within the scene budget and lights each ribbon in turn', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const reducedMotion of [false, true]) {
    const round = game.create({ ...createTestContext({ meta: game.meta, options: { taille: '9' } }), part: nine });
    const scene = createRecordingRenderer3D({ ...VIEW, theme, reducedMotion });
    const draw = () => {
      const { triangles, drawCalls } = scene.record(round).stats();
      expect(triangles).toBeLessThanOrEqual(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
    };
    draw();
    for (let i = 0; i < 9; i++) {
      tap(round, ...middleOf(UPRIGHT.buttons[1]));
      draw();
      tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
    }
    draw();
    advance(round, 0.12);
    draw();
    if (reducedMotion) {
      expect(scene.shapes('halo')).toHaveLength(0);
      expect(round.outcome.value?.result).toBe('won');
    } else {
      expect(round.outcome.value).toBeNull();
      expect(scene.shapes('halo').length).toBeGreaterThan(0);
      advance(round, 1.85);
      expect(round.outcome.value?.result).toBe('won');
    }
    round.view!.show('2d');
    const flat = Object.assign(createRecordingRenderer({ ...VIEW, reducedMotion }), { theme });
    round.render(flat);
    expect(flat.calls.some(c => c.method === 'poly')).toBe(true);
  }
  for (let i = 0; i < 9; i++) {
    const peak = (i + 0.675) * 1.8 / 10;
    expect(shineAt(peak, i, 9, 0)).toBeCloseTo(1);
    expect(shineAt(peak, i + 1, 9, 0)).toBe(0);
    expect(shineAt(1.81, i, 9, 1)).toBe(0);
  }
});
