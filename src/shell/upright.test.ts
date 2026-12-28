// A game that asks for the usable stage of a screen held upright: docs/WIDE_SCREENS.md. Without the declaration, nothing changes.
import { describe, expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import { createRecordingRenderer, createTestContext } from '../core/testing';
import { modules } from './build/modules';
import { MESSAGE, placeUpright } from './placeBoard';

/** The games that take the upright stage. A new one joins this list with its `meta.upright`. */
const TAKING: readonly string[] = ['vu-d-en-haut'];

/** Phones held upright, with the floor of docs/WIDE_SCREENS.md. */
const PHONES = [[360, 740], [412, 892]] as const;
/** Padding of the page, then the bar with the gap under it: theme/round.css. */
const [MARGIN, BAR] = [12, 60];
/** The buttons of a view in a column, as in wide.test.ts. */
const COLUMN = { width: 100, height: 220 };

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
  it.runIf(module.meta.upright !== undefined)('takes at least 60 % of the stage height for what is played, on a phone held upright', () => {
    for (const options of viewsOf(module)) {
      for (const [width, height] of PHONES) {
        const stage = { width: width - 2 * MARGIN, height: height - 2 * MARGIN - BAR };
        const game = create(module, options);
        const placed = placeUpright(stage, module.meta.upright!.width, game.view ? COLUMN : null);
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
        const share = ((maxY - minY) * placed.scale) / stage.height;
        expect(share, `${id} ${JSON.stringify(options)} on ${width} x ${height}`).toBeGreaterThanOrEqual(0.6);
        // The box and the message band fill the stage: no empty band is left over or under.
        expect(placed.top + placed.shape.height * placed.scale).toBeCloseTo(stage.height, 9);
        expect(placed.top).toBe(MESSAGE);
        game.dispose();
      }
    }
  });

  it.runIf(module.meta.upright === undefined)('draws as before when it is told the box of its view, like a fresh game', () => {
    for (const options of viewsOf(module)) {
      const [game, still] = [create(module, options), create(module, options)];
      game.fit?.({ ...module.meta.view, wide: false, over: { left: 0, right: 0 } });
      const pictureOf = (shown: typeof game) => {
        const r = createRecordingRenderer(module.meta.view);
        shown.render(r);
        return JSON.stringify(r.calls);
      };
      expect(pictureOf(game), `${id} ${JSON.stringify(options)}`).toBe(pictureOf(still));
      game.dispose();
      still.dispose();
    }
  });
});
