import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, press, STEP } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { crowned } from './art/hats';
import { GIANTS } from './art/giants';
import { buildRig } from './art/twin';
import { weightOf } from './art/model';
import { createCounter } from './feats';
import { flyAway, type Toss, TOSS_TIME } from './motion';
import { HAT_IDS } from './path';
import { progress } from './progress';
import {
  COLUMNS, createWorld, type Direction, ensureRows, findCrossing, GIANT, itemX, type Lane, type Meadow, openColumns, type Pace, requestHop, stepWorld, type World,
} from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { module, openWorlds } from './testing';
import { worldOf, WORLDS } from './worlds';

const { meta } = module;
const PACES: readonly Pace[] = ['calme', 'vif'];
const DIRECTIONS: readonly Direction[] = ['up', 'left', 'up', 'right', 'up', 'up', 'down', 'right', 'left'];

beforeEach(() => {
  openWorlds();
  progress.introduced = true;
});

const seedsOf = (world: World) => world.rows.flatMap((row, index) => (row.kind === 'meadow' && row.gift?.kind === 'seed' ? [index] : []));

/** A world whose hero has just taken its first seed. */
function grown(seed: number, id = 'jardin', pace: Pace = 'calme'): World {
  const world = createWorld(createRandom(seed), pace, worldOf(id).course);
  ensureRows(world, 130);
  const at = seedsOf(world)[0];
  const row = world.rows[at] as Meadow;
  const { column } = row.gift!;
  world.rows[at] = { ...row, ice: false, blocks: row.blocks.map(() => 0), spring: -1, lantern: -1 };
  world.hog.row = world.best = at;
  world.hog.x = column === 0 ? 1 : column - 1;
  world.time = seed % 24;
  requestHop(world, column === 0 ? 'left' : 'right');
  while (!world.giant) stepWorld(world, STEP);
  return world;
}
/** Hops without a rest until the hero is small again. */
const shrink = (world: World, order: number, each: () => void = () => {}) => {
  for (let i = 0; world.giant; i++) {
    if (i % 20 === 0) requestHop(world, DIRECTIONS[(i / 20 + order) % DIRECTIONS.length]);
    stepWorld(world, STEP);
    each();
  }
};

describe('the seed', () => {
  it('comes more rarely than the kite, on a free cell that one can walk around', () => {
    for (const { course, id } of WORLDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const world = createWorld(createRandom(seed), 'calme', course);
        ensureRows(world, 700);
        const seeds = seedsOf(world);
        const kites = world.rows.filter((row) => row.kind === 'meadow' && row.gift?.kind === 'kite').length;
        expect(seeds[0], id).toBeGreaterThanOrEqual(45);
        expect(seeds[0], id).toBeLessThan(100);
        expect(seeds.length, id).toBeGreaterThanOrEqual(3);
        expect(seeds.length, id).toBeLessThanOrEqual(kites);
        seeds.forEach((at, i) => {
          const row = world.rows[at] as Meadow;
          if (i > 0) expect(at - seeds[i - 1]).toBeGreaterThanOrEqual(90);
          expect(row.blocks[row.gift!.column]).toBe(0);
          expect([row.spring, row.lantern]).not.toContain(row.gift!.column);
          expect(openColumns(row).length).toBeGreaterThan(1);
        });
      }
    }
  });
});

describe('the ground after a seed', () => {
  it.each(PACES)('has something to send flying, near enough for a giant that hardly goes on: %s', (pace) => {
    let bare = 0;
    let seeds = 0;
    for (const { course } of WORLDS) {
      for (let seed = 1; seed <= 20; seed++) {
        const world = createWorld(createRandom(seed), pace, course);
        ensureRows(world, 330);
        for (const at of seedsOf(world)) {
          if (at > 300) continue;
          seeds++;
          if (!world.rows.slice(at + 1, at + 8).some((row) => (row.kind === 'meadow' ? row.blocks.some((block) => block > 0) : row.kind === 'path' && row.items.length > 0))) bare++;
        }
      }
    }
    expect(seeds).toBeGreaterThan(200);
    // Behind gates, walls and thin ice, a meadow can have to stay free.
    expect(bare).toBeLessThanOrEqual(2);
  });
});

