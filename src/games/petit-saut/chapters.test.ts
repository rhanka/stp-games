import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { chapterAt, climbAt, createOutline, EFFORTS, hasteAt, levelAt, nextChapter, type Outline } from './chapters';
import { createWorld, ensureRows, type Lane, type Meadow, type Pace, type Row, type World } from './rules';

const PACES: Pace[] = ['calme', 'vif'];
const outlineOf = (seed: number, twist = true, rows = 600): Outline => {
  const outline = createOutline(twist, 'calme');
  const random = createRandom(seed);
  for (let row = 2; row < rows; row += 2) nextChapter(outline, random, row);
  return outline;
};
const made = new Map<string, World>();
/** Nobody plays in these worlds, so each one is made once. */
const far = (seed: number, pace: Pace): World => {
  const key = `${pace} ${seed}`;
  let world = made.get(key);
  if (!world) {
    made.set(key, (world = createWorld(createRandom(seed), pace, { dives: 0.5 })));
    ensureRows(world, 620);
  }
  return world;
};
const isLane = (row: Row): row is Lane => row.kind !== 'meadow';

describe('outline of a round', () => {
  it('gives a breath after each effort, and every effort before any of them comes back', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const { chapters } = outlineOf(seed);
      chapters.forEach(({ idea, length }, i) => {
        expect(idea === 'calm').toBe(i % 2 === 0);
        expect(length).toBeLessThanOrEqual(19);
      });
      const efforts = chapters.filter((_, i) => i % 2 === 1).map(({ idea }) => idea);
      for (let i = 0; i + EFFORTS.length <= efforts.length; i += EFFORTS.length) {
        expect(new Set(efforts.slice(i, i + EFFORTS.length)).size).toBe(EFFORTS.length);
      }
      efforts.forEach((idea, i) => expect(idea).not.toBe(efforts[i + 1]));
      expect(['road', 'crowd']).not.toContain(efforts[0]);
    }
  });

  it('has another order in each round, and the same one for the same seed', () => {
    const order = (seed: number) => outlineOf(seed, true, 200).chapters.map(({ idea }) => idea).join();
    expect(new Set(Array.from({ length: 60 }, (_, seed) => order(seed))).size).toBeGreaterThan(55);
    expect(order(7)).toBe(order(7));
  });

  it('leaves out the rule of the world when it is the springs, and mixes only ideas already met', () => {
    expect(outlineOf(3, false).chapters.some(({ idea }) => idea === 'twist')).toBe(false);
    let mixed = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const { chapters } = outlineOf(seed);
      chapters.forEach(({ also, idea, from, first }, i) => {
        if (!also) return;
        mixed++;
        expect(from).toBeGreaterThanOrEqual(50);
        expect(first).toBe(false);
        for (const one of [also, idea]) expect(chapters.slice(0, i).some((other) => other.idea === one || other.also === one)).toBe(true);
      });
    }
    expect(mixed).toBeGreaterThan(100);
  });

  it('finds the chapter of a row', () => {
    const outline = outlineOf(4);
    outline.chapters.forEach(({ from }, i) => expect(chapterAt(outline, from)).toBe(i));
    expect(chapterAt(outline, 0)).toBe(0);
    expect(chapterAt(outline, 5000)).toBe(outline.chapters.length - 1);
  });
});

