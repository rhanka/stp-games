import { describe, expect, it } from 'vitest';
import { foundFrom, match, type Pose, seenFrom, shadowsOf, TURNS } from './shadow';
import { box } from './solids';
import { elephant } from './testing';

const poses = elephant.lamp.far.flatMap((_, lamp) => Array.from({ length: TURNS * TURNS }, (_, i): Pose => ({ lamp, turns: [Math.floor(i / TURNS), i % TURNS] })));
const nameOf = ({ lamp, turns }: Pose) => [lamp, ...turns].join('');

describe('a shadow', () => {
  const block = { solids: [box(0, 0, 0, 20, 10, 10)], at: [0, 0, 100] } as const;
  const widthOf = (far: number, turn = 0) => {
    const xs = seenFrom([0, 0, far], block, turn)[0].outline.map(([x]) => x);
    return Math.max(...xs) - Math.min(...xs);
  };

  it('is as large as the lamp makes it: twice the thing half way, less from farther', () => {
    // Its nearest face, 5 in front of its middle, is the one that counts.
    expect(widthOf(200)).toBeCloseTo((20 * 200) / 95);
    expect(widthOf(400)).toBeLessThan(widthOf(200));
  });

  it('is as wide as the side that the thing shows to the lamp', () => {
    expect(widthOf(100_000, 2)).toBeCloseTo(10, 1);
    expect(widthOf(100_000, 1)).toBeGreaterThan(20);
  });
});

describe('the shape to find', () => {
  const found = poses.filter((pose) => foundFrom(elephant, pose));

  it('is drawn by its own pose, and by the stool the other way round: the trunk is never on the wrong side', () => {
    expect(poses.filter((pose) => match(elephant, pose).exact).map(nameOf)).toEqual(['100', '104']);
  });

  it('is found from one step away, by the lamp or by one thing, and then goes to its place', () => {
    expect(found.map(nameOf)).toEqual(['000', '004', '100', '101', '103', '104', '105', '107', '110', '114', '170', '174', '200', '204']);
    for (const pose of found) expect(match(elephant, foundFrom(elephant, pose)!).exact).toBe(true);
  });

  it('is not there at the start, but any first gesture brings it nearer, except the lamp farther away', () => {
    const { start } = elephant;
    const filled = (pose: Pose) => Math.round(match(elephant, pose).share * 100);
    expect(foundFrom(elephant, start)).toBeNull();
    const first = [{ ...start, lamp: start.lamp - 1 }, ...[1, -1].flatMap((by) => start.turns.map((_, index) => ({ ...start, turns: start.turns.map((old, i) => (i === index ? old + by : old)) })))];
    for (const pose of first) expect(filled(pose), nameOf(pose)).toBeGreaterThan(filled(start));
  });

  it('is on the wall, all of it', () => {
    const { left, bottom, width, height } = elephant.wall;
    const points = shadowsOf(elephant, elephant.goal).flat();
    const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
    expect(Math.min(...xs)).toBeGreaterThan(left);
    expect(Math.max(...xs)).toBeLessThan(left + width);
    expect(Math.min(...ys)).toBeGreaterThan(bottom);
    expect(Math.max(...ys)).toBeLessThan(bottom + height);
  });

  it('is found without seeing it: each thing in turn, where the most is said to be filled', () => {
    const matches = new Map(poses.map((pose) => [nameOf(pose), match(elephant, pose)]));
    const of = (pose: Pose) => matches.get(nameOf(pose))!;
    const best = (list: Pose[]) => list.reduce((a, b) => (Math.round(of(b).share * 100) > Math.round(of(a).share * 100) ? b : a));
    const lost = poses.filter((start) => {
      let pose = start;
      for (let round = 0; round < 3 && !of(pose).exact; round++) {
        pose = best(elephant.lamp.far.map((_, lamp) => ({ ...pose, lamp })));
        for (const index of [0, 1]) pose = best(Array.from({ length: TURNS }, (_, turn) => ({ ...pose, turns: pose.turns.map((old, i) => (i === index ? turn : old)) })));
      }
      return !of(pose).exact;
    });
    expect(lost.map(nameOf)).toEqual([]);
  });

  it('says what is wrong, and where', () => {
    expect(match(elephant, elephant.goal)).toMatchObject({ exact: true, share: 1, empty: null, beyond: null });
    expect(match(elephant, { lamp: 1, turns: [2, 0] })).toMatchObject({ exact: false, empty: 'left' }); // no trunk
    expect(match(elephant, { lamp: 0, turns: [0, 0] })).toMatchObject({ exact: false, beyond: 'left' }); // the lamp too near
  });
});
