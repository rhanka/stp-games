import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { contrast } from '../../../gl/color';
import { moodOf, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { hour } from '../motion';
import { compile, type LevelName } from '../physics';
import { createRound, riding } from '../rules';
import table from '../tables/norse-myths';
import { solidView } from '../testing/parts';
import { DRAWN, loose, openScene, placed } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { COILS, gallops, GLOBES, lit, WORLDS } from './norse-myths.journey';
import { FIGURES } from './norse-myths.paint';

/** The figures as they were drawn, and how they become letters. */
const [drawnByHand] = Object.values(import.meta.glob<{ NORSE: Record<string, unknown[]>; coded(shape: unknown): string }>('../../../../docs/design/pinball/figures.mjs', { eager: true }));

const open = (reducedMotion = false, level: LevelName = 'classic') => {
  const round = createRound(compile(table, level), 3);
  const view = solidView(round);
  round.save = 99;
  const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
      round.update();
      view.see();
      view.update(STEP);
    }
  };
  const recorder = new RecordingRenderer3D({ width: 360, height: 592, reducedMotion }); // one for all: the scenery is made once
  const mood = () => moodOf(recorder.record({ render3d: (r3) => view.render(r3, null) }).look!);
  const say = (...events: object[]) => {
    round.events.push(...(events as never[]));
    view.see();
    round.events.length = 0;
  };
  /** The story goes to a step, as the rules say it. */
  const go = (to: number) => {
    round.step = to;
    round.left = table.story[to].goals.map(({ id }) => ({ id, count: 1 }));
    say({ type: 'step', step: to });
  };
  const tellIt = () => {
    round.told = true;
    say({ type: 'step', step: 3 }, { type: 'told' });
  };
  return { round, sim: round.sim, view, step, mood, go, tellIt };
};

describe('the light of each step', () => {
  it('turns little by little to the next one, then to the open lights of the sky, and stays there', () => {
    const { view, go, mood, tellIt } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      const seen = new Set<number>();
      for (let i = 0; i < 200; i++) {
        view.update(STEP);
        if (i % 6 === 0) seen.add(mood().key.color[0]);
      }
      expect(seen.size, `step ${step}`).toBeGreaterThan(8);
      lights.push(mood());
      for (let i = 0; i < 60; i++) view.update(STEP);
      expect(mood()).toEqual(lights.at(-1));
    }
    const [night, morning, storm, winter, end] = lights.map(({ key }) => key);
    expect(night.color[1]).toBeGreaterThan(night.color[0]); // green lights
    expect(morning.color[0]).toBeGreaterThan(1.3 * morning.color[2]);
    expect(storm.color[0]).toBeLessThan(0.7 * morning.color[0]);
    expect(winter.color[2]).toBeGreaterThan(1.4 * winter.color[0]); // blue
    expect(end.color[1]).toBeGreaterThan(night.color[1]);
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood, tellIt } = open(true);
    const seen = new Set([mood().key.color[0]]);
    for (const step of [1, 2, 3, 4]) {
      if (step < 4) go(step);
      else tellIt();
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[0]);
      }
    }
    expect(seen.size).toBe(5);
  });

  it('keeps the ball brighter or darker than what it rolls on, in each of them', () => {
    const { view, go, mood } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      const ball = shade(now, [0, 1, 0], hex('c4cad4'), { lit: 1, air: 1, material: 'steel' });
      const edge = shade(now, [0, -0.5, 0.87], hex('c4cad4'), { lit: 0, air: 0.5, material: 'steel' });
      for (const [what, floor] of Object.entries({ ice: 'cfe0e8', thin: 'b3cedb', water: '97bccd', wood: '2f5a74', snow: 'eef4f6', dark: '14202e', gold: 'd3a94a', leaf: '2f7a62' })) {
        const under = shade(now, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
        expect(Math.max(contrast(ball, under), contrast(edge, under)), `${step} ${what}`).toBeGreaterThan(1.8);
      }
    }
  });
});