describe('growth', () => {
  it('goes one percent faster every 25 rows, up to 10 % or 20 %, without a jump between two groups', () => {
    for (const pace of PACES) {
      const most = pace === 'vif' ? 1.2 : 1.1;
      expect(hasteAt(25, pace)).toBeCloseTo(1.01, 9);
      expect(hasteAt(250, pace)).toBeCloseTo(1.1, 9);
      expect(hasteAt(5000, pace)).toBe(most);
      for (let seed = 1; seed <= 5; seed++) {
        const hastes = far(seed, pace).rows.filter(isLane).map(({ haste }) => haste);
        hastes.forEach((haste, i) => {
          expect(haste).toBeLessThanOrEqual(most);
          if (i > 0) expect(haste - hastes[i - 1]).toBeGreaterThanOrEqual(0);
          if (i > 0) expect(haste - hastes[i - 1]).toBeLessThan(0.006);
        });
      }
    }
  });

  it('keeps the mean speed on that same line: nothing else makes the traffic faster', () => {
    for (const pace of PACES) {
      const lanes = Array.from({ length: 40 }, (_, seed) => far(seed + 1, pace).rows);
      const mean = (from: number, to: number) => {
        const speeds = lanes.flatMap((rows) => rows.slice(from, to).filter(isLane)).filter(({ kind }) => kind === 'path').map(({ velocity }) => Math.abs(velocity));
        return speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;
      };
      const start = mean(30, 130);
      expect(mean(230, 330) / start).toBeLessThan(1.15);
      expect(mean(500, 600) / start).toBeGreaterThan(1.02);
      expect(mean(500, 600) / start).toBeLessThan(pace === 'vif' ? 1.26 : 1.17);
    }
  });

  it('gets denser all the way: fewer places to rest, more things in the way', () => {
    for (const pace of PACES) {
      expect(levelAt(400, pace)).toBeGreaterThan(levelAt(200, pace) + 0.05);
      // The number of obstacles of one round changes much with its chapters: the mean needs many rounds.
      const all = Array.from({ length: 120 }, (_, seed) => far(seed + 1, pace).rows);
      const share = (from: number) => {
        const rows = all.flatMap((round) => round.slice(from, from + 100));
        const meadows = rows.filter((row): row is Meadow => row.kind === 'meadow');
        const blocks = meadows.reduce((sum, { blocks: list }) => sum + list.filter(Boolean).length, 0) / meadows.length;
        return { lanes: rows.filter(isLane).length / rows.length, blocks };
      };
      const steps = [2, 100, 400].map(share);
      for (let i = 1; i < steps.length; i++) {
        expect(steps[i].lanes).toBeGreaterThan(steps[i - 1].lanes);
        expect(steps[i].blocks).toBeGreaterThan(steps[i - 1].blocks);
      }
    }
  }, 60_000);

  it('climbs around row 50, and is gentle before', () => {
    for (const pace of PACES) {
      const all = Array.from({ length: 40 }, (_, seed) => far(seed + 1, pace).rows);
      /** Carts for a path, lanes in a group, between two rows. */
      const share = (from: number, to: number) => {
        const lanes = all.flatMap((rows) => rows.slice(from, to).filter(isLane));
        const paths = lanes.filter(({ kind }) => kind === 'path');
        const groups = all.flatMap((rows) => rows.slice(from, to).filter((row, i) => isLane(row) && !isLane(rows[from + i - 1])));
        return { carts: paths.reduce((sum, { items }) => sum + items.length, 0) / paths.length, group: lanes.length / groups.length };
      };
      const [start, after] = [share(2, 28), share(60, 120)];
      expect(climbAt(28, pace)).toBe(0);
      expect(climbAt(60, pace)).toBe(1);
      expect(start.group).toBeLessThan(1.35);
      expect(after.group).toBeGreaterThan(start.group + 0.5);
      expect(after.carts).toBeGreaterThan(start.carts + 0.5);
    }
  });

  it('meets each new idea on one slow lane, with much room behind it', () => {
    for (const pace of PACES) {
      for (let seed = 1; seed <= 30; seed++) {
        const { rows, outline } = far(seed, pace);
        const met = outline.chapters.filter(({ first }) => first);
        expect(met.map(({ idea }) => idea).sort()).toEqual(['calm', ...EFFORTS].sort());
        for (const { from } of met.slice(1)) {
          expect(rows[from - 1].kind).toBe('meadow');
          const lane = rows[from] as Lane;
          expect(isLane(lane)).toBe(true);
          expect((lane.loop / Math.abs(lane.velocity)) * lane.haste).toBeCloseTo(pace === 'vif' ? 12 : 24, 6);
          expect(lane.items.length).toBeLessThanOrEqual(lane.kind === 'path' ? 2 : 4);
          expect(rows[from + 1].kind).toBe('meadow');
          expect((rows[from + 1] as Meadow).blocks.filter(Boolean).length).toBeLessThanOrEqual(4);
        }
      }
    }
  });
});
