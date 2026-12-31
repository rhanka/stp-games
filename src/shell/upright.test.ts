// A game that asks for the usable stage of a screen held upright: docs/WIDE_SCREENS.md. Without the declaration, nothing changes.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createRecordingRenderer, createTestContext } from '../core/testing';
import { modules } from './build/modules';
import { MESSAGE, placeBoard, placeForHands, placeForPanel, placeGame, placeUpright, uprightFor, VIEW_ROW } from './placeBoard';

/** The games that take the upright stage. A new one joins this list with its `meta.upright`. */
const TAKING: readonly string[] = ['vu-d-en-haut', 'pris-en-sandwich', 'la-percee', 'le-roi-s-echappe', 'renard', 'moulin', 'mare', 'le-morpion-gigogne'];

/** Phones held upright, with the floor of docs/WIDE_SCREENS.md. */
const PHONES = [[360, 740], [412, 892]] as const;
/** Padding of the page, then the bar with the gap under it: theme/round.css. */
const [MARGIN, BAR] = [12, 60];
/** The buttons of a view when the page measures them as a column (a wide box) or as a row under the box, as in wide.test.ts. */
const COLUMN = { width: 100, height: 220 };
const ROW = { width: 300, height: VIEW_ROW };

const viewsOf = ({ meta }: GameModule) => {
  const views = meta.options?.find(({ id }) => id === 'vue')?.choices.map(({ value }) => ({ vue: value })) ?? [];
  return views.length > 0 ? views : [{}];
};
const create = (module: GameModule, options: Record<string, string>) => module.create(createTestContext({ meta: module.meta, options, did: () => {} }));

it('is taken only by the games in the list', () => {
  const taking = Object.entries(modules).filter(([, { meta }]) => meta.upright !== undefined).map(([id]) => id).sort();
  expect(taking).toEqual([...TAKING].sort());
});

