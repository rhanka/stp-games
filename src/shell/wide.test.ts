// What a screen held flat gives to each game: docs/WIDE_SCREENS.md. A new game has the floor; those that wait for their turn may only gain.
import { describe, expect, it } from 'vitest';
import { type GameModule, type GameShape, showsScene } from '../core/contract';
import { advance, createRecordingRenderer, createTestContext } from '../core/testing';
import { createRecordingRenderer3D } from '../gl3d/testing';
import { modules } from './build/modules';
import { placeBoard, placeForHands, placeWide } from './placeBoard';

/** The tablet of the owner, held flat, then two others. */
const SCREENS = [[1280, 800], [1280, 720], [1024, 768]] as const;
/** Share of the stage that is played, at the least and on each of the three. A square board that has all the height takes 0.55 of the widest one. */
const FLOOR = 0.45;
/**
 * The games that still have the box of a phone: the share that it has on the least good of the three screens, buttons and texts of the game
 * included. A line goes away once its game has `meta.wide`. None is ever added.
 */
const WAITING: Readonly<Record<string, number>> = {
  'a-sa-place': 0.344, 'aligne-4': 0.434, asteroides: 0.345, 'bond-par-bond': 0.344, briques: 0.284,
  bulles: 0.345, cascade: 0.358, dames: 0.393, demineur: 0.344,
  'dix-par-boite': 0.344, echecs: 0.388, 'ecris-et-hop': 0.344, envahisseurs: 0.344, flipper: 0.259,
  'jardin-des-nombres': 0.35, 'mot-mystere': 0.35, paires: 0.376,
  reversi: 0.396, serpent: 0.284, sudoku: 0.345, verger: 0.337,
};

/** Padding of the page, then the bar with the gap under it: theme/round.css. */
const [MARGIN, BAR] = [12, 60];
/** The buttons of a view: under the box, beside it, then the only one of a game of two thumbs. */
const [ROW, COLUMN, SWITCH] = [{ width: 416, height: 52 }, { width: 100, height: 220 }, { width: 48, height: 76 }];

/** Of a convex outline. */
function areaOf(points: readonly number[]): number {
  let twice = 0;
  for (let i = 0; i < points.length; i += 2) {
    const next = (i + 2) % points.length;
    twice += points[i] * points[next + 1] - points[next] * points[i + 1];
  }
  return Math.abs(twice) / 2;
}

const viewsOf = ({ meta }: GameModule) => {
  const views = meta.options?.find(({ id }) => id === 'vue')?.choices.map(({ value }) => ({ vue: value })) ?? [];
  return views.length > 0 ? views : [{}];
};
const create = (module: GameModule, options: Record<string, string>) => module.create(createTestContext({ meta: module.meta, options, did: () => {} }));

function shapeOn(module: GameModule, options: Record<string, string>, width: number, height: number): GameShape {
  const column = create(module, options).view ? COLUMN : null;
  return placeWide({ width: width - 2 * MARGIN, height: height - 2 * MARGIN }, module.meta.wide!.height, column).shape;
}

function shareOf(module: GameModule, options: Record<string, string>, width: number, height: number): number {
  const { meta } = module;
  const game = create(module, options);
  if (meta.wide) {
    const shape = shapeOn(module, options, width, height);
    game.fit!(shape);
    return areaOf(game.field!()) / (shape.width * shape.height);
  }
  const stage = { width: width - 2 * MARGIN, height: height - 2 * MARGIN - BAR };
  const { scale } = meta.fingers === 2 ? placeForHands(stage, meta.view, game.view ? SWITCH : null, MARGIN)
    : game.view ? placeBoard(stage, meta.view, ROW, COLUMN) : placeBoard(stage, meta.view);
  return (meta.view.width * scale * meta.view.height * scale) / (stage.width * stage.height);
}

it('waits for no game that is gone, or that has its wide box', () => {
  for (const id of Object.keys(WAITING)) {
    expect(modules[id], id).toBeDefined();
    expect(modules[id].meta.wide, `${id} has a wide box: take it out of the list`).toBeUndefined();
  }
});

it('limits narrow messages and low lessons to the games that ask for them: all others keep the places that they had', () => {
  const asking = Object.entries(modules).filter(([, { meta }]) => meta.wide?.paper !== undefined || meta.wide?.lesson !== undefined);
  expect(asking.map(([id]) => id).sort()).toEqual(['cinq-fois-cinq', 'course', 'le-grand-demenagement', 'les-collines', 'les-quatre-escaliers', 'mahjong', 'pyramide-de-treize', 'quatre-cases-libres', 'solitaire']);
});

describe.each(Object.entries(modules))('%s', (id, module) => {
  it('is played on a large enough share of a screen held flat', () => {
    for (const options of viewsOf(module)) {
      for (const [width, height] of SCREENS) {
        const share = shareOf(module, options, width, height);
        expect(share, `${JSON.stringify(options)} on ${width} x ${height}`).toBeGreaterThanOrEqual(WAITING[id] ?? FLOOR);
        expect(share).toBeLessThanOrEqual(1);
      }
    }
  });

  it.runIf(module.meta.wide)('draws for a wide box within the budget, then for the upright one as if nothing had been', () => {
    for (const options of viewsOf(module)) {
      const [game, still] = [create(module, options), create(module, options)];
      const { view } = module.meta;
      const pictureOf = (shown: typeof game, box: { width: number; height: number }) => {
        const r = createRecordingRenderer(box);
        shown.render(r);
        if (!showsScene(shown)) return JSON.stringify(r.calls);
        const scene = createRecordingRenderer3D(box).record(shown);
        const { drawCalls, triangles, still: baked } = scene.stats();
        expect(drawCalls).toBeLessThanOrEqual(40);
        expect(triangles - baked).toBeLessThanOrEqual(60_000);
        expect(triangles).toBeLessThanOrEqual(100_000);
        return JSON.stringify([r.calls, scene.shapes(), [...scene.camera!.views[0].projection], [...scene.camera!.views[0].view]]);
      };
      for (const [width, height] of SCREENS) {
        const shape = shapeOn(module, options, width, height);
        game.fit!(shape);
        const outline = game.field!();
        for (let i = 0; i < outline.length; i += 2) {
          expect(outline[i]).toBeGreaterThanOrEqual(-0.001);
          expect(outline[i]).toBeLessThanOrEqual(shape.width + 0.001);
          expect(outline[i + 1]).toBeGreaterThanOrEqual(-0.001);
          expect(outline[i + 1]).toBeLessThanOrEqual(shape.height + 0.001);
        }
        advance(game, 0.5);
        advance(still, 0.5);
        expect(pictureOf(game, shape)).not.toBe(pictureOf(still, view));
      }
      game.fit!({ ...view, wide: false, over: { left: 0, right: 0 } });
      // A camera that glides may be a hair away: it is told to go there again.
      advance(game, 2);
      advance(still, 2);
      expect(pictureOf(game, view)).toBe(pictureOf(still, view));
    }
  });
});