describe('the nine worlds', () => {
  it('light up one after the other as the story goes: none at first, all nine at the end', () => {
    expect([0, 1, 2, 3, 4].map(lit)).toEqual([0, 2, 4, 6, 9]);
    expect([GLOBES.length, WORLDS.length]).toEqual([9, 9]);
    let last = 0;
    for (let told = 0; told < 4; told += STEP) {
      const now = lit(hour({ step: 3, since: 9 + told, told }));
      expect([0, 1]).toContain(now - Math.max(last, 6)); // never two at once
      last = now;
    }
    expect(last).toBe(9);
  });

  it('are lit in the picture as well', () => {
    const { view, go, tellIt } = open();
    const states: unknown[] = [];
    const scene = openScene();
    const { still } = scene;
    scene.still = (name, draw, paint, state) => {
      if (name === 'globes') states.push(state);
      still.call(scene, name, draw, paint, state);
    };
    for (const step of [0, 1, 2, 3, 4]) {
      if (step === 4) tellIt();
      else if (step) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      view.render(scene, null);
    }
    expect([...new Set(states)]).toEqual([0, 2, 4, 6, 9]);
  });
});

it('lets the horse go round without a jump: he is not seen where he comes and goes', () => {
  let last = [...gallops(0, [0, 0])];
  for (let time = 0; time < 20; time += STEP) {
    const [x, seen] = gallops(time, [0, 0]);
    if (Math.abs(x - last[0]) > 0.02) expect([seen, last[1]].every((share) => share < 0.01)).toBe(true);
    expect(Math.abs(seen - last[1])).toBeLessThan(0.05);
    last = [x, seen];
  }
});

it('brings the serpent around the table at its step, and its two coils through the ice; the wolf after it', () => {
  const { sim, view, go, step } = open();
  const scene = openScene();
  const seen = [0, 1, 2, 3].map((to) => {
    if (to) go(to);
    for (const id of ['coil1', 'coil2']) sim.set(id, to === 2);
    step(200);
    const { loop = [], hump = [], wolf = [], serpent = [] } = placed(view, scene);
    return [loop.length, serpent.length, hump.length, wolf.length];
  });
  expect(seen).toEqual([[0, 0, 0, 0], [0, 0, 0, 0], [COILS.length, 1, 2, 0], [0, 0, 0, 1]]);
});

it('turns the hammer as the physics turns the third flipper', () => {
  const { sim, view, step } = open();
  const scene = openScene();
  const hammers = () => placed(view, scene)['flipper 1.7'];
  for (const held of [false, true]) {
    sim.hold(-1, held);
    step(30);
    const [m, ...more] = hammers();
    expect(more).toEqual([]);
    const { x, z, ux, uz } = sim.flippers[2];
    expect([m[3], m[11]].map((n) => +n.toFixed(3))).toEqual([x, z]);
    expect(m[0]).toBeCloseTo(ux, 1);
    expect(m[8]).toBeCloseTo(uz, 1);
  }
});

it('never lets a ball that rolls on the floor go through the bridge where it comes down', () => {
  const world = compile(table, 'classic');
  const { pts } = world.byId.bifrost.rail!;
  const top = pts.reduce((best, [, y], i) => (y > pts[best][1] ? i : best), 0);
  let [under, through] = [0, 0];
  for (let seed = 1; seed < 9; seed++) {
    const round = createRound(world, seed);
    const { sim } = round;
    for (let t = 0; t < 6000; t++) {
      round.save = 99;
      if (t % 120 === 0) sim.launch(1);
      for (const side of [-1, 1] as const) sim.hold(side, (t + 13 * seed * side + 900) % 50 < 12);
      round.update();
      for (const { live, rail, hole, x, z, r } of sim.balls) if (live && !rail && !hole) for (let i = top; i + 1 < pts.length; i++) {
        const [[ax, y, az], [bx, , bz]] = [pts[i], pts[i + 1]];
        const long = Math.hypot(bx - ax, bz - az);
        const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
        const [down, side] = [(x - ax) * ux + (z - az) * uz, (x - ax) * uz - (z - az) * ux];
        if (down < 0 || down > long || Math.abs(side) > 0.55) continue;
        under++;
        if (y - 0.085 < 2 * r) through++;
      }
    }
  }
  expect(under).toBeGreaterThan(200);
  expect(through).toBe(0);
});

