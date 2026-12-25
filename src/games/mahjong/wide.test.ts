import { describe, expect, it } from 'vitest';
import type { GameShape, Rect } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, darkTestTheme, tap } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { placeWide } from '../../shell/placeBoard';
import { buttonRect, BUTTONS, faceAt, fitBoard, type Frame, planBoard, targetAt, tileAt, VIEW, WIDE_PAPER } from './board';
import module from './index';
import { LAYOUT_IDS, LAYOUT_SLOTS, type LayoutId } from './layouts';
import { createLayout, deal, freeTiles } from './rules';
import { cupSpot, lampSpot, type TableBounds } from './table3d';
import { choosePairs } from './tiles';
import { LOOK_2D } from './view';
import { createTableCamera, DEPTH, HEIGHT, LOOK_3D } from './view3d';

const MARGIN = 12;
const { meta } = module;

interface ScreenSpec {
  readonly name: string;
  readonly width: number;
  readonly height: number;
  readonly shape: GameShape;
  readonly pixels: number;
  /** Page status/toast rect in stage CSS px. */
  readonly toast: Rect;
}

function wideSpec(width: number, height: number, toastRightScreen: number): ScreenSpec {
  const placed = placeWide({ width: width - 2 * MARGIN, height: height - 2 * MARGIN }, VIEW.height, null, true, WIDE_PAPER);
  return {
    name: `${width} x ${height}`,
    width,
    height,
    shape: placed.shape,
    pixels: placed.scale,
    toast: { x: 0, y: 0, width: toastRightScreen - MARGIN, height: 185 - MARGIN },
  };
}

const FOUR_SCREENS: readonly ScreenSpec[] = [
  { name: '360 x 640', width: 360, height: 640, shape: { ...VIEW, wide: false, over: { left: 0, right: 0 } }, pixels: 1,
    toast: { x: 0, y: -122, width: VIEW.width, height: 122 } },
  wideSpec(740, 360, 225),
  wideSpec(568, 320, 200),
  wideSpec(1280, 800, 228),
];

const TABLET_SCREENS = [
  [1280, 800],
  [1280, 720],
  [1024, 768],
] as const;

function areaOf(points: readonly number[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    twice += points[i] * points[next + 1] - points[next] * points[i + 1];
  }
  return Math.abs(twice) / 2;
}

function overlapArea(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function sweptBoxPx(frame: Frame, x: number, y: number, z: number, pixels: number): Rect {
  const face = faceAt(frame, x, y, z);
  const dx = frame.liftX * frame.scale;
  const dy = frame.liftY * frame.scale;
  return {
    x: (face.x - dx) * pixels,
    y: face.y * pixels,
    width: (face.width + dx) * pixels,
    height: (face.height + dy) * pixels,
  };
}

function toPx(r: Rect, pixels: number): Rect {
  return { x: r.x * pixels, y: r.y * pixels, width: r.width * pixels, height: r.height * pixels };
}

function boundsOf(id: LayoutId): TableBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const s of LAYOUT_SLOTS[id]) {
    minX = Math.min(minX, s.x / 2);
    maxX = Math.max(maxX, s.x / 2 + 1);
    minZ = Math.min(minZ, (s.y / 2) * DEPTH);
    maxZ = Math.max(maxZ, (s.y / 2 + 1) * DEPTH);
  }
  return { minX, maxX, minZ, maxZ, key: id };
}