describe('a giant', () => {
  // Each world on its own: all of them together would be long for one test.
  it.each(WORLDS.flatMap(({ id }) => [[id, 'calme'], [id, 'vif']] as const))('lasts about ten seconds, clears its rows, is never stopped, and gets small where one can go on: %s, %s', (id, pace) => {
    let tossed = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const world = grown(seed, id, pace);
      const start = world.time;
      const { row: from } = world.hog;
      let landings = world.tally.landings;
      shrink(world, seed, () => {
        expect(world.end).toBeNull();
        if (!world.giant || world.giant.leaving || world.tally.landings === landings) return;
        landings = world.tally.landings;
        const row = world.rows[world.hog.row];
        if (row.kind === 'meadow') expect(row.blocks.every((block) => block === 0)).toBe(true);
        // Carpets fly over everybody.
        if (row.kind === 'path' && row.trap?.kind !== 'shades') expect(row.items.map((item) => itemX(row, item, world.time)).filter((x) => x > -1 && x < COLUMNS)).toEqual([]);
      });
      expect(world.time - start).toBeGreaterThan(GIANT.time - 0.1);
      expect(world.time - start).toBeLessThan(GIANT.time + GIANT.hop * 2 + GIANT.leap + 0.1);
      expect(world.best).toBeGreaterThan(from + 3);
      tossed += world.tally.tossed;
      expect(world.tally.tossed, `${id} ${seed}`).toBeGreaterThan(0);

      const { row: at, x } = world.hog;
      const row = world.rows[at] as Meadow;
      expect(row.kind, `${id} ${seed}`).toBe('meadow');
      expect(row.blocks[x]).toBe(0);
      const lanes: Lane[] = [];
      for (let i = at + 1; world.rows[i].kind !== 'meadow'; i++) lanes.push(world.rows[i] as Lane);
      const after = world.rows[at + lanes.length + 1] as Meadow;
      const here = { ...row, trail: x };
      if (lanes.length > 0) expect(findCrossing(here, lanes, after), `${id} ${seed}`).not.toBeNull();
      else expect(openColumns(here).some((column) => after.blocks[column] === 0), `${id} ${seed}`).toBe(true);
    }
    expect(tossed / 60, id).toBeGreaterThan(8);
  });

  it('scores by its hops only: what comes against a giant that stands still flies for nothing', () => {
    let flown = 0;
    for (const { id, course } of WORLDS) {
      for (let seed = 1; seed <= 6; seed++) {
        const world = createWorld(createRandom(seed), 'vif', course, 'geant');
        for (let hops = 0; hops < 3; hops++) {
          requestHop(world, 'up');
          do stepWorld(world, STEP); while (world.hog.hop);
          const { tossed, flown: before } = world.tally;
          for (let time = 0; time < 12; time += STEP) stepWorld(world, STEP);
          expect(world.tally.tossed, `${id} ${seed}`).toBe(tossed);
          flown += world.tally.flown - before;
        }
        expect(world.tally.flown).toBeGreaterThanOrEqual(world.tally.tossed);
      }
    }
    expect(flown).toBeGreaterThan(20);
  });

  it('leaves what floats, and never changes the rows that come later', () => {
    const plain = createWorld(createRandom(5), 'calme', worldOf('jardin').course);
    ensureRows(plain, 240);
    const world = grown(5);
    shrink(world, 0);
    ensureRows(world, 240);
    expect(world.rows.slice(world.best + 3, 240)).toEqual(plain.rows.slice(world.best + 3, 240));
    world.rows.forEach((row, index) => {
      if (row.kind === 'stream') expect(row).toEqual(plain.rows[index]);
    });
  });

  it('does the same for the same seed and the same hops', () => {
    const story = () => {
      const world = grown(8, 'port');
      const thrown: unknown[] = [];
      shrink(world, 3, () => thrown.push(world.tally.tossed, world.hog.x));
      return thrown;
    };
    expect(story()).toEqual(story());
  });

  it('counts for its own mission, not for the rows that one crosses on foot', () => {
    const world = grown(3);
    const counter = createCounter();
    counter.observe(world, STEP);
    const { rivers, run } = counter.feats;
    shrink(world, 0, () => counter.observe(world, STEP));
    counter.observe(world, STEP);
    expect(counter.feats).toMatchObject({ rivers, run, row: world.best, tossed: world.tally.tossed });
  });

  it('grows and gets small again without a jump, and shakes the ground once for each landing', () => {
    const world = grown(3);
    const stage = createStage(world, () => 'herisson');
    let pushes = 0;
    let before = { grown: stage.grown, shake: stage.shake };
    const landings = world.tally.landings;
    let last = landings;
    const watch = () => {
      stage.update(STEP);
      expect(Math.abs(stage.grown - before.grown)).toBeLessThan(0.05);
      if (stage.shake > before.shake) pushes++;
      before = { grown: stage.grown, shake: stage.shake };
    };
    shrink(world, 0, () => {
      if (world.giant && !world.giant.leaving) last = world.tally.landings;
      watch();
    });
    for (let i = 0; i < 60; i++) watch();
    expect(stage.grown).toBe(0);
    expect(stage.shake).toBe(0);
    expect(pushes).toBe(last - landings);
    // Hops of more than half a second: under three pushes in a second, whatever the player does.
    expect(1 / GIANT.hop).toBeLessThan(3);
  });
});

