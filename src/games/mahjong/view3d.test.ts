import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { buttonRect, faceAt, fitBoard } from './board';
import module from './index';
import { LAYOUT_IDS, LAYOUT_SLOTS } from './layouts';
import { createTableCamera, LOOK_3D } from './view3d';

const { meta } = module;
const create = (options: Record<string, string>, seed = 3) => module.create(createTestContext({ seed, meta, options: { vue: '3d', ...options } }));
const scene = (game: GameInstance, reducedMotion = false) => createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);
const touchHint = (game: GameInstance) => tap(game, buttonRect('hint').x + 20, buttonRect('hint').y + 20);

/** Size of a tile in the scene, as in view3d.ts. */
const HEIGHT = LOOK_3D.liftX / 0.25;
const DEPTH = LOOK_3D.depth / Math.sin(Math.PI / 3);

describe('3D view', () => {
  it('is the view by default, and the 2D one has no scene', () => {
    const byDefault = module.create(createTestContext({ meta }));
    expect(byDefault.render3d).toBeDefined();
    expect(create({ vue: '2d' }).render3d).toBeUndefined();
  });

  it.each(LAYOUT_IDS)('%s: the camera shows every face where the finger looks for it', (id) => {
    const frame = fitBoard(LAYOUT_SLOTS[id], LOOK_3D);
    const camera = createTableCamera(frame);
    const point: MutableVec3 = [0, 0, 0];
    for (const { x, y, z } of LAYOUT_SLOTS[id]) {
      const face = faceAt(frame, x, y, z);
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        expect(project(camera, x / 2 + i, (z + 1) * HEIGHT, (y / 2 + j) * DEPTH, point)).toBe(true);
        expect(point[0]).toBeCloseTo(face.x + i * face.width, 2);
        expect(point[1]).toBeCloseTo(face.y + j * face.height, 2);
      }
    }
  });

  it('stays within the budget on every board, at rest and in movement', () => {
    let most = 0;
    for (const plateau of LAYOUT_IDS) {
      for (const tuiles of ['images', 'familles']) {
        const game = create({ plateau, tuiles });
        const r3 = createRecordingRenderer3D(meta.view);
        for (const seconds of [0, 0.3, 0.5, 1]) {
          advance(game, seconds);
          const { drawCalls, triangles } = r3.record(game).stats();
          expect(drawCalls).toBeLessThan(20);
          most = Math.max(most, triangles);
        }
        tap(game, buttonRect('shuffle').x + 20, buttonRect('shuffle').y + 20);
        for (let i = 0; i < 6; i++) {
          advance(game, 0.12);
          most = Math.max(most, r3.record(game).stats().triangles);
        }
      }
    }
    expect(most).toBeLessThan(50_000);
  });

  it('drops the tiles into place, except with reduced motion', () => {
    const game = create({});
    const still = JSON.stringify(scene(game, true).shapes());
    expect(JSON.stringify(scene(game).shapes())).not.toBe(still);
    advance(game, 2);
    expect(JSON.stringify(scene(game, true).shapes())).toBe(still);
    expect(JSON.stringify(scene(game).shapes())).toBe(still);
  });

  it('makes the hinted pair hop, and only frames it with reduced motion', () => {
    const game = create({});
    advance(game, 2);
    const before = scene(game, true).stats().instances;
    touchHint(game);
    expect(scene(game, true).stats().instances).toBe(before + 8); // four diamonds on each tile
    const first = JSON.stringify(scene(game).shapes());
    const still = JSON.stringify(scene(game, true).shapes());
    advance(game, 0.2);
    expect(JSON.stringify(scene(game).shapes())).not.toBe(first);
    expect(JSON.stringify(scene(game, true).shapes())).toBe(still);
  });

  it('draws the buttons over the scene, without a clear', () => {
    const game = create({});
    const r = createRecordingRenderer(meta.view);
    game.render(r);
    expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
    expect(r.texts()).toEqual(['Annuler', 'Indice', 'Mélanger']);
  });
});
