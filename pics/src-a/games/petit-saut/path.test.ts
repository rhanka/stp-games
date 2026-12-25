import { beforeEach, describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createTestContext, HELP_LIMIT, press, STEP } from '../../core/testing';
import { HAT_PAINT, HATS, wearing } from './art/hats';
import { HERO_ART } from './art/heroes';
import { HOUSE, HOUSE_PAINT } from './art/house';
import { build, buildRig } from './art/twin';
import { CUBE, readVoxels } from './art/voxels';
import { createCounter, FEAT_IDS, noFeats } from './feats';
import { HERO_IDS, UNLOCKS } from './heroes';
import { change, FIRST_MISSIONS, MISSIONS, renew, SHOWN } from './missions';
import { HAT_IDS, PATH, printsOf, stepOf, stepsDone, THING_IDS, TRAIL_IDS } from './path';
import { progress } from './progress';
import { type Course, createWorld, requestHop, type Row, stepWorld, type World } from './rules';
import { module } from './testing';
import { en, fr } from './texts';
import { worldOf } from './worlds';
import { WORLD_IDS } from './worlds/ids';

describe('the path', () => {
  it('has about forty steps, each a little further than the one before, and each reward once', () => {
    expect(PATH.length).toBeGreaterThanOrEqual(37);
    const names = PATH.map(({ reward }) => `${reward.type} ${reward.id}`);
    expect(new Set(names).size).toBe(PATH.length);
    const costs = PATH.map(({ at }, i) => at - (i > 0 ? PATH[i - 1].at : 0));
    for (let i = 1; i < costs.length; i++) {
      expect(costs[i]).toBeGreaterThanOrEqual(costs[i - 1]);
      expect(PATH[i].reward.type, names[i]).not.toBe(PATH[i - 1].reward.type);
    }
    // One good outing opens the first step, and no step is a wall.
    expect(costs[0]).toBeLessThanOrEqual(printsOf(30, 3));
    expect(costs.at(-1)).toBeLessThan(50);
  });

  it('leads to every hat, trail, thing and hero that is not given', () => {
    for (const id of HAT_IDS) expect(stepOf('hat', id), id).toBeGreaterThanOrEqual(0);
    for (const id of TRAIL_IDS) expect(stepOf('trail', id), id).toBeGreaterThanOrEqual(0);
    for (const id of THING_IDS) expect(stepOf('thing', id), id).toBeGreaterThanOrEqual(0);
    for (const id of HERO_IDS) expect(stepOf('hero', id) >= 0, id).toBe(UNLOCKS[id].by !== 'given');
    expect([stepsDone(0), stepsDone(PATH[0].at - 1), stepsDone(PATH[0].at), stepsDone(1e6)]).toEqual([0, 0, 1, PATH.length]);
  });
});

describe('missions', () => {
  it('ask for different things, in words, and each one can be done where it asks', () => {
    expect(new Set(MISSIONS.map(({ id }) => id)).size).toBe(MISSIONS.length);
    for (const { id, feat, goal, world } of MISSIONS) {
      expect(FEAT_IDS).toContain(feat);
      for (const texts of [fr, en]) expect(texts.missions[id], id).toMatch(new RegExp(`(^|\\D)${goal}(\\D|$)`));
      const { course } = worldOf(world);
      if (feat === 'ice') expect(course.ice).toBeGreaterThan(0);
      if (feat === 'belts') expect(course.belts).toBeGreaterThan(0);
      if (feat === 'dives') expect(course.dives).toBeGreaterThan(0);
      if (feat === 'turns') expect(course.turns).toBeGreaterThan(0);
    }
    // The first three ask for nothing that only one world has.
    for (const { world } of MISSIONS.slice(0, SHOWN)) expect(world).toBeUndefined();
  });

  it('change at will, for ever, always three different ones, and only the changed one starts again', () => {
    let state = { ...FIRST_MISSIONS, counts: { rivieres: 1, rebonds: 5 } };
    state = change(state, 0) as typeof state;
    expect(state.counts).toEqual({ rebonds: 5 });
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      state = change(state, i % SHOWN) as typeof state;
      expect(new Set(state.active).size).toBe(SHOWN);
      state.active.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(MISSIONS.length);
    // Never for a world that is still closed.
    for (let i = 0; i < 60; i++) {
      state = change(state, i % SHOWN, ({ world }) => world !== 'marche') as typeof state;
      if (i >= SHOWN) expect(state.active).not.toContain('demi-tours');
    }
    expect(renew(FIRST_MISSIONS)).toBe(FIRST_MISSIONS);
  });
});