describe('what flies away', () => {
  const toss: Toss = { way: 0, lift: 0, turn: 0, size: 1 };

  it('bounces, stands on its wheels again, then goes', () => {
    let highest = 0;
    let former = 0;
    for (let age = 0; age <= TOSS_TIME; age += STEP) {
      flyAway(toss, age, 1, false);
      highest = Math.max(highest, toss.lift);
      expect(toss.lift).toBeGreaterThanOrEqual(0);
      expect(Math.abs(toss.lift - former)).toBeLessThan(0.2);
      former = toss.lift;
      if (toss.size < 1) expect([toss.lift, toss.way, toss.turn / (Math.PI * 2)]).toEqual([0, 1, 1]);
    }
    expect(highest).toBeGreaterThan(1.5);
    flyAway(toss, TOSS_TIME, 1, false);
    expect(toss.size).toBeCloseTo(0);
  });

  it('only gets smaller where it stands with reduced motion', () => {
    for (let age = 0; age <= TOSS_TIME; age += STEP) {
      flyAway(toss, age, 1, true);
      expect([toss.way, toss.lift, toss.turn]).toEqual([0, 0, 0]);
    }
    expect(toss.size).toBe(0);
  });
});

describe('the four creatures', () => {
  it('wear every hat, with colours that they all know', () => {
    for (const { id } of WORLDS) {
      const creature = GIANTS[id];
      for (const hat of [null, ...HAT_IDS]) {
        const { rig, paint } = crowned(creature, creature.crown, hat);
        for (const look of ['doux', 'pixels'] as const) {
          const { body, head, limbs, top } = buildRig(rig, look);
          const models = [body, head, top, ...(limbs ?? [])].filter((model) => model !== null);
          expect(models.reduce((sum, model) => sum + weightOf(model), 0), `${id} ${hat}`).toBeLessThan(6200);
          for (const { letters } of models) for (const letter of letters) expect(paint, `${id} ${hat} ${letter}`).toHaveProperty(letter);
        }
      }
    }
  });
});

