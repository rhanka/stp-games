/** Held upright on the usable stage: the shared layout of `src/boards` (docs/WIDE_SCREENS.md, "Upright screens"). */
import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, tap } from '../core/testing';
import { modules } from '../shell/build/modules';
import { placeBoard, placeUpright, placeWide, uprightFor, VIEW_ROW } from '../shell/placeBoard';
import type { BoardRound } from './game';
import { VIEW, WIDE_HEIGHT, areaOf, centreOf, layoutOf, outlineOf, placeOf } from './view';
import { columnX, rowZ } from '../gl3d/board/board';
import { project } from '../gl3d/picking';
import { createRecordingRenderer3D } from '../gl3d/testing';
import type { StageCamera } from '../gl3d/stage';
import type { Area, MutableVec3 } from '../gl3d/types';

const IDS = ['pris-en-sandwich', 'la-percee', 'le-roi-s-echappe', 'renard', 'moulin', 'mare', 'le-morpion-gigogne'] as const;
const SIZES = [[412, 892], [360, 740], [320, 568], [768, 1024]] as const;
/** Usual upright sizes for the sweep against the old box: no size may lose more than one point of height. */
const SWEEP = [
  [412, 892], [360, 740], [390, 844], [430, 932], [393, 852], [375, 667], [414, 896], [360, 640], [320, 568], [320, 640],
  [480, 800], [540, 960], [720, 1280], [400, 760], [500, 900], [600, 1024], [768, 1024], [768, 1280], [768, 1366], [1024, 1366],
] as const;
const ROW = { width: 300, height: VIEW_ROW };
const COLUMN = { width: 100, height: 220 };
const stageOf = (w: number, h: number) => ({ width: w - 24, height: h - 84 });
/** The upright shape of a phone of this size, at the width every game of the family declares. */
const shapeAt = (w: number, h: number) => placeUpright(stageOf(w, h), 360, ROW, true).shape;
const boards = [{ columns: 8, rows: 8 }, { columns: 7, rows: 7 }, { columns: 9, rows: 9 }] as const;

const outlineRect = (size: (typeof boards)[number], shape: ReturnType<typeof shapeAt>): Area => {
  const outline = outlineOf(size, placeOf(size, shape).layout);
  const xs = outline.filter((_, i) => i % 2 === 0);
  const ys = outline.filter((_, i) => i % 2 === 1);
  return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
};

describe('the shared upright layout', () => {
  it.each(SIZES)('gives the board the width or 60 % of the height, small buttons and no wide empty band: %i x %i', (w, h) => {
    const stage = stageOf(w, h);
    const shape = shapeAt(w, h);
    const px = shape.pixels!;
    for (const size of boards) {
      const place = placeOf(size, shape);
      const about = `${size.columns}x${size.rows} on ${w} x ${h}`;
      expect(place.upright, about).toBe(true);
      expect([place.width, place.height], about).toEqual([shape.width, shape.height]);
      const field = outlineRect(size, shape);
      const fullWidth = field.width * px >= stage.width - 16 - 0.02 * stage.width;
      const tall = (field.height * px) / stage.height >= 0.6;
      expect(fullWidth || tall, `${about}: field ${Math.round(field.width * px)} x ${Math.round(field.height * px)} px on ${stage.width} x ${stage.height}`).toBe(true);
      // One row of buttons at the foot, 48 to 56 CSS px.
      const [undo, hint] = place.buttons;
      expect(undo.y, about).toBe(hint.y);
      for (const box of place.buttons) {
        expect(box.height * px, `${about} button height`).toBeGreaterThanOrEqual(48);
        expect(box.height * px, `${about} button height`).toBeLessThanOrEqual(56);
        expect(box.y + box.height, about).toBeLessThanOrEqual(place.height);
        expect(box.x, about).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, about).toBeLessThanOrEqual(place.width);
      }
      expect(undo.x + undo.width, about).toBeLessThanOrEqual(hint.x);
      expect(place.letter * px, `${about} plate letters`).toBeGreaterThanOrEqual(12);
      // No element outside the box, and no empty band of more than 10 % of the stage between successive elements.
      const bands = [...place.plates, field, ...place.buttons].sort((a, b) => a.y - b.y);
      let foot = 0;
      for (const band of bands) {
        expect(band.x, about).toBeGreaterThanOrEqual(0);
        expect(band.y, about).toBeGreaterThanOrEqual(0);
        expect(band.x + band.width, `${about} right edge`).toBeLessThanOrEqual(place.width);
        expect(band.y + band.height, `${about} foot`).toBeLessThanOrEqual(place.height);
        expect(((band.y - foot) * px) / stage.height, `${about} band over ${Math.round(band.y)}`).toBeLessThanOrEqual(0.1);
        foot = Math.max(foot, band.y + band.height);
      }
      expect(((place.height - foot) * px) / stage.height, `${about} band under the buttons`).toBeLessThanOrEqual(0.1);
    }
  });

  it('keeps the old upright box and the wide box exactly as before', () => {
    const place = placeOf({ columns: 8, rows: 8 });
    expect(place.upright).toBe(false);
    expect([place.width, place.height, place.helpY, place.letter]).toEqual([VIEW.width, VIEW.height, 396, 12]);
    expect(place.layout.cell).toBeCloseTo(42.25, 9);
    expect(place.layout.x).toBeCloseTo(32.125, 9);
    expect(place.layout.y).toBeCloseTo(80.125, 9);
    expect(place.seated).toEqual({ x: 0, y: 44, width: 360, height: 322 });
    expect(place.plates).toEqual([
      { x: 2, y: 3, width: 168, height: 42 },
      { x: 190, y: 3, width: 168, height: 42 },
    ]);
    expect(place.buttons.map(({ name, x, y, width, height }) => ({ name, x, y, width, height }))).toEqual([
      { name: 'undo', x: 4, y: 411, width: 172, height: 47 },
      { name: 'hint', x: 184, y: 411, width: 172, height: 47 },
    ]);
  });
});

