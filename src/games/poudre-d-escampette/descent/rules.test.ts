import { describe, expect, it } from 'vitest';
import { centre, ground, LENGTH, LIPS, snow, STRIP, treesAt } from './course';
import { DT, REST, speedOf, start, step, type Craft, type Input, type Ride } from './rules';

function drive(craft: Craft, skill: number) {
  let r = start(craft);
  let fastest = 0;
  const jumps: number[] = [];
  const surfaces = new Set<string>();
  while (!r.finished && r.tick < 60 * 240) {
    const time = r.tick * DT;
    const [look, gain, drift] = [[4, 0.068, 0.59], [13, 0.073, 0.16], [22, 0.056, 0.06]][skill];
    const steer = (centre(r.s + look) - r.x) * gain - r.direction * 0.65 + Math.sin(time * 1.65) * drift;
    const crouch = skill === 2 || skill === 1 && (r.s > 310 && r.s < 1570);
    r = step(r, { steer, crouch, pop: false });
    if (r.event === 'jump') jumps.push(r.s);
    surfaces.add(snow(r.x, r.s));
    fastest = Math.max(fastest, speedOf(r) * 3.6);
  }
  return { r, seconds: r.tick * DT, fastest, jumps, surfaces: [...surfaces] };
}

describe('a fixed-step descent', () => {
  it.each<Craft>(['skis', 'board'])('finishes at ordered times on %s', (craft) => {
    const [weak, average, good] = [0, 1, 2].map((skill) => drive(craft, skill));
    expect([weak, average, good].every(({ r }) => r.finished && r.s === LENGTH)).toBe(true);
    expect(weak.seconds).toBeGreaterThan(average.seconds);
    expect(average.seconds).toBeGreaterThan(good.seconds);
    expect(average.seconds).toBeGreaterThan(77);
    expect(average.seconds).toBeLessThan(110);
    expect(good.fastest).toBeCloseTo(110);
    expect(new Set(good.surfaces)).toEqual(new Set(['powder', 'groomed', 'ice', 'crust']));
    expect(good.jumps).toHaveLength(2);
    good.jumps.forEach((s, i) => expect(s).toBeCloseTo(LIPS[i], 0));
    expect(good).toEqual(drive(craft, 2));
    expect(step(good.r, REST)).toBe(good.r);
  });

  it('keeps a shallow carve while a hard turn breaks grip and slows down', () => {
    const follow = (initial: Ride, steer: number, frames: number) => {
      for (let i = 0; i < frames; i++) initial = step(initial, { ...REST, steer });
      return initial;
    };
    const base = start('skis');
    expect(base.speed * 3.6).toBeCloseTo(40);
    const carve = follow(base, 0.14, 60);
    const skid = follow(base, 1, 28);
    expect(carve.skid).toBeLessThan(0.02);
    expect(skid.skid).toBeGreaterThan(0.25);
    expect(skid.speed).toBeLessThan(follow(base, 0.14, 28).speed);
    expect(follow(base, 1, 10).edge).toBeGreaterThan(follow(start('board'), 1, 10).edge);
    const ice = follow({ ...base, s: 1040, x: centre(1040) }, 0.33, 45);
    const groomed = follow(base, 0.33, 45);
    expect(ice.skid).toBeGreaterThan(groomed.skid);
    expect(base).toEqual(start('skis'));
  });

  it('takes its automatic lip launch from the longitudinal grade even on a carve', () => {
    const s = LIPS[0] - .08;
    const x = centre(s) + 10;
    const previous = { ...start('skis'), x, s, direction: .36, heading: .42, speed: 22, y: ground(x, s) };
    const next = step(previous, { ...REST, steer: .6 });
    expect(next.event).toBe('jump');
    expect(next.x).toBeGreaterThan(previous.x);
    const horizontal = Math.hypot(next.x - x, next.s - s) / DT;
    expect(next.vy).toBeCloseTo(horizontal * (ground(x, s) - ground(x, s - .55)) / .55 + 2.6, 10);
  });

  it('charges, pops, lands, falls on contact and quickly rides again', () => {
    let r = start('board');
    const frames = (n: number, input: Input = REST) => {
      for (let i = 0; i < n; i++) r = step(r, input);
    };
    frames(24, { ...REST, crouch: true });
    frames(1, { ...REST, pop: true });
    expect(r.event).toBe('jump');
    expect(r.air).toBe(true);
    for (let i = 0; i < 100 && r.air; i++) frames(1);
    expect(r.event).toBe('land');
    const hard = step({ ...start('board'), air: true, y: ground(0, 0) + 0.02, vy: -14 }, REST);
    expect(hard.event).toBe('fall');
    const absorbed = step({ ...start('board'), air: true, y: ground(0, 0) + 0.02, vy: -11, crouch: 1 }, { ...REST, crouch: true });
    expect(absorbed.event).toBe('land');
    const tree = treesAt(Math.floor(800 / STRIP))[0];
    r = { ...start('skis'), x: tree.x, s: tree.s - 0.3 };
    frames(1);
    expect(r.event).toBe('fall');
    expect(r.falls).toBe(1);
    frames(51);
    expect(r.event).toBe('recover');
    expect(r.fall).toBe(0);
    expect(r.speed * 3.6).toBeGreaterThanOrEqual(40);
  });
});