describe('what is counted of an outing', () => {
  /** Hops straight on until the end, with a rest after each landing, and a step aside from time to time. */
  const outing = (seed: number, world: (typeof WORLD_IDS)[number], rest: number, course: Course = worldOf(world).course) => {
    const game = createWorld(createRandom(seed), 'calme', course);
    const counter = createCounter();
    for (let i = 0; i < 300 && !game.end; i++) {
      requestHop(game, i % 5 === 4 ? (i % 60 < 30 ? 'left' : 'right') : 'up');
      let still = 0;
      while (still <= rest && !game.end) {
        stepWorld(game, STEP);
        counter.observe(game, STEP);
        still = game.hog.hop || game.hog.bump !== null ? 0 : still + STEP;
      }
    }
    return { game, feats: counter.feats };
  };
  const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

  it('agrees with the rules, row by row', () => {
    for (const world of WORLD_IDS) {
      const most = noFeats();
      for (const seed of SEEDS) {
        const { game, feats } = outing(seed, world, 0);
        expect(feats).toMatchObject({ row: game.best, springs: game.tally.springs, lanterns: game.tally.lanterns - game.tally.sky, sky: game.tally.sky });
        expect(feats.run).toBeLessThanOrEqual(game.best);
        expect(feats.rivers).toBeLessThanOrEqual(feats.run);
        for (const id of FEAT_IDS) most[id] = Math.max(most[id], feats[id]);
      }
      for (const id of ['rivers', 'lanterns', 'nears', 'efforts', 'run'] as const) expect(most[id], `${world} ${id}`).toBeGreaterThan(0);
      expect([most.belts > 0, most.dives > 0], world).toEqual([world === 'port', world === 'vallee']);
      if (world !== 'village') expect(most.ice).toBe(0);
    }
  });

  it('starts a run again after a stop, and counts a row once', () => {
    // The springs wait for the obstacles of the garden, further than this blind walk goes.
    const springy = { ...worldOf('jardin').course, traps: [] };
    expect(Math.max(...SEEDS.map((seed) => outing(seed, 'jardin', 0, springy).feats.springs))).toBeGreaterThan(0);
    // Only a spring makes two rows out of one hop.
    const runs = (rest: number) => Math.max(...SEEDS.map((seed) => outing(seed, 'jardin', rest, springy).feats.run));
    expect(runs(0)).toBeGreaterThan(8);
    expect(runs(1.3)).toBeLessThan(6);
    const world: World = createWorld(createRandom(1), 'calme');
    const meadow = (): Row => ({ kind: 'meadow', trail: 4, blocks: Array(9).fill(0), ice: false, spring: -1, lantern: -1 });
    world.rows.splice(0, world.rows.length, ...Array.from({ length: 8 }, meadow));
    const counter = createCounter();
    const go = (direction: 'up' | 'down' | 'left') => {
      requestHop(world, direction);
      for (let t = 0; t < 0.3; t += STEP) {
        stepWorld(world, STEP);
        counter.observe(world, STEP);
      }
    };
    go('up');
    go('up');
    expect(counter.feats).toMatchObject({ run: 2, straight: 2, row: 2 });
    go('down');
    go('up');
    expect(counter.feats).toMatchObject({ run: 2, straight: 2, row: 2 });
    go('left');
    go('up');
    expect(counter.feats).toMatchObject({ straight: 2, row: 3 });
  });
});

