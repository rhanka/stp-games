import { beforeEach, describe, expect, it } from 'vitest';
import type { GameInstance, SoundEffect } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, HELP_LIMIT, press, STEP, tap } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { placeWide } from '../../shell/placeBoard';
import { gateOf } from './chapters';
import { PRINTS } from './path';
import { piecesOf } from './pieces';
import { isOpen, progress, TRACE_TIME } from './progress';
import {
  COLUMNS, createWorld, type Crossing, cycleOf, type Direction, END_TIME, ensureRows, entryColumns, findCrossing, FLIGHT, GIANT, GOAL_ROW,
  HOP_TIME, hopTarget, HURRY_TIME, isOver, type Lane, type Meadow, openColumns, type Pace, PLAN_STEP, requestHop, SPRING_TIME, stepWorld, type World,
} from './rules';
import { createStage, HEIGHTS } from './stage';
import { en, fr } from './texts';
import { module, openWorlds } from './testing';
import { worldOf, WORLDS } from './worlds';

beforeEach(() => {
  openWorlds();
  progress.introduced = true;
});

const run = (world: World, seconds: number) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
};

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

/** Shortest side-step route on a meadow row; avoids springs unless the destination itself is allowed to be one. */
function meadowRoute(row: Meadow, from: number, column: number, allowSpring = false): Direction[] | undefined {
  const ways = new Map<number, Direction[]>([[from, []]]);
  for (const [x, way] of ways) {
    if (x === column) return way;
    for (const side of ['left', 'right'] as const) {
      const to = hopTarget(row, x, side);
      if (to === null || ways.has(to)) continue;
      if (to === row.spring && !(allowSpring && to === column)) continue;
      ways.set(to, [...way, side]);
    }
  }
  return ways.get(column);
}

/** Steps across a meadow row to `column`, staying off springs. */
function walkTo(game: GameInstance, mirror: World, column: number): void {
  const { act, wait } = acts(game, mirror);
  const route = meadowRoute(mirror.rows[mirror.hog.row] as Meadow, mirror.hog.x, column);
  expect(route, `no meadow route from ${mirror.hog.x} to ${column} on row ${mirror.hog.row}`).toBeDefined();
  for (const side of route!) {
    act(side);
    wait(PLAN_STEP);
  }
  expect(mirror.hog.x).toBe(column);
}

/** Wait up to the next fixed step at or after `plan.start` (never early: `findCrossing` keeps its margin after `start`). */
const untilStart = (plan: Crossing, [lane]: readonly Lane[], { time }: World): number => {
  const cyc = cycleOf(lane);
  const raw = (((plan.start - time) % cyc) + cyc) % cyc;
  return Math.ceil(raw / STEP) * STEP;
};

/** Plays Niveau 1 from row 0 to the finish with real inputs following the crossing plans. */
function playLevel(monde: string, pace: Pace, seed: number, vue: '2d' | '3d' = '2d', sound?: (effect: SoundEffect) => void, aspect: 'pixels' | 'doux' = 'pixels') {
  const game = module.create(createTestContext({ seed, meta: module.meta, options: { jeu: 'niveau-1', monde, rythme: pace, vue, aspect }, sound }));
  const mirror = createWorld(createRandom(seed), pace, worldOf(monde).course, 'balade', GOAL_ROW);
  const { act, wait } = acts(game, mirror);
  expect(game.hint!.value).toBe(fr.levelHint(GOAL_ROW));
  expect(game.score.value).toBe(0);
  expect(game.outcome.value).toBeNull();

  let sawFinishAhead = false;
  for (let guard = 0; mirror.hog.row < GOAL_ROW; guard++) {
    expect(guard, `${monde} ${pace} seed ${seed}: stuck before goal`).toBeLessThan(80);
    const from = mirror.hog.row;
    const before = { ...(mirror.rows[from] as Meadow), trail: mirror.hog.x };
    const end = mirror.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
    expect(end, `${monde} ${pace} seed ${seed}: no meadow before goal`).toBeGreaterThan(from);
    expect(end, `${monde} ${pace} seed ${seed}: lane crossed goal row`).toBeLessThanOrEqual(GOAL_ROW);
    const lanes = mirror.rows.slice(from + 1, end) as Lane[];
    const after = mirror.rows[end] as Meadow;
    if (lanes.length === 0) {
      const free = openColumns(before).filter((column) => !after.blocks[column] && column !== after.spring);
      walkTo(game, mirror, free.find((column) => entryColumns(after).includes(column)) ?? free[0]);
      if (end === GOAL_ROW && game.status.value === fr.finishAhead) sawFinishAhead = true;
      act('up');
      wait(PLAN_STEP);
    } else {
      const plan = findCrossing(before, lanes, after);
      expect(plan, `${monde} ${pace} seed ${seed} row ${from}`).not.toBeNull();
      walkTo(game, mirror, plan!.column);
      wait(untilStart(plan!, lanes, mirror));
      for (const move of plan!.moves) {
        if (move !== 'stay') act(move);
        wait(PLAN_STEP);
        if (mirror.hog.row === GOAL_ROW - 1 && !mirror.hog.hop && game.status.value === fr.finishAhead) sawFinishAhead = true;
      }
    }
    expect(mirror.hog.row, `${monde} ${pace} seed ${seed}`).toBe(end);
    if (end < GOAL_ROW) {
      expect(mirror.end, `${monde} ${pace} seed ${seed} row ${end}`).toBeNull();
      expect(game.outcome.value).toBeNull();
      expect(game.score.value).toBe(mirror.best);
    }
  }

  expect(mirror.hog.row).toBe(GOAL_ROW);
  expect(mirror.best).toBe(GOAL_ROW);
  expect(mirror.end?.cause).toBe('goal');
  expect(game.status.value).toBe(fr.goal);
  expect(game.score.value).toBe(GOAL_ROW);
  expect(game.outcome.value).toBeNull();
  return { game, mirror, sawFinishAhead };
}

