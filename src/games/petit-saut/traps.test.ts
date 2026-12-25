import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { isActing, omenOf } from '../../core/rhythm';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, STEP } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { createFlatView, createPortraits } from './view';
import {
  carry, COLUMNS, createWorld, cycleOf, ensureRows, entryColumns, findCrossing, HOP_TIME, hopTarget, isCracking, isStruck, isWatched, itemX, type Lane, logAt, type Meadow, parts, PLAN_STEP, requestHop, type Row, stepWorld, toldRow, trapAhead, type World,
} from './rules';
import { createSounds } from './sounds';
import { createStage, HEIGHTS } from './stage';
import { createView3D } from './view3d';
import { landingAt, spotAt, tumbleAt } from './obstacles/midi';
import { slabAt } from './obstacles/toits';
import { leapAt } from './obstacles/vallee';
import { isFlat, isThick, LEAVE, makeTrap, SHOVE, type TrapKind } from './traps';
import { en, fr } from './texts';
import game from './index';
import { progress } from './progress';
import { module } from './testing';
import { worldOf as dataOf, WORLDS } from './worlds';

const { meta } = game;
const PACES = ['calme', 'vif'] as const;
const LAST = COLUMNS - 1;
const KINDS = WORLDS.flatMap(({ course }) => course.traps ?? []);
const free: Meadow = { kind: 'meadow', trail: 4, blocks: Array<0>(COLUMNS).fill(0), ice: false, spring: -1, lantern: -1 };
const lanesOf = (kind: TrapKind, seed = 1, pace: (typeof PACES)[number] = 'calme', gentle = true) => makeTrap(createRandom(seed), kind, { pace, haste: 1, level: 0.5, gentle });

function worldWith(...lanes: Lane[]): World {
  const world = createWorld(createRandom(1), 'calme');
  const rows: Row[] = [free, ...lanes, free];
  world.rows.splice(0, world.rows.length, ...rows);
  return world;
}
const run = (world: World, seconds: number) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
};

/** The same round, to be played further on its own: the rows themselves never change, a hop puts others in their place. */
const copy = (world: World): World => ({ ...world, rows: [...world.rows], hog: { ...world.hog }, tally: { ...world.tally }, thrown: [], breaking: [...world.breaking], gathered: new Set(world.gathered), rare: { ...world.rare } });

/**
 * Plays the real game until the hero stands on the row `goal`, in one of these columns: it waits there for a whole cycle first, then every key is tried four times a
 * second, back to the meadow before. The keys, or null when nothing leads there.
 */
function playOut(start: World, goal: number, columns: readonly number[]): string[] | null {
  const quay = goal - 2;
  const cycle = cycleOf(start.rows[quay] as Lane);
  let low = quay - 1;
  while (start.rows[low].kind !== 'meadow') low--;
  run(start, cycle);
  if (start.end) return null;
  const list = [{ world: start, keys: [] as string[] }];
  const known = new Set<string>();
  for (const { world, keys } of list) {
    for (const key of ['wait', 'up', 'left', 'right', 'down'] as const) {
      const next = copy(world);
      if (key !== 'wait' && !['started', 'pushed'].includes(requestHop(next, key))) continue;
      run(next, 0.25);
      const { hog, rows, time } = next;
      if (next.end || hog.hop || next.flight || next.giant || hog.row < low) continue;
      if (hog.row === goal && columns.includes(Math.round(hog.x))) return [...keys, key];
      const name = [hog.row, Math.round(hog.x * 4), Math.round((time % cycle) * 4), JSON.stringify((rows[quay] as Lane).trap!.cells.map(({ across }) => across))].join();
      if (known.has(name)) continue;
      known.add(name);
      list.push({ world: next, keys: [...keys, key] });
    }
  }
  return null;
}

describe('the obstacles of each world', () => {
  it.each(WORLDS.map((data) => [data.id, data] as const))('come alone and slowly before row 25, then often, and are named in both languages: %s', (_, { course, texts, traps }) => {
    expect([2, 3, 4]).toContain(course.traps!.length);
    for (const kind of course.traps!) for (const words of [texts.fr, texts.en]) expect(words.traps[kind]!.length, words.traps[kind]).toBeLessThanOrEqual(38);
    for (const kind of course.traps!) expect(Boolean(traps[kind]), kind).toBe(!['waves', 'gusts', 'gutters', 'parades', 'cracks', 'stiles', 'crates', 'naps', 'mimes'].includes(kind));
    const times = new Map<string, number>();
    for (const pace of PACES) {
      for (let seed = 1; seed <= 60; seed++) {
        const world = createWorld(createRandom(seed), pace, course);
        ensureRows(world, 220);
        const kinds = world.rows.map((row) => (row.kind === 'meadow' ? undefined : row.trap?.kind));
        for (const kind of course.traps!) {
          const at = kinds.indexOf(kind);
          expect(at, `${kind}, ${pace}, seed ${seed}`).toBeGreaterThan(0);
          expect(at, `${kind}, ${pace}, seed ${seed}`).toBeLessThan(course.traps!.indexOf(kind) < 2 ? (course.steady ? 27 : 25) : course.traps!.indexOf(kind) < 3 ? 32 : 40);
          expect(world.rows[at - 1].kind).toBe('meadow');
          const end = world.rows.findIndex((row, i) => i > at && row.kind === 'meadow');
          expect(kinds.slice(at, end).every((other) => other === kind)).toBe(true);
          times.set(kind, (times.get(kind) ?? 0) + kinds.filter((other, i) => other === kind && kinds[i - 1] !== kind).length);
        }
      }
    }
    // Again and again after that: each of them about every forty rows.
    for (const [kind, all] of times) expect(all / 120, kind).toBeGreaterThan(course.traps!.length > 3 ? 4 : 5);
  });

  it('are twenty-two, all different, and never in the minute of a giant', () => {
    expect(new Set(KINDS).size).toBe(22);
    const world = createWorld(createRandom(3), 'vif', WORLDS[0].course, 'geant');
    ensureRows(world, 200);
    expect(world.rows.some((row) => row.kind !== 'meadow' && row.trap)).toBe(false);
  });

  it.each(KINDS)('warns for more than a second before it acts, and keeps the cycle of the traffic: %s', (kind) => {
    for (const pace of PACES) {
      for (let seed = 1; seed <= 20; seed++) {
        for (const [i, lane] of makeTrap(createRandom(seed), kind, { pace, haste: 1.1, level: 1, gentle: false }).entries()) {
          const trap = lane.trap!;
          expect(cycleOf(lane) / trap.period).toBeCloseTo(Math.round(cycleOf(lane) / trap.period), 9);
          // A ball is seen from the top of its slope.
          if (trap.strikes && (kind !== 'rollers' && kind !== 'slants' || trap.top)) expect(trap.warn).toBeGreaterThan(1.1);
          if (kind === 'rollers' || kind === 'slants') expect(trap.top).toBe(i === 2);
          for (const { at } of trap.cells) {
            expect(isActing(trap, at, at + 0.01)).toBe(true);
            if (trap.warn > 0) expect(omenOf(trap, at, at - 0.01)).toBeGreaterThan(0.9);
          }
        }
      }
    }
  });
});

describe('what they do', () => {
  it('opens and shuts its gates, and never on the hero', () => {
    const [lane] = lanesOf('gates');
    const { cells, period, hot } = lane.trap!;
    const [{ column, at }] = cells;
    expect(hopTarget(lane, column, 'up', at + 0.1)).toBeNull();
    expect(hopTarget(lane, column, 'up', at + hot + 0.1)).toBe(column);
    const wall = Array.from({ length: COLUMNS }, (_, x) => x).filter((x) => !cells.some((cell) => cell.column === x));
    for (let time = 0; time < 24; time += 0.5) for (const x of wall) expect(hopTarget(lane, x, 'up', time)).toBeNull();
    const world = worldWith(lane);
    world.hog.x = column;
    world.time = at + hot + 0.1;
    expect(requestHop(world, 'up')).toBe('started');
    run(world, period * 2);
    expect([world.end, world.hog.row, world.hog.x]).toEqual([null, 1, column]);
    // It leaves whenever it likes.
    expect(requestHop(world, 'up')).toBe('started');
  });

  it('pushes by one whole column with each gust, and only then', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const [lane] = lanesOf('gusts', seed);
      const { cells: [{ at }], hot, period, way } = lane.trap!;
      expect(carry(lane, at + hot, at + period)).toBeCloseTo(0);
      expect(carry(lane, at - 0.5, at + hot)).toBeCloseTo(way);
      expect(carry(lane, at, at + 3 * period)).toBeCloseTo(3 * way);
      const world = worldWith({ ...lane, items: [] });
      world.time = at + hot + 0.2;
      requestHop(world, 'up');
      run(world, period);
      expect(world.hog.x).toBeCloseTo(4 + way, 3);
    }
  });

  it.each(['jets', 'waves', 'rollers', 'slants'] as const)('sends to rest whoever stays there, not whoever leaves in time: %s', (kind) => {
    const lanes = lanesOf(kind);
    const top = lanes[lanes.length - 1];
    const { cells: [{ column, at }], hot } = top.trap!;
    const x = Math.max(0, column);
    const world = worldWith(top);
    world.hog.x = x;
    world.time = at + hot + 0.1;
    requestHop(world, 'up');
    run(world, 0.5);
    expect(world.end).toBeNull();
    const leaves = worldWith(top);
    Object.assign(leaves.hog, { row: 1, x });
    leaves.time = at + top.trap!.period - HOP_TIME - 0.1;
    requestHop(leaves, 'up');
    run(leaves, 1);
    expect(leaves.end).toBeNull();
    run(world, top.trap!.period);
    expect(world.end?.cause).toBe('cart');
  });

  it('lets nobody pass through a ball that comes down', () => {
    for (const kind of ['rollers', 'slants'] as const) {
      const lanes = lanesOf(kind);
      const [{ column, at }] = lanes[1].trap!.cells;
      const above = lanes[2].trap!.cells[0].column;
      for (let time = at - 1; time < at + 1; time += 0.02) {
        // On its way up, from under the ball to where it was, in one hop.
        if (kind === 'rollers' && !isStruck(lanes[1], column, time)) expect(isStruck(lanes[2], above, time) && isStruck(lanes[1], column, time - HOP_TIME) && time < at).toBe(false);
      }
      expect(at).toBeLessThan(lanes[2].trap!.cells[0].at + lanes[2].trap!.hot);
    }
  });

  it('keeps leaves in their column, carries under a crane and back, and has one bridge down at any time', () => {
    const [pads] = lanesOf('pads');
    for (const item of pads.items) for (const time of [0, 7, 30]) expect(logAt(pads, item.at - 3, time)).toBe(item);
    const [crane] = lanesOf('cranes');
    const { beat } = crane;
    expect(carry(crane, beat!.at, beat!.at + beat!.period)).toBeCloseTo(0);
    expect(Math.abs(carry(crane, beat!.at, beat!.at + beat!.period / 2))).toBeCloseTo(5);
    for (const pace of PACES) {
      const [bridge] = lanesOf('bridges', 2, pace, false);
      for (let time = 0; time < 24; time += 0.1) expect(bridge.items.some((item) => logAt(bridge, item.at - 3, time))).toBe(true);
    }
  });

  it('has one line of the rules in both languages', () => {
    for (const texts of [fr, en]) expect(texts.rules.some((rule) => /deux ou trois obstacles à lui|two or three obstacles of its own/.test(String(rule)))).toBe(true);
  });
});

