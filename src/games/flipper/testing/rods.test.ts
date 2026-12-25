// The ramps of open wire, at every quality level: the ball inside, the rods on their hoops, and nothing else in the way.
import { describe, expect, it } from 'vitest';
import type { Level } from '../../../gl3d/quality';
import { BALL, compile } from '../physics';
import { createRound } from '../rules';
import { TABLES } from '../tables';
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

  it('leave the ball its way: nothing that is drawn is more than 0.05 in it, down to the floor', () => {
    const { view, pts } = open();
    const all = drawn(view, openScene(level));
    for (const [x, y, z] of pts.slice(1)) {
      const near = all.filter((t) => [x, y + BALL, z].every((at, k) => Math.min(t[k], t[k + 3], t[k + 6]) < at + 0.4 && Math.max(t[k], t[k + 3], t[k + 6]) > at - 0.4));
      expect(Math.min(9, ...near.map((t) => apart(t, x, y + BALL, z))), `${x.toFixed(2)} ${y.toFixed(2)} ${z.toFixed(2)}`).toBeGreaterThan(BALL - 0.05);
    }
  });
});