describe('Niveau 1 scripted playthrough', () => {
  const SEEDS = 40;

  it.each(WORLDS.flatMap(({ id }) => [[id, 'calme'], [id, 'vif']] as const))(
    'reaches the finish by following crossing plans over many seeds: %s, %s',
    (monde, pace) => {
      let trapsMet = 0;
      let chaptersSeen = 0;
      let aheadSeen = 0;
      for (let seed = 1; seed <= SEEDS; seed++) {
        openWorlds();
        progress.introduced = true;
        const heard: SoundEffect[] = [];
        const { game, mirror, sawFinishAhead } = playLevel(monde, pace, seed, '2d', (effect) => heard.push(effect));
        if (sawFinishAhead) aheadSeen++;
        trapsMet = Math.max(trapsMet, mirror.met);
        chaptersSeen = Math.max(chaptersSeen, mirror.outline.chapters.length);

        expect(heard).toContain('bell');
        expect(heard).not.toContain('error');
        // Finish meadow is clear, with no gifts in the last 15 rows and no overshooting springs.
        const finish = mirror.rows[GOAL_ROW] as Meadow;
        expect(finish.kind).toBe('meadow');
        expect(finish.blocks.every((block) => block === 0)).toBe(true);
        expect([finish.spring, finish.lantern, finish.gift, finish.ice]).toEqual([-1, -1, undefined, false]);
        for (let row = Math.max(0, GOAL_ROW - FLIGHT.rows); row <= GOAL_ROW; row++) {
          const at = mirror.rows[row];
          if (at.kind === 'meadow') expect(at.gift, `${monde} ${pace} seed ${seed} row ${row}`).toBeUndefined();
        }
        const beforeFinish = mirror.rows[GOAL_ROW - 1];
        if (beforeFinish.kind === 'meadow') expect(beforeFinish.spring).toBe(-1);
        // No spring anywhere in the level can land beyond the finish.
        for (let row = 0; row <= GOAL_ROW; row++) {
          const at = mirror.rows[row];
          if (at.kind === 'meadow' && at.spring >= 0) expect(row + 2, `${monde} ${pace} seed ${seed} row ${row}`).toBeLessThanOrEqual(GOAL_ROW);
        }

        advance(game, END_TIME);
        run(mirror, END_TIME);
        expect(isOver(mirror)).toBe(true);
        expect(game.outcome.value).toMatchObject({ result: 'won', score: GOAL_ROW });
        expect(game.outcome.value!.message).toContain('Bravo, tu as franchi l’arrivée !');
        expect(game.outcome.value!.message).not.toMatch(/rangée|record/);
        game.dispose();
      }
      expect(trapsMet).toBeGreaterThanOrEqual(2);
      expect(chaptersSeen).toBeGreaterThanOrEqual(2);
      expect(aheadSeen).toBeGreaterThan(SEEDS / 2);
    },
    60_000,
  );

  it('reaches a level finish while taking natural springs and kites on the way, with no hand-placed rows', () => {
    // At row 24, every real world is still introducing its 3+ traps (DEBUTS[2]=22 -> isLearning blocks springs) and 24 - FLIGHT.rows < KITES.first.
    // On a longer goal (48) with the unmodified Jardin course, both natural springs and natural kites appear on the way to the finish.
    const CUSTOM_GOAL = 48;
    let springsTaken = 0;
    let springFinishes = 0;
    let kitesTaken = 0;
    for (const pace of ['calme', 'vif'] as const) {
      for (let seed = 1; seed <= 30; seed++) {
        const world = createWorld(createRandom(seed), pace, worldOf('jardin').course, 'balade', CUSTOM_GOAL);
        const step = (seconds: number) => run(world, seconds);

        for (let guard = 0; world.hog.row < CUSTOM_GOAL; guard++) {
          expect(guard, `jardin ${pace} seed ${seed}: stuck before goal ${CUSTOM_GOAL}`).toBeLessThan(160);
          while (world.hog.hop || world.flight) step(STEP);
          if (world.hog.row >= CUSTOM_GOAL) break;
          const from = world.hog.row;
          expect(world.rows[from].kind, `jardin ${pace} seed ${seed} row ${from}`).toBe('meadow');
          const before = { ...(world.rows[from] as Meadow), trail: world.hog.x };

          // Take a natural kite on the current meadow whenever reachable.
          const toKite = before.gift?.kind === 'kite' ? meadowRoute(before, world.hog.x, before.gift.column) : undefined;
          if (toKite && toKite.length > 0) {
            for (const side of toKite.slice(0, -1)) {
              requestHop(world, side);
              step(PLAN_STEP);
            }
            const beforeFlights = world.tally.flights;
            requestHop(world, toKite[toKite.length - 1]);
            for (let t = 0; t < 1200 && (world.hog.hop || world.flight); t++) step(STEP);
            expect(world.tally.flights, `jardin ${pace} seed ${seed} row ${from}`).toBeGreaterThan(beforeFlights);
            expect(world.hog.row).toBeLessThanOrEqual(CUSTOM_GOAL);
            continue;
          }

          // Take a natural spring on the current meadow whenever reachable.
          const toSpring = before.spring >= 0 ? meadowRoute(before, world.hog.x, before.spring, true) : undefined;
          if (toSpring && toSpring.length > 0) {
            for (const side of toSpring.slice(0, -1)) {
              requestHop(world, side);
              step(PLAN_STEP);
            }
            const beforeSprings = world.tally.springs;
            requestHop(world, toSpring[toSpring.length - 1]);
            for (let t = 0; t < 1200 && (world.hog.hop || world.flight); t++) step(STEP);
            expect(world.tally.springs, `jardin ${pace} seed ${seed} row ${from}`).toBeGreaterThan(beforeSprings);
            expect(world.hog.row).toBeLessThanOrEqual(CUSTOM_GOAL);
            if (world.hog.row === CUSTOM_GOAL) springFinishes++;
            continue;
          }

          const end = world.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
          const lanes = world.rows.slice(from + 1, end) as Lane[];
          const after = world.rows[end] as Meadow;
          if (lanes.length === 0) {
            // If the next meadow has a natural kite or spring directly reachable by hopping up, take it.
            const target = after.gift?.kind === 'kite' && !before.blocks[after.gift.column]
              ? after.gift.column
              : after.spring >= 0 && !before.blocks[after.spring] ? after.spring : -1;
            const direct = target >= 0 ? meadowRoute(before, world.hog.x, target) : undefined;
            if (direct) {
              for (const side of direct) {
                requestHop(world, side);
                step(PLAN_STEP);
              }
              const springsBefore = world.tally.springs;
              requestHop(world, 'up');
              for (let t = 0; t < 1200 && (world.hog.hop || world.flight); t++) step(STEP);
              expect(world.hog.row).toBeLessThanOrEqual(CUSTOM_GOAL);
              if (world.hog.row === CUSTOM_GOAL && world.tally.springs > springsBefore) springFinishes++;
              continue;
            }
            const free = openColumns(before).filter((column) => !after.blocks[column] && column !== after.spring);
            const route = meadowRoute(before, world.hog.x, free.find((column) => entryColumns(after).includes(column)) ?? free[0])!;
            for (const side of route) {
              requestHop(world, side);
              step(PLAN_STEP);
            }
            requestHop(world, 'up');
            for (let t = 0; t < 1200 && (world.hog.hop || world.flight); t++) step(STEP);
          } else {
            const plan = findCrossing(before, lanes, after)!;
            const route = meadowRoute(before, world.hog.x, plan.column)!;
            for (const side of route) {
              requestHop(world, side);
              step(PLAN_STEP);
            }
            step(untilStart(plan, lanes, world));
            const springsBefore = world.tally.springs;
            for (const move of plan.moves) {
              if (move !== 'stay') requestHop(world, move);
              step(PLAN_STEP);
            }
            for (let t = 0; t < 1200 && (world.hog.hop || world.flight); t++) step(STEP);
            if (world.hog.row === CUSTOM_GOAL && world.tally.springs > springsBefore) springFinishes++;
          }
        }

        springsTaken += world.tally.springs;
        kitesTaken += world.tally.flights;
        expect(world.hog.row).toBe(CUSTOM_GOAL);
        expect(world.best).toBe(CUSTOM_GOAL);
        expect(world.end?.cause).toBe('goal');
        step(END_TIME);
        expect(isOver(world)).toBe(true);
      }
    }
    expect(springsTaken).toBeGreaterThan(30);
    expect(springFinishes).toBeGreaterThan(0);
    expect(kitesTaken).toBeGreaterThan(10);
  }, 60_000);
});