it('shows the fish over each column while it strikes there, on both sides and at both paces', () => {
  for (const pace of PACES) {
    for (let seed = 1; seed <= 20; seed++) {
      const [{ trap }] = makeTrap(createRandom(seed), 'leaps', { pace, haste: 1.1, level: 1, gentle: false });
      for (const { column, at } of trap!.cells) expect(leapAt(trap!, at + trap!.hot / 2)!.column).toBeCloseTo(column, 6);
      const [{ at }] = trap!.cells;
      expect(leapAt(trap!, at - 0.01)).toBeNull();
    }
  }
});

it('says when the way in front of the hero closes, and when a gate is open', () => {
  const [gates] = lanesOf('gates');
  const { cells: [{ column, at }], hot } = gates.trap!;
  const world = worldWith(gates);
  world.hog.x = column;
  world.time = at + 0.1;
  expect(trapAhead(world)).toBe('busy');
  world.time = at + hot + 0.1;
  expect(trapAhead(world)).toBe('open');
  const [bridges] = lanesOf('bridges');
  const crossing = worldWith(bridges);
  const [{ at: place, dive }] = bridges.items;
  crossing.hog.x = place - 3;
  crossing.time = dive!.at + dive!.period - dive!.under! - 0.5;
  expect(trapAhead(crossing)).toBe('busy');
  for (const { trapNow } of [fr, en]) for (const text of Object.values(trapNow)) expect(text.length).toBeLessThanOrEqual(38);
});

describe('the thin ice of the village', () => {
  const LEVELS = [['calme', true], ['calme', false], ['vif', false]] as const;
  const river = (pace: (typeof PACES)[number], gentle: boolean, seed = 1) => {
    const [lane] = lanesOf('cracks', seed, pace, gentle);
    const world = worldWith(lane);
    const thick = lane.trap!.cells.map(({ column }) => column);
    // A thin block with a thin one beside it.
    const thin = Array.from({ length: COLUMNS - 1 }, (_, x) => x).find((x) => !thick.includes(x) && !thick.includes(x + 1))!;
    return { world, lane: world.rows[1] as Lane, hot: lane.trap!.hot, thick, thin };
  };
  const iceAt = (world: World, x: number) => logAt(world.rows[1] as Lane, x, world.time);

  it.each(LEVELS)('cracks at the first step, is heard once, leaves time to go, and is gone for good: %s, first time %s', (pace, gentle) => {
    const { world, hot, thin } = river(pace, gentle);
    const heard: string[] = [];
    const listen = createSounds((name) => void heard.push(name), world);
    const go = (seconds: number) => {
      for (let i = Math.round(seconds / STEP); i > 0; i--) {
        stepWorld(world, STEP);
        listen();
      }
    };
    expect(hot).toBeGreaterThan(gentle ? 3 : 1.8);
    world.hog.x = thin;
    expect(isCracking(world)).toBe(false);
    requestHop(world, 'up');
    go(HOP_TIME + 0.05);
    expect([isCracking(world), world.tally.cracks]).toEqual([true, 1]);
    go(hot - 0.3);
    expect([world.end, heard.filter((name) => name === 'warn').length]).toEqual([null, 1]);
    expect(heard).not.toContain('splash');
    // To the next one, which cracks in its turn.
    requestHop(world, 'right');
    go(HOP_TIME + 0.05);
    expect([world.end, world.tally.cracks]).toEqual([null, 2]);
    requestHop(world, 'down');
    go(hot + 0.2);
    expect([world.end, world.hog.row]).toEqual([null, 0]);
    // Each of the two is heard when it goes.
    expect(heard.filter((name) => name === 'splash').length).toBe(2);
    // The way back has changed, for ever.
    for (const x of [thin, thin + 1]) {
      expect(iceAt(world, x)).toBeNull();
      world.hog.x = x;
      expect(trapAhead(world)).toBe('gone');
    }
    for (let second = 0; second < 100; second++) {
      go(1);
      expect(iceAt(world, thin)).toBeNull();
    }
    requestHop(world, 'up');
    go(HOP_TIME + 0.05);
    expect(world.end?.cause).toBe('water');
  });

  it.each(LEVELS)('lets whoever stays too long fall, and carries for ever on a thick block: %s, first time %s', (pace, gentle) => {
    const { world, hot, thin } = river(pace, gentle, 2);
    Object.assign(world.hog, { row: 1, x: thin });
    run(world, hot - 0.1);
    expect(world.end).toBeNull();
    run(world, 0.2);
    expect(world.end?.cause).toBe('water');
    const { world: safe, thick } = river(pace, gentle, 2);
    safe.hog.x = thick[0];
    expect(trapAhead(safe)).toBe('thick');
    requestHop(safe, 'up');
    run(safe, 60);
    expect([safe.end, safe.hog.row, safe.tally.cracks]).toEqual([null, 1, 0]);
  });

  it('carries the hero at its full height until it breaks, then lets it down, in both views', () => {
    const { world, hot, thin } = river('calme', false);
    // Nothing of the ice is drawn: what is left is the hero and the ground.
    const data = { ...dataOf('village'), obstacles: { ...dataOf('village').obstacles, cracks: { solid: () => {}, flat: () => {} } } };
    const stage = createStage(world, () => 'herisson');
    const init = { data, trail: () => null, stage, texts: fr, record: 0 };
    const solid = createView3D(world, { ...init, look: 'pixels', hero: 'herisson', hat: null });
    const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
    const pictures = () => {
      const r = createRecordingRenderer(meta.view);
      flat.draw(r, 0, null);
      return JSON.stringify([createRecordingRenderer3D(meta.view).record({ render3d: solid.draw } as unknown as GameInstance).shapes(), r.calls]);
    };
    const go = (seconds: number) => {
      for (let i = Math.round(seconds / STEP); i > 0; i--) {
        stepWorld(world, STEP);
        stage.update(STEP);
      }
      stage.look(false);
    };
    world.hog.x = thin;
    requestHop(world, 'up');
    go(HOP_TIME);
    const lane = world.rows[1] as Lane;
    for (let time = 0; time < hot - 0.1; time += 0.05) {
      expect([world.end, stage.place.ground]).toEqual([null, 0.25]);
      const seen = pictures();
      const { items } = lane;
      lane.items = items.map((item) => ({ ...item, dive: null }));
      expect(pictures()).toBe(seen);
      lane.items = items;
      go(0.05);
    }
    go(0.2);
    expect(world.end?.cause).toBe('water');
    const down = stage.place.ground;
    expect(down).toBeLessThan(0.2);
    go(0.2);
    expect(stage.place.ground).toBeLessThan(down);
  });

  it('leaves a way on from each block to a child who waits there as long as it carries', () => {
    let blocks = 0;
    for (const pace of PACES) {
      for (let seed = 1; seed <= 24; seed++) {
        const course = createWorld(createRandom(seed), pace, dataOf('village').course);
        ensureRows(course, 300);
        course.rows.forEach((row, at) => {
          if (row.kind === 'meadow' || row.trap?.kind !== 'cracks') return;
          const { trap } = row;
          const [before, after] = [course.rows[at - 1], course.rows[at + 1]];
          for (let x = 0; x < COLUMNS; x++) {
            // Everything thin around it is gone already.
            const items = row.items.filter((item) => item.at === x + 3 || isThick(trap, item));
            const ways = (['down', 'left', 'right', 'up'] as const).filter((way) => {
              // What moves behind the ice is not a sure way.
              if (way === 'up' && after.kind !== 'meadow') return false;
              const world = createWorld(createRandom(1), pace);
              world.rows.splice(0, world.rows.length, before, { ...row, items }, after, ...course.rows.slice(at + 2));
              Object.assign(world.hog, { row: 1, x });
              run(world, trap.hot - 0.05);
              if (world.end || requestHop(world, way) !== 'started') return false;
              run(world, 0.5);
              return !world.end;
            });
            blocks++;
            expect(ways.length, `${pace}, seed ${seed}, row ${at}, column ${x}`).toBeGreaterThan(0);
          }
        });
      }
    }
    expect(blocks).toBeGreaterThan(2000);
  }, 60_000);

  it('can still be crossed from everywhere when all the thin ice is gone, and a thick block is never a dead end', () => {
    const { course } = WORLDS.find(({ id }) => id === 'village')!;
    let met = 0;
    for (const pace of PACES) {
      for (let seed = 1; seed <= 12; seed++) {
        const { rows } = (() => {
          const world = createWorld(createRandom(seed), pace, course);
          ensureRows(world, 200);
          return world;
        })();
        rows.forEach((row, at) => {
          if (row.kind === 'meadow' || row.trap?.kind !== 'cracks') return;
          const { trap } = row;
          met++;
          const before = rows[at - 1] as Meadow;
          const end = rows.findIndex((other, i) => i > at && other.kind === 'meadow');
          const left = [{ ...row, items: row.items.filter((item) => isThick(trap, item)) }, ...(rows.slice(at + 1, end) as Lane[])];
          expect(left[0].items.length).toBeGreaterThan(1);
          for (let column = 0; column < COLUMNS; column++) {
            if (before.blocks[column]) continue;
            expect(findCrossing({ ...before, trail: column }, left, rows[end] as Meadow), `${pace}, seed ${seed}, row ${at}, column ${column}`).not.toBeNull();
          }
          for (const { column } of trap.cells) expect(before.blocks[column]).toBe(0);
        });
      }
    }
    expect(met).toBeGreaterThan(50);
  });
});