describe.each(Object.entries(modules))('%s', (id, module) => {
  it.runIf(module.meta.upright !== undefined)('has no panel and is not played with two thumbs: neither may take the upright stage', () => {
    expect(module.meta.fingers, `${id}: two thumbs`).not.toBe(2);
    for (const options of viewsOf(module)) {
      const game = create(module, options);
      expect(game.panel, `${id} ${JSON.stringify(options)}: a panel`).toBeUndefined();
      game.dispose();
    }
  });

  it.runIf(module.meta.upright !== undefined)('takes the full width or at least 60 % of the stage height for what is played, on a phone held upright', () => {
    for (const options of viewsOf(module)) {
      for (const [width, height] of PHONES) {
        const stage = { width: width - 2 * MARGIN, height: height - 2 * MARGIN - BAR };
        const game = create(module, options);
        // The buttons of a view are one row at the foot, their height off the box: `over.right` is 0, never a corner column.
        const placed = uprightFor(stage, module.meta, game.view ? ROW : null)!;
        expect(placed, `${id} on ${width} x ${height}: under its least height, it would keep meta.view`).not.toBeNull();
        expect(placed.shape.over.right, `${id}: over.right`).toBe(0);
        expect(placed.controls?.at, `${id}: the row`).toBe(game.view ? 'below' : undefined);
        if (game.view) expect(placed.top + placed.shape.height * placed.scale + ROW.height, `${id}: box over the row`).toBeCloseTo(stage.height, 9);
        game.fit!(placed.shape);
        const outline = game.field!();
        expect(outline.length, `${id} ${JSON.stringify(options)}`).toBeGreaterThanOrEqual(6);
        let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let i = 0; i < outline.length; i += 2) {
          minX = Math.min(minX, outline[i]); maxX = Math.max(maxX, outline[i]);
          minY = Math.min(minY, outline[i + 1]); maxY = Math.max(maxY, outline[i + 1]);
          expect(outline[i]).toBeGreaterThanOrEqual(-0.001);
          expect(outline[i]).toBeLessThanOrEqual(placed.shape.width + 0.001);
          expect(outline[i + 1]).toBeGreaterThanOrEqual(-0.001);
          expect(outline[i + 1]).toBeLessThanOrEqual(placed.shape.height + 0.001);
        }
        // The real outline: either the full width less 8 px a side (a square board cannot reach 60 % of a tall
        // phone), or at least 60 % of the stage height. The empty bands over and under the field are judged only
        // when neither holds.
        const share = ((maxY - minY) * placed.scale) / stage.height;
        const fullWidth = (maxX - minX) * placed.scale >= stage.width - 16 - 0.02 * stage.width;
        expect(fullWidth || share >= 0.6, `${id} ${JSON.stringify(options)} on ${width} x ${height}: outline ${Math.round((maxX - minX) * placed.scale)} x ${Math.round((maxY - minY) * placed.scale)} px on a stage of ${stage.width} x ${stage.height}`).toBe(true);
        if (!fullWidth && share < 0.6) {
          expect((minY * placed.scale) / stage.height, `${id}: empty band over the field`).toBeLessThanOrEqual(0.1);
          expect(((placed.shape.height - maxY) * placed.scale) / stage.height, `${id}: empty band under the field`).toBeLessThanOrEqual(0.1);
        }
        // The field is the real outline of what is played, not the whole box: bands of the box remain over and under it
        // for the plans and the buttons of the game, measured in its own test.
        expect(maxY - minY, `${id}: field height in units`).toBeLessThan(placed.shape.height);
        expect(maxX - minX, `${id}: field width in units`).toBeLessThanOrEqual(placed.shape.width);
        // The box, the message band and the row fill the stage: no empty band is left over or under.
        const filled = placed.top + placed.shape.height * placed.scale + (placed.controls ? ROW.height : 0);
        expect(filled, `${id} on ${width} x ${height}`).toBeCloseTo(stage.height, 9);
        expect(placed.top).toBe(MESSAGE);
        expect(placeUpright(stage, module.meta.upright!.width).shape.width).toBe(placed.shape.width);
        game.dispose();
      }
    }
  });

  it.runIf(module.meta.upright === undefined)('draws as before through the placement of the page on a phone held upright, like a fresh game', () => {
    // The real placement of the page (`placeGame`, which GameCanvas lays out through) for the whole catalogue at
    // 360 x 640, compared with `placeBoard` / `placeForHands` / `placeForPanel` called directly with the measures
    // GameCanvas passes: a game without the declaration keeps `meta.view` there, is told at most that box (a wide
    // game, upright), and draws exactly as a fresh game that was told nothing.
    const stage = { width: 336, height: 556 };
    for (const options of viewsOf(module)) {
      const [game, still] = [create(module, options), create(module, options)];
      const view = module.meta.view;
      const column = game.view ? COLUMN : null;
      const placed = placeGame(stage, {
        view, wide: module.meta.wide, upright: module.meta.upright, hands: module.meta.fingers === 2,
        filled: game.panel !== undefined, flat: false, lesson: false, large: null, edge: MARGIN,
      }, game.view ? ROW : null, column, true);
      const expected = game.panel !== undefined ? placeForPanel(stage, view)
        : module.meta.fingers === 2 ? placeForHands(stage, view, column, MARGIN)
        : game.view ? placeBoard(stage, view, ROW, COLUMN) : placeBoard(stage, view);
      expect([placed.scale, placed.left, placed.top], `${id} ${JSON.stringify(options)}: placement of the page at 360 x 640`).toEqual([expected.scale, expected.left, expected.top]);
      if (game.panel !== undefined) {
        // A game with a panel: the picture fills the stage and goes on at its sides.
        expect(view.width * placed.scale >= stage.width - 1e-9 || view.height * placed.scale >= stage.height - 1e-9, `${id}: picture covers the stage`).toBe(true);
      } else {
        // A game of two thumbs has the page margin on each side (`placeForHands` with `edge`): its box is that wider.
        const widest = stage.width + (module.meta.fingers === 2 ? 2 * MARGIN : 0);
        expect(view.width * placed.scale, `${id}: box width on the stage`).toBeLessThanOrEqual(widest + 1e-9);
        expect(view.height * placed.scale, `${id}: box height on the stage`).toBeLessThanOrEqual(stage.height + 1e-9);
      }
      if (module.meta.wide) game.fit?.({ ...view, wide: false, over: { left: 0, right: 0 } });
      const pictureOf = (shown: typeof game) => {
        const r = createRecordingRenderer(view);
        shown.render(r);
        return JSON.stringify(r.calls);
      };
      expect(pictureOf(game), `${id} ${JSON.stringify(options)}`).toBe(pictureOf(still));
      game.dispose();
      still.dispose();
    }
  });
});