describe('wide stage geometry across four screens and nine layouts', () => {
  it('declares meta.wide with narrow paper for the page message', () => {
    expect(meta.wide).toEqual({ height: VIEW.height, paper: WIDE_PAPER });
  });

  it.each(FOUR_SCREENS)('$name: keeps every tile clear of the message and buttons, with 44 px buttons and 12 px labels', (spec) => {
    const plan = planBoard(spec.shape);
    for (const button of BUTTONS) {
      const b = toPx(buttonRect(button, plan), spec.pixels);
      expect(b.width, button).toBeGreaterThanOrEqual(44);
      expect(b.height, button).toBeGreaterThanOrEqual(44);
      expect(b.x, button).toBeGreaterThanOrEqual(-0.01);
      expect(b.y, button).toBeGreaterThanOrEqual(-0.01);
      expect(b.x + b.width, button).toBeLessThanOrEqual(spec.shape.width * spec.pixels + 0.01);
      expect(b.y + b.height, button).toBeLessThanOrEqual(spec.shape.height * spec.pixels + 0.01);
    }
    if (spec.shape.wide) {
      const undo = buttonRect('undo', plan);
      const hint = buttonRect('hint', plan);
      const shuffle = buttonRect('shuffle', plan);
      expect(undo.x).toBeCloseTo(hint.x, 4);
      expect(hint.x).toBeCloseTo(shuffle.x, 4);
      expect(undo.y).toBeLessThan(hint.y);
      expect(hint.y).toBeLessThan(shuffle.y);
      expect(undo.x).toBeGreaterThan(plan.tray.x + plan.tray.width);
    }

    for (const id of LAYOUT_IDS) {
      for (const look of [LOOK_2D, LOOK_3D]) {
        const frame = fitBoard(LAYOUT_SLOTS[id], look, plan);
        for (const { x, y, z } of LAYOUT_SLOTS[id]) {
          const tilePx = sweptBoxPx(frame, x, y, z, spec.pixels);
          expect(overlapArea(tilePx, spec.toast), `${id} toast`).toBe(0);
          for (const button of BUTTONS) {
            expect(overlapArea(tilePx, toPx(buttonRect(button, plan), spec.pixels)), `${id} ${button}`).toBe(0);
          }
        }
      }
    }

    const game = module.create(createTestContext({ meta, options: { vue: '2d', plateau: 'montagne' } }));
    game.fit!(spec.shape);
    const r = createRecordingRenderer({ width: spec.shape.width, height: spec.shape.height });
    game.render(r);
    const labelSizes = r.calls.flatMap((call) => (call.method === 'text' ? [call.args[3] * spec.pixels] : []));
    expect(Math.min(...labelSizes)).toBeGreaterThanOrEqual(12);
  });

  it('fills 568 x 320 and 1280 x 800 montagne with large tiles and clears 50 % share on all tablets', () => {
    const small = FOUR_SCREENS.find((s) => s.width === 568)!;
    const tablet = FOUR_SCREENS.find((s) => s.width === 1280)!;
    expect(fitBoard(LAYOUT_SLOTS.montagne, LOOK_3D, planBoard(small.shape)).scale * small.pixels).toBeGreaterThanOrEqual(33);
    expect(fitBoard(LAYOUT_SLOTS.montagne, LOOK_3D, planBoard(tablet.shape)).scale * tablet.pixels).toBeGreaterThanOrEqual(88.0);

    for (const [w, h] of TABLET_SCREENS) {
      const { shape } = placeWide({ width: w - 2 * MARGIN, height: h - 2 * MARGIN }, VIEW.height, null, true, WIDE_PAPER);
      const game = module.create(createTestContext({ meta, options: { vue: '3d', plateau: 'montagne' } }));
      game.fit!(shape);
      const share = areaOf(game.field!()) / (shape.width * shape.height);
      expect(share, `${w} x ${h}`).toBeGreaterThanOrEqual(0.5);
    }
  });
});

describe('touch accuracy and mid-round resize', () => {
  it.each(FOUR_SCREENS)('$name: camera projects every face onto faceAt on all nine layouts', (spec) => {
    const plan = planBoard(spec.shape);
    const point: MutableVec3 = [0, 0, 0];
    for (const id of LAYOUT_IDS) {
      const frame = fitBoard(LAYOUT_SLOTS[id], LOOK_3D, plan);
      const camera = createTableCamera(frame);
      for (const { x, y, z } of LAYOUT_SLOTS[id]) {
        const face = faceAt(frame, x, y, z);
        for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          expect(project(camera, x / 2 + i, (z + 1) * HEIGHT, (y / 2 + j) * DEPTH, point)).toBe(true);
          expect(point[0]).toBeCloseTo(face.x + i * face.width, 2);
          expect(point[1]).toBeCloseTo(face.y + j * face.height, 2);
        }
      }
    }
  });

  it('matches seen tile with picked tile in 2D and 3D on a wide screen', () => {
    const tablet = FOUR_SCREENS.find((s) => s.width === 1280)!;
    const plan = planBoard(tablet.shape);
    for (const vue of ['2d', '3d'] as const) {
      const { random, options } = createTestContext({ seed: 4, meta, options: { plateau: 'citadelle', tuiles: 'familles', vue } });
      const layout = createLayout(LAYOUT_SLOTS[options.plateau as LayoutId]);
      const board = deal(layout, choosePairs('familles', layout.slots.length / 2, random), random);
      const frame = fitBoard(layout.slots, vue === '3d' ? LOOK_3D : LOOK_2D, plan);
      for (const tile of freeTiles(board)) {
        const { x, y, z } = board.layout.slots[board.slotOf[tile]];
        const face = faceAt(frame, x, y, z);
        for (let i = 0; i < 9; i++) {
          const sx = face.x + ((i % 3) + 0.5) * (face.width / 3);
          const sy = face.y + (Math.floor(i / 3) + 0.5) * (face.height / 3);
          const seen = tileAt(board, frame, sx, sy);
          if (seen >= 0) expect(targetAt(board, frame, sx, sy)).toEqual({ type: 'tile', tile: seen });
        }
      }
    }
  });

  it('keeps the round and active motions when the screen changes shape', () => {
    const seed = 3;
    const options = { plateau: 'nid', tuiles: 'images', vue: '3d' };
    const ctx = createTestContext({ seed, meta, options });
    const game = module.create(ctx);
    const twinCtx = createTestContext({ seed, meta, options });
    const layout = createLayout(LAYOUT_SLOTS.nid);
    const board = deal(layout, choosePairs('images', layout.slots.length / 2, twinCtx.random), twinCtx.random);
    const uprightFrame = fitBoard(layout.slots, LOOK_3D);
    advance(game, 2);

    const [a, b] = board.plan![0];
    const pointOf = (tile: number) => {
      const { x, y, z } = layout.slots[board.slotOf[tile]];
      const face = faceAt(uprightFrame, x, y, z);
      return { x: face.x + face.width / 2, y: face.y + face.height / 2 };
    };
    const pa = pointOf(a);
    const pb = pointOf(b);
    tap(game, pa.x, pa.y);
    tap(game, pb.x, pb.y);
    expect(game.score.value).toBe(1);

    const tablet = FOUR_SCREENS.find((s) => s.width === 1280)!;
    const beforeWide = createRecordingRenderer3D({ width: tablet.shape.width, height: tablet.shape.height });
    game.fit!(tablet.shape);
    const shapesStart = JSON.stringify(beforeWide.record(game).shapes());
    advance(game, 0.15);
    const shapesMid = JSON.stringify(beforeWide.record(game).shapes());
    expect(shapesMid).not.toBe(shapesStart);
    expect(game.score.value).toBe(1);

    game.fit!(FOUR_SCREENS[0].shape);
    expect(game.score.value).toBe(1);
    expect(game.outcome.value).toBeNull();
  });
});

