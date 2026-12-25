import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance, InputEvent } from '../../core/contract';
import { allowed, follow, LAST_LIMIT, limitPlay, LONGEST_FRAME } from '../../../e2e/pace';
import { createRandom, randomInt } from '../../core/random';
import { createSession } from '../../core/session';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { tied, worded } from '../../core/words';
import { GIANT_ROUND, LONGEST_WAIT, ROUNDS } from './fullRound';
import { FIELD_HEIGHT, PAD, padButton, VIEW } from './layout';
import { progress } from './progress';
import {
  cartAt, COLUMNS, createWorld, type Crossing, CYCLE, cycleOf, depthOf, type Direction, DIVE, END_TIME, ensureRows, entryColumns, findCrossing, HOP_TIME, hopTarget, HURRY_TIME,
  isOver, isSpecial, type Lane, logAt, type Meadow, openColumns, PLAN_STEP, requestHop, type Row, SLIDE_TIME, SPRING_TIME, stepWorld, trapAhead, type World,
} from './rules';
import { createStage } from './stage';
import { fr } from './texts';
import { module, openWorlds } from './testing';
import { worldOf as dataOf, WORLDS } from './worlds';
import { energyOf } from '../../shell/catalogue/organise';

beforeEach(openWorlds);

const clear = (blocked: number[] = [], trail = 4, more: Partial<Meadow> = {}): Meadow => ({
  kind: 'meadow', trail, blocks: Array.from({ length: COLUMNS }, (_, i) => (blocked.includes(i) ? 2 : 0)),
  ice: false, spring: -1, lantern: -1, ...more,
});
/** One item whose centre is at column `x` when the time is 0. */
const lane = (kind: Lane['kind'], x: number, velocity: number, size = 2, more: Partial<Lane> = {}): Lane => ({
  kind, velocity, loop: 14, items: [{ at: x + 3, size, cargo: kind === 'path' ? 1 : 0, dive: null }], ice: false, belt: false, haste: 1, ...more,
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

it('reports a closed course', () => {
  expect(findCrossing(clear(), [{ ...lane('stream', 0, 1), items: [] }], clear())).toBeNull();
  expect(findCrossing(clear(), [lane('path', 4, 0, 12)], clear())).toBeNull();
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

/** Goes on until the end of a flight, or of a giant. False when the hero stands on the ground at its own size. */
function glide(game: GameInstance, mirror: World): boolean {
  const { act, wait } = acts(game, mirror);
  if (!mirror.flight && !mirror.giant) return false;
  while (mirror.flight || mirror.giant) {
    if (mirror.giant) act('up');
    wait(PLAN_STEP);
  }
  return true;
}

/**
 * Steps to a column, slides included, along the shortest way that keeps off the springs. Returns false when a kite or a seed lay on
 * that way: the hero then stands further on.
 */
function walkTo(game: GameInstance, mirror: World, column: number): boolean {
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
    if (glide(game, mirror)) return false;
  }
  expect(mirror.hog.x).toBe(column);
  return true;
}

/** Seconds before the traffic is as the plan wants it. */
const untilStart = (plan: Crossing, [lane]: readonly Lane[], { time }: World): number =>
  (((plan.start - time) % cycleOf(lane)) + cycleOf(lane)) % cycleOf(lane);

/** Plays with real inputs: it follows the planner's plans until the given row. */
function playTo(game: GameInstance, mirror: World, goal: number): void {
  const { act, wait } = acts(game, mirror);
  const walk = (column: number) => walkTo(game, mirror, column);
  while (mirror.hog.row < goal) {
    const from = mirror.hog.row;
    // From where the hero stands: after a flight or a giant, it can be on another part of the row than the trail.
    const before = { ...(mirror.rows[from] as Meadow), trail: mirror.hog.x };
    const end = mirror.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
    const lanes = mirror.rows.slice(from + 1, end) as Lane[];
    const after = mirror.rows[end] as Meadow;
    if (lanes.length === 0) {
      const free = openColumns(before).filter((column) => !after.blocks[column] && column !== after.spring);
      if (!walk(free.find((column) => entryColumns(after).includes(column)) ?? free[0])) continue;
      act('up');
      wait(PLAN_STEP);
    } else {
      const plan = findCrossing(before, lanes, after)!;
      if (!walk(plan.column)) continue;
      wait(untilStart(plan, lanes, mirror));
      for (const move of plan.moves) {
        if (move !== 'stay') act(move);
        wait(PLAN_STEP);
      }
    }
    expect(mirror.end).toBeNull();
    if (glide(game, mirror)) continue;
    expect(mirror.hog.row).toBe(end);
  }
}

describe('game instance', () => {
  // The pictures compared here are those of the 2D view; view3d.test.ts covers the other one.
  const create = (seed: number, options: Record<string, string> = {}, part?: unknown) =>
    module.create({ ...createTestContext({ seed, meta: module.meta, options: { vue: '2d', ...options } }), ...(part !== undefined && { part }) });

  it('plays full rounds by keyboard through a long course to a gentle end', () => {
    for (const [rythme, monde] of WORLDS.flatMap(({ id }) => [['calme', id], ['vif', id]] as const)) {
      openWorlds();
      const game = create(3, { rythme, monde });
      const mirror = createWorld(createRandom(3), rythme, dataOf(monde).course);
      playTo(game, mirror, 70);
      expect(game.score.value).toBe(mirror.best);
      expect(game.outcome.value).toBeNull();
      // Then stand on the next lane: sooner or later a cart arrives or the log goes away.
      let row: number;
      let lanes: Lane[];
      let plan: Crossing;
      do {
        // One can stand for ever before a gate or on a leaf: not there.
        while (mirror.rows[mirror.hog.row + 1].kind === 'meadow' || (mirror.rows[mirror.hog.row + 1] as Lane).trap) playTo(game, mirror, mirror.hog.row + 1);
        row = mirror.hog.row;
        const next = mirror.rows.findIndex((other, i) => i > row && other.kind === 'meadow');
        lanes = mirror.rows.slice(row + 1, next) as Lane[];
        plan = findCrossing({ ...(mirror.rows[row] as Meadow), trail: mirror.hog.x }, lanes, mirror.rows[next] as Meadow)!;
      } while (!walkTo(game, mirror, plan.column));
      advance(game, untilStart(plan, lanes, mirror));
      press(game, 'up');
      advance(game, CYCLE * 2);
      expect(game.score.value).toBe(row + 1);
      expect(game.outcome.value).toMatchObject({ result: 'finished', score: game.score.value });
      // The page writes the score itself, under the message.
      expect(game.outcome.value!.message).not.toMatch(/rangée|commence/);
      game.dispose();
    }
  });

  it('warns of the sleeper even when it has just said that a way is closed', () => {
    const game = create(3, { rythme: 'calme', monde: 'vallee' });
    const mirror = createWorld(createRandom(3), 'calme', dataOf('vallee').course);
    const { act, wait } = acts(game, mirror);
    ensureRows(mirror, 80);
    const at = mirror.rows.findIndex((row) => row.kind === 'path' && row.trap?.kind === 'naps');
    playTo(game, mirror, at - 1);
    expect(mirror.hog.row).toBe(at - 1);
    const lanes = mirror.rows.slice(at, at + 3) as Lane[];
    const plan = findCrossing({ ...(mirror.rows[at - 1] as Meadow), trail: mirror.hog.x }, lanes, mirror.rows[at + 3] as Meadow)!;
    expect(walkTo(game, mirror, plan.column)).toBe(true);
    wait(untilStart(plan, lanes, mirror));
    act('up');
    wait(PLAN_STEP);
    // Against its flank, or against the edge, as long as it sleeps.
    const side = lanes[0].trap!.way === 1 ? 'left' : 'right';
    const seen = new Set<string>();
    for (let i = 0; i < 60 * 14; i++) {
      const told = trapAhead(mirror);
      if (told === null && !mirror.hog.hop) act(side);
      wait(STEP);
      const now = trapAhead(mirror);
      if (now === 'stir' || now === 'gaze') {
        seen.add(now);
        expect(game.status.value).toBe(fr.trapNow[now]);
      } else if (hopTarget(lanes[0], mirror.hog.x, side) === null && !mirror.hog.hop) seen.add(String(game.status.value));
    }
    expect([...seen]).toEqual(expect.arrayContaining(['stir', 'gaze', fr.blocked]));
    expect(mirror.tally.blown).toBe(0);
    game.dispose();
  });

  it('says to go while the wall of the beetle sinks, even right after a way that was closed, and nothing of the beetle once it is gone', () => {
    const { ahead } = dataOf('midi').texts.fr;
    const seen = new Set<string>();
    let met = 0;
    for (let seed = 1; seed <= 12 && met < 4; seed++) {
      const game = create(seed, { rythme: 'calme', monde: 'midi' });
      const mirror = createWorld(createRandom(seed), 'calme', dataOf('midi').course);
      const { act, wait } = acts(game, mirror);
      ensureRows(mirror, 80);
      const at = mirror.rows.findIndex((row) => row.kind === 'path' && row.trap?.kind === 'mimes');
      playTo(game, mirror, at - 1);
      if (mirror.hog.row !== at - 1 || mirror.end) continue;
      met++;
      act('up');
      wait(0.25);
      for (let i = 0; i < 6; i++) {
        expect(mirror.hog.row).toBe(at);
        if (i > 0) seen.add(String(game.status.value));
        act('up');
        if (i < 5) wait(0.25);
      }
      for (let i = 0; i < 90; i++) {
        wait(STEP);
        expect(game.status.value).toBe(fr.trapNow.free);
      }
      wait(0.2);
      expect(game.status.value).toBe(ahead.meadow);
      game.dispose();
    }
    expect(met).toBeGreaterThan(1);
    expect([...seen]).toContain(fr.blocked);
  });

  const draw = (game: GameInstance, reducedMotion: boolean) => {
    const r = createRecordingRenderer({ ...module.meta.view, reducedMotion });
    game.render(r);
    return r.calls;
  };
  const shown = (game: GameInstance) => JSON.stringify(draw(game, true));

  const ENDINGS = [fr.heroes.herisson.rest, dataOf('jardin').texts.fr.splash];
  /** Hops forward until the hedgehog rolls up, and stops on that very step. */
  const playToRollUp = (seed: number, part?: unknown) => {
    const game = create(seed, {}, part);
    for (let i = 0; i < 30_000 && !ENDINGS.includes(game.status.value); i++) {
      if (i % 25 === 0) press(game, i % 125 === 100 ? aside(i) : 'up');
      game.update(STEP);
    }
    expect(ENDINGS).toContain(game.status.value);
    return game;
  };

  it('keeps every status on one line at 360 px', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const game = create(seed);
      const stop = game.status.subscribe((status) => seen.add(status));
      for (let i = 0; i < 6000 && !game.outcome.value; i++) {
        if (i % 25 === 0) press(game, (['up', 'right', 'up', 'left', 'up', 'down', 'up'] as const)[(i / 25) % 7]);
        game.update(STEP);
      }
      stop();
    }
    // Meadow, path, stream, closed way, the two endings, and the obstacles that were met.
    const told = [...Object.values(dataOf('jardin').texts.fr.traps), ...Object.values(fr.trapNow)];
    expect([...seen].filter((status) => !told.includes(status))).toHaveLength(6);
    for (const status of seen) expect(status.length, status).toBeLessThanOrEqual(38);
  });

  it('announces the small rule of a lane before the hero is on it, the back that dives too', () => {
    for (const { id, course, texts } of WORLDS) {
      const { ahead } = texts.fr;
      const seen = new Set<boolean>();
      for (let seed = 1; seed <= 40; seed++) {
        const game = create(seed, { monde: id });
        const [, , first] = createWorld(createRandom(seed), 'vif', course).rows;
        press(game, 'up');
        advance(game, 0.3);
        const special = isSpecial(first as Lane);
        seen.add(special);
        expect(game.status.value, `${id}, seed ${seed}`).toBe(special ? ahead.special : ahead[first.kind]);
      }
      // The garden throws, and the last two have a third obstacle instead.
      expect(seen.has(true)).toBe(!['jardin', 'midi', 'toits'].includes(id));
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
    // A garden without its two obstacles: what shivers near the hero is in the next test, so that it hides nothing here.
    const garden = dataOf('jardin');
    const plain = { ...garden, course: { ...garden.course, traps: [] } };
    for (let seed = 1; seed <= 12; seed++) {
      const game = playToRollUp(seed, plain);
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

  it('ends on the same picture beside an obstacle, but for the shiver of one that warns: sideways, and never with reduced motion', () => {
    let shivers = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const game = playToRollUp(seed);
      advance(game, END_TIME + 2 * STEP);
      const [moving, reduced] = [draw(game, false), draw(game, true)];
      expect(moving.map((call) => call.method)).toEqual(reduced.map((call) => call.method));
      const offsets = new Set<string>();
      moving.forEach(({ args }, i) => args.forEach((value: unknown, place: number) => {
        const still: unknown = reduced[i].args[place];
        if (typeof value !== 'number' || typeof still !== 'number' || Math.abs(value - still) < 0.5) return;
        expect(place, `seed ${seed}: a call moves by something else than its x`).toBe(0);
        expect(Math.abs(value - still), `seed ${seed}`).toBeLessThanOrEqual(1.5 + 1e-6);
        offsets.add((value - still).toFixed(6));
      }));
      // All that differs belongs to things that shiver together, at the one beat of the gates.
      expect(offsets.size, `seed ${seed}`).toBeLessThanOrEqual(1);
      shivers += offsets.size;
    }
    expect(shivers).toBeGreaterThan(0);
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
      expect(game.hint!.value).toBe(worded(fr.hint));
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
    expect(first).toEqual({ monde: 'jardin', jeu: 'balade', aspect: 'pixels', rythme: 'vif', vue: '3d' });
    expect(second).toEqual({ monde: 'vallee', jeu: 'balade', aspect: 'doux', rythme: 'vif', vue: '3d' });
  });

  /** Plays both rounds of a visit. `frame` gives the seconds between two pictures, `late` how many the runner waits. */
  const visit = (seed: number, frame: () => number, late: () => number) => {
    progress.erase(); // a new visit
    let seeds = seed;
    let seconds = 0;
    /** Seconds that the frames gave to the game, and those from the last tap of each round to its end. */
    let played = 0;
    const waits: number[] = [];
    const session = createSession(module, { seed: () => seeds++ });
    const tick = () => {
      const elapsed = frame();
      session.tick(elapsed);
      seconds += elapsed;
      played += Math.min(elapsed, LONGEST_FRAME);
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
        // The page ties the signs to their word: the browser waits for the same words with other spaces.
        expect(tied(game.status.value)).toMatch(when);
        statuses.push(game.status.value);
        const at = { x: spot.x * VIEW.width, y: spot.y * VIEW.height };
        session.input({ type: 'pointer', phase: 'down', ...at });
        for (let i = late() >> 1; i > 0; i--) tick();
        session.input({ type: 'pointer', phase: 'up', ...at });
      }
      expect(progress.current.hero).toBe(['herisson', 'lapin'][round]);
      const from = played;
      while (session.state.value.phase === 'playing' && seconds < limit) tick();
      waits.push(played - from);
      expect(session.state.value.phase, `seed ${seed}, round ${round}`).toBe('ended');
      // Row 1 when the hop ends in the water, row 2 otherwise: luck never carries the round further.
      expect([1, 2]).toContain(game.score.value);
      session.stop();
      if (round > 0) return;

      session.start(optionsOf(GIANT_ROUND.choices));
      const minute = session.state.value;
      if (minute.phase !== 'playing') throw new Error('The minute of a giant did not start');
      for (const { when, tap: spot } of GIANT_ROUND.hops) {
        while (!when.test(minute.game.status.value) && seconds < limit) tick();
        for (let i = late(); i > 0; i--) tick();
        expect(minute.game.status.value, `seed ${seed}`).toMatch(when);
        const at = { x: spot.x * VIEW.width, y: spot.y * VIEW.height };
        session.input({ type: 'pointer', phase: 'down', ...at });
        session.input({ type: 'pointer', phase: 'up', ...at });
      }
      session.stop();
    });
    return { seconds, statuses, wait: Math.max(...waits) };
  };

  it('end on the first lane, whatever the seed, with slow and irregular frames', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 1000; seed++) {
      const runner = createRandom(seed + 1_000_000);
      // From 50 frames per second down to 2.
      const { seconds, statuses, wait } = visit(seed, () => 0.02 + runner() * 0.48, () => randomInt(runner, 8));
      for (const status of statuses) seen.add(status);
      expect(seconds, `seed ${seed}`).toBeLessThan(70);
      expect(wait, `seed ${seed}`).toBeLessThan(LONGEST_WAIT);
    }
    // Three heroes shown or left, the meadows, then every kind of lane in both worlds.
    expect(seen.size).toBe(9);
    // A thousand whole visits: more than the usual five seconds on a busy machine.
  }, 60_000);

  it('end within the longest wait of the script, in seconds of play', () => {
    let most = 0;
    for (let seed = 1; seed <= 500; seed++) most = Math.max(most, visit(seed, () => 0.05, () => 4).wait);
    expect(most).toBeLessThan(LONGEST_WAIT);
    expect(most).toBeGreaterThan(LONGEST_WAIT * 0.7);
  }, 30_000);

  /** Waits for the end of the first round as the script does, in a browser that draws `pace` pictures per second. */
  const watch = async (pace: number, broken: 'frozen' | 'endless' | 'late' | null = null) => {
    progress.erase();
    const session = createSession(module, { seed: () => 7 });
    session.start(optionsOf(ROUNDS[0].choices));
    const current = session.state.value;
    if (current.phase !== 'playing') throw new Error('The round did not start');
    for (const { when, tap: spot } of [...ROUNDS[0].hero, ...ROUNDS[0].hops]) {
      for (let i = 0; i < 600 && !when.test(current.game.status.value); i++) session.tick(STEP);
      expect(current.game.status.value).toMatch(when);
      const at = { x: spot.x * VIEW.width, y: spot.y * VIEW.height };
      session.input({ type: 'pointer', phase: 'down', ...at });
      session.input({ type: 'pointer', phase: 'up', ...at });
    }
    let clock = 0;
    let played = 0;
    const ended = async () => session.state.value.phase === 'ended' && broken !== 'endless' && !(broken === 'late' && played < LONGEST_WAIT * 2);
    const look = limitPlay({ played: async () => played, now: () => clock }, allowed(LONGEST_WAIT));
    await follow(look, ended, async (milliseconds) => {
      const frames = pace > 0 ? Math.max(1, Math.round((milliseconds / 1000) * pace)) : 0;
      for (let i = 0; i < frames; i++) {
        if (broken !== 'frozen') session.tick(1 / pace);
        played += Math.min(1 / pace, LONGEST_FRAME);
      }
      clock += frames > 0 ? (frames / pace) * 1000 : milliseconds;
    });
    return clock / 1000;
  };

  it('end for the script however slow the browser is, and only then', async () => {
    const usual = await watch(60);
    for (const pace of [10, 3, 1]) expect(await watch(pace)).toBeGreaterThan(usual * 0.9);
    expect(await watch(3)).toBeGreaterThan(usual * 2.5);
    for (const broken of ['frozen', 'endless', 'late'] as const) {
      for (const pace of [60, 3]) await expect(watch(pace, broken), broken).rejects.toThrow(/^No end after \d+ s of play$/);
    }
    await expect(watch(0)).rejects.toThrow(`the last limit of the clock, ${LAST_LIMIT / 1000} s`);
  });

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