describe('the minute of a giant', () => {
  const create = (seed: number, options: Record<string, string> = {}): GameInstance =>
    module.create(createTestContext({ seed, meta, options: { jeu: 'geant', ...options } }));
  const hopOn = (game: GameInstance, i: number) => press(game, i % 6 === 3 ? 'left' : i % 6 === 5 ? 'right' : 'up');

  it('waits for the first hop, lasts sixty seconds, and always ends with what has flown', () => {
    for (const { id } of WORLDS) {
      for (let seed = 1; seed <= 4; seed++) {
        openWorlds();
        progress.introduced = true;
        const game = create(seed, { monde: id });
        expect(game.hint!.value).toBe(fr.giantHint);
        advance(game, 5);
        expect(game.score.value).toBe(0);
        let time = 0;
        for (let i = 0; !game.outcome.value; i++) {
          hopOn(game, i);
          advance(game, 0.3);
          time += 0.3;
          expect(game.status.value.length, game.status.value).toBeLessThanOrEqual(38);
          expect(time).toBeLessThan(63);
        }
        expect(time).toBeGreaterThan(59);
        const { result, score } = game.outcome.value!;
        expect(result).toBe('finished');
        expect(score).toBeGreaterThan(60);
        expect(game.score.value).toBe(score);
        expect(progress.current.tossed).toBe(score);
        // The rows under a giant are no record of a walk.
        expect(progress.current.best[id]).toBe(0);
        expect(progress.current.prints).toBeGreaterThanOrEqual(Math.floor(score! / 10));
      }
    }
  });

  it('tells a better score than the one before, never a worse one as a loss', () => {
    const outing = (hops: number) => {
      const game = create(3);
      for (let i = 0; !game.outcome.value; i++) {
        if (i < hops) hopOn(game, i);
        advance(game, 0.3);
      }
      return game.outcome.value!.message!;
    };
    expect(outing(30)).not.toContain('record');
    expect(outing(200)).toContain('record');
    expect(outing(10)).toMatch(/^Quelle minute !/);
  });

  it.each(['pixels', 'doux'])('stays within the budget, with toys everywhere: %s', (aspect) => {
    for (const { id } of WORLDS) {
      const r3 = createRecordingRenderer3D(meta.view);
      for (let seed = 1; seed <= 2; seed++) {
        const game = create(seed + (id === 'vallee' ? 2 : 0), { monde: id, aspect, vue: '3d' });
        for (let i = 0; !game.outcome.value; i++) {
          if (seed === 1) press(game, 'up');
          else hopOn(game, i);
          advance(game, 0.28);
          if (i % 4 !== 0) continue;
          const { drawCalls, triangles } = r3.record(game).stats();
          expect(triangles, `${id} ${i}`).toBeLessThan(aspect === 'doux' ? 49_500 : 40_000);
          expect(drawCalls).toBeLessThan(200);
          // No cut, no round edge in the big pixels.
          if (aspect === 'pixels') expect(r3.batches.filter(({ shape, count }) => count > 0 && ['bevelBox', 'roundedBox', 'sphere', 'cone'].includes(shape))).toEqual([]);
        }
      }
    }
  });

  it('moves nothing but the toys that get smaller with reduced motion, and draws no change of state', () => {
    for (const vue of ['2d', '3d']) {
      const game = create(4, { vue });
      for (let i = 0; i < 12; i++) {
        hopOn(game, i);
        advance(game, 0.3);
      }
      const draw = () => {
        const shapes = vue === '3d' ? createRecordingRenderer3D({ ...meta.view, reducedMotion: true }).record(game).shapes() : null;
        const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
        game.render(r);
        return JSON.stringify([r.calls, shapes]);
      };
      advance(game, 3);
      const still = draw();
      const status = game.status.value;
      expect(draw()).toBe(still);
      expect(game.status.value).toBe(status);
    }
  });

  it('turns the toys in the flat view too, and stands them straight at the end', () => {
    const game = create(4, { vue: '2d' });
    for (let i = 0; i < 3; i++) {
      press(game, 'up');
      advance(game, 0.6);
    }
    const turned = () => {
      const r = createRecordingRenderer(meta.view);
      game.render(r);
      return r.calls.filter(({ method, args }) => method === 'rect' && (args[5] as { rotation?: number } | undefined)?.rotation).length;
    };
    expect(turned()).toBeGreaterThan(20);
    advance(game, 1.5);
    expect(turned()).toBe(0);
  });

  it('keeps its nine columns: a giant never leaves the picture', () => {
    const world = createWorld(createRandom(2), 'calme', worldOf('port').course, 'geant');
    for (let i = 0; !world.end; i++) {
      if (i % 15 === 0) requestHop(world, i % 900 < 450 ? 'left' : 'right');
      stepWorld(world, STEP);
      expect(world.hog.x).toBeGreaterThanOrEqual(1);
      expect(world.hog.x).toBeLessThanOrEqual(COLUMNS - 2);
    }
    expect(world.end.cause).toBe('time');
  });
});
