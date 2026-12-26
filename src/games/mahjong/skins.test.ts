import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { isLook, resolveOptions } from '../../core/options';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, tap, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { shade } from '../../gl3d/moods';
import type { Mesh } from '../../gl3d/shapes';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { Renderer3D } from '../../gl3d/types';
import { type Ink, marksOf } from './art';
import { buttonRect, faceAt, fitBoard, tileAt, VIEW } from './board';
import module from './index';
import { LAYOUT_SLOTS } from './layouts';
import { look } from './look';
import doux from './parts/doux';
import laque from './parts/laque';
import { createLayout, deal, removePair } from './rules';
import { en, fr } from './texts';
import { buildTileMeshes, type Level, SALON_SHAPE, tileBodyMeshesOf } from './tileMesh';
import { choosePairs, SETS } from './tiles';
import { BLOCKED_INK, palette3DOf, paletteOf, type TileSkin } from './view';
import { LOOK_3D } from './view3d';

const { meta } = module;
const ALL_INKS = [...new Set([...SETS.images, ...SETS.familles].flatMap((kind) => marksOf(kind).map(({ ink }) => ink)))]
  .filter((ink: Ink) => ink !== 'pale' && ink !== 'face' && ink !== 'dot');

const SKIN_LIST: readonly (readonly [string, TileSkin | undefined])[] = [['salon', undefined], ['laque', laque], ['doux', doux]];

function createWithSkin(options: Record<string, string>, skin?: TileSkin, seed = 3): GameInstance {
  const ctx = createTestContext({ seed, meta, options });
  return module.create({ ...ctx, skin });
}