it('has its gate up whenever the ball of the bridge goes through it, and down the rest of the time', () => {
  const { sim, view, step } = open();
  const scene = openScene();
  let [below, down] = [0, 0];
  for (let i = 0; i < 9000; i++) {
    if (i % 120 === 0) sim.launch(1);
    for (const side of [-1, 1] as const) sim.hold(side, (i + 13 * side + 900) % 50 < 12);
    step();
    const near = sim.balls.find(({ live, x, z, r }) => live && x < -2.8 && Math.abs(z - 7.32) < r + 0.06);
    if (!near && i % 60) continue;
    const foot = placed(view, scene).gate[0][7] + 0.01;
    // A ball that comes from the bridge: the others stop at the target before the gate.
    if (near && (near.rail || near.z < 7.32 + near.r)) {
      if (!near.rail && foot < 0.5) continue;
      below++;
      expect(foot, `${near.z}`).toBeGreaterThan(near.y + near.r);
    } else if (foot < 0.1) down++;
  }
  expect(below).toBeGreaterThan(10);
  expect(down).toBeGreaterThan(50);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level, (x, z, since) => (since < 0.8 && x < -2.6 && z > 6.9 && z < 7.8) || (x < -1.3 && z > 9.2 && z < 10.4)); // the gate is up while the ball is there: next test; the hammer comes to it
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN)('hides the ball behind what is before it, and never at the flippers: %s', (level) => {
  const { places, behind, lost } = hidden(table, level);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the bridge does pass over the lanes').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures: a ball on the bridge, the trail, the sparks, the lamps, the serpent or the wolf and its snow: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { serpent: 0, wolf: 0, told: 0 };
  let most = 0;
  for (const last of [290, 370]) tell(table, solidView, (view, { step, told, since, seconds }, { sim }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs } = loose(r);
    if (since < 8 || sparks < 40 || discs < 8 || !riding(sim, 'bifrost')) return;
    if (step === 2 && seconds > 1.5) full.serpent++;
    if (step === 3 && seconds > 1.5) full.wolf++;
    if (told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(3);
  expect(most).toBeLessThanOrEqual(38);
});

it('keeps the figures that were drawn by hand', () => {
  expect(Object.fromEntries(Object.entries(drawnByHand.NORSE).map(([name, shapes]) => [name, shapes.map(drawnByHand.coded).join(' ')]))).toEqual(FIGURES);
});

it('keeps the gate up over a ball that rolls on the floor under it', () => {
  const { sim, view } = open();
  const scene = openScene();
  for (const z of [7.7, 7.5, 7.3, 7.1, 6.9]) {
    sim.balls.length = 0;
    sim.add({ x: -3.35, z });
    view.before();
    expect(placed(view, scene).gate[0][7] + 0.01, String(z)).toBeGreaterThan(0.72);
  }
});

it('holds the gate of the bridge over the ball until it is through', () => {
  const { sim, view, step } = open();
  const scene = openScene();
  const low: string[] = [];
  let through = 0;
  for (const v of [22, 26, 32, 40, 50]) {
    sim.balls.length = 0;
    const [ball] = [sim.add({ x: 2.17, z: 9.1, vx: 0, vz: -v })];
    for (let i = 0; i < 400 && sim.balls.includes(ball); i++) {
      step(1);
      if (ball.x > -2.6 || Math.abs(ball.z - 7.32) > ball.r + 0.06) continue;
      through++;
      // The gate is 0.1 thick and its foot is 0.01 over its place. The top of the ball where the gate meets it.
      const off = Math.max(0, Math.abs(ball.z - 7.32) - 0.05);
      const top = ball.y + ball.r + Math.sqrt(Math.max(0, ball.r ** 2 - off ** 2));
      const [gate] = placed(view, scene).gate;
      if (gate[7] + 0.01 < top - 0.05) low.push(`${v}: ball at ${ball.z.toFixed(2)}, ${ball.rail ? 'on the bridge' : 'on the floor'}, gate at ${gate[7].toFixed(2)}`);
    }
  }
  expect(through).toBeGreaterThan(10);
  expect(low).toEqual([]);
});