describe('the paper animal of the market', () => {
  const LEVELS = [['calme', true], ['calme', false], ['vif', false]] as const;
  const inside = (pace: (typeof PACES)[number], gentle: boolean, seed: number) => {
    const lanes = lanesOf('parades', seed, pace, gentle);
    const [{ items, velocity }] = lanes;
    const way = Math.sign(velocity);
    const from = way > 0 ? 1 : 7;
    // The moment when the middle of the arch behind its head is over the second column of its way.
    const time = Array.from({ length: 4800 }, (_, i) => i * 0.01).find((at) => {
      const [head, next] = [itemX(lanes[0], items[0], at), itemX(lanes[0], items[1], at)];
      return Math.abs(head - next) < 7 && Math.abs((head + next) / 2 - from) < 0.02;
    })!;
    const world = worldWith(...lanes);
    Object.assign(world, { time });
    Object.assign(world.hog, { row: 1, x: from });
    return { world, lanes, way, from };
  };

  it.each(LEVELS)('lets one walk along under an arch from side to side, and strikes whoever stays: %s, first time %s', (pace, gentle) => {
    for (let seed = 1; seed <= 10; seed++) {
      const { world, lanes: [{ velocity }], way } = inside(pace, gentle, seed);
      for (let step = 1; step <= 6; step++) {
        run(world, 1 / Math.abs(velocity) - HOP_TIME);
        requestHop(world, way > 0 ? 'right' : 'left');
        run(world, HOP_TIME);
      }
      expect([world.end, world.hog.x]).toEqual([null, way > 0 ? 7 : 1]);
      const stays = inside(pace, gentle, seed).world;
      run(stays, 4);
      expect(stays.end?.cause).toBe('cart');
    }
  });

  it.each(LEVELS)('can be crossed from every column, and is as deep as its rows: %s, first time %s', (pace, gentle) => {
    for (let seed = 1; seed <= 30; seed++) {
      const lanes = lanesOf('parades', seed, pace, gentle);
      expect(lanes.length).toBeGreaterThan(1);
      for (const lane of lanes) expect([lane.items, lane.velocity, lane.loop]).toEqual([lanes[0].items, lanes[0].velocity, lanes[0].loop]);
      // One free column and nothing else: no step aside on the ground before it, nor behind it.
      for (let column = 1; column < COLUMNS - 1; column++) {
        const alone: Meadow = { ...free, trail: column, blocks: free.blocks.map((_, x) => (x === column ? 0 : 1)) };
        expect(findCrossing(alone, lanes, alone), `seed ${seed}, column ${column}`).not.toBeNull();
      }
    }
  });

  it('shows its way before its head comes in, and says when it is in front of the hero', () => {
    for (const [pace, gentle] of LEVELS) {
      const [lane] = lanesOf('parades', 2, pace, gentle);
      const { cells: [{ at }], way } = lane.trap!;
      const [head] = lane.items;
      const nose = (time: number) => itemX(lane, head, time) + (way * head.size) / 2;
      expect(nose(at)).toBeCloseTo(way > 0 ? -0.5 : 8.5, 6);
      expect(omenOf(lane.trap!, at, at - 1)).toBeGreaterThan(0);
      const world = worldWith(lane);
      world.time = at + 5 / Math.abs(lane.velocity);
      world.hog.x = Math.round(itemX(lane, head, world.time));
      expect(trapAhead(world)).toBe('busy');
      // Under the arch behind it.
      world.hog.x -= Math.round(way * (head.size / 2 + 1.4));
      expect(trapAhead(world)).toBeNull();
    }
  });
});

describe('on the roofs', () => {
  const on = (lane: Lane, x: number, time: number) => {
    const world = worldWith(lane);
    Object.assign(world, { time });
    Object.assign(world.hog, { row: 1, x });
    return world;
  };
  const { course, tempo } = WORLDS.find(({ id }) => id === 'toits')!;
  const signs = (pace: (typeof PACES)[number], seed = 1) => makeTrap(createRandom(seed), 'signs', { pace, haste: course.steady!, level: 1, gentle: false });

  it('lights its signs on the beats of the music, two at a time, and only those carry', () => {
    for (const pace of PACES) {
      for (let seed = 1; seed <= 10; seed++) {
        for (const lane of signs(pace, seed)) {
          const beats = (seconds: number) => (seconds * tempo!) / 60;
          expect(beats(cycleOf(lane))).toBeCloseTo(64, 9);
          for (const { dive } of lane.items) {
            for (const seconds of [dive!.at, dive!.period, dive!.under!, lane.trap!.warn]) expect(beats(seconds)).toBeCloseTo(Math.round(beats(seconds)), 9);
            expect(slabAt(lane.trap!, { dive }, dive!.at + 0.01)).toEqual({ lit: 1, soon: 0 });
            expect(slabAt(lane.trap!, { dive }, dive!.at - 0.01).lit).toBe(0);
            expect(slabAt(lane.trap!, { dive }, dive!.at - 0.01).soon).toBeGreaterThan(0.9);
          }
          for (let time = 0.05; time < 12; time += 0.1) {
            const lit = lane.items.filter((item) => slabAt(lane.trap!, item, time).lit > 0);
            expect(lit).toHaveLength(2);
            for (const item of lane.items) expect(logAt(lane, item.at - 3, time) === item).toBe(lit.includes(item));
          }
        }
      }
    }
  });

  it('says when the sign in front is lit, and lets the hero fall when it goes out', () => {
    const [lane] = signs('calme');
    const [{ at, dive }] = lane.items;
    const world = worldWith(lane);
    world.hog.x = at - 3;
    world.time = dive!.at + 0.1;
    expect(trapAhead(world)).toBe('lit');
    world.time = dive!.at - 0.3;
    expect(trapAhead(world)).toBe('busy');
    const stays = on(lane, at - 3, dive!.at + 0.1);
    run(stays, dive!.period - dive!.under! - 0.3);
    expect(stays.end).toBeNull();
    run(stays, 0.4);
    expect(stays.end?.cause).toBe('water');
  });

  it('carries the hero along the gutter, and lets it go by the passage before the end', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const lanes = lanesOf('gutters', seed);
      const [first, gutter, last] = lanes;
      const { way, hot } = gutter.trap!;
      const [{ column }] = first.trap!.cells;
      const world = worldWith(...lanes);
      Object.assign(world.hog, { row: 2, x: column });
      run(world, hot * 2);
      expect(world.hog.x).toBeCloseTo(column + 2 * way, 1);
      expect(hopTarget(last, column, 'up', 0)).toBeNull();
      expect(requestHop(world, 'up')).toBe('started');
      run(world, 0.4);
      expect([world.end, world.hog.row]).toEqual([null, 3]);
      const falls = worldWith(...lanes);
      Object.assign(falls.hog, { row: 2, x: column });
      run(falls, hot * 5);
      expect(falls.end?.cause).toBe('water');
      // The walls carry nobody.
      expect(carry(first, 0, 5)).toBe(0);
    }
  });

  it('gives the ground after a gutter at both paces, and less time in the sun at the lively one', () => {
    let late = 0;
    for (const pace of PACES) for (let seed = 1; seed <= 20; seed++) {
      const world = createWorld(createRandom(seed), pace, dataOf('toits').course);
      ensureRows(world, 160);
      const { rows } = world;
      rows.forEach((row, i) => {
        if (row.kind !== 'stream' || row.trap?.kind !== 'gutters') return;
        const [before, after] = [rows[i - 1], rows[i + 1]] as Lane[];
        expect([before.trap?.kind, after.trap?.kind, after.trap!.cells.length, rows[i + 2].kind]).toEqual(['gutters', 'gutters', 2, 'meadow']);
        if (pace === 'vif' && i > 62) late++;
      });
    }
    // That far on, the signs came right after it.
    expect(late).toBeGreaterThan(10);
    expect(PACES.map((pace) => lanesOf('shades', 1, pace, false)[1].trap!.hot)).toEqual([2.4, 1.9]);
  });

  it('plays the same round with the music, without it, and whatever beat is heard', () => {
    const play = (beat?: GameContext['beat']) => {
      progress.erase();
      progress.introduced = true;
      const game = module.create({ ...createTestContext({ seed: 5, meta, options: { monde: 'toits', rythme: 'vif' } }), part: dataOf('toits'), beat });
      const r3 = createRecordingRenderer3D(meta.view);
      const told = [];
      for (let i = 0; i < 60; i++) {
        press(game, (['up', 'up', 'right', 'up', 'left'] as const)[i % 5]);
        advance(game, 0.37);
        r3.record(game);
        told.push([game.status.value, game.score!.value, game.outcome.value, game.pulse?.now()]);
      }
      return told;
    };
    const silent = play();
    expect(play(() => null)).toEqual(silent);
    let place = 0;
    expect(play(() => ({ tempo: 90, beats: 4, place: (place += 0.7) % 4 }))).toEqual(silent);
  });
});

