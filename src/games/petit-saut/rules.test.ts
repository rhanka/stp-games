import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance, InputEvent } from '../../core/contract';
import { createRandom, randomInt } from '../../core/random';
import { createSession } from '../../core/session';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { ROUNDS } from './fullRound';
import module from './index';
import { FIELD_HEIGHT, PAD, padButton, VIEW } from './layout';
import { progress } from './progress';
import {
  cartAt, COLUMNS, type Course, createWorld, CYCLE, depthOf, type Direction, DIVE, END_TIME, ensureRows, entryColumns, findCrossing, HOP_TIME, hopTarget,
  HURRY_TIME, isOver, isSpecial, itemX, type Lane, logAt, type Meadow, openColumns, type Pace, PLAN_STEP, requestHop, type Row, SLIDE_TIME, SPRING_TIME,
  stepWorld, type World,
} from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { worldOf as dataOf, WORLDS } from './worlds';
import { energyOf } from '../../shell/catalogue/organise';

beforeEach(() => progress.erase());

const clear = (blocked: number[] = [], trail = 4, more: Partial<Meadow> = {}): Meadow => ({
  kind: 'meadow', trail, blocks: Array.from({ length: COLUMNS }, (_, i) => (blocked.includes(i) ? 2 : 0)),
  ice: false, spring: -1, lantern: -1, ...more,
});
/** One item whose centre is at column `x` when the time is 0. */
const lane = (kind: Lane['kind'], x: number, velocity: number, size = 2, more: Partial<Lane> = {}): Lane => ({
  kind, velocity, loop: 14, items: [{ at: x + 3, size, cargo: kind === 'path' ? 1 : 0, dive: null }], ice: false, belt: false, ...more,
});

function worldOf(...rows: Row[]): World {
  const world = createWorld(createRandom(1), 'calme');
  // A closing meadow lets the generator extend the hand-made course.
  world.rows.splice(0, world.rows.length, ...rows, clear());
  return world;
}

const run = (world: World, seconds: number) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
};
const hop = (world: World, direction: Direction) => {
  const result = requestHop(world, direction);
  run(world, HOP_TIME);
  return result;
};

/** Splits a course into groups of lanes with the meadow row on each side. */
function sections(rows: readonly Row[]): { from: number; lanes: Lane[]; before: Meadow; after: Meadow }[] {
  const result = [];
  let from = 0;
  for (let i = 1; i < rows.length; i++) {
    const [before, after] = [rows[from], rows[i]];
    if (before.kind !== 'meadow' || after.kind !== 'meadow') continue;
    result.push({ from, lanes: rows.slice(from + 1, i) as Lane[], before, after });
    from = i;
  }
  return result;
}

/** A step aside, to the right for a while, then to the left: no wall stops it for long. */
const aside = (i: number): Direction => (i % 1500 < 750 ? 'right' : 'left');

describe('hopping', () => {
  it('moves one cell, stops at bushes and at the edges, and keeps the furthest row', () => {
    const world = worldOf(clear([5]), clear(), clear([4]));
    expect(hop(world, 'right')).toBe('blocked');
    expect(hop(world, 'down')).toBe('blocked');
    expect(hop(world, 'up')).toBe('started');
    expect([world.hog.row, world.hog.x, world.best]).toEqual([1, 4, 1]);
    expect(hop(world, 'up')).toBe('blocked');
    for (let i = 0; i < 4; i++) expect(hop(world, 'left')).toBe('started');
    expect(hop(world, 'left')).toBe('blocked');
    hop(world, 'down');
    expect([world.hog.row, world.hog.x, world.best]).toEqual([0, 0, 1]);
  });

  it('keeps one more hop asked in the air', () => {
    const world = worldOf(clear(), clear(), clear(), clear());
    requestHop(world, 'up');
    run(world, HOP_TIME / 3);
    expect(requestHop(world, 'left')).toBe('queued');
    expect(requestHop(world, 'up')).toBe('queued');
    run(world, HOP_TIME * 3);
    expect([world.hog.row, world.hog.x]).toEqual([2, 4]);
  });

  it('never forces the player forward', () => {
    const world = createWorld(createRandom(5), 'vif');
    run(world, 90);
    expect([world.hog.row, world.end]).toEqual([0, null]);
  });
});

