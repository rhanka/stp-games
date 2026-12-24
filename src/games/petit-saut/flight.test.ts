import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { chapterAt } from './chapters';
import { createCounter } from './feats';
import { VIEW } from './layout';
import { progress } from './progress';
import { COLUMNS, createWorld, ensureRows, findCrossing, FLIGHT, type Lane, type Meadow, openColumns, type Pace, requestHop, stepWorld, type World } from './rules';
import { piecesOf } from './pieces';
import { aloftIn } from './stage';
import { module } from './testing';
import { fr } from './texts';
import { worldOf, WORLDS } from './worlds';

const kitesOf = (world: World) => world.rows.flatMap((row, index) => (row.kind === 'meadow' && row.gift?.kind === 'kite' ? [index] : []));

/** A world whose hero stands beside its first kite, which it then takes. */
function flying(seed: number, id: string = 'jardin', pace: Pace = 'calme'): World {
  const world = createWorld(createRandom(seed), pace, worldOf(id).course);
  ensureRows(world, 60);
  const at = kitesOf(world)[0];
  const row = world.rows[at] as Meadow;
  const { column } = row.gift!;
  // Comes from the side, over a cell made free, without ice.
  world.rows[at] = { ...row, ice: false, blocks: row.blocks.map(() => 0), spring: -1, lantern: -1 };
  world.hog.row = world.best = at;
  world.hog.x = column === 0 ? 1 : column - 1;
  world.time = seed % 24;
  requestHop(world, column === 0 ? 'left' : 'right');
  while (!world.flight) stepWorld(world, STEP);
  return world;
}
const land = (world: World, each: () => void = () => {}) => {
  while (world.flight) {
    each();
    stepWorld(world, STEP);
  }
};

