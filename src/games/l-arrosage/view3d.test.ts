import { expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, tap, testTheme } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { cellAt, cellRect, stoneOf, VIEW } from '../../grids/layout';
import { createSolidView } from '../../grids/solid';
import { placeWide } from '../../shell/placeBoard';
import game from './index';
import { gardenLayout } from './round';
import jet from './parts/jet';
import potager from './parts/potager';
import { solid } from './view3d';
import { Water } from './water';

it('picks the pipes at channel height and keeps the far row readable', () => {
  for (const text of [jet[0], potager[0]]) {
    const { board } = new Water(text);
    for (const [width, height] of [[360, 640], [568, 320], [740, 360], [1280, 800]]) {
      const view = createSolidView(solid, board);
      const { shape, scale } = placeWide({ width: width - 24, height: height - 24 }, VIEW.height, { width: 100, height: 220 });
      if (width > height) view.fit(gardenLayout(shape));
      view.camera.update(1, true);
      const point: [number, number, number] = [0, 0, 0];
      const flat = { x: 0, y: 0 };
      const seen = (i: number) => view.seenRect(cellRect(board, i));
      expect(seen(0).width).toBeLessThan(seen(board.columns * (board.rows - 1)).width);
      for (let i = 0; i < board.columns * board.rows; i++) {
        const box = seen(i);
        expect(Math.min(box.width, box.height) * (width > height ? scale : 336 / 360)).toBeGreaterThanOrEqual(44);
        for (const [dx, dz] of [[0, 0], [-0.32, 0], [0.32, 0], [0, -0.32], [0, 0.32]]) {
          project(view.camera.camera, board.x(i % board.columns) + dx, 0.03, board.z(Math.floor(i / board.columns)) + dz, point);
          expect(view.flatten(point[0], point[1], flat)).toBe(true);
          expect(cellAt(board, flat.x, flat.y)).toBe(i);
        }
      }
    }
  }
});

it('keeps both a leaking and a flowering bed within the scene budget', () => {
  for (const theme of [testTheme, darkTestTheme]) for (const text of [potager[0], potager[1], potager[9], potager[15]]) {
    const w = new Water(text);
    const view = createSolidView(solid, w.board);
    const r = createRecordingRenderer3D({ ...VIEW, theme, reducedMotion: true });
    for (const state of [w.puzzle.initial, w.puzzle.solution]) {
      w.connect(state);
      const stats = r.record({ render3d: (scene) => view.draw(scene, w) }).stats();
      expect(stats.drawCalls).toBeLessThanOrEqual(40);
      expect(stats.triangles).toBeLessThanOrEqual(60000);
    }
  }
});

it('fits the bed, controls, path and hint at phone sizes in both views', () => {
  for (const vue of ['2d', '3d']) for (const [width, height] of [[360, 640], [568, 320], [740, 360]]) {
    const wide = width > height;
    const placed = placeWide({ width: width - 24, height: height - 24 }, VIEW.height, { width: 100, height: 220 });
    const scale = wide ? placed.scale : 336 / VIEW.width;
    const shape = wide ? placed.shape : { ...VIEW, wide, over: { left: 0, right: 0 } };
    const layout = gardenLayout(shape);
    const g = game.create({ ...createTestContext({ options: { vue, jardin: 'potager' } }), part: potager });
    g.fit!(shape);
    advance(g, 1);
    const { board } = new Water(potager[0]);
    const boxes = [...layout.buttons, ...layout.panelButtons, ...layout.brushes(2), layout.path.close,
      ...potager.map((_, i) => stoneOf(layout.path, i)), g.target3d!(cellRect(board, 0))!];
    for (const box of boxes) expect(Math.min(box.width, box.height) * scale).toBeGreaterThanOrEqual(44);
    const r = createRecordingRenderer(shape);
    const draw = () => {
      r.reset();
      g.render(r);
      for (const call of r.calls) if (call.method === 'text') expect(call.args[3] * scale).toBeGreaterThanOrEqual(12);
    };
    draw();
    const [restart, tally] = layout.brushes(2);
    const size = layout.letter || 17;
    expect(r.measureText('11/11', size, { weight: 'bold' }) + 1.5 * size).toBeLessThan(tally.width);
    expect(r.measureText('Restart', layout.letter || 15, { weight: 'bold' })).toBeLessThan(restart.width);
    for (const box of [layout.buttons[1], layout.panelButtons[1], layout.buttons[2]]) {
      tap(g, box.x + box.width / 2, box.y + box.height / 2);
      draw();
    }
  }
});
