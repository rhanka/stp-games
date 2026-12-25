import { expect, it } from 'vitest';
import { createRecordingRenderer, createTestContext, darkTestTheme, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { DAY, EVENING, shade } from '../../gl3d/moods';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { cellRect, stoneOf, UPRIGHT, VIEW } from '../../grids/layout';
import { middleOf } from '../../grids/testing';
import { recordSolid } from '../../shell/build/solids';
import { placeWide } from '../../shell/placeBoard';
import game from './index';
import { indexOf, plan } from './layout';
import nine from './parts/9';
import { read, spool } from './rules';
import { ivory, type Needle, sign, silk } from './view';

it('gives each pair a distinct silhouette without using its colour', () => {
  const shapes = silk.map((color, i) => {
    expect(contrast(color, ivory)).toBeGreaterThan(4.5);
    for (const mood of [DAY, EVENING]) {
      const cap = shade(mood, [0, 1, 0], color, { material: 'enamel' });
      const cloth = shade(mood, [0, 1, 0], color, { material: 'satin' });
      expect(contrast(cloth, shade(mood, [0, 1, 0], ivory, { material: 'satin' }))).toBeGreaterThan(3);
      expect(contrast(cap, shade(mood, [0, 1, 0], ivory, { material: 'matte' }))).toBeGreaterThan(3);
    }
    const marks: number[][] = [];
    const pen: Needle = {
      bar(x, y, w, d, angle) { marks.push([x, y, w, d, angle]); },
      dot(x, y, r) { marks.push([x, y, r]); },
      fold() {},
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
      table.fit(width > height ? wide.shape : { ...VIEW, wide: false, over: { left: 0, right: 0 } });
      const scale = width > height ? wide.scale : 336 / VIEW.width;
      const l = table.layout;
      for (const b of [...l.buttons, ...l.panelButtons, l.brushes(2)[1], stoneOf(l.path, 0), l.path.close]) {
        expect(Math.min(b.width, b.height) * scale).toBeGreaterThanOrEqual(44);
      }
      expect((l.letter || 15) * scale).toBeGreaterThanOrEqual(12);
      for (let at = 0; at < 81; at++) {
        const [x, y] = middleOf(table.target(cellRect(table.board, at)));
        expect(indexOf(9, table.pick(x, y, grid))).toBe(at);
        const height = spool(grid, at) >= 0 ? 0.32 : 0.035;
        for (const [dx, dz] of [[0, 0], [-0.2, -0.2], [-0.2, 0.2], [0.2, -0.2], [0.2, 0.2]]) {
          const pos: MutableVec3 = [x + dx * table.board.pitch * l.sheet.zoom, y + dz * table.board.pitch * l.sheet.zoom, 0];
          if (vue === '3d') project(table.orbit.camera, at % 9 - 4 + dx, height, Math.floor(at / 9) - 4 + dz, pos);
          expect(indexOf(9, table.pick(pos[0], pos[1], grid))).toBe(at);
        }
      }
    }
  }
});

it('shows the whole board within the scene budget and lights the spools at the finish', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const reducedMotion of [false, true]) {
    const round = game.create({ ...createTestContext({ meta: game.meta, options: { taille: '9' } }), part: nine });
    const scene = createRecordingRenderer3D({ ...VIEW, theme, reducedMotion });
    const draw = () => {
      const { triangles, drawCalls } = scene.record(round).stats();
      const overlay = Object.assign(createRecordingRenderer({ ...VIEW, reducedMotion }), { theme });
      round.render(overlay);
      expect(overlay.calls.some(c => c.method === 'clear')).toBe(false);
      expect(triangles).toBeLessThanOrEqual(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
    };
    draw();
    const span = (z: number) => {
      const left: MutableVec3 = [0, 0, 0], right: MutableVec3 = [0, 0, 0];
      project(scene.camera!, -4.65, 0, z, left);
      project(scene.camera!, 4.65, 0, z, right);
      return right[0] - left[0];
    };
    expect(span(-4.65) / span(4.65)).toBeCloseTo(0.93, 3);
    for (let i = 0; i < 9; i++) {
      tap(round, ...middleOf(UPRIGHT.buttons[1]));
      draw();
      tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
    }
    draw();
    expect(round.outcome.value?.result).toBe('won');
    expect(scene.shapes('halo')).toHaveLength(reducedMotion ? 0 : 18);
    round.view!.show('2d');
    const flat = Object.assign(createRecordingRenderer({ ...VIEW, reducedMotion }), { theme });
    round.render(flat);
    expect(flat.calls.some(c => c.method === 'poly')).toBe(true);
  }
});

it('records both turned profiles for the shelf', () => {
  const solid = recordSolid(game, darkTestTheme);
  expect(solid.shapes.filter(shape => shape[0] === 'l')).toHaveLength(2);
  expect(solid.parts).toHaveLength(10);
});
