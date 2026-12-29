import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import { project } from '../../gl3d/picking';
import type { Mesh } from '../../gl3d/shapes';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { buttonRect, faceAt, fitBoard } from './board';
import module from './index';
import { LAYOUT_IDS, LAYOUT_SLOTS } from './layouts';
import { buildTileMeshes, type Level } from './tileMesh';
import { createTableCamera, DEPTH, HEIGHT, LOOK_3D } from './view3d';

const { meta } = module;
const create = (options: Record<string, string>, seed = 3) => module.create(createTestContext({ seed, meta, options: { vue: '3d', ...options } }));
const scene = (game: GameInstance, reducedMotion = false) => createRecordingRenderer3D({ ...meta.view, reducedMotion }).record(game);
const touchHint = (game: GameInstance) => tap(game, buttonRect('hint').x + 20, buttonRect('hint').y + 20);

function checkWatertight(mesh: Mesh, label: string): void {
  const { vertices, indices, size, centre } = mesh;
  const pointAt = (idx: number): readonly [number, number, number] => [
    vertices[idx * 6] * size[0] + centre[0],
    vertices[idx * 6 + 1] * size[1] + centre[1],
    vertices[idx * 6 + 2] * size[2] + centre[2],
  ];
  const key = ([x, y, z]: readonly [number, number, number]) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const directed = new Map<string, number>();
  let volume = 0;

  for (let i = 0; i < vertices.length; i += 6) {
    const len = Math.hypot(vertices[i + 3], vertices[i + 4], vertices[i + 5]);
    expect(Math.abs(len - 1), `${label} unit normal`).toBeLessThan(1e-3);
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = pointAt(indices[t]);
    const b = pointAt(indices[t + 1]);
    const c = pointAt(indices[t + 2]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const keys = [key(a), key(b), key(c)];
    for (let e = 0; e < 3; e++) {
      const k = `${keys[e]}>${keys[(e + 1) % 3]}`;
      directed.set(k, (directed.get(k) ?? 0) + 1);
    }
  }
  expect(volume, `${label} outward volume`).toBeGreaterThan(0);
  for (const [edge, count] of directed) {
    const [from, to] = edge.split('>');
    expect(count, `${label} unique edge ${edge}`).toBe(1);
    expect(directed.get(`${to}>${from}`), `${label} paired edge ${to}>${from}`).toBe(1);
  }
}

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

  it.each(['high', 'medium', 'low', 'plain'] as const)('builds watertight outward-normal tile meshes at %s', (level: Level) => {
    const meshes = buildTileMeshes(level);
    checkWatertight(meshes.back, `${level} back`);
    checkWatertight(meshes.joint, `${level} joint`);
    checkWatertight(meshes.face, `${level} face`);
  });

  it('stays within the draw-call and triangle budget on every board, at rest and in movement', () => {
    let most = 0;
    let mostUnbaked = 0;
    let mostCalls = 0;
    for (const plateau of LAYOUT_IDS) {
      for (const tuiles of ['images', 'familles']) {
        const game = create({ plateau, tuiles });
        const r3 = createRecordingRenderer3D(meta.view);
        for (const seconds of [0, 0.3, 0.5, 1]) {
          advance(game, seconds);
          const { drawCalls, triangles, still } = r3.record(game).stats();
          expect(drawCalls, `${plateau}/${tuiles}`).toBeLessThanOrEqual(35);
          mostCalls = Math.max(mostCalls, drawCalls);
          most = Math.max(most, triangles);
          mostUnbaked = Math.max(mostUnbaked, triangles - still);
        }
        tap(game, buttonRect('shuffle').x + 20, buttonRect('shuffle').y + 20);
        for (let i = 0; i < 6; i++) {
          advance(game, 0.12);
          const { drawCalls, triangles, still } = r3.record(game).stats();
          expect(drawCalls, `${plateau}/${tuiles} shuffle`).toBeLessThanOrEqual(35);
          mostCalls = Math.max(mostCalls, drawCalls);
          most = Math.max(most, triangles);
          mostUnbaked = Math.max(mostUnbaked, triangles - still);
        }
      }
    }
    expect(mostCalls).toBeLessThanOrEqual(35);
    expect(most).toBeLessThanOrEqual(75_000);
    expect(mostUnbaked).toBeLessThanOrEqual(45_000);
  });

  it('stays under 25,000 triangles at plain level on 144-tile montagne', () => {
    const game = create({ plateau: 'montagne', tuiles: 'familles' });
    advance(game, 2);
    const plainGame: GameInstance = {
      ...game,
      render3d(r3: Renderer3D) {
        const proxy = new Proxy(r3, {
          get(target, prop) {
            const value = Reflect.get(target, prop);
            return prop === 'level' ? 'plain' : typeof value === 'function' ? value.bind(target) : value;
          },
        });
        game.render3d?.(proxy);
      },
    };
    const { triangles } = createRecordingRenderer3D(meta.view).record(plainGame).stats();
    expect(triangles).toBeLessThan(25_000);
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
    const beforeStill = JSON.stringify(scene(game, true).shapes());
    touchHint(game);
    const still = JSON.stringify(scene(game, true).shapes());
    expect(still).not.toBe(beforeStill);
    const first = JSON.stringify(scene(game).shapes());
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