describe('Niveau 1 rules and finish guards', () => {
  it('keeps balade as the default and completely unchanged', () => {
    const gameOption = module.meta.options!.find(({ id }) => id === 'jeu')!;
    expect(gameOption.default).toBe('balade');
    expect(gameOption.choices.map(({ value }) => value)).toEqual(['balade', 'niveau-1', 'geant']);

    let laneAt24 = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const world = createWorld(createRandom(seed), 'vif', worldOf('jardin').course);
      expect(world.goal).toBeNull();
      ensureRows(world, 40);
      if (world.rows[GOAL_ROW].kind !== 'meadow') laneAt24++;
    }
    expect(laneAt24).toBeGreaterThan(0);
  });

  it('truncates natural chapters at the goal row and ignores rows beyond', () => {
    for (const { id, course } of WORLDS) {
      const world = createWorld(createRandom(5), 'vif', course, 'balade', GOAL_ROW);
      ensureRows(world, 50);
      expect(world.rows[GOAL_ROW].kind).toBe('meadow');
      for (const chapter of world.outline.chapters) expect(chapter.from, id).toBeLessThan(GOAL_ROW);
      for (let row = GOAL_ROW; row < world.rows.length; row++) {
        const at = world.rows[row];
        expect(at.kind, `${id} row ${row}`).toBe('meadow');
        if (at.kind === 'meadow') expect([at.spring, at.lantern, at.gift]).toEqual([-1, -1, undefined]);
      }
    }
  });

  it('places no kite and no seed gift in the last 15 rows even on a longer custom level', () => {
    const customGoal = 60;
    let giftsBefore = 0;
    for (const { course, id } of WORLDS) {
      for (let seed = 1; seed <= 12; seed++) {
        const world = createWorld(createRandom(seed), 'calme', course, 'balade', customGoal);
        ensureRows(world, customGoal + 10);
        for (let row = 0; row <= customGoal; row++) {
          const at = world.rows[row];
          if (at.kind !== 'meadow' || !at.gift) continue;
          expect(row, `${id} seed ${seed} gift at ${row}`).toBeLessThan(customGoal - FLIGHT.rows);
          giftsBefore++;
        }
      }
    }
    expect(giftsBefore).toBeGreaterThan(20);
  });

  it('prevents a spring from jumping past the finish without ending the level', () => {
    // Natural distance (row 22 -> row 24) and forced adjacent spring (row 23 -> clamped to row 24).
    for (const from of [GOAL_ROW - 2, GOAL_ROW - 1]) {
      const world = createWorld(createRandom(3), 'calme', worldOf('jardin').course, 'balade', GOAL_ROW);
      ensureRows(world, GOAL_ROW + 10);
      world.rows[from] = { kind: 'meadow', blocks: Array(COLUMNS).fill(0), trail: 4, ice: false, spring: 5, lantern: -1 };
      Object.assign(world.hog, { row: from, x: 4, hop: null, next: null });
      requestHop(world, 'right');
      run(world, HOP_TIME + SPRING_TIME + STEP);
      expect(world.hog.row).toBe(GOAL_ROW);
      expect(world.best).toBe(GOAL_ROW);
      expect(world.end?.cause).toBe('goal');
    }
  });

  it('prevents a kite flight from jumping past the finish without ending the level', () => {
    for (const from of [15, GOAL_ROW - 2]) {
      const world = createWorld(createRandom(4), 'calme', worldOf('jardin').course, 'balade', GOAL_ROW);
      ensureRows(world, GOAL_ROW + 10);
      world.rows[from] = { kind: 'meadow', blocks: Array(COLUMNS).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: { kind: 'kite', column: 5 } };
      Object.assign(world.hog, { row: from, x: 4, hop: null, next: null });
      requestHop(world, 'right');
      while (!world.flight) stepWorld(world, STEP);
      expect(world.flight.toRow).toBe(GOAL_ROW);
      while (world.flight) stepWorld(world, STEP);
      expect(world.hog.row).toBe(GOAL_ROW);
      expect(world.best).toBe(GOAL_ROW);
      expect(world.end?.cause).toBe('goal');
    }
  });

  it('prevents a giant hop or final leap from jumping past the finish without ending the level', () => {
    // Giant hopping up from row 23 (would land on 25 without clamp).
    const hopping = createWorld(createRandom(2), 'vif', worldOf('jardin').course, 'balade', GOAL_ROW);
    ensureRows(hopping, GOAL_ROW + 10);
    hopping.rows[GOAL_ROW - 1] = { kind: 'meadow', blocks: Array(COLUMNS).fill(0), trail: 4, ice: false, spring: -1, lantern: -1, gift: { kind: 'seed', column: 5 } };
    Object.assign(hopping.hog, { row: GOAL_ROW - 1, x: 4, hop: null, next: null });
    requestHop(hopping, 'right');
    while (!hopping.giant) stepWorld(hopping, STEP);
    requestHop(hopping, 'up');
    run(hopping, GIANT.hop + STEP);
    expect(hopping.hog.row).toBe(GOAL_ROW);
    expect(hopping.best).toBe(GOAL_ROW);
    expect(hopping.giant).toBeNull();
    expect(hopping.end?.cause).toBe('goal');

    // Giant timer expiring on a lane at row 23: leave() leaps onto row 24 and ends the level cleanly.
    const leaving = createWorld(createRandom(7), 'vif', worldOf('port').course, 'balade', GOAL_ROW);
    ensureRows(leaving, GOAL_ROW + 10);
    leaving.rows[GOAL_ROW - 1] = { kind: 'path', velocity: 1, loop: 14, items: [], ice: false, belt: false, haste: 1 };
    Object.assign(leaving.hog, { row: GOAL_ROW - 1, x: 4, hop: null, next: null });
    leaving.giant = { left: 0.05, time: GIANT.time, leaving: false };
    leaving.tally.hops = 1;
    run(leaving, GIANT.leap + 0.2);
    expect(leaving.hog.row).toBe(GOAL_ROW);
    expect(leaving.best).toBe(GOAL_ROW);
    expect(leaving.giant).toBeNull();
    expect(leaving.end?.cause).toBe('goal');
  });

  it('ends gently as finished when bumped before the finish, and allows hurrying the win animation', () => {
    const heard: SoundEffect[] = [];
    const lost = module.create(createTestContext({ seed: 1, meta: module.meta, options: { jeu: 'niveau-1', vue: '2d' }, sound: (effect) => heard.push(effect) }));
    press(lost, 'up');
    advance(lost, 0.4);
    press(lost, 'up');
    advance(lost, 25);
    expect(lost.outcome.value?.result).toBe('finished');
    expect(lost.outcome.value!.score).toBeLessThan(GOAL_ROW);
    expect(heard).toContain('error');
    lost.dispose();

    const { game } = playLevel('jardin', 'calme', 1, '2d');
    advance(game, HURRY_TIME + 0.05);
    expect(game.outcome.value).toBeNull();
    tap(game, 180, 200);
    advance(game, STEP);
    expect(game.outcome.value).toMatchObject({ result: 'won', score: GOAL_ROW });
    game.dispose();
  });

  it('does not write the balade record, row footprints, row unlocks or record ribbon after a Niveau 1 win', () => {
    // Port is open from the start and unlocks Pieuvre at row 20 in balade; Niveau 1 must not trigger it.
    progress.erase();
    progress.introduced = true;
    const { game, mirror } = playLevel('port', 'calme', 1, '2d');
    advance(game, END_TIME);
    run(mirror, END_TIME);
    expect(game.outcome.value).toMatchObject({ result: 'won', score: GOAL_ROW });
    expect(mirror.time).toBeGreaterThanOrEqual(TRACE_TIME);
    game.dispose();

    // Balade record and row-unlock hero stay untouched; footprints include only gathered lanterns and any finished missions, never rows.
    expect(progress.current.best.port).toBe(0);
    expect(isOpen(progress.current, 'pieuvre')).toBe(false);
    expect(progress.current.lanterns).toBe(mirror.tally.lanterns);
    expect(progress.current.prints).toBe(mirror.tally.lanterns * PRINTS.lantern + progress.current.missions.done * PRINTS.mission);

    // An existing lower balade record stays unchanged after winning Niveau 1.
    progress.add({ world: 'jardin', row: 10, lanterns: 0, prints: 0 });
    const printsBefore = progress.current.prints;
    const missionsBefore = progress.current.missions.done;
    const garden = playLevel('jardin', 'calme', 1, '2d');
    advance(garden.game, END_TIME);
    run(garden.mirror, END_TIME);
    garden.game.dispose();
    expect(progress.current.best.jardin).toBe(10);
    expect(mirror.tally.lanterns + garden.mirror.tally.lanterns).toBeGreaterThan(0);
    expect(progress.current.prints - printsBefore).toBe(
      garden.mirror.tally.lanterns * PRINTS.lantern + (progress.current.missions.done - missionsBefore) * PRINTS.mission,
    );

    // Starting a balade in port afterwards shows no record ribbon or label at row 24 in 2D or 3D.
    const checkBaladeAt24 = (vue: '2d' | '3d') => {
      const balade = module.create(createTestContext({ seed: 1, meta: module.meta, options: { jeu: 'balade', monde: 'port', rythme: 'calme', vue } }));
      const m = createWorld(createRandom(1), 'calme', worldOf('port').course, 'balade', null);
      const { act, wait } = acts(balade, m);
      for (let guard = 0; m.hog.row < GOAL_ROW - 2; guard++) {
        expect(guard).toBeLessThan(80);
        const from = m.hog.row;
        const before = { ...(m.rows[from] as Meadow), trail: m.hog.x };
        const end = m.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
        const lanes = m.rows.slice(from + 1, end) as Lane[];
        const after = m.rows[end] as Meadow;
        if (lanes.length === 0) {
          const free = openColumns(before).filter((column) => !after.blocks[column] && column !== after.spring);
          walkTo(balade, m, free.find((column) => entryColumns(after).includes(column)) ?? free[0]);
          act('up');
          wait(PLAN_STEP);
        } else {
          const plan = findCrossing(before, lanes, after)!;
          walkTo(balade, m, plan.column);
          wait(untilStart(plan, lanes, m));
          for (const move of plan.moves) {
            if (move !== 'stay') act(move);
            wait(PLAN_STEP);
          }
        }
      }
      const r3 = vue === '3d' ? createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(balade) : null;
      const r = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
      balade.render(r);
      balade.dispose();
      return { texts: r.texts(), ribbon3d: r3 ? r3.shapes().filter(({ position: [, , z] }) => Math.abs(z + (GOAL_ROW + 0.5)) < 0.01).length : 0 };
    };

    for (const vue of ['2d', '3d'] as const) {
      const clean = checkBaladeAt24(vue);
      expect(clean.texts, vue).not.toContain(fr.record(GOAL_ROW));
      if (vue === '3d') expect(clean.ribbon3d).toBe(0);
    }

    // Control: when a real balade record of 24 exists, the ribbon and label appear in both views.
    progress.add({ world: 'port', row: GOAL_ROW, lanterns: 0, prints: 0 });
    for (const vue of ['2d', '3d'] as const) {
      const withRecord = checkBaladeAt24(vue);
      expect(withRecord.texts, vue).toContain(fr.record(GOAL_ROW));
      if (vue === '3d') expect(withRecord.ribbon3d).toBeGreaterThanOrEqual(20);
    }
  });
});