it('grows its lit signs with the beat that is heard, and never with reduced motion', () => {
  const data = dataOf('toits');
  const drawn = (reducedMotion: boolean, pulse: number) => {
    const world = createWorld(createRandom(1), 'calme', data.course);
    const [lane] = makeTrap(createRandom(1), 'signs', { pace: 'calme', haste: data.course.steady!, level: 0, gentle: true });
    world.rows[1] = lane;
    const view = createView3D(world, { data, look: 'doux', hero: 'herisson', hat: null, trail: () => null, stage: createStage(world, () => 'herisson'), texts: fr, record: 0, pulse: () => pulse });
    return createRecordingRenderer3D({ ...meta.view, reducedMotion }).record({ render3d: view.draw } as unknown as GameInstance).shapes('box');
  };
  expect(drawn(true, 1)).toEqual(drawn(true, 0));
  expect(drawn(false, 1)).not.toEqual(drawn(false, 0));
});

describe('at high noon', () => {
  const onSand = (lane: Lane, x: number, time: number) => {
    const world = worldWith(lane);
    Object.assign(world, { time });
    Object.assign(world.hog, { row: 1, x });
    return world;
  };

  it('lets the hero stay in a shadow as long as it walks with it, and warms it in the sun', () => {
    for (const pace of PACES) {
      const [, lane] = lanesOf('shades', 3, pace, false);
      const { hot } = lane.trap!;
      // A moment when a shadow has its middle on the first column of its way.
      const from = lane.velocity > 0 ? 1 : 7;
      const start = Array.from({ length: 2400 }, (_, i) => i * 0.01).find((time) => lane.items.some((item) => Math.abs(itemX(lane, item, time) - from) < 0.02))!;
      const walks = onSand(lane, from, start);
      for (let step = 1; step <= 5; step++) {
        run(walks, 1 / Math.abs(lane.velocity) - HOP_TIME);
        requestHop(walks, lane.velocity > 0 ? 'right' : 'left');
        run(walks, HOP_TIME + STEP);
      }
      expect([walks.end, walks.hog.sun, walks.hog.x]).toEqual([null, 0, from + 5 * Math.sign(lane.velocity)]);

      const stays = onSand({ ...lane, items: [] }, 4, 0);
      run(stays, hot - 0.1);
      expect([stays.end, stays.hog.sun]).toEqual([null, expect.closeTo(hot - 0.1, 1)]);
      run(stays, 0.2);
      expect(stays.end?.cause).toBe('cart');
    }
  });

  it('forgets the sun in the shade and on the sand, never from one burning row to the next', () => {
    const [, lane] = lanesOf('shades', 3, 'vif', false);
    const bare = { ...lane, items: [] };
    const world = worldWith(bare, bare);
    Object.assign(world.hog, { row: 1 });
    run(world, 0.6);
    requestHop(world, 'up');
    run(world, HOP_TIME + STEP);
    expect([world.hog.row, world.hog.sun > 0.55]).toEqual([2, true]);
    requestHop(world, 'up');
    run(world, HOP_TIME + STEP);
    expect([world.hog.row, world.hog.sun]).toEqual([3, 0]);
    const cools = onSand({ ...lane, velocity: 0, items: [{ at: 7, size: 3, cargo: 0, dive: null }] }, 4, 0);
    cools.hog.sun = 0.6;
    run(cools, 0.21);
    expect(cools.hog.sun).toBe(0);
  });

  it('says that the shade is in front of the hero, and a giant leaves the carpets where they are', () => {
    const [, lane] = lanesOf('shades');
    const still = { ...lane, velocity: 0, items: [{ at: 7, size: 3, cargo: 0 as const, dive: null }] };
    const world = worldWith(still);
    expect(trapAhead(world)).toBe('shade');
    world.hog.x = 8;
    expect(trapAhead(world)).toBeNull();
    world.rows.push(free, free);
    world.giant = { left: 5, time: 10, leaving: false };
    world.hog.x = 4;
    requestHop(world, 'up');
    run(world, 2);
    expect(world.rows[1]).toHaveProperty('items', still.items);
    // A wall under its feet is a toy.
    const [wall] = lanesOf('shades');
    const walled = worldWith(free as unknown as Lane, wall);
    walled.rows.push(free, free);
    walled.giant = { left: 5, time: 10, leaving: false };
    requestHop(walled, 'up');
    run(walled, 1);
    expect([walled.hog.row, walled.tally.tossed, hopTarget(walled.rows[2], 0, 'up'), hopTarget(walled.rows[2], 8, 'up')]).toEqual([2, COLUMNS - 2, 0, 8]);
    for (const { sun } of [fr, en]) expect(sun.length).toBeLessThanOrEqual(38);
  });

  it('shows the ball on the ground while it strikes, high between two bounces, and its next landing one bounce before', () => {
    for (const pace of PACES) {
      for (let seed = 1; seed <= 20; seed++) {
        const [{ trap }] = makeTrap(createRandom(seed), 'tumbles', { pace, haste: 1.1, level: 1, gentle: false });
        const { cells, hot } = trap!;
        const step = cells[1].at - cells[0].at;
        cells.forEach((cell, i) => {
          const there = tumbleAt(trap!, cell.at + hot / 2)!;
          expect(there.column).toBeCloseTo(cell.column, 6);
          expect(there.lift).toBeCloseTo(0, 6);
          expect(tumbleAt(trap!, cell.at + hot / 2 + step / 2)!.lift).toBeCloseTo(1, 6);
          expect(landingAt(trap!, cell, cell.at + hot / 2)).toBe(1);
          expect(landingAt(trap!, cell, cell.at - step + 0.01)).toBeGreaterThan(0);
          expect(landingAt(trap!, cell, cell.at - step - 0.01)).toBe(-1);
          // Nothing else is announced at that moment than this cell and the one where the ball is.
          expect(cells.filter((other) => landingAt(trap!, other, cell.at - 0.05) >= 0).length, String(i)).toBeLessThanOrEqual(2);
        });
      }
    }
  });

  it('shows the spot of the mirror over the column that it strikes, and grows before it leaves', () => {
    for (const pace of PACES) {
      const [lane] = lanesOf('mirrors', 5, pace, false);
      const { cells, hot, warn } = lane.trap!;
      for (const { column, at } of cells) {
        expect(spotAt(lane.trap!, at + hot / 2)!.column).toBeCloseTo(column, 6);
        expect(isStruck(lane, column, at + hot / 2)).toBe(true);
      }
      const [{ at, column }] = cells;
      expect(spotAt(lane.trap!, at - 0.1)).toMatchObject({ column });
      expect(spotAt(lane.trap!, at - warn - 0.1)).toBeNull();
    }
  });
});

