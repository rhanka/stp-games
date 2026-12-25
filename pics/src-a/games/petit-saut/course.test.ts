import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { EFFORTS, type Idea } from './chapters';
import {
  COLUMNS, type Course, createWorld, cycleOf, ensureRows, entryColumns, findCrossing, HOP_TIME, itemX, type Lane, type Meadow, openColumns, type Pace, parts, type Row,
  SPRING_TIME, stepWorld, type World,
} from './rules';
import { WORLDS } from './worlds';
import { beffroi } from './worlds/beffroi';

const run = (world: World, seconds: number) => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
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

describe.each([...WORLDS.map((data) => [data.id, data.course] as const), ['beffroi', beffroi.course] as const])('generated course: %s', (_, course) => {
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
        if (row.beat) {
          const beats = cycleOf(row) / row.beat.period;
          expect(beats).toBeCloseTo(Math.round(beats), 9);
        } else {
          const turns = (row.velocity * cycleOf(row)) / row.loop;
          expect(turns).toBeCloseTo(Math.round(turns), 9);
        }
        expect(Math.abs(row.velocity)).toBeLessThanOrEqual(3 * row.haste + 1e-9);
        for (const item of row.items) {
          if (item.dive) expect(cycleOf(row) / item.dive.period).toBeCloseTo(Math.round(cycleOf(row) / item.dive.period), 9);
          // What does not move never wraps: a gutter can be long.
          if (row.velocity !== 0) {
            expect(-3 + item.size / 2).toBeLessThan(-0.5);
            expect(row.loop - 3 - item.size / 2).toBeGreaterThan(COLUMNS - 0.5);
          }
          for (const other of row.items) {
            // Leaves that do not move can touch: one walks from one to the next.
            if (other === item || row.velocity === 0) continue;
            const apart = Math.abs(itemX(row, item, 0) - itemX(row, other, 0));
            expect(Math.min(apart, row.loop - apart)).toBeGreaterThan((item.size + other.size) / 2 + 1);
          }
        }
      }
    }
  });

  it.each(PACES)('is passable for many seeds, through every chapter, over 600 rows: %s', (pace) => {
    const ideas: Idea[] = [];
    for (let seed = 1; seed <= 24; seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, 620);
      ideas.push(...world.outline.chapters.flatMap(({ idea, also }) => (also ? [idea, also] : [idea])));
      for (const { from, lanes, before, after } of sections(world.rows)) {
        const open = lanes.length > 0
          ? findCrossing(before, lanes, after) !== null
          : openColumns(before).some((column) => entryColumns(after).includes(column));
        expect(open, `${pace}, seed ${seed}, after row ${from}`).toBe(true);
        // No pocket: whoever lands on another part of the row goes on as well.
        for (const trail of parts(before)) {
          const other = { ...before, trail };
          const onward = lanes.length > 0 ? findCrossing(other, lanes, after) !== null : openColumns(other).some((column) => !after.blocks[column]);
          expect(onward, `${pace}, seed ${seed}, column ${trail} of row ${from}`).toBe(true);
        }
      }
    }
    for (const idea of EFFORTS) expect(ideas.includes(idea), idea).toBe(idea !== 'twist' || Boolean(course.ice || course.belts || course.dives || course.turns));
  }, 60_000);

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
          // The obstacles of a world are not its small rule.
          if (row.trap) return;
          if (row.ice || row.belt || row.beat || row.items.some(({ dive }) => dive)) seen.special++;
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
    // Each world has its own rule, and has it often enough to learn it, or a third obstacle. The market has both.
    const { springs = 0, ice = 0, belts = 0, dives = 0, turns = 0 } = course as Course;
    const rules = [springs, ice, belts, dives, turns].filter((chance) => chance > 0).length;
    expect(rules).toBeLessThanOrEqual(1);
    expect(rules + (course.traps!.length === 3 ? 1 : 0)).toBeGreaterThanOrEqual(1);
    // Every world has the springs of their chapter.
    expect(seen.springs).toBeGreaterThan(40);
    expect(seen.special > 40).toBe(ice + belts + dives + turns > 0);
  });

  it.each(PACES)('checks a way from a cell that each other one leads to, on ice as well: %s', (pace) => {
    for (let seed = 1; seed <= 12; seed++) {
      const world = createWorld(createRandom(seed), pace, course);
      ensureRows(world, 200);
      for (const row of world.rows) {
        if (row.kind !== 'meadow') continue;
        const checked = parts(row);
        row.blocks.forEach((block, trail) => {
          if (!block && trail !== row.spring) expect(openColumns({ ...row, trail }).some((column) => checked.includes(column))).toBe(true);
        });
      }
    }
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
});