describe('carts', () => {
  it('detects contact along the whole cart, margin included', () => {
    const cart = lane('path', 4, 1);
    expect(cartAt(cart, 4, 0)).not.toBeNull();
    expect(cartAt(cart, 5.2, 0)).not.toBeNull();
    expect(cartAt(cart, 5.3, 0)).toBeNull();
    expect(cartAt(cart, 5.3, 1)).not.toBeNull();
    expect(cartAt(cart, 4, 14)).not.toBeNull();
  });

  it('rolls the hedgehog up when a cart arrives, then ends the round', () => {
    const world = worldOf(clear(), lane('path', 0, 1), clear());
    hop(world, 'up');
    expect([world.best, world.end]).toEqual([1, null]);
    run(world, 2);
    expect(world.end).toBeNull();
    run(world, 1);
    expect(world.end?.cause).toBe('cart');
    const stopped = world.time;
    expect(requestHop(world, 'up')).toBe('ignored');
    run(world, END_TIME);
    expect(isOver(world)).toBe(true);
    expect(world.time).toBe(stopped);
  });
});

describe('logs', () => {
  it('carries the hedgehog and lands it on the nearest column', () => {
    const world = worldOf(clear(), lane('stream', 4, 1, 3), clear());
    hop(world, 'up');
    run(world, 1.2);
    expect(world.hog.x).toBeCloseTo(5.2, 5);
    expect(world.end).toBeNull();
    hop(world, 'up');
    expect([world.hog.row, world.hog.x, world.best]).toEqual([2, 5, 2]);
  });

  it('allows steps along the log and a splash beside it', () => {
    const world = worldOf(clear(), lane('stream', 4, 0.5, 3), clear());
    hop(world, 'up');
    hop(world, 'right');
    expect(world.end).toBeNull();
    expect(world.hog.x).toBeCloseTo(5 + 0.5 * HOP_TIME, 5);
    hop(world, 'right');
    expect(world.end?.cause).toBe('water');
  });

  it('does not count a row reached in the water', () => {
    const world = worldOf(clear(), lane('stream', 0, 1), clear());
    hop(world, 'up');
    expect([world.end?.cause, world.best]).toEqual(['water', 0]);
  });

  it('keeps the hedgehog in view until the log has gone by', () => {
    const world = worldOf(clear(), lane('stream', 6, 1, 4), clear());
    world.hog.x = 7;
    hop(world, 'up');
    run(world, 3);
    expect([world.hog.x, world.end]).toEqual([8, null]);
    run(world, 2);
    expect(world.end?.cause).toBe('water');
  });
});