describe('the turnstiles of the garden', () => {
  /** Closed in column 2, open in column 6. */
  const hedge = (): Lane => {
    const [lane] = lanesOf('stiles');
    return { ...lane, trap: { ...lane.trap!, cells: [{ column: 2, at: 0, across: true }, { column: 6, at: 0, across: false }] } };
  };
  const standing = (x: number, row = 0) => {
    const world = worldWith(hedge(), { ...free } as unknown as Lane);
    Object.assign(world.hog, { row, x });
    return world;
  };
  const isAcross = (world: World, column: number) => (world.rows[1] as Lane).trap!.cells.find((cell) => cell.column === column)!.across;

  it('turn when one hops against them, then let one in, and turn again behind, by both sides', () => {
    for (const [row, way, end] of [[0, 'up', 2], [2, 'down', 0]] as const) {
      const world = standing(2, row);
      world.hog.facing = way;
      expect(trapAhead(world)).toBe('push');
      expect(requestHop(world, way)).toBe('pushed');
      expect([world.hog.row, world.hog.hop, isAcross(world, 2), world.tally.turns]).toEqual([row, null, false, 1]);
      expect(trapAhead(world)).toBe('turned');
      run(world, 1);
      expect(requestHop(world, way)).toBe('started');
      run(world, 1);
      // Inside, there is no way aside, and nothing hurts.
      expect([world.hog.row, isAcross(world, 2), requestHop(world, 'left'), requestHop(world, 'right')]).toEqual([1, false, 'blocked', 'blocked']);
      requestHop(world, way);
      run(world, 1);
      expect([world.hog.row, isAcross(world, 2), isAcross(world, 6), world.tally.turns, world.end]).toEqual([end, true, false, 2, null]);
    }
    const open = standing(6);
    expect([trapAhead(open), requestHop(open, 'up')]).toEqual(['turned', 'started']);
    expect([requestHop(standing(4), 'up'), trapAhead(standing(4))]).toEqual(['blocked', null]);
  });

  it('lose none of two hops asked very fast, on the ground or in the air', () => {
    const still = standing(2);
    expect([requestHop(still, 'up'), requestHop(still, 'up')]).toEqual(['pushed', 'started']);
    run(still, 1);
    expect(still.hog.row).toBe(1);
    const flying = standing(1);
    requestHop(flying, 'right');
    expect([requestHop(flying, 'up'), requestHop(flying, 'up')]).toEqual(['queued', 'queued']);
    run(flying, 1);
    expect([flying.hog.row, flying.tally.pushes]).toEqual([1, 1]);
    // Asked once, it only turns.
    const once = standing(1);
    requestHop(once, 'right');
    requestHop(once, 'up');
    run(once, 1);
    expect([once.hog.row, isAcross(once, 2)]).toEqual([0, false]);
  });

  it.each(PACES)('can be crossed from everywhere, whatever their positions, also just behind the carts: %s', (pace) => {
    const { course } = dataOf('jardin');
    let [met, behind] = [0, 0];
    for (let seed = 1; seed <= 20; seed++) {
      const { rows } = (() => { const world = createWorld(createRandom(seed), pace, course); ensureRows(world, 260); return world; })();
      rows.forEach((row, at) => {
        if (row.kind === 'meadow' || row.trap?.kind !== 'stiles') return;
        const { trap } = row;
        met++;
        let [from, to] = [at, at];
        while (rows[from].kind !== 'meadow') from--;
        while (rows[to].kind !== 'meadow') to++;
        if (from < at - 1) behind++;
        const before = rows[from] as Meadow;
        const { cells } = trap;
        expect([cells.some(({ across }) => across), cells.some(({ across }) => !across)]).toEqual([true, true]);
        for (let bits = 0; bits < 2 ** cells.length; bits++) {
          const lanes = rows.slice(from + 1, to).map((lane) => (lane === row ? { ...row, trap: { ...trap, cells: cells.map((cell, i) => ({ ...cell, across: Boolean((bits >> i) & 1) })) } } : lane)) as Lane[];
          for (const trail of parts(before)) expect(findCrossing({ ...before, trail }, lanes, rows[to] as Meadow), `seed ${seed}, row ${at}, positions ${bits}, from ${trail}`).not.toBeNull();
        }
      });
    }
    expect(met).toBeGreaterThan(20);
    expect(behind).toBeGreaterThan(5);
  });

  it('show their position by their shape, and one that is closed shivers after three seconds in front of it', () => {
    const data = dataOf('jardin');
    const world = standing(2);
    const more = Array.from({ length: 20 }, () => ({ ...free }));
    world.rows.push(...more);
    const stage = createStage(world, () => 'herisson');
    const init = { data, trail: () => null, stage, texts: fr, record: 0 };
    const solid = createView3D(world, { ...init, look: 'pixels', hero: 'herisson', hat: null });
    const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
    /** The middle of each arm in 3D, on the ground, and the only lines of the picture in 2D. */
    const bars = (still = false) => {
      stage.look(still);
      const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: still });
      const r = createRecordingRenderer({ ...meta.view, reducedMotion: still });
      flat.draw(r, 0, null);
      return {
        solid: r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes('box').filter(({ size }) => Math.abs(size[0] - 0.5) < 0.001 && Math.abs(size[1] - 0.24) < 0.001).map(({ position: [x, , z] }) => [x.toFixed(2), z.toFixed(2)]),
        flat: r.calls.filter(({ method, args }) => method === 'line' && args[4] === 9).map(({ args }) => args.slice(0, 4).map((value) => Number(value).toFixed(2)).join()),
      };
    };
    for (let i = 0; i < 60; i++) solid.follow(0.1);
    world.time = 10;
    const first = bars();
    // Arms of half a cell. In column 2, they bar the way from one side to the other; in column 6, they are beside it and do not leave their row.
    expect(first.solid.sort()).toEqual([['1.25', '-1.00'], ['1.75', '-1.00'], ['2.25', '-1.00'], ['2.75', '-1.00'], ['5.50', '-0.75'], ['5.50', '-1.25'], ['6.50', '-0.75'], ['6.50', '-1.25']]);
    const lines = first.flat.map((line) => line.split(',').map(Number));
    expect(lines.length).toBe(4);
    expect(lines[0][2]).toBeGreaterThanOrEqual(lines[1][0]);
    for (const [x1, , x2] of lines.slice(2)) expect(x1).toBeCloseTo(x2, 1);
    const moves = (seconds: number) => {
      const seen = new Set<string>();
      for (let i = 0; i < seconds * 60; i++) { stage.update(STEP); seen.add(bars().flat.join(' ')); }
      return seen.size;
    };
    expect(moves(2.9)).toBe(1);
    expect(moves(2)).toBeGreaterThan(5);
    // Without motion, a closed one and an open one keep these two shapes, also right after a push, and nothing shivers.
    const quiet = bars(true);
    expect([quiet.solid.sort(), quiet.flat]).toEqual([first.solid, first.flat]);
    requestHop(world, 'up');
    const [shut, open] = [quiet, bars(true)].map(({ solid: arms }) => arms.filter(([x]) => Number(x) < 4).sort());
    expect(open).toEqual([['1.50', '-0.75'], ['1.50', '-1.25'], ['2.50', '-0.75'], ['2.50', '-1.25']]);
    expect(shut).not.toEqual(open);
    expect(bars(true).flat).not.toEqual(quiet.flat);
  });

  it('send the hero back without leaning on them first, from both sides', () => {
    for (const [row, way, back] of [[0, 'up', -1], [2, 'down', 1]] as const) {
      const world = standing(2, row);
      const stage = createStage(world, () => 'herisson');
      stage.update(STEP);
      expect(requestHop(world, way)).toBe('pushed');
      const places: number[] = [];
      for (let i = 0; i < 30; i++) {
        run(world, STEP);
        stage.update(STEP);
        stage.look(false);
        places.push((stage.place.row - row) * back);
      }
      expect(Math.min(...places)).toBeGreaterThan(-0.001);
      expect(Math.max(...places)).toBeGreaterThan(0.1);
    }
  });

  it('fall with the hedge under a giant', () => {
    const world = standing(4);
    world.rows.push({ ...free }, { ...free });
    world.rows.unshift({ ...free });
    world.hog.row = 0;
    world.giant = { left: 5, time: 10, leaving: false };
    requestHop(world, 'up');
    run(world, 1);
    expect([world.hog.row, hopTarget(world.rows[2], 4, 'up'), hopTarget(world.rows[2], 2, 'up'), world.end]).toEqual([2, 4, 2, null]);
    // Nothing is left to tell about, on either side.
    expect([isFlat((world.rows[2] as Lane).trap!), isFlat(hedge().trap!)]).toEqual([true, false]);
    Object.assign(world.hog, { row: 3, facing: 'down' });
    expect([toldRow(world), trapAhead(world)]).toEqual([world.rows[4], null]);
  });
});