function checkWatertight(mesh: Mesh, label: string): void {
  const { vertices, indices, size, centre } = mesh;
  const pt = (idx: number): readonly [number, number, number] => [
    vertices[idx * 6] * size[0] + centre[0],
    vertices[idx * 6 + 1] * size[1] + centre[1],
    vertices[idx * 6 + 2] * size[2] + centre[2],
  ];
  const key = ([x, y, z]: readonly [number, number, number]) => `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
  const edges = new Map<string, number>();
  let volume = 0;
  for (let i = 0; i < vertices.length; i += 6) {
    expect(Math.abs(Math.hypot(vertices[i + 3], vertices[i + 4], vertices[i + 5]) - 1), label).toBeLessThan(1e-3);
  }
  for (let t = 0; t < indices.length; t += 3) {
    const a = pt(indices[t]);
    const b = pt(indices[t + 1]);
    const c = pt(indices[t + 2]);
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const keys = [key(a), key(b), key(c)];
    for (let e = 0; e < 3; e++) {
      const k = `${keys[e]}>${keys[(e + 1) % 3]}`;
      edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  expect(volume, label).toBeGreaterThan(0);
  for (const [edge, count] of edges) {
    const [from, to] = edge.split('>');
    expect(count, label).toBe(1);
    expect(edges.get(`${to}>${from}`), label).toBe(1);
  }
}

describe('age-matched looks (salon, laque, doux)', () => {
  it('declares meta.skins, decor age defaults, and look.looksFor', () => {
    expect(meta.skins).toEqual({ option: 'decor', only: ['laque', 'doux'] });
    expect(resolveOptions(meta, {}, '3-6').decor).toBe('doux');
    expect(resolveOptions(meta, {}, '7-10').decor).toBe('doux');
    expect(resolveOptions(meta, {}, '11-14').decor).toBe('laque');
    expect(resolveOptions(meta, {}, '15').decor).toBe('salon');
    expect(resolveOptions(meta, {}, undefined).decor).toBe('salon');
    expect(resolveOptions(meta, { decor: 'doux' }, '15').decor).toBe('doux');
    expect(resolveOptions(meta, { decor: 'laque' }, '3-6').decor).toBe('laque');
    expect(resolveOptions(meta, { decor: 'salon' }, '11-14').decor).toBe('salon');

    const decorOpt = meta.options!.find((o) => o.id === 'decor')!;
    const tilesOpt = meta.options!.find((o) => o.id === 'tuiles')!;
    expect(isLook(decorOpt)).toBe(true);
    expect(isLook(tilesOpt)).toBe(true);
    expect(['3-6', '7-10', '11-14', '15'].map((age) => resolveOptions(meta, {}, age as never).tuiles)).toEqual(['images', 'images', 'familles', 'familles']);
    expect(look.looksFor).toEqual(['3-6', '7-10', '11-14', '15']);
    expect(fr.decors).toEqual({ salon: 'Salon', laque: 'Ardoise', doux: 'Bois' });
    expect(en.decors).toEqual({ salon: 'Parlour', laque: 'Slate', doux: 'Wood' });
  });

  it('never changes a deal or round outcome across the three looks', () => {
    const playWith = (decor: string, skin?: TileSkin) => {
      const options = { plateau: 'nid', tuiles: 'images', vue: '3d', decor };
      const game = createWithSkin(options, skin, 11);
      const { random } = createTestContext({ seed: 11, meta, options });
      const layout = createLayout(LAYOUT_SLOTS.nid);
      const board = deal(layout, choosePairs('images', layout.slots.length / 2, random), random);
      const frame = fitBoard(layout.slots, LOOK_3D);
      const story: unknown[] = [];
      while (board.left > 0) {
        const pair = board.plan![0];
        for (const tile of pair) {
          const { x, y, z } = layout.slots[board.slotOf[tile]];
          const face = faceAt(frame, x, y, z);
          const pt = Array.from({ length: 25 }, (_, i) => ({
            x: face.x + ((i % 5) + 0.5) * (face.width / 5),
            y: face.y + (Math.floor(i / 5) + 0.5) * (face.height / 5),
          })).find((p) => tileAt(board, frame, p.x, p.y) === tile)!;
          tap(game, pt.x, pt.y);
          story.push([game.status.value, game.score.value]);
          advance(game, 0.1);
        }
        removePair(board, ...pair);
      }
      advance(game, 2);
      return { story, outcome: game.outcome.value };
    };

    const salonRun = playWith('salon');
    expect(playWith('laque', laque)).toEqual(salonRun);
    expect(playWith('doux', doux)).toEqual(salonRun);
  });

  it('rebuilds tile bodies only when the look changes and keeps every mesh watertight', () => {
    const a = tileBodyMeshesOf('high', SALON_SHAPE);
    expect(tileBodyMeshesOf('high', SALON_SHAPE)).toBe(a);
    const b = tileBodyMeshesOf('high', laque.shape);
    expect(b).not.toBe(a);
    expect(tileBodyMeshesOf('high', laque.shape)).toBe(b);
    const c = tileBodyMeshesOf('high', doux.shape);
    expect(c).not.toBe(b);
    expect(tileBodyMeshesOf('high', doux.shape)).toBe(c);
    // Restore default salon cache.
    tileBodyMeshesOf('high', SALON_SHAPE);

    for (const skin of [laque, doux]) {
      for (const level of ['high', 'medium', 'low', 'plain'] as const satisfies readonly Level[]) {
        const meshes = buildTileMeshes(level, skin.shape.planRadius, skin.shape.crownRadius);
        checkWatertight(meshes.back, `${skin.id} ${level} back`);
        checkWatertight(meshes.joint, `${skin.id} ${level} joint`);
        checkWatertight(meshes.face, `${skin.id} ${level} face`);
      }
    }
  });

  it.each(SKIN_LIST)('%s: holds contour, frame, and ink contrast in 2D and lit 3D (day and evening)', (name, skin) => {
    const themes: readonly (readonly [string, Theme])[] = [['day', testTheme], ['evening', darkTestTheme]];
    for (const [lightName, theme] of themes) {
      const p = paletteOf(theme, skin);
      expect(contrast(p.face, p.table), `${name} ${lightName} face/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.faceBlocked, p.table), `${name} ${lightName} faceBlocked/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.edge, p.table), `${name} ${lightName} edge/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.edgeBlocked, p.table), `${name} ${lightName} edgeBlocked/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.frames.free, p.faceBlocked), `${name} ${lightName} free frame`).toBeGreaterThanOrEqual(3.2);
      expect(contrast(p.frames.selected, p.face), `${name} ${lightName} selected frame`).toBeGreaterThanOrEqual(3.5);
      expect(contrast(p.frames.hinted, p.faceBlocked), `${name} ${lightName} hinted frame`).toBeGreaterThanOrEqual(3.2);
      expect(contrast(p.frames.marked, p.faceBlocked), `${name} ${lightName} marked frame`).toBeGreaterThanOrEqual(3.3);
      if (name === 'doux') {
        expect(contrast(p.back, p.table), `${name} ${lightName} back/table`).toBeGreaterThanOrEqual(3);
        expect(contrast(p.backBlocked, p.table), `${name} ${lightName} backBlocked/table`).toBeGreaterThanOrEqual(3);
        expect(contrast(p.joint, p.table), `${name} ${lightName} joint/table`).toBeGreaterThanOrEqual(3);
      } else if (name === 'laque') {
        expect(contrast(p.joint, p.table), `${name} ${lightName} cyan joint/table`).toBeGreaterThanOrEqual(3);
        expect(contrast(p.jointTrim!, p.table), `${name} ${lightName} brass trim/table`).toBeGreaterThanOrEqual(3);
      }

      if (skin) {
        const mood = theme.dark ? skin.moodEvening! : skin.moodDay!;
        const p3 = palette3DOf(theme, skin);
        const up: readonly [number, number, number] = [0, 1, 0];
        const sFace = shade(mood, up, p3.face, { material: skin.faceMaterial });
        const sBlocked = shade(mood, up, p3.faceBlocked, { material: 'satin' });
        const sTable = shade(mood, up, theme.dark ? skin.evening.table : skin.day.table, { material: skin.matMaterial });
        expect(contrast(sFace, sTable), `${name} ${lightName} 3D face/table`).toBeGreaterThanOrEqual(3);
        expect(contrast(sBlocked, sTable), `${name} ${lightName} 3D blocked/table`).toBeGreaterThanOrEqual(3);
        for (const ink of ALL_INKS) {
          const sInk = shade(mood, up, p3.inks[ink], { material: 'enamel' });
          const sInkB = shade(mood, up, p3.inksBlocked[ink], { material: 'enamel' });
          expect(contrast(sInk, sFace), `${name} ${lightName} 3D ${ink}`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(sInkB, sBlocked), `${name} ${lightName} 3D blocked ${ink}`).toBeGreaterThanOrEqual(BLOCKED_INK);
        }
      }
    }
  });

  it.each([['laque', laque], ['doux', doux]] as const)('%s: matches salon draw-call and triangle budgets and marks states by shape', (name, skin) => {
    const game3d = createWithSkin({ plateau: 'montagne', tuiles: 'familles', vue: '3d', decor: name }, skin);
    advance(game3d, 2);
    const high = createRecordingRenderer3D({ ...VIEW, level: 'high' }).record(game3d).stats();
    expect(high.drawCalls, `${name} drawCalls`).toBeLessThanOrEqual(36);
    expect(high.triangles, `${name} high triangles`).toBeLessThanOrEqual(78_000);

    const plainGame: GameInstance = {
      ...game3d,
      render3d(r3: Renderer3D) {
        const proxy = new Proxy(r3, {
          get(target, prop) {
            return prop === 'level' ? 'plain' : Reflect.get(target, prop);
          },
        });
        game3d.render3d?.(proxy);
      },
    };
    const plain = createRecordingRenderer3D({ ...VIEW, level: 'plain' }).record(plainGame).stats();
    expect(plain.triangles, `${name} plain triangles`).toBeLessThan(25_000);

    // State distinction by shape in 2D (free frames, hinted corner diamonds).
    const game2d = createWithSkin({ vue: '2d', decor: name }, skin);
    const p = paletteOf(testTheme, skin);
    const r = createRecordingRenderer(VIEW);
    game2d.render(r);
    expect(r.calls.some((c) => c.method === 'rect' && c.args[4] === p.frames.free && (c.args[5]?.stroke ?? 0) > 0)).toBe(true);
    tap(game2d, buttonRect('hint').x + 20, buttonRect('hint').y + 20);
    const rHint = createRecordingRenderer(VIEW);
    game2d.render(rHint);
    const diamonds = rHint.calls.filter((c) => c.method === 'rect' && c.args[4] === (p.frames.hinted as Color) && c.args[5]?.rotation);
    expect(diamonds.length).toBeGreaterThanOrEqual(4);
  });
});
