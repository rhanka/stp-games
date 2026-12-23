/** What the longest courses and the path of rewards cost, in both looks. A crowded chapter comes after row 50: a short round misses it. */
import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createTestContext, press, STEP } from '../../core/testing';
import { createRecordingRenderer3D, type RecordingRenderer3D } from '../../gl3d/testing';
import { PAGES } from './chooser';
import module from './index';
import { PATH } from './path';
import { progress } from './progress';
import { createWorld, ensureRows, requestHop, stepWorld } from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { createView3D } from './view3d';
import { WORLDS } from './worlds';

const { meta } = module;
const LOOKS = ['pixels', 'doux'] as const;
/** Under the 60,000 of `SceneStats`: the detail of the far rows follows the load of the picture. */
const COURSE = { pixels: 45_000, doux: 58_000 } as const;
const JOURNEY = { pixels: 12_000, doux: 25_000 } as const;

beforeEach(() => progress.erase());

/** Shapes with a cut or round edge: none in the big pixels. */
const soft = ({ batches }: RecordingRenderer3D) =>
  batches.filter(({ shape, count }) => count > 0 && ['bevelBox', 'roundedBox', 'sphere', 'cone'].includes(shape)).map(({ shape }) => shape);

/** One test for each look and each world: all of them in one would be longer with each new world. */
const PLACES = LOOKS.flatMap((look) => WORLDS.map((data) => [look, data.id, data] as const));

describe('the triangle budget', () => {
  it.each(PLACES)('holds 400 rows away, veiled chapters included: %s, %s', (look, _, data) => {
    let veiled = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const world = createWorld(createRandom(seed), seed % 2 ? 'calme' : 'vif', data.course);
      ensureRows(world, 430);
      const stage = createStage(world, () => 'herisson', () => 'bulles');
      const view = createView3D(world, { data, look, hero: 'herisson', hat: 'toque', trail: () => 'bulles', stage, texts: fr, record: 0 });
      const r3 = createRecordingRenderer3D(meta.view);
      for (let row = 5; row < 400; row += 5) {
        world.hog.row = row;
        world.time = row * 1.7;
        for (let i = 0; i < 40; i++) {
          stage.update(0.1);
          view.follow(0.1);
        }
        if (stage.veil > 0.99) veiled++;
        const { triangles, drawCalls } = r3.record({ render3d: view.draw } as unknown as GameInstance).stats();
        expect(triangles, `${data.id} ${seed} row ${row}`).toBeLessThan(COURSE[look]);
        expect(drawCalls).toBeLessThan(200);
        if (look === 'pixels') expect(soft(r3), `${data.id} ${seed} row ${row}`).toEqual([]);
      }
    }
    expect(veiled).toBeGreaterThan(5);
  });

  it.each(PLACES)('holds under a kite, from the hop to the landing: %s, %s', (look, _, data) => {
    let landings = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const world = createWorld(createRandom(seed), seed % 2 ? 'calme' : 'vif', data.course);
      ensureRows(world, 60);
      const stage = createStage(world, () => 'herisson', () => 'bulles');
      const view = createView3D(world, { data, look, hero: 'herisson', hat: 'toque', trail: () => 'bulles', stage, texts: fr, record: 0 });
      const r3 = createRecordingRenderer3D(meta.view);
      const at = world.rows.findIndex((row) => row.kind === 'meadow' && row.gift?.kind === 'kite');
      const row = world.rows[at];
      if (row?.kind !== 'meadow' || !row.gift) throw new Error(`${data.id} ${seed}: no kite`);
      // The hero comes from the side, over a cell made free.
      world.rows[at] = { ...row, ice: false, blocks: row.blocks.map(() => 0), spring: -1, lantern: -1 };
      world.hog.row = world.best = at;
      world.hog.x = row.gift.column === 0 ? 1 : row.gift.column - 1;
      for (let i = 0; i < 40; i++) view.follow(0.1);
      requestHop(world, row.gift.column === 0 ? 'left' : 'right');
      for (let i = 0; i < 60 || world.flight; i++) {
        stepWorld(world, STEP);
        stage.update(STEP);
        view.follow(STEP);
        if (i % 10 !== 0) continue;
        if (world.flight?.landing) landings++;
        const { triangles } = r3.record({ render3d: view.draw } as unknown as GameInstance).stats();
        expect(triangles, `${data.id} ${seed} step ${i}`).toBeLessThan(COURSE[look]);
        if (look === 'pixels') expect(soft(r3), `${data.id} ${seed} step ${i}`).toEqual([]);
      }
    }
    expect(landings).toBeGreaterThan(20);
  });

  it.each(LOOKS)('holds at every step of the path of rewards: %s', (aspect) => {
    for (let step = 0; step <= PATH.length; step++) {
      progress.erase();
      if (step > 0) progress.add({ world: 'jardin', row: 0, lanterns: 0, prints: PATH[step - 1].at });
      const game = module.create(createTestContext({ seed: 3, meta, options: { aspect } }));
      for (let i = 0; i < PAGES.indexOf('path'); i++) press(game, 'down');
      const r3 = createRecordingRenderer3D(meta.view);
      for (let i = 0; i < 3; i++) {
        const { triangles } = r3.record(game).stats();
        expect(triangles, `step ${step}`).toBeLessThan(JOURNEY[aspect]);
        if (aspect === 'pixels') expect(soft(r3), `step ${step}`).toEqual([]);
        advance(game, 1);
      }
      game.dispose?.();
    }
  });
});
