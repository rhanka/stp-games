// The ramps of open wire, at every quality level: the ball inside, the rods on their hoops, and nothing else in the way.
import { describe, expect, it } from 'vitest';
import type { Level } from '../../../gl3d/quality';
import { BALL, compile, LANE, LANE_TOP } from '../physics';
import { createRound } from '../rules';
import { TABLES } from '../tables';
import { READY } from '../tables/ready';
import { solidView } from './parts';
import { rampOf, sharpest, toLine } from './rods';
import { apart, drawn, openScene } from './space';

const LEVELS: readonly Level[] = ['high', 'medium', 'low', 'plain'];
const RAMPS = [['treasure-island', 'wire'], ['eighty-days', 'coast'], ['odyssey', 'shore']] as const;

describe.each(RAMPS.flatMap(([name, id]) => LEVELS.map((level) => [name, id, level] as const)))('the wires of %s, %s, at the level %s', (name, id, level) => {
  const open = () => {
    const round = createRound(compile(TABLES[name], 'classic'), 3);
    return { view: solidView(round), pts: round.sim.world.rails.find(({ part }) => part.id === id)!.pts };
  };

  it('hold the ball and do not cross it, stay on their hoops, and never fold', () => {
    const { view, pts } = open();
    const { rods, hoops, balls } = rampOf(view, openScene(level), pts);
    expect(rods.length).toBeGreaterThan(1);
    expect(hoops.length).toBeGreaterThan(4);
    expect(balls.length).toBeGreaterThan(40);
    for (const rod of rods) {
      expect(Math.min(...balls.map((ball) => toLine(ball, rod) - rod.radius))).toBeGreaterThan(BALL - 0.02);
      expect(sharpest(rod)).toBeLessThan(45);
    }
    for (const { line } of hoops) for (const end of [line[0], line.at(-1)!]) expect(Math.min(...rods.map((rod) => toLine(end, rod)))).toBeLessThan(0.05);
  });

  it('stand on posts that hold a hoop', () => {
    const { view, pts } = open();
    const { hoops, arms, tops } = rampOf(view, openScene(level), pts);
    expect(arms.length).toBe(3);
    expect(tops.length).toBeGreaterThan(2);
    for (const { line, radius } of arms) expect(Math.min(...hoops.map((hoop) => toLine(line[0], hoop)))).toBeLessThan(radius);
    for (const top of tops) expect(Math.min(...[...hoops, ...arms].map((bar) => toLine(top, bar)))).toBeLessThan(0.08);
  });

  it('leave the ball its way: nothing that is drawn is more than 0.05 in it, down to the floor', () => {
    const { view, pts } = open();
    const all = drawn(view, openScene(level));
    for (const [x, y, z] of pts.slice(1)) {
      const near = all.filter((t) => [x, y + BALL, z].every((at, k) => Math.min(t[k], t[k + 3], t[k + 6]) < at + 0.4 && Math.max(t[k], t[k + 3], t[k + 6]) > at - 0.4));
      expect(Math.min(9, ...near.map((t) => apart(t, x, y + BALL, z))), `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`).toBeGreaterThan(BALL - 0.05);
    }
  });
});

it('measures the sharpest corner of a bar, a full fold and a place that comes twice too', () => {
  expect(sharpest({ line: [[0, 0, 0], [1, 0, 0], [1, 0, 1]] })).toBeCloseTo(90);
  expect(sharpest({ line: [[0.1, 0.2, 0.3], [0.4, 0.6, 0.8], [0.1, 0.2, 0.3]] })).toBeCloseTo(180);
  expect(sharpest({ line: [[0, 0, 0], [1, 0, 0], [1, 0, 0], [2, 0, 0]] })).toBe(180);
  expect(sharpest({ line: [[0, 0, 0], [1, 0, 0]] })).toBe(0);
});

describe.each(READY.map(({ value }) => Object.values(TABLES).find(({ id }) => id === value)!).flatMap((table) => LEVELS.map((level) => [table.id, level, table] as const)))('the lane of the launcher: %s, %s', (_id, level, table) => {
  it('is free: nothing of the scenery is in the way of the launched ball', () => {
    const round = createRound(compile(table, 'classic'), 3);
    const { sim } = round;
    // Over the floor, which it touches.
    const all = drawn(solidView(round), openScene(level)).filter((t) => Math.max(t[0], t[3], t[6]) > LANE && Math.max(t[1], t[4], t[7]) > 0.06);
    const [ball] = sim.balls;
    let places = 0;
    sim.launch(1);
    for (let i = 0; i < 240 && ball.z > LANE_TOP; i++) {
      sim.step();
      const { x, y, z, r } = ball;
      // Lower down is the launcher itself.
      if (z > 18.5) continue;
      places++;
      expect(Math.min(9, ...all.map((t) => apart(t, x, y + r, z))), `${x.toFixed(2)} ${z.toFixed(2)}`).toBeGreaterThan(r - 0.03);
    }
    expect(ball.z).toBeLessThan(LANE_TOP);
    expect(places).toBeGreaterThan(10);
  });
});