describe('the crates of the harbour', () => {
  /** Two crates on the quay, in columns 2 and 6. */
  const dock = (): Lane[] => {
    const [quay, water] = lanesOf('crates');
    return [{ ...quay, trap: { ...quay.trap!, cells: [2, 6].map((column) => ({ column, at: 0, across: true })) } }, water];
  };
  const standing = (x: number) => {
    const world = worldWith(...dock(), { ...free } as unknown as Lane);
    world.hog.x = x;
    return world;
  };
  const afloat = (world: World) => (world.rows[2] as Lane).items.map(({ at }) => at - 3);

  it('leave the quay when one hops against them, then float in front and carry for ever', () => {
    const world = standing(2);
    expect(trapAhead(world)).toBe('crate');
    expect(requestHop(world, 'up')).toBe('pushed');
    expect([world.hog.hop, afloat(world), world.tally.pushes, world.tally.turns]).toEqual([null, [2], 1, 0]);
    run(world, 1);
    expect([trapAhead(world), world.tally.broken]).toEqual(['raft', 1]);
    for (const row of [1, 2]) {
      expect(requestHop(world, 'up')).toBe('started');
      run(world, 1);
      expect([world.hog.row, world.end]).toEqual([row, null]);
    }
    run(world, 200);
    expect([world.hog.row, world.hog.x, world.end]).toEqual([2, 2, null]);
    for (const [way, row] of [['up', 3], ['down', 2], ['down', 1], ['down', 0]] as const) {
      requestHop(world, way);
      run(world, 1);
      expect([world.hog.row, world.end]).toEqual([row, null]);
    }
  });

  it('are pushed from behind only: the quay is free between them, and the water carries nobody without one', () => {
    const world = standing(3);
    expect([trapAhead(world), requestHop(world, 'up')]).toEqual([null, 'started']);
    run(world, 1);
    expect([requestHop(world, 'left'), afloat(world), world.hog.row]).toEqual(['blocked', [], 1]);
    // The words are true there: nothing can be pushed from the quay.
    expect(trapAhead(world)).toBe('deep');
    const other = standing(6);
    requestHop(other, 'up');
    Object.assign(other.hog, { row: 1, x: 3, next: null });
    expect(trapAhead(other)).toBe('aside');
    other.hog.x = 6;
    expect(trapAhead(other)).toBe('raft');
    for (const texts of [fr, en]) for (const key of ['crate', 'raft', 'deep', 'aside'] as const) expect(texts.trapNow[key].length, texts.trapNow[key]).toBeLessThanOrEqual(38);
    run(world, 1);
    requestHop(world, 'up');
    run(world, 0.3);
    expect(world.end?.cause).toBe('water');
  });

  it('keep the hop that is asked while they slide, and forget it for another one', () => {
    for (const wait of [0, 0.1, 0.3]) {
      const world = standing(2);
      requestHop(world, 'up');
      run(world, wait);
      expect([requestHop(world, 'up'), world.hog.row]).toEqual(['queued', 0]);
      run(world, SHOVE.slide - wait - 0.05);
      expect(world.hog.hop).toBeNull();
      run(world, 0.4);
      expect([world.hog.row, world.end]).toEqual([1, null]);
    }
    const world = standing(2);
    requestHop(world, 'up');
    requestHop(world, 'up');
    expect(requestHop(world, 'right')).toBe('started');
    run(world, 1);
    expect([world.hog.row, world.hog.x]).toEqual([0, 3]);
    // As fast as one can: nobody is ever on the water before the crate.
    const fast = standing(2);
    for (let i = 0; i < 90 && fast.hog.row < 3; i++) {
      requestHop(fast, 'up');
      run(fast, STEP);
      if (fast.hog.row === 2) expect(fast.time).toBeGreaterThan(SHOVE.slide + SHOVE.fall);
    }
    expect([fast.hog.row, fast.end]).toEqual([3, null]);
  });

  it('forget the hop that waits when a belt carries the hero to another column, and never push another crate for it', () => {
    const belt: Lane = { kind: 'path', velocity: 1.2, loop: 18, items: [], ice: false, belt: true, haste: 1 };
    for (const [from, row] of [[1.55, 2], [2.3, 1]] as const) {
      const [quay, water] = dock();
      const world = worldWith(belt, { ...quay, trap: { ...quay.trap!, cells: [2, 3].map((column) => ({ column, at: 0, across: true })) } }, water);
      Object.assign(world.hog, { row: 1, x: from });
      expect([requestHop(world, 'up'), requestHop(world, 'up')]).toEqual(['pushed', 'queued']);
      run(world, 0.6);
      expect([world.hog.row, world.hog.next, world.tally.pushes, world.end]).toEqual([row, null, 1, null]);
      expect((world.rows[3] as Lane).items.map(({ at }) => at - 3)).toEqual([2]);
    }
  });

  it.each(PACES)('leave a way on from every place that one can reach, whatever has been pushed and in whatever order: %s', (pace) => {
    const { course } = dataOf('port');
    let [met, useless, roads] = [0, 0, 0];
    // The first draws hold the places that need the longest way back: calm, rows 75 and 127 of the first; lively, rows 116 of the first and 181 of the second.
    // The draws 7 to 25, in the whole proof only, bring three times as many quays again, with other lanes before them: none has shown a place without a way on.
    for (let seed = 1; seed <= (process.env.WHOLE ? 25 : 6); seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, 260);
      const { rows } = world;
      rows.forEach((row, at) => {
        if (row.kind !== 'path' || row.trap?.kind !== 'crates') return;
        met++;
        const { trap } = row;
        const water = rows[at + 1] as Lane;
        const before = rows[at - 1];
        const after = rows[at + 2];
        expect([trap.cells.every(({ across }) => across), water.trap?.top, water.items]).toEqual([true, true, []]);
        const where = `seed ${seed}, row ${at}`;
        const columns = Array.from({ length: COLUMNS }, (_, column) => column);
        // What comes just before or behind can be a lane of traffic: one gets on it and off it in any column, and the planner knows when.
        const goals = after.kind === 'meadow' ? entryColumns(after) : columns;
        const on = (pushed: number): [Lane, Lane] => {
          const floats = trap.cells.filter((_, i) => (pushed >> i) & 1).map(({ column }) => column);
          return [
            { ...row, trap: { ...trap, cells: trap.cells.map((cell) => (floats.includes(cell.column) ? { ...cell, across: false, turned: -9 } : cell)) } },
            { ...water, items: floats.map((column) => ({ at: column + 3, size: 1, cargo: 0, dive: null })) },
          ];
        };
        const cycle = cycleOf(row);
        for (const now of before.kind === 'meadow' ? [0, 0.3, 0.55, 0.8].map((share) => share * cycle) : [0]) {
          /** Every place that one hop, or one push, leads to. [0] before, 1 the quay, 2 the water, 3 behind it. */
          const next = ([place, x, pushed]: readonly [number, number, number]): [number, number, number][] => {
            const [quay, sea] = on(pushed);
            const found: [number, number, number][] = [];
            const add = (to: number, column: number | null) => { if (column !== null) found.push([to, column, pushed]); };
            const carried = (column: number) => (logAt(sea, column, now) ? column : null);
            const here = place === 0 ? before : quay;
            // On a lane of traffic, every column is a start already.
            if (place === 1 || (place === 0 && here.kind === 'meadow')) for (const side of ['left', 'right'] as const) add(place, hopTarget(here, x, side, now));
            if (place === 0) {
              const crate = trap.cells.findIndex(({ column }, i) => column === x && !((pushed >> i) & 1));
              if (crate >= 0) found.push([0, x, pushed | (1 << crate)]);
              else add(1, hopTarget(quay, x, 'up', now));
            } else if (place === 1) {
              add(2, carried(x));
              add(0, before.kind === 'meadow' ? hopTarget(before, x, 'down', now) : null);
            } else {
              for (const side of [-1, 1]) if (x + side >= 0 && x + side < COLUMNS) add(2, carried(x + side));
              add(1, hopTarget(quay, x, 'down', now));
              if (goals.includes(x)) found.push([3, x, pushed]);
            }
            return found;
          };
          const starts = before.kind === 'meadow' ? parts(before) : columns;
          const from = new Map<string, Set<string>>();
          const waiting: [number, number, number][] = starts.map((x) => [0, x, 0]);
          const seen = new Set(waiting.map(String));
          for (const place of waiting) {
            for (const to of place[0] === 3 ? [] : next(place)) {
              if (!from.has(String(to))) from.set(String(to), new Set());
              from.get(String(to))!.add(String(place));
              if (!seen.has(String(to))) { seen.add(String(to)); waiting.push(to); }
            }
          }
          // Back from the other side: every place seen is on a way.
          const good = [...seen].filter((place) => place.startsWith('3'));
          const back = new Set(good);
          for (const place of good) for (const one of from.get(place) ?? []) if (!back.has(one)) { back.add(one); good.push(one); }
          const lost = [...seen].filter((place) => !back.has(place));
          if (before.kind === 'meadow') {
            expect(lost, where).toEqual([]);
            continue;
          }
          // From a road or a river, that was only a first sorting, without the time that passes: the game itself is played from each place left.
          roads++;
          const free = new Set<string>();
          for (const place of lost) {
            const [spot, x, pushed] = place.split(',').map(Number);
            if (spot !== 1 || free.has(place)) continue;
            const round = copy(world);
            trap.cells.forEach(({ column }, i) => {
              if (!((pushed >> i) & 1)) return;
              Object.assign(round.hog, { row: at - 1, x: column });
              expect(requestHop(round, 'up')).toBe('pushed');
            });
            Object.assign(round.hog, { row: at, x, next: null });
            const keys = playOut(round, at + 2, goals);
            expect(keys, `${where}, from ${place}`).not.toBeNull();
            // Who can come here is on a way too.
            const list = [place];
            for (const one of list) for (const other of [one, ...(from.get(one) ?? [])]) if (!free.has(other)) { free.add(other); list.push(other); }
          }
          expect(lost.filter((place) => !place.startsWith('0') && !free.has(place)), where).toEqual([]);
        }
        if (trap.cells.some(({ column }) => !goals.includes(column))) useless++;
        // The planner agrees, with what comes before and behind, for each set of crates already in the water.
        let [first, last] = [at, at];
        while (rows[first].kind !== 'meadow') first--;
        while (rows[last].kind !== 'meadow') last++;
        const start = rows[first] as Meadow;
        for (let pushed = 0; pushed < 2 ** trap.cells.length; pushed++) {
          const [quay, sea] = on(pushed);
          const lanes = rows.slice(first + 1, last).map((lane) => (lane === row ? quay : lane === water ? sea : lane)) as Lane[];
          for (const trail of parts(start)) expect(findCrossing({ ...start, trail }, lanes, rows[last] as Meadow), `${where}, pushed ${pushed}, from ${trail}`).not.toBeNull();
        }
      });
    }
    expect(met).toBeGreaterThan(process.env.WHOLE ? 20 : 10);
    // Some crates lead in front of something: there is a choice.
    expect(useless).toBeGreaterThan(process.env.WHOLE ? 5 : 1);
    expect(roads).toBeGreaterThan(process.env.WHOLE ? 3 : 1);
  });

  it.each(PACES)('always give way when one stands behind them, and what closes the way in front or behind is a thing that one sees: %s', (pace) => {
    const { course } = dataOf('port');
    const seen = { pushed: 0, hidden: 0, over: 0, closed: 0, found: 0 };
    for (let seed = 1; seed <= 25; seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, 260);
      for (let at = 1; at < 258; at++) {
        const row = world.rows[at];
        if (row.kind !== 'path' || row.trap?.kind !== 'crates') continue;
        const [before, after] = [world.rows[at - 1], world.rows[at + 2]];
        for (const { column } of row.trap.cells) {
          const where = `seed ${seed}, row ${at}, column ${column}`;
          const stand = (index: number) => {
            Object.assign(world, { end: null, flight: null, giant: null });
            Object.assign(world.hog, { row: index, x: column, hop: null, bump: null, next: null });
          };
          // Nobody can stand behind it: a thing as large as a cell is there, and one goes to another crate.
          if (before.kind === 'meadow' && before.blocks[column]) { seen.hidden++; continue; }
          // A spring would throw the hero over it.
          if (before.kind === 'meadow') expect(before.spring, where).toBe(-1);
          stand(at - 1);
          expect(requestHop(world, 'up'), where).toBe('pushed');
          seen.pushed++;
          expect((world.rows[at + 1] as Lane).items.some((item) => item.at === column + 3), where).toBe(true);
          if (after.kind !== 'meadow') continue;
          world.time += 2;
          stand(at + 1);
          // From the crate: a thing to find never closes the way, only what stands there does.
          const answer = requestHop(world, 'up');
          expect(answer, where).toBe(after.blocks[column] ? 'blocked' : 'started');
          if (answer === 'blocked') { seen.closed++; continue; }
          seen.over++;
          if (column === after.lantern || column === after.gift?.column || column === after.spring) seen.found++;
          run(world, HOP_TIME + 2 * STEP);
          expect(world.end, where).toBeNull();
        }
      }
    }
    for (const count of Object.values(seen)) expect(count, JSON.stringify(seen)).toBeGreaterThan(0);
  });

  it('show their run-up, their fall and their way, in both views, and no motion when it is reduced', () => {
    const data = dataOf('port');
    const world = standing(2);
    world.rows.push(...Array.from({ length: 20 }, () => ({ ...free })));
    const stage = createStage(world, () => 'herisson');
    const init = { data, trail: () => null, stage, texts: fr, record: 0 };
    const solid = createView3D(world, { ...init, look: 'pixels', hero: 'herisson', hat: null });
    const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
    for (let i = 0; i < 60; i++) solid.follow(0.1);
    /** The body of the crate of column 2: how far up the way, and how high; then the near edge of its top in 2D. */
    const crate = (still = false) => {
      stage.look(still);
      const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: still });
      const r = createRecordingRenderer({ ...meta.view, reducedMotion: still });
      flat.draw(r, 0, null);
      const [body] = r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes('box').filter(({ position, size }) => Math.abs(size[0] - 0.78) < 0.001 && Math.abs(size[2] - 0.74) < 0.001 && Math.abs(position[0] - 2) < 0.05);
      const tops = r.calls.filter(({ method, args }) => method === 'rect' && args[2] === 26 && args[3] === 24 && Math.abs(Number(args[0]) + 13 - 100) < 2);
      expect(tops.length).toBe(1);
      return { up: -body.position[2], high: body.position[1], flat: Number(tops[0].args[1]) };
    };
    world.time = 10;
    const first = crate();
    expect(first.up).toBeCloseTo(1, 3);
    const boxes = createRecordingRenderer3D(meta.view).record({ render3d: solid.draw } as unknown as GameInstance).shapes('box');
    expect(boxes.filter(({ position, size }) => Math.abs(position[0] - 2) < 0.35 && Math.abs(position[2] + 1) < 0.45 && Math.abs(size[1] - 0.014) < 0.0005).length).toBe(4);
    requestHop(world, 'up');
    const way: ReturnType<typeof crate>[] = [];
    for (let i = 0; i < 60; i++) { run(world, STEP); stage.update(STEP); way.push(crate()); }
    // It comes back a little before it goes, slides on the quay, and only then falls.
    expect(Math.min(...way.map(({ up }) => up))).toBeLessThan(0.96);
    const slide = Math.floor(SHOVE.slide / STEP) - 1;
    for (const { high } of way.slice(0, slide)) expect(high).toBeCloseTo(first.high, 3);
    expect(way[slide].up).toBeGreaterThan(1.7);
    expect(way.at(-1)!.up).toBeCloseTo(2, 3);
    expect(way.at(-1)!.high).toBeLessThan(first.high - 0.3);
    expect(way.at(-1)!.flat).toBeLessThan(first.flat - 20);
    // An arrow on the quay, planks on the water: it says "push", then "walk here". Its top is then lower than the quay, and the hero stands on it.
    const over = (row: number, still = false) => {
      stage.look(still);
      const shapes = createRecordingRenderer3D({ ...meta.view, reducedMotion: still }).record({ render3d: solid.draw } as unknown as GameInstance).shapes('box')
        .filter(({ position, size }) => Math.abs(position[0] - 2) < 0.35 && Math.abs(position[2] + row) < 0.45 && size[1] < 0.02 && size[0] < 0.8);
      /** By how thick they are: the four parts of the arrow, the three gaps between the planks. */
      const thick = (metres: number) => shapes.filter(({ size }) => Math.abs(size[1] - metres) < 0.0005).length;
      return { arrow: thick(0.014), gaps: thick(0.008), high: Math.max(...shapes.map(({ position }) => position[1])), all: JSON.stringify(shapes) };
    };
    const raft = over(2);
    expect(raft).toMatchObject({ arrow: 0, gaps: 3 });
    expect(raft.high).toBeLessThan(HEIGHTS.path);
    expect(raft.high).toBeGreaterThan(0.03);
    const rocks = (still: boolean) => new Set(Array.from({ length: 8 }, () => { stage.update(0.3); return over(2, still).all; })).size;
    expect([rocks(false), rocks(true)]).toEqual([8, 1]);
    world.hog.row = 2;
    stage.look(false);
    expect(Math.abs(stage.place.ground - raft.high)).toBeLessThan(0.03);
    world.hog.row = 0;
    // Without motion, it is on the quay, then on the water, and nowhere else.
    expect(new Set([0.02, 0.2, 0.4, 0.5, 1].map((time) => { world.time = 10 + time; return JSON.stringify(crate(true)); })).size).toBe(2);
  });

  it('go into the water under the foot of a giant, and carry whoever comes back', () => {
    const world = standing(4);
    world.rows.push({ ...free }, { ...free });
    world.giant = { left: 5, time: 10, leaving: false };
    requestHop(world, 'up');
    run(world, 1);
    expect([world.hog.row, afloat(world), world.end]).toEqual([2, [2, 6], null]);
    expect((world.rows[1] as Lane).trap!.cells.some(({ across }) => across)).toBe(false);
  });
});