describe('the small rules of the worlds', () => {
  it('throws the hero over one row from a spring, and not from the cell beside it', () => {
    const world = worldOf(clear([], 4, { spring: 5 }), lane('path', 5, 0), clear(), clear());
    hop(world, 'right');
    expect(world.hog.hop).toMatchObject({ fromRow: 0, toRow: 2, toX: 5 });
    run(world, SPRING_TIME);
    expect([world.hog.row, world.hog.x, world.best, world.end, world.tally.springs]).toEqual([2, 5, 2, null, 1]);
  });

  it('keeps a hop asked during a flight through a chain of springs, not one asked before the first', () => {
    const chained = () => worldOf(
      clear([], 4, { spring: 5 }), lane('path', 5, 0), clear([], 4, { spring: 5 }), lane('path', 5, 0), clear(), clear(), clear(),
    );
    const kept = chained();
    hop(kept, 'right');
    run(kept, SPRING_TIME / 2);
    expect(requestHop(kept, 'left')).toBe('queued');
    run(kept, SPRING_TIME / 2);
    expect([kept.tally.springs, kept.hog.next]).toEqual([2, 'left']);
    run(kept, SPRING_TIME + HOP_TIME + STEP);
    expect([kept.hog.row, kept.hog.x, kept.hog.next, kept.end]).toEqual([4, 4, null, null]);

    const early = chained();
    requestHop(early, 'right');
    expect(requestHop(early, 'up')).toBe('queued');
    run(early, HOP_TIME + 2 * SPRING_TIME + 1);
    expect([early.hog.row, early.hog.x, early.tally.springs]).toEqual([4, 5, 2]);
  });

  it('slides two columns on ice, one when the second is closed, none when the first is', () => {
    const world = worldOf(clear([7], 4, { ice: true }), clear());
    expect(requestHop(world, 'right')).toBe('started');
    run(world, SLIDE_TIME);
    expect(world.hog.x).toBe(6);
    expect(hop(world, 'right')).toBe('blocked');
    hop(world, 'left');
    run(world, SLIDE_TIME);
    hop(world, 'left');
    run(world, SLIDE_TIME);
    expect(world.hog.x).toBe(2);
    const edge = worldOf(clear([], 7, { ice: true }), clear());
    edge.hog.x = 7;
    hop(edge, 'right');
    run(edge, SLIDE_TIME);
    expect(edge.hog.x).toBe(8);
  });

  it('knows that ice can be entered where it cannot be left', () => {
    // From 0 the slides go 2, 4, 6, 8, then 7 is out of reach: every stop is even.
    expect(openColumns(clear([], 0, { ice: true }))).toEqual([0, 2, 4, 6, 8]);
    expect(entryColumns(clear([], 0, { ice: true }))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(openColumns(clear([3], 4, { ice: true }))).toEqual([4, 6, 8]);
    expect(openColumns(clear([3], 4))).toEqual([4, 5, 6, 7, 8]);
  });

  it('carries the hero along on a belt, safe between the crates, until the edge', () => {
    const world = worldOf(clear(), lane('path', 0, 1, 2, { belt: true }), clear());
    hop(world, 'up');
    run(world, 3);
    expect(world.hog.x).toBeCloseTo(7, 5);
    expect(world.end).toBeNull();
    run(world, 5);
    expect([world.hog.x, world.end?.cause]).toEqual([8, 'cart']);
  });

  it('takes a diving back away after a warning', () => {
    const back = lane('stream', 4, 0, 3, { items: [{ at: 7, size: 3, cargo: 0, dive: { period: 6, at: 0 } }] });
    const world = worldOf(clear(), back, clear());
    hop(world, 'up');
    run(world, 6 - DIVE.under - HOP_TIME - 0.1);
    expect(world.end).toBeNull();
    run(world, 0.2);
    expect(world.end?.cause).toBe('water');
    expect(findCrossing(clear(), [back], clear())).not.toBeNull();
  });

  it('shows a back going down while it still carries the hero, and under water exactly when it does not', () => {
    for (const period of [6, 8]) {
      const back = lane('stream', 4, 0, 3, { items: [{ at: 7, size: 3, cargo: 0, dive: { period, at: 1.3 } }] });
      const [item] = back.items;
      for (let time = 0; time < period * 3; time += STEP / 2) expect(depthOf(item, time) === 1, `at ${time}`).toBe(logAt(back, 4, time) === null);

      const world = worldOf(clear(), back, clear());
      run(world, 2);
      hop(world, 'up');
      const stage = createStage(world, () => 'herisson');
      let last = 0;
      let sinking = 0;
      let ground = 9;
      while (!world.end) {
        last = depthOf(item, world.time);
        if (last > 0) sinking += STEP;
        stage.look(false);
        ground = stage.place.ground;
        stepWorld(world, STEP);
      }
      // Long enough to be seen, inside the time of the bubbles, and nearly over when the water takes the hero.
      expect(sinking).toBeGreaterThan(0.4);
      expect(sinking).toBeLessThan(DIVE.warn);
      expect(last).toBeGreaterThan(0.9);
      // The hero goes down with the back, and the splash starts from there.
      stage.look(false);
      expect(ground).toBeLessThan(0.2);
      expect(Math.abs(stage.place.ground - ground)).toBeLessThan(0.02);
    }
  });

  it('gathers a lantern once, on the way of a slide too', () => {
    const world = worldOf(clear([], 4, { ice: true, lantern: 5 }), clear([], 4, { lantern: 6 }), clear());
    requestHop(world, 'right');
    run(world, SLIDE_TIME);
    expect([world.hog.x, world.tally.lanterns]).toEqual([6, 1]);
    hop(world, 'up');
    hop(world, 'left');
    hop(world, 'right');
    expect(world.tally.lanterns).toBe(2);
  });

  it('counts a near miss behind a cart and before one, never on a belt', () => {
    const nears = (x: number, velocity: number, belt = false) => {
      const world = worldOf(clear(), lane('path', x, velocity, 2, { belt }), clear());
      hop(world, 'up');
      hop(world, 'up');
      return [world.tally.nears, world.end];
    };
    // Edge of the cart 1 column away from its centre, reach of the hero 0.25.
    expect(nears(5.3, 1)).toEqual([1, null]);
    expect(nears(5.9, 1)).toEqual([0, null]);
    expect(nears(2.3, 0.5)).toEqual([1, null]);
    expect(nears(1.5, 0.5)).toEqual([0, null]);
    expect(nears(5.4, 0.1, true)).toEqual([0, null]);
  });
});

describe.each(WORLDS.map((data) => [data.id, data.course] as const))('generated course: %s', (_, course) => {
  const PACES: Pace[] = ['calme', 'vif'];

  it('depends only on the seed and the pace', () => {
    const still = createWorld(createRandom(9), 'calme', course);
    const moving = createWorld(createRandom(9), 'calme', course);
    ensureRows(still, 60);
    for (let count = 17; count <= 60; count++) ensureRows(moving, count);
    expect(moving.rows).toEqual(still.rows);
    ensureRows(moving, 200);
    expect(moving.rows.slice(0, still.rows.length)).toEqual(still.rows);
    expect(createWorld(createRandom(10), 'calme', course).rows).not.toEqual(createWorld(createRandom(9), 'calme', course).rows);
  });

  it('repeats the traffic exactly every cycle, with items apart and hidden when they wrap', () => {
    for (const pace of PACES) {
      const world = createWorld(createRandom(4), pace, course);
      ensureRows(world, 200);
      for (const row of world.rows) {
        if (row.kind === 'meadow') continue;
        const turns = (row.velocity * CYCLE) / row.loop;
        expect(turns).toBeCloseTo(Math.round(turns), 9);
        expect(Math.abs(row.velocity)).toBeLessThanOrEqual(3);
        for (const item of row.items) {
          expect(-3 + item.size / 2).toBeLessThan(-0.5);
          expect(row.loop - 3 - item.size / 2).toBeGreaterThan(COLUMNS - 0.5);
          for (const other of row.items) {
            if (other === item) continue;
            const apart = Math.abs(itemX(row, item, 0) - itemX(row, other, 0));
            expect(Math.min(apart, row.loop - apart)).toBeGreaterThan((item.size + other.size) / 2 + 1);
          }
        }
      }
    }
  });

  it.each(PACES)('is passable for many seeds, far ahead: %s', (pace) => {
    for (let seed = 1; seed <= 40; seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, seed <= 4 ? 600 : 150);
      for (const { from, lanes, before, after } of sections(world.rows)) {
        const open = lanes.length > 0
          ? findCrossing(before, lanes, after) !== null
          : openColumns(before).some((column) => entryColumns(after).includes(column));
        expect(open, `${pace}, seed ${seed}, after row ${from}`).toBe(true);
      }
    }
  });

  it('puts each spring before a single lane with a free cell behind it, and each lantern within reach', () => {
    const seen = { springs: 0, lanterns: 0, special: 0 };
    for (let seed = 1; seed <= 12; seed++) {
      const { rows } = (() => {
        const world = createWorld(createRandom(seed), 'vif', course);
        ensureRows(world, 200);
        return world;
      })();
      rows.forEach((row, i) => {
        if (row.kind !== 'meadow') {
          if (row.ice || row.belt || row.items.some(({ dive }) => dive)) seen.special++;
          return;
        }
        if (row.ice) seen.special++;
        if (row.lantern >= 0) {
          seen.lanterns++;
          expect(openColumns(row)).toContain(row.lantern);
        }
        if (row.spring < 0) return;
        seen.springs++;
        expect(row.spring).not.toBe(row.trail);
        expect(row.blocks[row.spring]).toBe(0);
        const over = rows[i + 2];
        if (over) expect([rows[i + 1].kind === 'meadow', over.kind, over.kind === 'meadow' && over.blocks[row.spring]]).toEqual([false, 'meadow', 0]);
      });
    }
    expect(seen.lanterns).toBeGreaterThan(50);
    // Each world has its own rule, and has it often enough to learn it.
    const { springs = 0, ice = 0, belts = 0, dives = 0 } = course as Course;
    expect([springs, ice, belts, dives].filter((chance) => chance > 0)).toHaveLength(1);
    expect(seen.springs > 40).toBe(springs > 0);
    expect(seen.special > 40).toBe(ice + belts + dives > 0);
  });

  it.each(PACES)('never lands a hero thrown by a spring on a part of the row that cannot go on: %s', (pace) => {
    // The springs of the garden are added to the rule of the other worlds: no mix of rules may strand the hero.
    let landings = 0;
    let chains = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const world = createWorld(createRandom(seed), pace, { ...course, springs: 0.4 });
      ensureRows(world, 200);
      const { rows } = world;
      rows.forEach((row, i) => {
        if (row.kind !== 'meadow' || row.spring < 0 || i + 2 >= rows.length) return;
        const place = `${pace}, seed ${seed}, row ${i}`;
        // Thrown by the rules themselves.
        const { hog } = world;
        Object.assign(hog, { row: i, x: row.spring, hop: null, next: null });
        hog.hop = { fromRow: i, fromX: row.spring, toRow: i, toX: row.spring, elapsed: 0, time: HOP_TIME, close: false };
        run(world, HOP_TIME + SPRING_TIME + STEP);
        landings++;
        const over = rows[i + 2] as Meadow;
        expect([world.end, hog.x], place).toEqual([null, row.spring]);
        if (over.spring === hog.x) {
          // Thrown again, from a spring that this loop checks too.
          expect(hog.hop, place).toMatchObject({ fromRow: i + 2, toRow: i + 4 });
          chains++;
          return;
        }
        expect(hog.row, place).toBe(i + 2);
        // From the landing itself, without the help of the trail: a planner finds the way to the next meadow.
        const from = { ...over, trail: hog.x };
        expect(openColumns(from), place).toContain(over.trail);
        const next = rows.findIndex((other, j) => j > i + 2 && other.kind === 'meadow');
        if (next < 0) return;
        const lanes = rows.slice(i + 3, next) as Lane[];
        const after = rows[next] as Meadow;
        const open = lanes.length > 0 ? findCrossing(from, lanes, after) !== null : openColumns(from).some((column) => entryColumns(after).includes(column));
        expect(open, place).toBe(true);
      });
    }
    expect(landings).toBeGreaterThan(3000);
    expect(chains).toBeGreaterThan(30);
  }, 60_000);

  it('reports a closed course', () => {
    expect(findCrossing(clear(), [{ ...lane('stream', 0, 1), items: [] }], clear())).toBeNull();
    expect(findCrossing(clear(), [lane('path', 4, 0, 12)], clear())).toBeNull();
  });
});