describe('table scenery, props and budget', () => {
  it('draws the whole wood table edge to edge day and evening within the budget', () => {
    const tablet = FOUR_SCREENS.find((s) => s.width === 1280)!;
    for (const theme of [undefined, darkTestTheme] as const) {
      const game = module.create(createTestContext({ meta, options: { plateau: 'montagne', tuiles: 'familles', vue: '3d' } }));
      game.fit!(tablet.shape);
      advance(game, 2);
      const r3 = createRecordingRenderer3D({ width: tablet.shape.width, height: tablet.shape.height, theme });
      const { drawCalls, triangles } = r3.record(game).stats();
      expect(r3.look?.whole).toBe(true);
      expect(drawCalls).toBeLessThanOrEqual(36);
      expect(triangles).toBeLessThanOrEqual(78_000);
    }
  });

  it('bakes the lamp and teacup at high and omits them at plain, clear of tiles and buttons', () => {
    const tablet = FOUR_SCREENS.find((s) => s.width === 1280)!;
    const game = module.create(createTestContext({ meta, options: { plateau: 'montagne', tuiles: 'familles', vue: '3d' } }));
    game.fit!(tablet.shape);
    advance(game, 2);
    const high = createRecordingRenderer3D({ width: tablet.shape.width, height: tablet.shape.height, level: 'high' }).record(game);
    const plain = createRecordingRenderer3D({ width: tablet.shape.width, height: tablet.shape.height, level: 'plain' }).record(game);
    expect(high.shapes().length).toBeGreaterThan(plain.shapes().length);
    expect(plain.stats().triangles).toBeLessThan(25_000);

    const plan = planBoard(tablet.shape);
    const frame = fitBoard(LAYOUT_SLOTS.montagne, LOOK_3D, plan);
    const camera = createTableCamera(frame);
    const bounds = boundsOf('montagne');
    const pt: MutableVec3 = [0, 0, 0];
    const [lx, lz] = lampSpot(bounds);
    const [tx, tz] = cupSpot(bounds);
    expect(project(camera, lx, 0, lz, pt)).toBe(true);
    expect(pt[0]).toBeLessThan(plan.tray.x);
    expect(project(camera, tx, 0, tz, pt)).toBe(true);
    expect(pt[0]).toBeGreaterThan(plan.tray.x + plan.tray.width);
    expect(pt[1]).toBeLessThan(buttonRect('undo', plan).y);
  });

  it('clears a held button press on layout change and reuses cached prop spots', () => {
    const portrait = FOUR_SCREENS[0];
    const tablet = FOUR_SCREENS[3];
    const game = module.create(createTestContext({ meta, options: { plateau: 'nid', tuiles: 'images', vue: '2d' } }));
    game.fit!(portrait.shape);
    const shuffle = buttonRect('shuffle', planBoard(portrait.shape));
    const x = shuffle.x + shuffle.width / 2;
    const y = shuffle.y + shuffle.height / 2;
    const before = game.status.value;
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.fit!(tablet.shape);
    game.input({ type: 'pointer', phase: 'up', x, y });
    expect(game.status.value).toBe(before);

    const bounds = boundsOf('montagne');
    expect(lampSpot(bounds)).toBe(lampSpot(bounds));
    expect(cupSpot(bounds)).toBe(cupSpot(bounds));
  });
});