describe('Niveau 1 views, stage and texts', () => {
  it('draws the finish arch, upright celebration, no milestone past 24, and matches reduced motion in 2D and 3D', () => {
    progress.add({ world: 'jardin', row: GOAL_ROW, lanterns: 0 });
    for (const vue of ['2d', '3d'] as const) {
      for (const aspect of vue === '3d' ? (['pixels', 'doux'] as const) : (['pixels'] as const)) {
        const { game, mirror } = playLevel('jardin', 'calme', 3, vue, undefined, aspect);
        const r = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
        if (vue === '3d') {
          const r3 = createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(game);
          const { triangles, drawCalls } = r3.stats();
          expect(triangles, aspect).toBeLessThan(aspect === 'doux' ? 49_000 : 33_000);
          expect(drawCalls, aspect).toBeLessThan(200);
          if (aspect === 'pixels') expect(r3.batches.filter(({ shape, count }) => count > 0 && ['bevelBox', 'roundedBox', 'sphere', 'cone'].includes(shape))).toEqual([]);
          // Finish arch posts and pennants stand at z = -(GOAL_ROW + 0.44).
          expect(r3.shapes().filter(({ position: [, , z] }) => Math.abs(z + (GOAL_ROW + 0.44)) < 0.01).length).toBeGreaterThanOrEqual(30);
        }
        game.render(r);
        // No milestone beyond row 24, and no record label colliding with the finish row.
        expect(r.texts()).not.toContain('30');
        expect(r.texts()).not.toContain(fr.record(GOAL_ROW));
        // In 2D, finish arch and meadow draw gold + checkered squares, never chapter-gate pennants.
        if (vue === '2d') {
          const { gold, line, text } = piecesOf(r.theme);
          const sameColor = (a: unknown, b: readonly number[]) => Array.isArray(a) && b.every((v, i) => Math.abs((a[i] as number) - v) < 1e-4);
          expect(r.calls.filter(({ method, args }) => method === 'rect' && sameColor(args[4], line)).length).toBeGreaterThanOrEqual(30);
          expect(r.calls.filter(({ method, args }) => method === 'rect' && sameColor(args[4], text)).length).toBeGreaterThanOrEqual(30);
          expect(r.calls.filter(({ method, args }) => method === 'rect' && sameColor(args[4], gold)).length).toBeGreaterThanOrEqual(5);
        }

        // Still picture equals the picture after the celebration finishes.
        const still2d = JSON.stringify(r.calls);
        const still3d = vue === '3d' ? JSON.stringify(createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(game).shapes()) : null;
        advance(game, END_TIME);
        const afterStill2d = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
        if (vue === '3d') {
          const end3d = createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(game);
          expect(JSON.stringify(end3d.shapes())).toBe(still3d);
        }
        game.render(afterStill2d);
        expect(JSON.stringify(afterStill2d.calls)).toBe(still2d);
        // In 2D, no rotated hero sprite on a goal win (hero stands upright, does not roll over).
        if (vue === '2d') {
          const end2d = createRecordingRenderer({ ...module.meta.view, reducedMotion: false });
          game.render(end2d);
          const rotated = end2d.calls.filter(({ method, args }) => method === 'rect' && (args[5] as { rotation?: number } | undefined)?.rotation);
          expect(rotated).toEqual([]);
        }
        expect(mirror.end?.cause).toBe('goal');
        game.dispose();
      }
    }
  });

  it('draws the 3D finish arch within budget in every world', () => {
    for (const { id } of WORLDS) {
      openWorlds();
      progress.introduced = true;
      const { game, mirror } = playLevel(id, 'vif', 2, '3d', undefined, 'pixels');
      const r3 = createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(game);
      const { triangles, drawCalls } = r3.stats();
      expect(triangles, id).toBeLessThan(33_000);
      expect(drawCalls, id).toBeLessThan(200);
      expect(r3.shapes().filter(({ position: [, , z] }) => Math.abs(z + (GOAL_ROW + 0.44)) < 0.01).length, id).toBeGreaterThanOrEqual(45);
      // Even on the zoomed slanted full-screen camera, the checkered arch banner and finish meadow project on screen at the hero's column.
      const at: MutableVec3 = [0, 0, 0];
      for (const [y, z] of [[HEIGHTS.meadow, -GOAL_ROW], [2.34, -(GOAL_ROW + 0.44)]] as const) {
        expect(project(r3.camera!, mirror.hog.x, y, z, at), `${id} (${y}, ${z})`).toBe(true);
        expect(at[1], id).toBeGreaterThan(0);
        expect(at[1], id).toBeLessThan(module.meta.view.height);
      }
      game.dispose();
    }
  });

  it('draws the finish arch and finish meadow unmistakably unlike a chapter gate, upright and flat, in 2D and 3D', () => {
    const sameColor = (a: unknown, b: readonly number[]) => Array.isArray(a) && b.every((v, i) => Math.abs((a[i] as number) - v) < 1e-4);
    const shapes = [
      { label: 'upright', shape: { ...module.meta.view, wide: false, over: { left: 0, right: 0 } } },
      { label: 'flat-tablet', shape: placeWide({ width: 1256, height: 776 }, module.meta.wide!.height).shape },
      { label: 'flat-phone', shape: placeWide({ width: 616, height: 336 }, module.meta.wide!.height).shape },
    ] as const;

    const advanceTo = (game: GameInstance, mirror: World, targetRow: number) => {
      const { act, wait } = acts(game, mirror);
      for (let guard = 0; mirror.hog.row < targetRow; guard++) {
        expect(guard).toBeLessThan(80);
        const from = mirror.hog.row;
        const before = { ...(mirror.rows[from] as Meadow), trail: mirror.hog.x };
        const end = mirror.rows.findIndex((row, i) => i > from && row.kind === 'meadow');
        const lanes = mirror.rows.slice(from + 1, end) as Lane[];
        const after = mirror.rows[end] as Meadow;
        if (lanes.length === 0) {
          const free = openColumns(before).filter((column) => !after.blocks[column] && column !== after.spring);
          walkTo(game, mirror, free.find((column) => entryColumns(after).includes(column)) ?? free[0]);
          act('up');
          wait(PLAN_STEP);
        } else {
          const plan = findCrossing(before, lanes, after)!;
          walkTo(game, mirror, plan.column);
          wait(untilStart(plan, lanes, mirror));
          for (const move of plan.moves) {
            if (move !== 'stay') act(move);
            wait(PLAN_STEP);
          }
        }
      }
    };

    for (const { label, shape } of shapes) {
      for (const vue of ['2d', '3d'] as const) {
        for (const aspect of vue === '3d' ? (['pixels', 'doux'] as const) : (['pixels'] as const)) {
          const tag = `${label} ${vue} ${aspect}`;
          const game = module.create(createTestContext({ seed: 3, meta: module.meta, options: { jeu: 'niveau-1', monde: 'jardin', rythme: 'calme', vue, aspect } }));
          const mirror = createWorld(createRandom(3), 'calme', worldOf('jardin').course, 'balade', GOAL_ROW);
          if (shape.wide) game.fit!(shape);
          ensureRows(mirror, GOAL_ROW + 10);
          const effort = mirror.outline.chapters.find(({ idea }) => idea !== 'calm')!;
          const first = mirror.rows[effort.from];
          const gateRow = gateOf(effort, first.kind === 'meadow' ? undefined : first.trap?.kind);
          expect(gateRow, tag).toBeGreaterThan(0);
          expect(gateRow, tag).toBeLessThan(GOAL_ROW - 6);

          // Reach the chapter gate while the finish is still out of sight.
          advanceTo(game, mirror, gateRow);
          const gate2d = createRecordingRenderer({ ...shape, reducedMotion: true });
          const gate3d = vue === '3d' ? createRecordingRenderer3D({ ...shape, reducedMotion: true }).record(game) : null;
          game.render(gate2d);

          // Continue to the finish arch and meadow (chapter gate is now behind).
          advanceTo(game, mirror, GOAL_ROW);
          const finish2d = createRecordingRenderer({ ...shape, reducedMotion: true });
          const finish3d = vue === '3d' ? createRecordingRenderer3D({ ...shape, reducedMotion: true }).record(game) : null;
          game.render(finish2d);

          const { gold, line, text } = piecesOf(gate2d.theme);
          if (vue === '2d') {
            const countRects = (r: ReturnType<typeof createRecordingRenderer>, color: readonly number[]) =>
              r.calls.filter(({ method, args }) => method === 'rect' && sameColor(args[4], color)).length;
            // Chapter gate uses vivid[2]/vivid[3] pennants and no checkered finish line.
            const gatePennants = countRects(gate2d, gate2d.theme.vivid[2]) + countRects(gate2d, gate2d.theme.vivid[3]);
            expect(gatePennants, tag).toBeGreaterThanOrEqual(20);
            expect(countRects(gate2d, line), tag).toBe(0);

            // Finish arch + finish meadow use gold + high-contrast checkers across the path, with zero chapter pennants.
            const finishPennants = countRects(finish2d, finish2d.theme.vivid[2]) + countRects(finish2d, finish2d.theme.vivid[3]);
            expect(finishPennants, tag).toBe(0);
            const rectCalls = (r: ReturnType<typeof createRecordingRenderer>, color: readonly number[]) =>
              r.calls.filter((call): call is Extract<typeof call, { method: 'rect' }> => call.method === 'rect' && sameColor(call.args[4], color));
            const finishLight = rectCalls(finish2d, line);
            const finishDark = rectCalls(finish2d, text);
            expect(finishLight.length, tag).toBeGreaterThanOrEqual(34);
            expect(finishDark.length, tag).toBeGreaterThanOrEqual(34);
            expect(countRects(finish2d, gold), tag).toBeGreaterThanOrEqual(5);
            // Finish arch and carpet stay inside the visible canvas horizontally.
            for (const { args: [x, y, w, h] } of [...finishLight, ...finishDark]) {
              expect(x, tag).toBeGreaterThanOrEqual(-1);
              expect(x + w, tag).toBeLessThanOrEqual(shape.width + 1);
              expect(y + h, tag).toBeGreaterThan(0);
              expect(y, tag).toBeLessThan(shape.height);
            }
          } else {
            const gateArch = gate3d!.shapes().filter(({ position: [, , z] }) => Math.abs(z + (gateRow + 0.44)) < 0.01);
            const finishArch = finish3d!.shapes().filter(({ position: [, , z] }) => Math.abs(z + (GOAL_ROW + 0.44)) < 0.01);
            const maxTop = (list: typeof gateArch) => Math.max(...list.map(({ position: [, y], size: [, h] }) => y + h / 2));

            // Finish arch is noticeably taller and thicker than a chapter gate, with checkered banner and zero chapter pennants.
            expect(maxTop(gateArch), tag).toBeLessThan(1.85);
            expect(maxTop(finishArch), tag).toBeGreaterThan(2.5);
            expect(gateArch.filter(({ color }) => sameColor(color, gate2d.theme.vivid[2]) || sameColor(color, gate2d.theme.vivid[3])).length, tag).toBeGreaterThanOrEqual(20);
            expect(finishArch.filter(({ color }) => sameColor(color, gate2d.theme.vivid[2]) || sameColor(color, gate2d.theme.vivid[3])).length, tag).toBe(0);
            expect(finishArch.filter(({ color, position: [, y] }) => y > 1.8 && sameColor(color, line)).length, tag).toBe(COLUMNS * 2);
            expect(finishArch.filter(({ color, position: [, y] }) => y > 1.8 && sameColor(color, text)).length, tag).toBe(COLUMNS * 2);
            expect(finishArch.some(({ color, size: [w, h] }) => sameColor(color, gold) && w >= 0.2 && h >= 1.9), tag).toBe(true);

            // Finish meadow itself has a gold base and 36 checkered carpet squares, unlike the chapter gate's meadow.
            const meadowAt = (r3: NonNullable<typeof gate3d>, row: number) => r3.shapes().filter(({ position: [, y, z] }) => Math.abs(z + row) < 0.4 && y <= HEIGHTS.meadow + 0.05);
            const gateMeadow = meadowAt(gate3d!, gateRow);
            const finishMeadow = meadowAt(finish3d!, GOAL_ROW);
            expect(gateMeadow.filter(({ color }) => sameColor(color, line)).length, tag).toBe(0);
            expect(finishMeadow.some(({ color, size: [w] }) => sameColor(color, gold) && w === COLUMNS), tag).toBe(true);
            expect(finishMeadow.filter(({ color }) => sameColor(color, line)).length, tag).toBe(COLUMNS * 2);
            expect(finishMeadow.filter(({ color }) => sameColor(color, text)).length, tag).toBe(COLUMNS * 2);

            // Both finish meadow and arch crest project inside the visible screen, upright and flat.
            const at: MutableVec3 = [0, 0, 0];
            for (const [y, z] of [[HEIGHTS.meadow, -GOAL_ROW], [2.62, -(GOAL_ROW + 0.44)]] as const) {
              expect(project(finish3d!.camera!, 4, y, z, at), `${tag} (${y}, ${z})`).toBe(true);
              expect(at[0], tag).toBeGreaterThan(0);
              expect(at[0], tag).toBeLessThan(shape.width);
              expect(at[1], tag).toBeGreaterThan(0);
              expect(at[1], tag).toBeLessThan(shape.height);
            }

            // Triangle and draw-call budgets still hold in both upright and flat layouts.
            const { triangles, drawCalls } = finish3d!.stats();
            expect(triangles, tag).toBeLessThan(aspect === 'doux' ? 58_000 : 33_000);
            expect(drawCalls, tag).toBeLessThan(200);
            if (aspect === 'pixels') expect(finish3d!.batches.filter(({ shape: s, count }) => count > 0 && ['bevelBox', 'roundedBox', 'sphere', 'cone'].includes(s)), tag).toEqual([]);
          }
          game.dispose();
        }
      }
    }
  });

  it('celebrates with stars on the finish meadow without pushing the hero backwards', () => {
    const world = createWorld(createRandom(1), 'calme', worldOf('jardin').course, 'balade', GOAL_ROW);
    ensureRows(world, GOAL_ROW + 10);
    const stage = createStage(world, () => 'lapin');
    Object.assign(world.hog, { row: GOAL_ROW - 1, x: 4, hop: null });
    world.rows[GOAL_ROW - 1] = { kind: 'meadow', blocks: Array(COLUMNS).fill(0), trail: 4, ice: false, spring: -1, lantern: -1 };
    requestHop(world, 'up');
    let stars = 0;
    for (let i = 0; i < 40; i++) {
      stepWorld(world, STEP);
      stage.update(STEP);
      stage.effects.each((kind) => { if (kind === 'star') stars++; });
    }
    stage.look(false);
    expect(world.end?.cause).toBe('goal');
    expect(stage.moment.won).toBe(true);
    expect(stage.place.row).toBe(GOAL_ROW);
    expect(stage.place.x).toBe(4);
    expect(stars).toBeGreaterThan(0);
  });

  it('draws a static celebration mark on a goal win when motion is reduced in 2D and 3D', () => {
    const sameColor = (a: unknown, b: readonly number[]) => Array.isArray(a) && b.every((v, i) => Math.abs((a[i] as number) - v) < 1e-4);
    const starColor = [1, 0xf0 / 255, 0xa0 / 255, 1] as const;
    const shapes = [
      { label: 'upright', shape: { ...module.meta.view, wide: false, over: { left: 0, right: 0 } } },
      { label: 'flat', shape: placeWide({ width: 1256, height: 776 }, module.meta.wide!.height).shape },
    ] as const;

    for (const { label, shape } of shapes) {
      for (const vue of ['2d', '3d'] as const) {
        for (const aspect of vue === '3d' ? (['pixels', 'doux'] as const) : (['pixels'] as const)) {
          const tag = `${label} ${vue} ${aspect}`;
          const { game, mirror } = playLevel('jardin', 'calme', 3, vue, undefined, aspect);
          if (shape.wide) game.fit!(shape);
          const r = createRecordingRenderer({ ...shape, reducedMotion: true });
          const r3 = vue === '3d' ? createRecordingRenderer3D({ ...shape, reducedMotion: true }).record(game) : null;
          game.render(r);
          const { gold } = piecesOf(r.theme);

          if (vue === '2d') {
            // Fixed golden ring around feet + 5 static star crosses (10 star rects beyond the arch finials/crest).
            expect(r.calls.some(({ method, args }) => method === 'circle' && sameColor(args[3], gold)), tag).toBe(true);
            const starRects = r.calls.filter(({ method, args }) => method === 'rect' && sameColor(args[4], starColor));
            expect(starRects.length, tag).toBeGreaterThanOrEqual(14);
          } else {
            const atHero = r3!.shapes().filter(({ position: [x, , z] }) => Math.abs(x - mirror.hog.x) <= 1.1 && Math.abs(z + GOAL_ROW) <= 0.8);
            const ringBars = atHero.filter(({ position: [, y], color }) => Math.abs(y - (HEIGHTS.meadow + 0.025)) < 0.02 && sameColor(color, gold));
            const starBoxes = atHero.filter(({ position: [, y], color }) => y >= 0.7 && y <= 2.0 && sameColor(color, starColor));
            expect(ringBars.length, tag).toBe(4);
            expect(starBoxes.length, tag).toBe(10);
            if (aspect === 'pixels') expect(r3!.batches.filter(({ shape: s, count }) => count > 0 && ['bevelBox', 'roundedBox', 'sphere', 'cone'].includes(s)), tag).toEqual([]);
          }

          // Completely static throughout the celebration (and in 3D / upright 2D, all the way to END_TIME; in wide 2D, pad hides at isOver).
          const still2d = JSON.stringify(r.calls);
          const still3d = r3 ? JSON.stringify(r3.shapes()) : null;
          advance(game, END_TIME / 2);
          const mid2d = createRecordingRenderer({ ...shape, reducedMotion: true });
          const mid3d = vue === '3d' ? createRecordingRenderer3D({ ...shape, reducedMotion: true }).record(game) : null;
          game.render(mid2d);
          expect(JSON.stringify(mid2d.calls), `${tag} mid`).toBe(still2d);
          if (vue === '3d') expect(JSON.stringify(mid3d!.shapes()), `${tag} mid`).toBe(still3d);
          advance(game, END_TIME);
          const after2d = createRecordingRenderer({ ...shape, reducedMotion: true });
          const after3d = vue === '3d' ? createRecordingRenderer3D({ ...shape, reducedMotion: true }).record(game) : null;
          game.render(after2d);
          if (!shape.wide) expect(JSON.stringify(after2d.calls), tag).toBe(still2d);
          if (vue === '3d') expect(JSON.stringify(after3d!.shapes()), tag).toBe(still3d);
          game.dispose();
        }
      }
    }

    // Negative control: a loss before the finish draws no static golden win ring in 2D or 3D under reduced motion.
    for (const vue of ['2d', '3d'] as const) {
      const lost = module.create(createTestContext({ seed: 1, meta: module.meta, options: { jeu: 'niveau-1', vue } }));
      press(lost, 'up');
      advance(lost, 0.4);
      press(lost, 'up');
      advance(lost, 25);
      expect(lost.outcome.value?.result).toBe('finished');
      const r = createRecordingRenderer({ ...module.meta.view, reducedMotion: true });
      const r3 = vue === '3d' ? createRecordingRenderer3D({ ...module.meta.view, reducedMotion: true }).record(lost) : null;
      lost.render(r);
      const { gold } = piecesOf(r.theme);
      if (vue === '2d') expect(r.calls.some(({ method, args }) => method === 'circle' && sameColor(args[3], gold))).toBe(false);
      else expect(r3!.shapes().filter(({ position: [, y], color }) => Math.abs(y - (HEIGHTS.meadow + 0.025)) < 0.02 && sameColor(color, gold))).toEqual([]);
      lost.dispose();
    }
  });

  it('fits every French and English text within site limits with no French faults', () => {
    for (const texts of [fr, en]) {
      expect(texts.games['niveau-1'].length).toBeLessThanOrEqual(11);
      expect(texts.goal.length).toBeLessThanOrEqual(38);
      expect(texts.finishAhead.length).toBeLessThanOrEqual(38);
      expect(texts.levelHint(GOAL_ROW).length).toBeLessThanOrEqual(HELP_LIMIT);
      expect(texts.outcome({ won: true, splash: false, moved: true, lanterns: 2, record: null, opened: [], next: null }).trim()).not.toBe('');
    }
    expect(frenchFaults([
      fr.games['niveau-1'], fr.goal, fr.finishAhead, fr.levelHint(GOAL_ROW),
      fr.outcome({ won: true, splash: false, moved: true, lanterns: 2, record: null, opened: [], next: null }),
    ])).toEqual([]);
  });
});
