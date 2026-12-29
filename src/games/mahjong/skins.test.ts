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
import { createLayout, deal, freeTiles, removePair } from './rules';
import { en, fr } from './texts';
import { buildTileMeshes, type Level, SALON_SHAPE, tileBodyMeshesOf } from './tileMesh';
import { choosePairs, SETS } from './tiles';
import { BLOCKED_INK, LOOK_2D, palette3DOf, paletteOf, type TileSkin } from './view';
import { DEPTH, HEIGHT, LOOK_3D } from './view3d';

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
    expect(isLook(tilesOpt)).toBe(false);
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
    expect(salonRun.outcome?.result).toBe('won');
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
            const value = Reflect.get(target, prop);
            return prop === 'level' ? 'plain' : typeof value === 'function' ? value.bind(target) : value;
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

  it('doux: draws a light-and-dark double frame on the chosen tile with >= 3:1 contrast in 2D and lit 3D', () => {
    const sameRgb = (a: Color | undefined, b: Color) =>
      a !== undefined && a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    const themes: readonly (readonly [string, Theme])[] = [['day', testTheme], ['evening', darkTestTheme]];
    const up: readonly [number, number, number] = [0, 1, 0];

    expect(paletteOf(testTheme, laque).selectedLight).toBeUndefined();

    for (const [lightName, theme] of themes) {
      const p = paletteOf(theme, doux);
      expect(p.selectedLight, `${lightName} selectedLight`).toBeDefined();
      expect(contrast(p.frames.selected, p.face), `${lightName} 2D dark/face`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.selectedLight!, p.table), `${lightName} 2D light/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(p.selectedLight!, p.frames.selected), `${lightName} 2D light/dark`).toBeGreaterThanOrEqual(3);

      const mood = theme.dark ? doux.moodEvening! : doux.moodDay!;
      const p3 = palette3DOf(theme, doux);
      const sFace = shade(mood, up, p3.face, { material: doux.faceMaterial });
      const sTable = shade(mood, up, theme.dark ? doux.evening.table : doux.day.table, { material: doux.matMaterial });
      const sDark = shade(mood, up, p3.frames.selected, { material: 'enamel' });
      const sLight = shade(mood, up, p3.selectedLight!, { material: 'enamel' });
      expect(contrast(sDark, sFace), `${lightName} 3D dark/face`).toBeGreaterThanOrEqual(3);
      expect(contrast(sLight, sTable), `${lightName} 3D light/table`).toBeGreaterThanOrEqual(3);
      expect(contrast(sLight, sDark), `${lightName} 3D light/dark`).toBeGreaterThanOrEqual(3);
    }

    const pickFree = (vue: '2d' | '3d') => {
      const options = { plateau: 'nid', tuiles: 'images', vue, decor: 'doux' };
      const game = createWithSkin(options, doux, 5);
      const { random } = createTestContext({ seed: 5, meta, options });
      const layout = createLayout(LAYOUT_SLOTS.nid);
      const board = deal(layout, choosePairs('images', layout.slots.length / 2, random), random);
      const frame = fitBoard(layout.slots, vue === '3d' ? LOOK_3D : LOOK_2D);
      const tile = freeTiles(board)[0]!;
      const slot = layout.slots[board.slotOf[tile]!]!;
      const face = faceAt(frame, slot.x, slot.y, slot.z);
      const pt = Array.from({ length: 25 }, (_, i) => ({
        x: face.x + ((i % 5) + 0.5) * (face.width / 5),
        y: face.y + (Math.floor(i / 5) + 0.5) * (face.height / 5),
      })).find((q) => tileAt(board, frame, q.x, q.y) === tile)!;
      advance(game, 2);
      tap(game, pt.x, pt.y);
      return { game, slot, face };
    };

    const p2 = paletteOf(testTheme, doux);
    const r2 = createRecordingRenderer(VIEW);
    const picked2d = pickFree('2d');
    const cx2 = picked2d.face.x + picked2d.face.width / 2;
    const cy2 = picked2d.face.y + picked2d.face.height / 2;
    picked2d.game.render(r2);
    const lightRects = r2.calls.flatMap((c) =>
      c.method === 'rect' && sameRgb(c.args[4], p2.selectedLight!) && (c.args[5]?.stroke ?? 0) > 0
        ? [{ x: c.args[0] + c.args[2] / 2, y: c.args[1] + c.args[3] / 2 }]
        : [],
    );
    const darkRects = r2.calls.flatMap((c) =>
      c.method === 'rect' && sameRgb(c.args[4], p2.frames.selected) && (c.args[5]?.stroke ?? 0) > 0
        ? [{ x: c.args[0] + c.args[2] / 2, y: c.args[1] + c.args[3] / 2 }]
        : [],
    );
    expect(lightRects).toHaveLength(1);
    expect(darkRects).toHaveLength(1);
    expect(lightRects[0]!.x).toBeCloseTo(cx2, 1);
    expect(lightRects[0]!.y).toBeCloseTo(cy2, 1);
    expect(darkRects[0]!.x).toBeCloseTo(cx2, 1);
    expect(darkRects[0]!.y).toBeCloseTo(cy2, 1);

    const p3 = palette3DOf(testTheme, doux);
    const picked3d = pickFree('3d');
    const cx3 = picked3d.slot.x / 2 + 0.5;
    const cy3 = (picked3d.slot.z + 1) * HEIGHT;
    const cz3 = (picked3d.slot.y / 2 + 0.5) * DEPTH;
    const boxes: { x: number; y: number; z: number; color: Color | undefined }[] = [];
    const origins: [number, number, number][] = [[0, 0, 0]];
    const proxyGame: GameInstance = {
      ...picked3d.game,
      render3d(r3: Renderer3D) {
        origins.length = 1;
        origins[0] = [0, 0, 0];
        const proxy = new Proxy(r3, {
          get(target, prop) {
            if (prop === 'push') {
              return () => {
                const [x, y, z] = origins[origins.length - 1]!;
                origins.push([x, y, z]);
                return target.push();
              };
            }
            if (prop === 'pop') {
              return () => {
                origins.pop();
                return target.pop();
              };
            }
            if (prop === 'translate') {
              return (dx: number, dy: number, dz: number) => {
                const top = origins[origins.length - 1]!;
                top[0] += dx;
                top[1] += dy;
                top[2] += dz;
                return target.translate(dx, dy, dz);
              };
            }
            if (prop === 'box') {
              return (...args: Parameters<Renderer3D['box']>) => {
                const [x, y, z] = origins[origins.length - 1]!;
                boxes.push({ x, y, z, color: args[6] });
                return target.box(...args);
              };
            }
            const value = Reflect.get(target, prop);
            return typeof value === 'function' ? value.bind(target) : value;
          },
        });
        picked3d.game.render3d?.(proxy);
      },
    };
    createRecordingRenderer3D({ ...VIEW, level: 'high' }).record(proxyGame);
    const lightBoxes = boxes.filter((b) => sameRgb(b.color, p3.selectedLight!));
    const darkBoxes = boxes.filter((b) => sameRgb(b.color, p3.frames.selected));
    expect(lightBoxes).toHaveLength(4);
    expect(darkBoxes).toHaveLength(12);
    for (const box of [...lightBoxes, ...darkBoxes]) {
      expect(box.x).toBeCloseTo(cx3, 3);
      expect(box.y).toBeCloseTo(cy3, 3);
      expect(box.z).toBeCloseTo(cz3, 3);
    }
  });

  // WCAG luminance C=(max(L1,L2)+0.05)/(min(L1,L2)+0.05); lit 3D est. uses ACES filmic x*(2.51x+0.03)/(x*(2.43x+0.59)+0.14).
  // doux before (#d6c09a/#cbb38c): 2D 1.67:1 day / 1.74:1 eve; lit 3D est. ~1.21:1 day / ~1.23:1 eve.
  // doux after  (#b89968/#ab8f61): 2D 2.55:1 day / 2.64:1 eve; lit 3D est. ~1.55:1 day / ~1.60:1 eve (blocked/table 4.38:1/4.67:1 2D, ~6.89:1 3D).
  // laque unchanged (#eef2f8/#b2bccb, #e2e8f2/#a6b1c2): 2D 1.71:1 day / 1.76:1 eve; lit 3D est. ~1.24:1 day / ~1.26:1 eve.
  it('doux: separates free and blocked faces by >= 1.35:1 in 2D and lit 3D while keeping blocked inks and tray contrast', () => {
    const themes: readonly (readonly [string, Theme])[] = [['day', testTheme], ['evening', darkTestTheme]];
    const up: readonly [number, number, number] = [0, 1, 0];
    for (const [lightName, theme] of themes) {
      const p = paletteOf(theme, doux);
      expect(contrast(p.face, p.faceBlocked), `doux ${lightName} 2D face/blocked`).toBeGreaterThanOrEqual(1.35);
      expect(contrast(p.faceBlocked, p.table), `doux ${lightName} 2D blocked/table`).toBeGreaterThanOrEqual(3);
      for (const ink of ALL_INKS) {
        expect(contrast(p.inksBlocked[ink], p.faceBlocked), `doux ${lightName} 2D blocked ${ink}`).toBeGreaterThanOrEqual(BLOCKED_INK);
      }

      const mood = theme.dark ? doux.moodEvening! : doux.moodDay!;
      const p3 = palette3DOf(theme, doux);
      const sFace = shade(mood, up, p3.face, { material: doux.faceMaterial });
      const sBlocked = shade(mood, up, p3.faceBlocked, { material: 'satin' });
      const sTable = shade(mood, up, theme.dark ? doux.evening.table : doux.day.table, { material: doux.matMaterial });
      expect(contrast(sFace, sBlocked), `doux ${lightName} 3D face/blocked`).toBeGreaterThanOrEqual(1.35);
      expect(contrast(sBlocked, sTable), `doux ${lightName} 3D blocked/table`).toBeGreaterThanOrEqual(3);
      for (const ink of ALL_INKS) {
        const sInkB = shade(mood, up, p3.inksBlocked[ink], { material: 'enamel' });
        expect(contrast(sInkB, sBlocked), `doux ${lightName} 3D blocked ${ink}`).toBeGreaterThanOrEqual(BLOCKED_INK);
      }
    }
  });

  it('keeps settled frames bake-free and stable, and avoids re-baking during undo and shuffle glides', () => {
    const createRecorder = () => {
      const seen = new Map<string, unknown>();
      const allNames = new Set<string>();
      const record = (game: GameInstance, r3: ReturnType<typeof createRecordingRenderer3D>) => {
        const fresh: string[] = [];
        const stillCalls: { name: string; draw: Parameters<Renderer3D['still']>[2]; state: unknown }[] = [];
        let camera: Parameters<Renderer3D['begin']>[0] | undefined;
        let sceneLook: Parameters<Renderer3D['begin']>[1];
        const proxyGame: GameInstance = {
          ...game,
          render3d(target: Renderer3D) {
            const proxy = new Proxy(target, {
              get(obj, prop) {
                if (prop === 'begin') {
                  return (...args: Parameters<Renderer3D['begin']>) => {
                    camera = args[0];
                    sceneLook = args[1];
                    return obj.begin(...args);
                  };
                }
                if (prop === 'still') {
                  return (...args: Parameters<Renderer3D['still']>) => {
                    const [name, , draw, state] = args;
                    allNames.add(name);
                    stillCalls.push({ name, draw, state });
                    if (!seen.has(name) || seen.get(name) !== state) {
                      seen.set(name, state);
                      fresh.push(`${name}:${String(state)}`);
                    }
                    return obj.still(...args);
                  };
                }
                const value = Reflect.get(obj, prop);
                return typeof value === 'function' ? value.bind(obj) : value;
              },
            });
            game.render3d?.(proxy);
          },
        };
        r3.record(proxyGame);
        return { fresh, stillCalls, camera, sceneLook };
      };
      return { record, allNames };
    };

    for (const [name, skin] of SKIN_LIST) {
      const game = createWithSkin({ plateau: 'montagne', tuiles: 'familles', vue: '3d', decor: name }, skin, 3);
      const r3 = createRecordingRenderer3D({ ...VIEW, level: 'high' });
      const { record, allNames } = createRecorder();
      advance(game, 2);
      const warm = record(game, r3);
      for (let i = 0; i < 30; i++) {
        advance(game, 1 / 60);
        const frame = record(game, r3);
        expect(frame.fresh, `${name} settled frame ${i}`).toEqual([]);
        expect(frame.camera, `${name} camera ref`).toBe(warm.camera);
        expect(frame.sceneLook, `${name} look ref`).toBe(warm.sceneLook);
        expect(frame.stillCalls.length).toBe(warm.stillCalls.length);
        for (let j = 0; j < warm.stillCalls.length; j++) {
          expect(frame.stillCalls[j]?.name).toBe(warm.stillCalls[j]?.name);
          expect(frame.stillCalls[j]?.draw).toBe(warm.stillCalls[j]?.draw);
          expect(frame.stillCalls[j]?.state).toBe(warm.stillCalls[j]?.state);
        }
      }
      if (name === 'doux') {
        expect(allNames.has('faces:blocked')).toBe(true);
        expect(allNames.has('faces:blocked-dyn')).toBe(false);
      } else {
        expect(allNames.has('faces:blocked')).toBe(false);
        expect([...allNames].some((n) => n.startsWith('coin-b:') || n.startsWith('stalk-b:'))).toBe(false);
      }
    }

    // doux: shuffle glide bakes at most at start and end, never mid-glide, and draws moving blocked faces one by one.
    const shuffleGame = createWithSkin({ plateau: 'montagne', tuiles: 'familles', vue: '3d', decor: 'doux' }, doux, 3);
    const shuffleR3 = createRecordingRenderer3D({ ...VIEW, level: 'high' });
    const shuffleRec = createRecorder();
    advance(shuffleGame, 2);
    shuffleRec.record(shuffleGame, shuffleR3);
    tap(shuffleGame, buttonRect('shuffle').x + 20, buttonRect('shuffle').y + 20);
    shuffleRec.record(shuffleGame, shuffleR3);
    for (let i = 0; i < 8; i++) {
      advance(shuffleGame, 0.06);
      expect(shuffleRec.record(shuffleGame, shuffleR3).fresh, `doux shuffle mid-glide ${i}`).toEqual([]);
    }
    advance(shuffleGame, 0.2);
    shuffleRec.record(shuffleGame, shuffleR3);
    for (let i = 0; i < 30; i++) {
      advance(shuffleGame, 1 / 60);
      expect(shuffleRec.record(shuffleGame, shuffleR3).fresh, `doux post-shuffle frame ${i}`).toEqual([]);
    }
    expect(shuffleRec.allNames.has('faces:blocked')).toBe(true);
    expect(shuffleRec.allNames.has('faces:blocked-dyn')).toBe(false);
    expect([...shuffleRec.allNames].some((n) => n.startsWith('coin-b:') || n.startsWith('stalk-b:') || n.startsWith('face-b:'))).toBe(true);

    // doux: undo glide keeps stationary blocked faces in the still batch with zero mid-glide bakes.
    const options = { plateau: 'montagne', tuiles: 'familles', vue: '3d', decor: 'doux' };
    const undoGame = createWithSkin(options, doux, 3);
    const { random } = createTestContext({ seed: 3, meta, options });
    const layout = createLayout(LAYOUT_SLOTS.montagne);
    const board = deal(layout, choosePairs('familles', layout.slots.length / 2, random), random);
    const boardFrame = fitBoard(layout.slots, LOOK_3D);
    advance(undoGame, 2);
    for (const tile of board.plan![0]) {
      const { x, y, z } = layout.slots[board.slotOf[tile]!]!;
      const face = faceAt(boardFrame, x, y, z);
      const pt = Array.from({ length: 25 }, (_, i) => ({
        x: face.x + ((i % 5) + 0.5) * (face.width / 5),
        y: face.y + (Math.floor(i / 5) + 0.5) * (face.height / 5),
      })).find((p) => tileAt(board, boardFrame, p.x, p.y) === tile)!;
      tap(undoGame, pt.x, pt.y);
      advance(undoGame, 0.1);
    }
    advance(undoGame, 1);
    const undoR3 = createRecordingRenderer3D({ ...VIEW, level: 'high' });
    const undoRec = createRecorder();
    undoRec.record(undoGame, undoR3);
    tap(undoGame, buttonRect('undo').x + 20, buttonRect('undo').y + 20);
    undoRec.record(undoGame, undoR3);
    for (let i = 0; i < 6; i++) {
      advance(undoGame, 0.05);
      expect(undoRec.record(undoGame, undoR3).fresh, `doux undo mid-glide ${i}`).toEqual([]);
    }
    advance(undoGame, 0.15);
    undoRec.record(undoGame, undoR3);
    expect(undoRec.allNames.has('faces:blocked')).toBe(true);
    expect(undoRec.allNames.has('faces:blocked-dyn')).toBe(false);
    for (let i = 0; i < 30; i++) {
      advance(undoGame, 1 / 60);
      expect(undoRec.record(undoGame, undoR3).fresh, `doux post-undo frame ${i}`).toEqual([]);
    }
  });
});