/** The game and its mirror do the same. */
const acts = (game: GameInstance, mirror: World) => ({
  act(direction: Direction) {
    press(game, direction);
    requestHop(mirror, direction);
  },
  wait(seconds: number) {
    advance(game, seconds);
    run(mirror, seconds);
  },
});

/** Steps to a column, slides included, along the shortest way that keeps off the springs. */
function walkTo(game: GameInstance, mirror: World, column: number): void {
  const { act, wait } = acts(game, mirror);
  const row = mirror.rows[mirror.hog.row] as Meadow;
  const ways = new Map<number, Direction[]>([[mirror.hog.x, []]]);
  for (const [x, way] of ways) {
    for (const side of ['left', 'right'] as const) {
      const to = hopTarget(row, x, side);
      if (to !== null && to !== row.spring && !ways.has(to)) ways.set(to, [...way, side]);
    }
  }
  for (const side of ways.get(column)!) {
    act(side);
    wait(PLAN_STEP);
  }
  expect(mirror.hog.x).toBe(column);
}

/** Plays with real inputs: it follows the planner's plans until the given row. */
function playTo(game: GameInstance, mirror: World, goal: number): void {
  const { act, wait } = acts(game, mirror);
  const walk = (column: number) => walkTo(game, mirror, column);
  while (mirror.hog.row < goal) {
    const from = mirror.hog.row;
    const before = mirror.rows[from] as Meadow;
    const end = mirror.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
    const lanes = mirror.rows.slice(from + 1, end) as Lane[];
    const after = mirror.rows[end] as Meadow;
    if (lanes.length === 0) {
      walk(openColumns(before).find((column) => entryColumns(after).includes(column))!);
      act('up');
      wait(PLAN_STEP);
    } else {
      const plan = findCrossing(before, lanes, after)!;
      walk(plan.column);
      wait((((plan.start - mirror.time) % CYCLE) + CYCLE) % CYCLE);
      for (const move of plan.moves) {
        if (move !== 'stay') act(move);
        wait(PLAN_STEP);
      }
    }
    expect(mirror.end).toBeNull();
    expect(mirror.hog.row).toBe(end);
  }
}