describe('an outing', () => {
  beforeEach(() => {
    progress.erase();
    progress.introduced = true;
  });

  it('tells at once what is won, keeps it, and says at the end what comes next', () => {
    const { meta, create } = module;
    const told = new Set<string>();
    for (let seed = 1; seed <= 120 && told.size < 3; seed++) {
      const game = create(createTestContext({ seed, meta, options: { rythme: 'vif' } }));
      for (let i = 0; i < 300 && !game.outcome.value; i++) {
        press(game, i % 5 === 4 ? (i % 60 < 30 ? 'left' : 'right') : 'up');
        advance(game, 0.25);
        const hint = game.hint!.value;
        expect([...hint].length, hint).toBeLessThanOrEqual(HELP_LIMIT);
        if (/^(Mission réussie|Nouveau) : /.test(hint)) told.add(hint);
      }
      if (!game.outcome.value) game.dispose?.();
      else expect(game.outcome.value.message).toMatch(/Prochaine étape du chemin : [^,]+, encore \d+ empreintes?\.$/);
    }
    expect(told.size).toBeGreaterThanOrEqual(3);
    const { prints, missions, things } = progress.current;
    expect(things).toContain('tapis');
    expect(prints).toBeGreaterThan(PATH[0].at);
    // Finished missions have left their place to new ones.
    expect(missions.done).toBeGreaterThan(0);
    for (const id of missions.active) expect(missions.counts[id] ?? 0).toBeLessThan(MISSIONS.find((mission) => mission.id === id)!.goal);
  });
});

describe('the drawings of the rewards', () => {
  it.each(HERO_IDS)('sets every hat on the head of %s, in both looks, with colours that never meet', (id) => {
    for (const hat of HAT_IDS) {
      const { rig, paint } = wearing(id, hat);
      expect(wearing(id, hat)).toBe(wearing(id, hat));
      for (const look of ['doux', 'pixels'] as const) {
        const { top } = buildRig(rig, look);
        expect(top!.kinds.length).toBeGreaterThan(2);
        for (const letter of top!.letters) expect(letter in HAT_PAINT, letter).toBe(true);
      }
      for (const letter of Object.keys(HERO_ART[id].paint)) expect(letter in HAT_PAINT).toBe(false);
      expect(Object.keys(paint)).toEqual(expect.arrayContaining(Object.keys(HAT_PAINT)));
      // The foot of the hat touches the hero.
      const { body, head } = rig;
      const tall = Math.max(...[body, head].map((part) => (part ? readVoxels(part.cubes).ny : 0)));
      expect(rig.top!.pivot[1]).toBeGreaterThan(0.3);
      expect(rig.top!.pivot[1]).toBeLessThanOrEqual(tall * CUBE);
    }
  });

  it('draws the same outline for a hat or a thing in both looks, and stays cheap', () => {
    const extent = (parts: readonly (readonly unknown[])[], axis: 2 | 3 | 4) => Math.max(...parts.map((part) => Math.abs(part[axis] as number)));
    for (const [id, twin] of [...Object.entries(HATS), ...Object.entries(HOUSE)]) {
      for (const look of ['doux', 'pixels'] as const) expect(build(twin, look).kinds.length, id).toBeLessThanOrEqual(40);
      expect(extent(twin.soft, 2), id).toBeLessThan(2);
    }
    for (const id of THING_IDS) {
      for (const letter of build(HOUSE[id], 'pixels').letters) expect(letter in HOUSE_PAINT, `${id} ${letter}`).toBe(true);
      const [x, y, z] = HOUSE[id].at;
      expect(Math.abs(x) <= 1.8 && y >= 0 && y < 2.2 && z >= -1.5 && z <= 1.5, id).toBe(true);
    }
  });
});
