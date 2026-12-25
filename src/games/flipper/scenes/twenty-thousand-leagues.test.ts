import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { moodOf } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { compile } from '../physics';
import { createRound } from '../rules';
import { drawn, DRAWN, openScene } from '../testing/space';
import table from '../tables/twenty-thousand-leagues';
import { solidView } from '../testing/parts';
import { lostOn, seats } from '../testing/steel';
import { crossed, hidden } from '../testing/ways';

const open = (seed = 3) => {
  const round = createRound(compile(table, 'classic'), seed);
  const view = solidView(round);
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  return { round, sim: round.sim, view, step };
};
/** The ball at the start of a rail, on its way. */
function ride(rail: string, reducedMotion = false) {
  const { round, sim, view, step } = open();
  const to = sim.world.rails.find(({ part }) => part.id === rail)!;
  sim.balls.length = 0;
  const ball = sim.add({ x: to.pts[0][0], y: to.pts[0][1], z: to.pts[0][2], rail: to, v: 14 });
  round.save = 99;
  const look = () => new RecordingRenderer3D({ width: 360, height: 592, reducedMotion }).record({ render3d: (r3) => view.render(r3, null) }).look!;
  return { round, sim, view, step, ball, look };
}
const light = (look: { mood?: unknown }) => moodOf(look as Parameters<typeof moodOf>[0]).key.color[0];

describe('the dive', () => {
  it('begins with the ball in the ship, only when the monster was found, and stays for the next steps', () => {
    const { round, step, ball, look } = ride('salon');
    const day = light(look());
    step(100);
    expect(ball.rail?.part.id).toBe('salon');
    expect(light(look())).toBe(day); // nobody has knocked: a visit, and no dive
    const again = ride('salon');
    again.round.left[0].count = 0;
    const seen = new Set<number>();
    while (again.ball.rail?.part.id === 'salon') {
      again.step(6);
      seen.add(light(again.look()));
    }
    expect(seen.size).toBeGreaterThan(10); // little by little
    round.step = 2;
    expect(light(look())).toBeLessThan(day / 2);
    expect(Math.min(...seen)).toBeLessThan(day / 2);
  });

  it.each([false, true])('has its windows lit for the time of a visit, before anybody has knocked; reduced motion: %s', (reducedMotion) => {
    const { step, ball, look } = ride('salon', reducedMotion);
    const lamp = () => look().lamps![0].color[0];
    step(60);
    expect(ball.rail?.part.id).toBe('salon');
    const during = lamp();
    expect(during).toBeGreaterThan(0.25);
    while (ball.rail?.part.id === 'salon') step();
    if (!reducedMotion) expect(lamp()).toBeGreaterThan(during / 2); // it goes out little by little
    step(60);
    expect(lamp()).toBe(0);
  });

  it('comes back to the light once the story is told', () => {
    const { round, step, view, look } = ride('lock');
    round.step = 3;
    const deep = light(look());
    round.told = true;
    round.events.push({ type: 'told' });
    view.see();
    round.events.length = 0;
    step(110);
    expect(light(look())).toBeGreaterThan(2 * deep);
  });

  it('shows only its ends with reduced motion', () => {
    const { round, step, look } = ride('salon', true);
    const day = light(look());
    round.left[0].count = 0;
    const seen = new Set<number>();
    for (let i = 0; i < 12; i++) {
      step(6);
      seen.add(light(look()));
    }
    expect(seen.size).toBeLessThanOrEqual(2);
    expect([...seen].every((value) => value === day || value < day / 2)).toBe(true);
  });
});

it('keeps the ball of steel brighter or darker than what it rolls on, from every seat, in the lagoon and in the deep', () => {
  for (const step of [0, 2]) {
    const { round, view, look } = ride('lock');
    round.step = step;
    for (let i = 0; i < 1200; i++) view.update(STEP); // the dive takes its time
    const mood = moodOf(look());
    expect(mood.sky[0] < 0.2, 'in the deep').toBe(step === 2);
    expect(lostOn(mood, 'vingt-mille-lieues', { lagoon: '2a9296', slope: '14697f', deep: '0a2a50' }, seats(view)), `${step}`).toEqual([]);
  }
});

it.each(DRAWN)('stands the four arms exactly where the targets are, and lays them down: %s', (level) => {
  const scene = openScene(level);
  const { view, sim, step } = open();
  const ids = ['arm1', 'arm2', 'arm3', 'arm4'] as const;
  const tops = () => {
    const all = drawn(view, scene).filter((t) => Math.min(t[1], t[4], t[7]) > 0.55 && Math.max(t[1], t[4], t[7]) < 1.1);
    return ids.map((id) => {
      const [a, b] = table.parts[id].p;
      return [0.18, 0.5, 0.82].every((k) => all.some((t) => Math.hypot(t[0] - a[0] - (b[0] - a[0]) * k, t[2] - a[1] - (b[1] - a[1]) * k) < 0.13));
    });
  };
  for (const id of ids) sim.set(id, true);
  view.see();
  for (let i = 0; i < 30; i++) view.update(STEP);
  expect(tops()).toEqual([true, true, true, true]);
  sim.set('arm2', false);
  step(12);
  expect(tops()).toEqual([true, false, true, true]);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN.flatMap((level) => [[level, false], [level, true]] as const))('hides the ball behind what is before it, and never at the flippers: %s, the low camera: %s', (level, low) => {
  const { places, behind, lost } = hidden(table, level, low);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the tube and the ramp do pass over the lanes').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it('hides the squid in the first step, shows it far away in the second, near in the third, and gone in the last', () => {
  const { view, round, step } = open();
  const count = (n: number) => {
    round.step = n;
    round.events.push({ type: 'step', step: n } as never);
    view.see();
    round.events.length = 0;
    for (let i = 0; i < 240; i++) view.update(STEP);
    return drawn(view).filter((t) => t[1] > 0.5 && t[2] < -2 && t[0] > -3 && t[0] < -0.4).length; // where the ship does not reach, nor the shoal
  };
  step(1);
  const [none, far, near, gone] = [0, 1, 2, 3].map(count);
  expect(none).toBeLessThan(20);
  expect(far).toBeGreaterThan(100);
  expect(near).toBeGreaterThan(100);
  expect(gone).toBeLessThan(20);
});