describe('game instance', () => {
  // The pictures compared here are those of the 2D view; view3d.test.ts covers the other one.
  const create = (seed: number, options: Record<string, string> = {}) =>
    module.create(createTestContext({ seed, meta: module.meta, options: { vue: '2d', ...options } }));

  it('plays full rounds by keyboard through a long course to a gentle end', () => {
    for (const [rythme, monde] of WORLDS.flatMap(({ id }) => [['calme', id], ['vif', id]] as const)) {
      progress.erase();
      const game = create(3, { rythme, monde });
      const mirror = createWorld(createRandom(3), rythme, dataOf(monde).course);
      playTo(game, mirror, 70);
      expect(game.score.value).toBe(mirror.best);
      expect(game.outcome.value).toBeNull();
      // Then stand on the next lane: sooner or later a cart arrives or the log goes away.
      while (mirror.rows[mirror.hog.row + 1].kind === 'meadow') playTo(game, mirror, mirror.hog.row + 1);
      const row = mirror.hog.row;
      const next = mirror.rows.findIndex((other, i) => i > row && other.kind === 'meadow');
      const plan = findCrossing(mirror.rows[row] as Meadow, mirror.rows.slice(row + 1, next) as Lane[], mirror.rows[next] as Meadow)!;
      walkTo(game, mirror, plan.column);
      const pause = (((plan.start - mirror.time) % CYCLE) + CYCLE) % CYCLE;
      advance(game, pause);
      press(game, 'up');
      advance(game, CYCLE * 2);
      expect(game.score.value).toBe(row + 1);
      expect(game.outcome.value).toMatchObject({ result: 'finished', score: game.score.value });
      expect(game.outcome.value!.message).toContain(`${game.score.value} rangées`);
      game.dispose();
    }
  });

  const draw = (game: GameInstance, reducedMotion: boolean) => {
    const r = createRecordingRenderer({ ...module.meta.view, reducedMotion });
    game.render(r);
    return r.calls;
  };
  const shown = (game: GameInstance) => JSON.stringify(draw(game, true));

  const ENDINGS = [fr.heroes.herisson.rest, dataOf('jardin').texts.fr.splash];
  /** Hops forward until the hedgehog rolls up, and stops on that very step. */
  const playToRollUp = (seed: number) => {
    const game = create(seed);
    for (let i = 0; i < 6000 && !ENDINGS.includes(game.status.value); i++) {
      if (i % 25 === 0) press(game, i % 125 === 100 ? aside(i) : 'up');
      game.update(STEP);
    }
    expect(ENDINGS).toContain(game.status.value);
    return game;
  };

  it('keeps every status on one line at 360 px', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = create(seed);
      const stop = game.status.subscribe((status) => seen.add(status));
      for (let i = 0; i < 6000 && !game.outcome.value; i++) {
        if (i % 25 === 0) press(game, (['up', 'right', 'up', 'left', 'up', 'down', 'up'] as const)[(i / 25) % 7]);
        game.update(STEP);
      }
      stop();
    }
    // Meadow, path, stream, closed way, and the two endings.
    expect(seen.size).toBe(6);
    for (const status of seen) expect(status.length, status).toBeLessThanOrEqual(38);
  });

  it('announces the small rule of a lane before the hero is on it, the back that dives too', () => {
    for (const { id, course, texts } of WORLDS) {
      const { ahead } = texts.fr;
      const seen = new Set<boolean>();
      for (let seed = 1; seed <= 40; seed++) {
        const game = create(seed, { monde: id });
        const [, , first] = createWorld(createRandom(seed), 'calme', course).rows;
        press(game, 'up');
        advance(game, 0.3);
        const special = isSpecial(first as Lane);
        seen.add(special);
        expect(game.status.value, `${id}, seed ${seed}`).toBe(special ? ahead.special : ahead[first.kind]);
      }
      expect(seen.has(true)).toBe(id !== 'jardin');
    }
  });

  it('shows the closed way for a moment, then what lies ahead again', () => {
    const game = create(2);
    const ahead = game.status.value;
    press(game, 'down');
    const closed = game.status.value;
    expect(closed).not.toBe(ahead);
    advance(game, 1);
    expect(game.status.value).toBe(closed);
    advance(game, 2);
    expect(game.status.value).toBe(ahead);
  });

  it('sets the outcome only after the last animation', () => {
    const causes = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const game = playToRollUp(seed);
      causes.add(game.status.value);
      const still = shown(game);
      expect(game.outcome.value).toBeNull();
      advance(game, END_TIME - 2 * STEP);
      expect(game.outcome.value).toBeNull();
      advance(game, 4 * STEP);
      expect(game.outcome.value).not.toBeNull();
      // Reduced motion shows the end state at once, and the animation finishes on that same picture.
      expect(shown(game)).toBe(still);
      const numbers = (value: unknown): number[] =>
        typeof value === 'number' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(numbers) : [];
      const [moving, reduced] = [draw(game, false), draw(game, true)];
      expect(moving.map((call) => call.method)).toEqual(reduced.map((call) => call.method));
      const target = numbers(reduced);
      expect(Math.max(...numbers(moving).map((value, i) => Math.abs(value - target[i])))).toBeLessThan(0.5);
    }
    expect([...causes].sort()).toEqual([...ENDINGS].sort());
  });

  it('cuts the last animation short on a tap, once it has been seen', () => {
    const game = playToRollUp(1);
    press(game, 'up');
    advance(game, HURRY_TIME + 0.05);
    expect(game.outcome.value).toBeNull();
    tap(game, 180, 200);
    advance(game, STEP);
    expect(game.outcome.value).not.toBeNull();
  });

  it('ignores a hovering mouse, a cancelled pointer and a drag without a clear direction', () => {
    const after = (...events: InputEvent[]) => {
      const game = create(2);
      for (const event of events) game.input(event);
      advance(game, 0.5);
      return shown(game);
    };
    const pointer = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number): InputEvent => ({ type: 'pointer', phase, x, y });
    const nothing = after();
    expect(after(pointer('move', 100, 100), pointer('move', 180, 510))).toBe(nothing);
    expect(after(pointer('down', 180, 200), pointer('cancel', 180, 200))).toBe(nothing);
    expect(after(pointer('down', 180, 200), pointer('move', 180, 120), pointer('cancel', 180, 120))).toBe(nothing);
    expect(after(pointer('down', 180, 200), pointer('up', 230, 155))).toBe(nothing);
    // A slow straight drag, for which the core reports no swipe, still counts.
    const left = after({ type: 'action', action: 'left', phase: 'down' });
    expect(left).not.toBe(nothing);
    expect(after(pointer('down', 180, 200), pointer('up', 120, 205))).toBe(left);
  });

  it('accepts one hop per tap, swipe, button or key', () => {
    const { hog: start } = createWorld(createRandom(2), 'calme');
    /** The same request made with a key, as the reference picture. */
    const byKey = (direction: Direction) => {
      const game = create(2);
      press(game, direction);
      advance(game, 0.5);
      return shown(game);
    };
    const drag = (game: GameInstance, dx: number, dy: number, direction: Direction) => {
      game.input({ type: 'pointer', phase: 'down', x: 180, y: 200 });
      game.input({ type: 'pointer', phase: 'move', x: 180 + dx, y: 200 + dy });
      game.input({ type: 'pointer', phase: 'up', x: 180 + dx, y: 200 + dy });
      game.input({ type: 'swipe', direction });
    };
    expect([start.row, start.x]).toEqual([0, 4]);
    for (const [direction, dx, dy] of [['up', 0, -60], ['left', -60, 5], ['right', 60, 5], ['down', 0, 60]] as const) {
      const expected = byKey(direction);
      const swiped = create(2);
      drag(swiped, dx, dy, direction);
      advance(swiped, 0.5);
      expect(shown(swiped)).toBe(expected);
      const button = create(2);
      const { x, y, width, height } = padButton(direction);
      tap(button, x + width / 2, y + height / 2);
      advance(button, 0.5);
      expect(shown(button)).toBe(expected);
      const bare = create(2);
      bare.input({ type: 'swipe', direction });
      advance(bare, 0.5);
      expect(shown(bare)).toBe(expected);
    }
    const tapped = create(2);
    tap(tapped, 100, 100);
    advance(tapped, 0.5);
    expect(shown(tapped)).toBe(byKey('up'));
    expect(tapped.score.value).toBe(1);
  });

  it('keeps direction buttons above 44 CSS px at 360 x 640', () => {
    const scale = 328 / VIEW.width;
    for (const direction of PAD) {
      const { x, y, width, height } = padButton(direction);
      expect(Math.min(width, height) * scale).toBeGreaterThanOrEqual(44);
      expect(x >= 0 && y >= FIELD_HEIGHT && x + width <= VIEW.width && y + height <= VIEW.height).toBe(true);
    }
  });

  it('renders every stage without changing the state', () => {
    for (const reducedMotion of [false, true]) {
      const game = create(3);
      const r = createRecordingRenderer({ ...module.meta.view, reducedMotion });
      game.render(r);
      expect(r.calls[0].method).toBe('clear');
      expect(game.hint!.value).toBe(fr.hint);
      const first = JSON.stringify(r.calls);
      r.reset();
      game.render(r);
      expect(JSON.stringify(r.calls)).toBe(first);
      for (let i = 0; i < 2000 && !game.outcome.value; i++) {
        if (i % 25 === 0) press(game, i % 125 === 100 ? aside(i) : 'up');
        game.update(STEP);
        r.reset();
        game.render(r);
      }
      expect(game.outcome.value).not.toBeNull();
      expect(r.calls.length).toBeGreaterThan(50);
    }
  });
});