describe('the sleeper of the valley', () => {
  /** The time when its eyes open, some rounds later, and the columns that it leaves free. */
  const opening = (lane: Lane) => lane.trap!.cells[0].at + 2 * lane.trap!.period;
  const asleep = (seed = 1, pace: (typeof PACES)[number] = 'calme') => {
    const lanes = lanesOf('naps', seed, pace, false);
    const world = worldWith(...lanes, { ...free } as unknown as Lane);
    return { world, lanes, trap: lanes[0].trap!, open: opening(lanes[0]) };
  };
  const put = (world: World, row: number, time: number, x = 4) => {
    Object.assign(world.hog, { row, x, hop: null, bump: null, next: null });
    Object.assign(world, { time, end: null });
  };

  it.each(PACES)('warns long enough and looks for a short time, however fast the round goes, over three rows and two columns: %s', (pace) => {
    for (const haste of [1, 1.2, 1.5]) for (const gentle of [true, false]) for (let seed = 1; seed <= 10; seed++) {
      const lanes = makeTrap(createRandom(seed), 'naps', { pace, haste, level: 1, gentle });
      expect(lanes.map(({ trap }) => trap!.top)).toEqual([false, false, true]);
      for (const { trap, items } of lanes) {
        expect(trap!.warn).toBeGreaterThanOrEqual(pace === 'calme' ? 0.8 : 0.6);
        expect(trap!.hot).toBeLessThanOrEqual(1.2);
        // It sleeps for longer than three hops and a little thought.
        expect(trap!.period - trap!.hot - trap!.warn).toBeGreaterThan(0.75);
        expect([trap!.strikes, items, trap!.cells]).toEqual([false, [], lanes[0].trap!.cells]);
        expect(trap!.cells.map(({ column }) => column)).toEqual(trap!.way === 1 ? [0, 1] : [7, 8]);
      }
      for (let column = 0; column < COLUMNS; column++) expect(hopTarget(lanes[1], column, 'up', 3) === null).toBe(lanes[1].trap!.cells.some((cell) => cell.column === column));
    }
  });

  it('blows back by one row whoever moves under its eyes, whichever way, and never ends the round', () => {
    for (const way of ['up', 'down', 'left', 'right'] as const) for (const row of [1, 2, 3]) {
      const { world, open, trap } = asleep();
      put(world, row, open + trap.hot / 2);
      expect(trapAhead(world)).toBe('gaze');
      expect(requestHop(world, way)).toBe('blown');
      run(world, HOP_TIME + STEP);
      expect([world.hog.row, world.hog.x, world.hog.hop, world.end, world.tally.blown, world.tally.hops]).toEqual([row - 1, 4, null, null, 1, 0]);
    }
    // Something stands on the ground behind: it stays where it is.
    const { world, open } = asleep();
    world.rows[0] = { ...free, blocks: Array<1>(COLUMNS).fill(1) };
    put(world, 1, open + 0.5);
    expect(requestHop(world, 'up')).toBe('blown');
    run(world, 0.5);
    expect([world.hog.row, world.end]).toEqual([1, null]);
    // From the ground in front of it, one can always come in: it looks at its own rows.
    put(world, 0, open + 0.5);
    expect([trapAhead(world), fr.trapNow.watch.length <= 38, en.trapNow.watch.length <= 38]).toEqual(['watch', true, true]);
    expect(requestHop(world, 'up')).toBe('started');
  });

  it('does nothing to whoever stays, nor to a hop that had begun, nor to one asked in the air', () => {
    const { world, open, trap } = asleep();
    put(world, 2, open - 1);
    run(world, trap.period + 2);
    expect([world.hog.row, world.hog.x, world.tally.blown, world.end]).toEqual([2, 4, 0, null]);
    for (let early = 0; early <= HOP_TIME; early += STEP) {
      put(world, 1, open - early);
      expect(requestHop(world, 'up')).toBe('started');
      requestHop(world, 'up');
      run(world, HOP_TIME + 0.4);
      // Asleep again or not, it is on the next row, or on the one after when both hops had time.
      expect([world.tally.blown, world.end]).toEqual([0, null]);
      expect(world.hog.row).toBeGreaterThanOrEqual(2);
    }
    // Who presses as the eyes open meant to go before.
    put(world, 1, open + 0.08);
    expect(requestHop(world, 'up')).toBe('started');
  });

  it.each(PACES)('lets everyone by: who stops when it stirs is never blown, and who never stops is never hurt: %s', (pace) => {
    const { course } = dataOf('vallee');
    let met = 0;
    let blown = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, 260);
      for (let at = 1; at < 250; at++) {
        const row = world.rows[at];
        if (row.kind === 'meadow' || row.trap?.kind !== 'naps' || world.rows[at - 1].kind !== 'meadow') continue;
        met++;
        const lanes = world.rows.slice(at, at + 3) as Lane[];
        const [before, after] = [world.rows[at - 1], world.rows[at + 3]] as Meadow[];
        expect([lanes.every(({ trap }) => trap?.kind === 'naps'), after.kind]).toEqual([true, 'meadow']);
        for (const trail of parts(before)) {
          const plan = findCrossing({ ...before, trail }, lanes, after)!;
          expect(plan, `seed ${seed}, row ${at}`).not.toBeNull();
          // The plans know its eyes: none moves under them.
          let on = -1;
          plan.moves.forEach((move, i) => {
            if (move !== 'stay' && on >= 0) expect(isWatched(lanes[on], plan.start + i * PLAN_STEP), `seed ${seed}, row ${at}, move ${i}`).toBe(false);
            if (move === 'up') on++;
          });
        }
        const goal = entryColumns(after).find((column) => column > 1 && column < COLUMNS - 2) ?? -1;
        if (goal < 0) continue;
        for (const careful of [true, false]) for (let start = 0; start < 6; start += 0.7) {
          put(world, at, start, goal);
          Object.assign(world, { flight: null, giant: null });
          const { blown: known } = world.tally;
          let steps = 0;
          for (; steps < 60 * 30 && world.hog.row >= at && world.hog.row < at + 3; steps++) {
            const told = trapAhead(world);
            if (!careful || (told !== 'stir' && told !== 'gaze')) requestHop(world, 'up');
            run(world, STEP);
          }
          expect(world.end).toBeNull();
          if (careful) expect([world.hog.row, world.tally.blown - known]).toEqual([at + 3, 0]);
          else blown += world.tally.blown - known;
        }
      }
    }
    expect(met).toBeGreaterThan(20);
    expect(blown).toBeGreaterThan(20);
  });

  it.each(['pixels', 'doux'] as const)('shows in both views that it sleeps, stirs or looks, without any motion too, and says it: %s', (aspect) => {
    const data = dataOf('vallee');
    const { world, open, trap } = asleep(1);
    world.rows.push(...Array.from({ length: 20 }, () => ({ ...free })));
    const stage = createStage(world, () => 'herisson');
    const init = { data, trail: () => null, stage, texts: fr, record: 0 };
    const solid = createView3D(world, { ...init, look: aspect, hero: 'herisson', hat: null });
    const flat = createFlatView(world, { ...init, hero: () => 'herisson', hat: () => null, portraits: createPortraits() });
    for (let i = 0; i < 60; i++) solid.follow(0.1);
    const look = (time: number, still: boolean) => {
      put(world, 1, time);
      stage.look(still);
      const r3 = createRecordingRenderer3D({ ...meta.view, reducedMotion: still });
      const r = createRecordingRenderer({ ...meta.view, reducedMotion: still });
      flat.draw(r, 1, null);
      // Every shape: in the soft look its lids and its eyes have round corners, and are no plain boxes.
      return [JSON.stringify(r3.record({ render3d: solid.draw } as unknown as GameInstance).shapes()), JSON.stringify(r.calls)];
    };
    const moments = [open - trap.warn - 0.5, open - trap.warn / 2, open + trap.hot / 2];
    const told = moments.map((time) => { put(world, 1, time); return trapAhead(world); });
    expect(told).toEqual([null, 'stir', 'gaze']);
    for (const texts of [fr, en]) for (const key of ['stir', 'gaze'] as const) expect(texts.trapNow[key].length).toBeLessThanOrEqual(38);
    for (const view of [0, 1]) {
      expect(new Set(moments.map((time) => look(time, true)[view])).size).toBe(3);
      // Nothing moves by itself: the same picture a little later.
      for (const time of moments) expect(look(time + 0.1, true)[view]).toBe(look(time, true)[view]);
      expect(look(moments[1] + 0.05, false)[view]).not.toBe(look(moments[1], false)[view]);
    }
  });

  it('runs away for good from a giant that lands beside it, with all of its rows', () => {
    for (const row of [0, 1]) {
      const { world, trap } = asleep();
      world.rows.push({ ...free }, { ...free }, { ...free });
      put(world, row, 1);
      world.giant = { left: 5, time: 10, leaving: false };
      requestHop(world, 'up');
      run(world, 1);
      for (const at of [1, 2, 3]) {
        const lane = world.rows[at] as Lane;
        expect(isFlat(lane.trap!)).toBe(true);
        for (const { column } of trap.cells) expect(hopTarget(lane, column, 'up', world.time)).toBe(column);
      }
      world.giant = null;
      put(world, 2, opening(world.rows[1] as Lane) + 0.5);
      expect(requestHop(world, 'left')).toBe('started');
    }
  });
});

