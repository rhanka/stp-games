import { expect, it } from 'vitest';
import { createRecordingRenderer } from '../../core/testing';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { cellAt, VIEW } from '../../grids/layout';
import { createSolidView } from '../../grids/solid';
import type { Sheet } from '../../grids/game';
import { PATH } from './levels';
import { type Glade, read } from './rules';
import { boardFor, flat } from './view';
import { solid } from './view3d';

const puzzle = read(PATH.difficile[0]);
const board = boardFor(puzzle);

it('picks the centre and four inner corners of every square behind the firs', () => {
  const view = createSolidView(solid, board);
  view.camera.update(0, true);
  const point: MutableVec3 = [0, 0, 0];
  const out = { x: 0, y: 0 };
  for (let i = 0; i < 64; i++) {
    const x = board.x(i % 8);
    const z = board.z(Math.floor(i / 8));
    for (const [dx, height, dz] of [[0, 0, 0], [-0.3, 0, -0.3], [0.3, 0, -0.3], [-0.3, 0, 0.3], [0.3, 0, 0.3], [0, solid.tallest, 0.085]]) {
      project(view.camera.camera, x + dx, height, z + dz, point);
      expect(view.flatten(point[0], point[1], out)).toBe(true);
      expect(cellAt(board, out.x, out.y)).toBe(i);
    }
  }
});

it('keeps all sixteen edge numbers readable at phone width', () => {
  const view = createSolidView(solid, board);
  view.camera.update(0, true);
  const sheet = {
    puzzle, board, finish: -1, values: new Int8Array(64).fill(-1), cursor: -1,
    right: new Float32Array(16), hint: null, wrong: null,
  } as unknown as Sheet<Glade>;
  for (const draw of [flat, view.drawOver]) {
    const r = createRecordingRenderer(VIEW);
    draw(r, sheet);
    const labels = r.calls.flatMap(call => call.method === 'text' ? [call.args] : []);
    expect(labels).toHaveLength(16);
    for (const [, x, y, size] of labels) {
      expect(size * 336 / VIEW.width).toBeGreaterThanOrEqual(14);
      expect(Math.min(x, y, VIEW.width - x, VIEW.height - y)).toBeGreaterThan(size / 2);
    }
  }
});