describe('full rounds of the browser test', () => {
  const optionsOf = (choices: readonly string[]) => Object.fromEntries(choices.map((label) => {
    const option = module.meta.options!.find(({ choices: all }) => all.some((choice) => choice.label === label))!;
    return [option.id, option.choices.find((choice) => choice.label === label)!.value];
  }));

  it('plays another world, another look and another hero in the second round, both in 3D', () => {
    const [first, second] = ROUNDS.map(({ choices }) => ({ ...Object.fromEntries(module.meta.options!.map((o) => [o.id, o.default])), ...optionsOf(choices) }));
    expect(first).toEqual({ monde: 'jardin', aspect: 'pixels', rythme: 'vif', vue: '3d' });
    expect(second).toEqual({ monde: 'vallee', aspect: 'doux', rythme: 'vif', vue: '3d' });
  });

  /** Plays both rounds of a visit. `frame` gives the seconds between two pictures, `late` how many the runner waits. */
  const visit = (seed: number, frame: () => number, late: () => number) => {
    progress.erase(); // a new visit
    let seeds = seed;
    let seconds = 0;
    const session = createSession(module, { seed: () => seeds++ });
    const tick = () => {
      const elapsed = frame();
      session.tick(elapsed);
      seconds += elapsed;
    };
    const statuses: string[] = [];
    ROUNDS.forEach(({ choices, hero, hops }, round) => {
      const limit = seconds + 60;
      session.start(optionsOf(choices));
      const current = session.state.value;
      if (current.phase !== 'playing') throw new Error('The round did not start');
      const { game } = current;
      for (const { when, tap: spot } of [...hero, ...hops]) {
        while (!when.test(game.status.value) && seconds < limit) tick();
        // The runner sees the status late, then the tap lasts some frames.
        for (let i = late(); i > 0; i--) tick();
        expect(game.status.value, `seed ${seed}`).toMatch(when);
        statuses.push(game.status.value);
        const at = { x: spot.x * VIEW.width, y: spot.y * VIEW.height };
        session.input({ type: 'pointer', phase: 'down', ...at });
        for (let i = late() >> 1; i > 0; i--) tick();
        session.input({ type: 'pointer', phase: 'up', ...at });
      }
      expect(progress.current.hero).toBe(['herisson', 'lapin'][round]);
      while (session.state.value.phase === 'playing' && seconds < limit) tick();
      expect(session.state.value.phase, `seed ${seed}, round ${round}`).toBe('ended');
      // Row 1 when the hop ends in the water, row 2 otherwise: luck never carries the round further.
      expect([1, 2]).toContain(game.score.value);
      session.stop();
    });
    return { seconds, statuses };
  };

  it('end on the first lane, whatever the seed, with slow and irregular frames', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1000; seed++) {
      const runner = createRandom(seed + 1_000_000);
      // From 50 frames per second down to 2.
      const { seconds, statuses } = visit(seed, () => 0.02 + runner() * 0.48, () => randomInt(runner, 8));
      for (const status of statuses) seen.add(status);
      expect(seconds, `seed ${seed}`).toBeLessThan(70);
    }
    // Three heroes shown or left, the meadows, then every kind of lane in both worlds.
    expect(seen.size).toBe(9);
    // A thousand whole visits: more than the usual five seconds on a busy machine.
  }, 60_000);

  it('leave time for the pictures within the 40 seconds of the script', () => {
    let most = 0;
    for (let seed = 1; seed <= 500; seed++) most = Math.max(most, visit(seed, () => 0.05, () => 4).seconds);
    expect(most).toBeLessThan(26);
  }, 30_000);

  it('would never end on a meadow', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const world = createWorld(createRandom(seed), 'vif');
      hop(world, 'up');
      run(world, 10 * CYCLE);
      expect([world.hog.row, world.end]).toEqual([1, null]);
    }
  });
});

it('is very lively for the time limits', () => {
  expect(energyOf(module.meta)).toBe('very-lively');
});