describe('the beetle of the desert', () => {
  /** The first, the second and the third time: every draw of a wall, with its yard. */
  const walls = (past: number) => Array.from({ length: 40 }, (_, seed) => makeTrap(createRandom(seed), 'mimes', { pace: 'calme', haste: 1, level: 0.5, gentle: past === 0, past }));
  const mimeOf = (world: World) => (world.rows[2] as Lane).trap!.mime!;
  const hop = (world: World, direction: 'up' | 'down' | 'left' | 'right') => {
    const did = requestHop(world, direction);
    run(world, 0.25);
    return did;
  };
  const inYard = (lanes: Lane[], x: number) => {
    const world = worldWith(...lanes);
    Object.assign(world.hog, { row: 1, x });
    return world;
  };

  it('takes the same step as the hero, the other way and at the same time, only in its yard, and gives way after one step at the first meeting', () => {
    for (const lanes of walls(0)) {
      const { column, stone } = lanes[1].trap!.mime!;
      expect(stone).toBe(-1);
      for (const [x, side] of [[column, 'right'], [column + 1, 'left']] as const) {
        const world = inYard(lanes, x);
        expect([requestHop(world, 'up'), trapAhead(world)]).toEqual(['blocked', 'mime']);
        run(world, 0.25);
        requestHop(world, side);
        // It sets off with the hero, before the landing.
        expect(mimeOf(world)).toMatchObject({ column: column + (side === 'right' ? -1 : 1), from: column, turned: world.time });
        run(world, 0.25);
        expect(trapAhead(world)).toBe('way');
        expect(hop(world, 'up')).toBe('started');
        const { column: led } = mimeOf(world);
        hop(world, 'up');
        hop(world, x > 4 ? 'left' : 'right');
        expect([world.hog.row, mimeOf(world).column, world.end]).toEqual([3, led, null]);
      }
    }
  });

  it('yawns and goes away with its wall after six hops against it, so that whoever presses at random goes by', () => {
    const counts: number[] = [];
    for (let round = 0; round < 200; round++) {
      const lanes = walls(round % 4)[round % 40];
      const { column } = lanes[1].trap!.mime!;
      const world = inYard(lanes, column + (round % 2));
      const random = createRandom(900 + round);
      let keys = 0;
      for (; world.hog.row < 3 && keys < 999; keys++) {
        const key = (['up', 'left', 'right', 'down'] as const)[Math.floor(random() * 4)];
        // What it does on the ground before the yard does not count.
        if (key !== 'down' || world.hog.row > 1) hop(world, key);
      }
      expect(world.end).toBeNull();
      counts.push(keys);
    }
    counts.sort((a, b) => a - b);
    expect(counts[100]).toBeLessThan(50);
    expect(counts[199]).toBeLessThan(250);

    const world = inYard(walls(0)[0], 0);
    // Five times against the wall, and once more: it says so, and there is nothing left of it.
    for (let i = 0; i < 5; i++) expect(hop(world, 'up')).toBe('blocked');
    expect(hop(world, 'up')).toBe('pushed');
    expect([trapAhead(world), isFlat((world.rows[2] as Lane).trap!)]).toEqual(['free', true]);
    for (let x = 0; x < COLUMNS; x++) expect(hopTarget(world.rows[2], x, 'up', world.time)).toBe(x);
    run(world, LEAVE);
    expect(trapAhead(world)).toBeNull();
    for (const texts of [fr, en]) for (const key of ['mime', 'way', 'free'] as const) expect(texts.trapNow[key].length).toBeLessThanOrEqual(38);
  });

  it('is led away long before it gives up by whoever tries one side, then the other', () => {
    let most = 0;
    for (const past of [0, 1, 2, 3]) for (const lanes of walls(past)) for (const start of [0, 1]) for (const first of [-1, 1]) {
      const { column } = lanes[1].trap!.mime!;
      const world = inYard(lanes, column + start);
      // It hops against the beetle whenever it is in front of the passage. Refused, it leaves by the other side than the last time.
      let [side, refused] = [-first, 0];
      for (let i = 0; i < 40; i++) {
        const { x } = world.hog;
        if (x === column || x === column + 1) {
          if (hop(world, 'up') === 'started') break;
          refused++;
          side = -side;
          hop(world, side > 0 ? 'right' : 'left');
        } else hop(world, x < column ? 'right' : 'left');
      }
      expect(world.hog.row, `passage ${column}, from ${start}, first ${first}`).toBe(2);
      most = Math.max(most, refused);
    }
    expect(most).toBeLessThanOrEqual(3);
  });

  it('never goes over its stone, nor out of the wall, however long one walks', () => {
    let stopped = 0;
    for (const past of [2, 3, 5]) for (const lanes of walls(past)) for (const [start, side] of [[0, 'right'], [LAST, 'left']] as const) {
      const world = inYard(lanes, start);
      for (let i = 0; i < LAST; i++) {
        const { column: before, stone } = mimeOf(world);
        expect(hop(world, side)).toBe('started');
        const { column } = mimeOf(world);
        expect([column, column + 1]).not.toContain(stone);
        expect([column >= 0, column + 1 <= LAST]).toEqual([true, true]);
        if (column === before && (side === 'right' ? column - 1 : column + 2) === stone) stopped++;
      }
    }
    expect(stopped).toBeGreaterThan(100);
  });

  it('is stopped by a stone on one side from the third meeting on, and there is a way on from every place of the two', () => {
    for (const past of [0, 1, 2, 5]) {
      const sides = new Set<number>();
      for (const lanes of walls(past)) {
        const { column, stone } = lanes[1].trap!.mime!;
        sides.add(Math.sign(stone - column) * (stone < 0 ? 0 : 1));
        const starts = Array.from({ length: COLUMNS }, (_, x) => inYard(lanes, x));
        const nameOf = (world: World) => `${world.hog.row} ${world.hog.x} ${mimeOf(world).column}`;
        const seen = new Map(starts.map((world) => [nameOf(world), world]));
        const from = new Map<string, string[]>();
        for (const [name, world] of seen) {
          for (const key of ['up', 'left', 'right'] as const) {
            const next = copy(world);
            if (next.hog.row !== 1 || hop(next, key) !== 'started') continue;
            const to = nameOf(next);
            from.set(to, [...(from.get(to) ?? []), name]);
            if (!seen.has(to)) seen.set(to, next);
          }
        }
        const good = [...seen.keys()].filter((name) => name.startsWith('2'));
        const back = new Set(good);
        for (const name of good) for (const one of from.get(name) ?? []) if (!back.has(one)) { back.add(one); good.push(one); }
        expect([...seen.keys()].filter((name) => !back.has(name)), `passage ${column}, stone ${stone}`).toEqual([]);
      }
      expect([...sides].sort()).toEqual(past < 2 ? [0] : [-1, 1]);
    }
  });
});