describe('the kite', () => {
  it('comes rarely, in a quiet chapter, on a free cell that one can walk around', () => {
    for (const { course, id } of WORLDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const world = createWorld(createRandom(seed), 'calme', course);
        ensureRows(world, 600);
        const kites = kitesOf(world);
        expect(kites[0], id).toBeGreaterThanOrEqual(20);
        expect(kites[0], id).toBeLessThan(60);
        expect(kites.length, id).toBeGreaterThanOrEqual(4);
        kites.forEach((at, i) => {
          const row = world.rows[at] as Meadow;
          if (i > 0) expect(at - kites[i - 1]).toBeGreaterThanOrEqual(60);
          expect(world.outline.chapters[chapterAt(world.outline, at)].idea).toBe('calm');
          expect(row.blocks[row.gift!.column]).toBe(0);
          expect([row.spring, row.lantern]).not.toContain(row.gift!.column);
          expect(openColumns(row).length).toBeGreaterThan(1);
        });
      }
    }
  });

  it.each(['calme', 'vif'] as const)('lasts five to eight seconds, over any lane, and always comes down where one can go on: %s', (pace) => {
    for (const { id } of WORLDS) {
      for (let seed = 1; seed <= 40; seed++) {
        const world = flying(seed, id, pace);
        const start = world.time;
        const { toRow } = world.flight!;
        let shown = 0;
        let i = 0;
        land(world, () => {
          // Steers without a stop, up to the last moment.
          if (i++ % 7 === 0) requestHop(world, seed % 2 ? 'left' : 'right');
          if (world.flight!.landing) shown += STEP;
          expect(world.end).toBeNull();
        });
        expect(world.time - start).toBeGreaterThan(5);
        expect(world.time - start).toBeLessThanOrEqual(8.05);
        expect(shown).toBeGreaterThanOrEqual(FLIGHT.warn - 0.05);
        expect([world.hog.row, world.best]).toEqual([toRow, toRow]);
        const row = world.rows[toRow] as Meadow;
        expect(row.kind).toBe('meadow');
        expect(row.blocks[world.hog.x], `${id} ${seed}`).toBe(0);
        expect(row.spring).not.toBe(world.hog.x);
        // From that very cell, the next lanes can be crossed.
        const lanes: Lane[] = [];
        for (let at = toRow + 1; world.rows[at].kind !== 'meadow'; at++) lanes.push(world.rows[at] as Lane);
        const after = world.rows[toRow + lanes.length + 1] as Meadow;
        const here = { ...row, trail: world.hog.x };
        if (lanes.length > 0) expect(findCrossing(here, lanes, after), `${id} ${seed}`).not.toBeNull();
        else expect(openColumns(here).some((column) => after.blocks[column] === 0), `${id} ${seed}`).toBe(true);
      }
    }
  });

  it('shows the cell before it comes down, and then keeps to it', () => {
    const world = flying(3);
    while (!world.flight!.landing) stepWorld(world, STEP);
    const { aim } = world.flight!;
    for (const direction of ['left', 'right', 'up', 'down'] as const) expect(requestHop(world, direction)).toBe('ignored');
    land(world);
    expect(world.hog.x).toBe(aim);
  });

  it('follows the lanterns of the sky, which a player who steers can take, the same ones for the same seed', () => {
    let most = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const world = flying(seed);
      const line = JSON.stringify(world.flight!.lanterns);
      expect(JSON.stringify(flying(seed).flight!.lanterns)).toBe(line);
      let next = 0;
      land(world, () => {
        const flight = world.flight!;
        const goal = flight.lanterns.find(({ row }) => row > flight.row - 0.4);
        // Three presses a second at most.
        if (!goal || world.time < next || Math.abs(goal.x - flight.aim) < 0.6) return;
        next = world.time + 0.33;
        requestHop(world, goal.x < flight.aim ? 'left' : 'right');
      });
      most = Math.max(most, world.tally.sky);
      expect(world.tally.sky).toBeGreaterThanOrEqual(5);
      expect(world.tally.lanterns).toBeGreaterThanOrEqual(world.tally.sky);
    }
    expect(most).toBe(FLIGHT.lanterns);
  });

  it('never changes the course: whoever leaves the kite meets the same rows', () => {
    const plain = createWorld(createRandom(7), 'calme');
    ensureRows(plain, 160);
    const world = createWorld(createRandom(7), 'calme');
    ensureRows(world, 60);
    const at = kitesOf(world)[0];
    world.hog.row = at;
    const { column } = (world.rows[at] as Meadow).gift!;
    world.hog.x = column === 0 ? 1 : column - 1;
    (world.rows[at] as Meadow).blocks = Array(COLUMNS).fill(0);
    requestHop(world, column === 0 ? 'left' : 'right');
    land(world);
    for (let i = 0; i < 40; i++) stepWorld(world, STEP);
    ensureRows(world, 160);
    expect(world.rows.slice(at + 1, 160)).toEqual(plain.rows.slice(at + 1, 160));
  });

  it('counts for its own mission, not for the rows that one crosses on foot', () => {
    const world = flying(3);
    const counter = createCounter();
    counter.observe(world, STEP);
    const { rivers, run } = counter.feats;
    land(world, () => {
      requestHop(world, 'left');
      counter.observe(world, STEP);
    });
    counter.observe(world, STEP);
    expect(counter.feats).toMatchObject({ rivers, run, row: world.best, sky: world.tally.sky });
  });

  it('counts at once the lantern of the row where it takes the hero, and of the one where it puts it down', () => {
    const world = createWorld(createRandom(3), 'calme', worldOf('village').course);
    ensureRows(world, 60);
    const at = kitesOf(world)[0];
    world.rows[at] = { ...(world.rows[at] as Meadow), ice: true, blocks: Array(COLUMNS).fill(0), spring: -1, lantern: 4, gift: { kind: 'kite', column: 4 } };
    Object.assign(world.hog, { row: at, x: 3 });
    world.best = at;
    const counter = createCounter();
    counter.observe(world, STEP);
    requestHop(world, 'right');
    const step = () => {
      stepWorld(world, STEP);
      return counter.observe(world, STEP);
    };
    while (!world.flight) step();
    expect(counter.feats).toMatchObject({ lanterns: 1, ice: 1 });
    while (!world.flight!.landing) step();
    const { aim, toRow } = world.flight!;
    Object.assign(world.rows[toRow], { lantern: aim, ice: true });
    let last = false;
    while (world.flight) last = step();
    expect(last).toBe(true);
    expect(counter.feats).toMatchObject({ lanterns: 2, ice: 2, sky: world.tally.sky });
    expect(step()).toBe(false);
  });

  it.each([['doux', '3d'], ['pixels', '3d'], ['pixels', '2d']])('points at the cell with an arrow over the scene, which nothing hides: %s, %s', (aspect, vue) => {
    progress.erase();
    progress.introduced = true;
    const { meta, create } = module;
    let seen = 0;
    for (let seed = 1; seed < 400 && seen < 20; seed++) {
      const game = create(createTestContext({ seed, meta, options: { vue, aspect } }));
      for (let i = 0; i < 90 && !game.outcome.value && game.status.value !== fr.flying; i++) {
        press(game, /fermé/.test(game.status.value) ? (i % 16 < 8 ? 'right' : 'left') : 'up');
        advance(game, 0.3);
      }
      for (; seen < 20 && [fr.flying, fr.landing].includes(game.status.value); advance(game, 0.05)) {
        if (game.status.value !== fr.landing) continue;
        expect(game.hint!.value).not.toBe(fr.ideas.calm); // the chapter waits for the ground
        seen++;
        if (vue === '3d') createRecordingRenderer3D(meta.view).record(game);
        const r = createRecordingRenderer(meta.view);
        game.render(r);
        const { mark, text } = piecesOf(r.theme);
        const methods = (color: unknown) => r.calls.flatMap(({ method, args }) => ((args as readonly unknown[]).includes(color) ? [method] : []));
        // A shaft and a point, or its steps: never a disc. Only the counters and the buttons come after it.
        expect(methods(mark)).toEqual(aspect === 'pixels' ? ['rect', 'rect', 'rect', 'rect'] : ['rect', 'poly']);
        const at = r.calls.findLastIndex(({ args }) => (args as readonly unknown[]).includes(mark));
        expect(r.calls.slice(0, at).filter(({ method, args }) => method === 'poly' && args[1] === text)).toHaveLength(0);
        expect(r.calls.length - at).toBeLessThan(90);
      }
    }
    expect(seen).toBe(20);
  });

  it('goes up and comes down gently, and the round tells it', () => {
    progress.erase();
    progress.introduced = true;
    const { meta, create } = module;
    const heights: number[] = [];
    const world = flying(3);
    land(world, () => heights.push(aloftIn(world)));
    expect(Math.max(...heights)).toBe(1);
    expect(heights[0]).toBeLessThan(0.01);
    expect(heights.at(-1)).toBeLessThan(0.01);
    for (let i = 1; i < heights.length; i++) expect(Math.abs(heights[i] - heights[i - 1])).toBeLessThan(0.04);

    for (const vue of ['3d', '2d']) {
      let seen = false;
      for (let seed = 1; seed < 400 && !seen; seed++) {
        const game = create(createTestContext({ seed, meta, options: { vue } }));
        for (let i = 0; i < 90 && !game.outcome.value && !seen; i++) {
          press(game, /fermé/.test(game.status.value) ? (i % 16 < 8 ? 'right' : 'left') : 'up');
          advance(game, 0.3);
          seen = game.status.value === fr.flying;
        }
        if (!seen) continue;
        expect(game.hint!.value).toBe(fr.kite);
        const rows = game.score.value ?? 0;
        const draw = () => {
          const r = createRecordingRenderer({ ...meta.view });
          game.render(r);
          return r.calls.length + (vue === '3d' ? createRecordingRenderer3D(meta.view).record(game).stats().triangles : 0);
        };
        expect(draw()).toBeLessThan(50_000);
        tap(game, VIEW.width - 10, 200);
        for (let i = 0; i < 40 && /vole|Atterrissage/.test(game.status.value); i++) {
          expect(draw()).toBeLessThan(50_000);
          advance(game, 0.25);
        }
        expect(game.score.value).toBeGreaterThanOrEqual(rows + FLIGHT.rows);
        expect(game.outcome.value).toBeNull();
      }
      expect(seen, vue).toBe(true);
    }
  });
});