describe.each(IDS)('%s on the upright stage', (id) => {
  const mod = modules[id];

  it.each(SIZES)('declares the upright stage and takes it at this size: %i x %i', (w, h) => {
    expect(mod.meta.upright, id).toEqual({ width: 360, height: 504 });
    const placed = uprightFor(stageOf(w, h), mod.meta, ROW, true);
    // At least 504 logical units high: the two tall phones take it, 320 x 568 and 768 x 1024 keep the old box.
    const taken = w === 412 || w === 360;
    expect(placed !== null, `${id} on ${w} x ${h}: under its least height it would keep meta.view`).toBe(taken);
    if (!taken) return;
    expect(placed!.shape.width).toBe(360);
    expect(placed!.shape.over).toEqual({ left: 0, right: 0 });
  });

  it('keeps the old box under its least height', () => {
    // A stage of 336 x 260 leaves the box less than 360 logical units: the shell tells it nothing, and a fresh
    // game draws the old box.
    expect(uprightFor({ width: 312, height: 260 }, mod.meta, ROW, true)).toBeNull();
    expect(uprightFor(stageOf(320, 568), mod.meta, ROW, true), `${id} on 320 x 568`).toBeNull();
    expect(uprightFor(stageOf(768, 1024), mod.meta, ROW, true), `${id} on 768 x 1024`).toBeNull();
    const game = mod.create(createTestContext({ meta: mod.meta, options: { vue: '2d', mode: 'duo' }, did: () => {} }));
    const shaped = (game as unknown as { shaped: { width: number; height: number; upright: boolean } }).shaped;
    expect([shaped.width, shaped.height, shaped.upright]).toEqual([VIEW.width, VIEW.height, false]);
    game.dispose();
  });
  const open = (vue: string, w: number, h: number) => {
    const game = mod.create(createTestContext({ meta: mod.meta, options: { vue, mode: 'duo' }, did: () => {} })) as unknown as BoardRound;
    game.fit(shapeAt(w, h));
    return game;
  };

  it.each(SIZES)('lands a touch on the right square in 2D and in 3D: %i x %i', (w, h) => {
    for (const vue of ['2d', '3d']) {
      const game = open(vue, w, h);
      const { game: board } = game as unknown as { game: { start(): { moves(): number[]; steps(m: number): readonly { cell: number }[] } } };
      const position = board.start();
      const cells = position.steps(position.moves()[0]).map(({ cell }) => cell);
      for (const cell of cells) {
        const { x, y } = game.centre(cell);
        tap(game, x, y);
      }
      expect(game.saves.value, `${vue} on ${w} x ${h}`).toBe(cells.join('-'));
      expect(game.turn.value, `${vue} on ${w} x ${h}`).toBe(1);
      game.dispose();
    }
  });

  it('points every tutorial target at its square in 2D and 3D, old box, upright and wide', () => {
    const steps = mod.meta.tutorial!;
    const configs = [
      ['old box', undefined],
      ['upright', shapeAt(412, 892)],
      ['wide', placeWide({ width: 1256, height: 776 }, WIDE_HEIGHT, { width: 100, height: 228 }, true).shape],
    ] as const;
    for (const vue of ['2d', '3d'] as const) {
      for (const [name, shape] of configs) {
        for (const [i, step] of steps.entries()) {
          const target = step.target!;
          const game = mod.create(createTestContext({ meta: mod.meta, options: { ...step.start?.options, vue }, prepared: step.start?.prepared, did: () => {} })) as unknown as BoardRound;
          if (shape) game.fit(shape);
          advance(game, 1);
          const size = (game as unknown as { game: { size: { columns: number; rows: number } } }).game.size;
          const old = layoutOf(size);
          const cell = Math.round((target.y + target.height / 2 - old.y) / old.cell) * size.columns + Math.round((target.x + target.width / 2 - old.x) / old.cell);
          const about = `${id} step ${i + 1} ${vue} ${name}`;
          const oldRect = areaOf(size, cell);
          expect([oldRect.x, oldRect.y, oldRect.width, oldRect.height], about).toEqual([target.x, target.y, target.width, target.height]);
          const shaped = (game as unknown as { shaped: { layout: ReturnType<typeof layoutOf> } }).shaped.layout;
          const centre = centreOf(size, shaped, cell);
          const cellRect = { x: centre.x - shaped.cell / 2, y: centre.y - shaped.cell / 2, width: shaped.cell, height: shaped.cell };
          const expected = vue === '3d' ? (game as unknown as { solid: { seen(t: typeof cellRect): typeof cellRect } }).solid.seen(cellRect) : cellRect;
          const actual = game.target3d!(target)!;
          expect(Math.hypot(actual.x + actual.width / 2 - (expected.x + expected.width / 2), actual.y + actual.height / 2 - (expected.y + expected.height / 2)), about).toBeLessThan(0.01);
          expect(actual.width, about).toBeCloseTo(expected.width, 3);
          expect(actual.height, about).toBeCloseTo(expected.height, 3);
          game.dispose();
        }
      }
    }
  });

  // On a tall upright box the board is limited by the width, so its height comes from the angle: the eye is steep (72 degrees,
  // parallel lines) at 412 x 892 and 360 x 740, and seated (58 degrees) where that already gives the height, at 320 x 568 and 768 x 1024.
  it.each(SIZES)('frames the 3D board at the full width from the steep eye, pieces readable as volumes: %i x %i', (w, h) => {
    const stage = stageOf(w, h);
    const shape = shapeAt(w, h);
    const px = shape.pixels!;
    const game = open('3d', w, h) as unknown as {
      field(): readonly number[];
      look: { height: number };
      solid: { camera: { base: StageCamera } };
      dispose(): void;
    };
    const { base } = game.solid.camera;
    const degrees = (w === 412 || w === 360 ? 72 : 58) * (Math.PI / 180);
    expect(base.pose.pitch, `${id} on ${w} x ${h}`).toBeCloseTo(degrees, 6);
    if (w === 412 || w === 360) {
      expect(base.pose.lens, `${id}: near parallel, but the arc divides by the lens`).toBeGreaterThan(0);
      expect(base.pose.lens, `${id}: near parallel`).toBeLessThan(0.01);
    }
    const outline = game.field();
    const xs = outline.filter((_, i) => i % 2 === 0);
    const ys = outline.filter((_, i) => i % 2 === 1);
    const field = { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    if (w === 412 || w === 360) {
      expect((field.height * px) / stage.height, `${id} on ${w} x ${h}: 3D height share`).toBeGreaterThanOrEqual(0.44);
      expect(field.width * px, `${id} on ${w} x ${h}: 3D width`).toBeGreaterThanOrEqual(stage.width - 16 - 0.02 * stage.width);
    }
    const size = (game as unknown as { game: { size: { columns: number; rows: number } } }).game.size;
    const point: MutableVec3 = [0, 0, 0];
    const column = Math.floor(size.columns / 2);
    for (let row = 1; row < size.rows; row++) {
      const [x, z] = [columnX(size, column), rowZ(size, row)];
      project(base, x, game.look.height, z, point);
      const top = point[1];
      // The square behind is row - 1, away from the eye: its near edge is half a square towards the far side.
      project(base, x, 0, z - 0.5, point);
      expect(top, `${id} on ${w} x ${h}: piece top on row ${row} reaches the square behind`).toBeGreaterThan(point[1]);
      project(base, x, 0, z, point);
      const sidePx = (point[1] - top) * px;
      if (w === 412) expect(sidePx, `${id}: side of a piece`).toBeGreaterThanOrEqual(2);
      else if (w === 360) expect(sidePx, `${id}: side of a piece`).toBeGreaterThanOrEqual(1.5);
    }
    game.dispose();
  });

  const poseOf = (game: BoardRound) => (game as unknown as { solid: { camera: { camera: { pose: { yaw: number; pitch: number } } } } }).solid.camera.camera.pose;
  const turnBy = (game: BoardRound, across: number, down: number): void => {
    game.view!.turn({ phase: 'down', x: 180, y: 400 });
    game.view!.turn({ phase: 'move', x: 180 + across, y: 400 + down });
    game.view!.turn({ phase: 'up', x: 180 + across, y: 400 + down });
  };
  const deg = (value: number): number => (value * Math.PI) / 180;

  it('carries the player turn across to the steep eye', () => {
    const game = open('3d', 320, 568);
    advance(game, 1);
    turnBy(game, -60, 20);
    expect(poseOf(game).yaw, id).toBeCloseTo(deg(30), 6);
    expect(poseOf(game).pitch, id).toBeCloseTo(deg(63), 6);
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).yaw, id).toBeCloseTo(deg(30), 6);
    expect(poseOf(game).pitch, id).toBeCloseTo(deg(77), 6);
    expect(game.view!.moved.peek(), id).toBe(true);
    game.dispose();
  });

  it('never carries a turn over the orbit limits, 28 to 78 degrees', () => {
    const game = open('3d', 320, 568);
    advance(game, 1);
    turnBy(game, 0, 160);
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).pitch, `${id} on the steep eye`).toBeCloseTo(deg(78), 6);
    turnBy(game, 0, -400);
    game.fit(shapeAt(320, 568));
    expect(poseOf(game).pitch, `${id} back on the seated eye`).toBeCloseTo(deg(28), 6);
    game.dispose();
  });

  it('ends a return to base under way at the new base', () => {
    const game = open('3d', 320, 568);
    advance(game, 1);
    turnBy(game, -60, 80);
    game.view!.turn({ key: 'base', phase: 'down' });
    game.view!.turn({ key: 'base', phase: 'up' });
    advance(game, 0.1);
    expect(game.view!.moved.peek(), id).toBe(false);
    game.fit(shapeAt(412, 892));
    advance(game, 1);
    expect(poseOf(game).pitch, id).toBeCloseTo(deg(72), 6);
    expect(poseOf(game).yaw, id).toBeCloseTo(0, 6);
    expect(game.view!.moved.peek(), id).toBe(false);
    game.dispose();
  });

  // The first camera arrives from high above (80 degrees) and sits down to its base. The camera that replaces it, when the
  // shape crosses between the seated and the steep eye, arrives only when no frame of the arrival has been shown yet: a turn
  // of the phone once arrived does not play the arrival again, and a turn during it puts the new camera at once at its base.
  it('arrives on the first opening, and a turn of the phone once arrived does not play it again', () => {
    const game = open('3d', 320, 568);
    expect(poseOf(game).pitch, id).toBeCloseTo(deg(80), 6);
    advance(game, 0.4);
    expect(poseOf(game).pitch, `${id}: mid-arrival`).toBeGreaterThan(deg(58));
    expect(poseOf(game).pitch, `${id}: mid-arrival`).toBeLessThan(deg(80));
    advance(game, 1);
    expect(poseOf(game).pitch, `${id}: arrived`).toBeCloseTo(deg(58), 6);
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).pitch, `${id}: the turn after the arrival`).toBeCloseTo(deg(72), 6);
    advance(game, 0.1);
    expect(poseOf(game).pitch, `${id}: the turn after the arrival, later`).toBeCloseTo(deg(72), 6);
    game.dispose();
  });

  it('lets a turn of the phone before the first frame still play the arrival', () => {
    const game = open('3d', 320, 568);
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).pitch, `${id}: the replacement arrives`).toBeCloseTo(deg(80), 6);
    advance(game, 1);
    expect(poseOf(game).pitch, `${id}: gone to its end`).toBeCloseTo(deg(72), 6);
    game.dispose();
  });

  it('puts a turn of the phone during the arrival at once at the base of the new shape', () => {
    const game = open('3d', 320, 568);
    advance(game, 0.2);
    expect(poseOf(game).pitch, `${id}: still arriving`).toBeGreaterThan(deg(58));
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).pitch, `${id}: at once at the new base`).toBeCloseTo(deg(72), 6);
    advance(game, 0.1);
    expect(poseOf(game).pitch, `${id}: the arrival is not played again`).toBeCloseTo(deg(72), 6);
    game.dispose();
  });

  it('never brings the arrival back when the phone turns twice between two frames', () => {
    for (const view of ['3d', '2d'] as const) {
      const game = open(view, 320, 568);
      advance(game, 0.2);
      game.fit(shapeAt(412, 892));
      game.fit(shapeAt(320, 568));
      if (view === '2d') game.view!.show('3d');
      expect(poseOf(game).pitch, `${id}: ${view}`).toBeCloseTo(deg(58), 6);
      game.dispose();
    }
  });

  it('shows no arrival with reduced motion, before or after a turn of the phone', () => {
    const game = open('3d', 320, 568);
    createRecordingRenderer3D({ reducedMotion: true }).record(game);
    expect(poseOf(game).pitch, `${id}: arrived at once, before time moves`).toBeCloseTo(deg(58), 6);
    game.fit(shapeAt(412, 892));
    expect(poseOf(game).pitch, `${id}: no arrival on the turn either, before time moves`).toBeCloseTo(deg(72), 6);
    advance(game, 0.1);
    expect(poseOf(game).pitch, `${id}: still at the base`).toBeCloseTo(deg(72), 6);
    game.dispose();
  });

  it('keeps the 2D view across the steep eye, and shows no arrival when it leaves it', () => {
    const game = open('2d', 320, 568);
    advance(game, 0.1);
    game.fit(shapeAt(412, 892));
    expect(game.view!.shown.peek(), id).toBe('2d');
    game.view!.show('3d');
    expect(poseOf(game).pitch, `${id}: at once at the base`).toBeCloseTo(deg(72), 6);
    advance(game, 0.1);
    expect(poseOf(game).pitch, `${id}: no arrival was hidden behind the flat view`).toBeCloseTo(deg(72), 6);
    game.dispose();
  });

  it('shows no arrival when a round opened flat goes to 3D', () => {
    const game = open('2d', 320, 568);
    advance(game, 0.1);
    game.view!.show('3d');
    expect(poseOf(game).pitch, `${id}: at once at the base`).toBeCloseTo(deg(58), 6);
    advance(game, 0.1);
    expect(poseOf(game).pitch, `${id}: no arrival was hidden behind the flat view`).toBeCloseTo(deg(58), 6);
    game.dispose();
  });

  it('rests a finished round at the base or at the turn of the player when the shape changes', () => {
    const game = open('3d', 320, 568);
    advance(game, 1);
    const inner = game as unknown as {
      choices: readonly { steps: readonly { cell: number }[] }[];
      choose(cell: number): boolean;
      end: unknown;
    };
    for (let i = 0; i < 400 && !inner.end; i++) {
      if (inner.choices.length === 0) break;
      for (const { cell } of inner.choices[(i * 7) % inner.choices.length].steps) inner.choose(cell);
      advance(game, 1 / 60);
    }
    expect(inner.end, `${id}: the round is over`).not.toBeNull();
    // A small turn held under a finger: the view is not moved, and nothing has settled.
    game.view!.turn({ phase: 'down', x: 180, y: 400 });
    game.view!.turn({ phase: 'move', x: 185, y: 400 });
    expect(game.view!.moved.peek(), id).toBe(false);
    advance(game, 6);
    expect(game.outcome.value, `${id}: the outcome is given`).not.toBeNull();
    const held = poseOf(game).yaw;
    game.fit(shapeAt(412, 892));
    const camera = (game as unknown as { solid: { camera: { still: boolean } } }).solid.camera;
    expect(camera.still, `${id}: no movement is left under way`).toBe(true);
    const { yaw, pitch } = poseOf(game);
    const atBase = Math.abs(yaw) < 1e-6 && Math.abs(pitch - deg(72)) < 1e-6;
    const atTurn = Math.abs(yaw - held) < 1e-6 && Math.abs(pitch - deg(72)) < 1e-6;
    expect(atBase || atTurn, `${id}: rests at the base or at the turn of the player, never between`).toBe(true);
    game.dispose();
  });

  // Against the old box of 60636510 (a fresh game, shown by `placeBoard` at this stage): no usual size loses
  // more than one point of height in either view, and the two tall phones keep their gain over the first pass.
  it.each(SWEEP)('loses no height against the old box on a usual size: %i x %i', (w, h) => {
    const stage = stageOf(w, h);
    const placed = uprightFor(stage, mod.meta, ROW, true);
    const oldScale = placeBoard(stage, VIEW, ROW, COLUMN).scale;
    const px = placed ? placed.shape.pixels! : oldScale;
    const probe = mod.create(createTestContext({ meta: mod.meta, options: { vue: '2d', mode: 'duo' }, did: () => {} })) as unknown as { game: { size: { columns: number; rows: number } }; dispose(): void };
    const size = probe.game.size;
    probe.dispose();
    const place = placed ? placeOf(size, placed.shape) : placeOf(size);
    if (placed) {
      for (const box of place.buttons) {
        expect(box.height * px, `${id} on ${w} x ${h}: button height`).toBeGreaterThanOrEqual(48);
        expect(box.height * px, `${id} on ${w} x ${h}: button height`).toBeLessThanOrEqual(52.01);
      }
    }
    const fieldOf = (game: BoardRound) => {
      const outline = game.field!();
      const xs = outline.filter((_, i) => i % 2 === 0);
      const ys = outline.filter((_, i) => i % 2 === 1);
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    };
    const fresh = (vue: string) => mod.create(createTestContext({ meta: mod.meta, options: { vue, mode: 'duo' }, did: () => {} })) as unknown as BoardRound;
    for (const vue of ['2d', '3d'] as const) {
      const oldGame = fresh(vue);
      const oldShare = (fieldOf(oldGame).height * oldScale) / stage.height;
      oldGame.dispose();
      const game = fresh(vue);
      if (placed) game.fit(placed.shape);
      const field = fieldOf(game);
      const nowShare = (field.height * px) / stage.height;
      const about = `${id} ${vue} on ${w} x ${h}: now ${(nowShare * 100).toFixed(2)} %, old ${(oldShare * 100).toFixed(2)} %`;
      expect(nowShare, about).toBeGreaterThanOrEqual(oldShare - 0.01);
      if (w === 412 || w === 360) expect(nowShare, `${about}: gain kept`).toBeGreaterThanOrEqual(vue === '2d' ? 0.47 : 0.44);
      if (placed) {
        // What the player reads during the round (the plates) and the buttons stand over and under the field:
        // no band between successive rows is empty over 10 % of the stage height.
        const rows = [...place.plates, field, ...place.buttons].sort((a, b) => a.y - b.y);
        let foot = 0;
        for (const row of rows) {
          expect(((row.y - foot) * px) / stage.height, `${about}: empty band over ${Math.round(row.y)}`).toBeLessThanOrEqual(0.1);
          foot = Math.max(foot, row.y + row.height);
        }
        expect(((place.height - foot) * px) / stage.height, `${about}: empty band under the buttons`).toBeLessThanOrEqual(0.1);
      }
      game.dispose();
    }
  });

  it.each([[412, 892], [360, 740], [320, 568]] as const)('writes no text under 12 CSS px: %i x %i', (w, h) => {
    const px = shapeAt(w, h).pixels!;
    for (const vue of ['2d', '3d']) {
      const game = open(vue, w, h);
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      for (const call of r.calls) {
        if (call.method === 'text') expect((call.args[3] as number) * px, `${vue} on ${w} x ${h}: ${String(call.args[0])}`).toBeGreaterThanOrEqual(12);
      }
      game.dispose();
    }
  });
});
