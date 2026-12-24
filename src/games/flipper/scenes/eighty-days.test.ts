import { describe, expect, it } from 'vitest';
import { STEP, testTheme } from '../../../core/testing';
import { contrast } from '../../../gl/color';
import { FluidScene } from '../../../gl3d/fluid';
import { moodOf, shade } from '../../../gl3d/moods';
import { RecordingRenderer3D } from '../../../gl3d/testing';
import { hex } from '../kit';
import { compile, curve, type LevelName, type Rail } from '../physics';
import { createRound, riding } from '../rules';
import table from '../tables/eighty-days';
import { solidView } from '../testing/parts';
import { screenOf } from '../testing/screen';
import { drawn, DRAWN, loose, openScene, placed, type Triangle } from '../testing/space';
import { tell } from '../testing/story';
import { crossed, hidden } from '../testing/ways';
import { day, type Trip, way } from './eighty-days.journey';
import { COASTS, printAt } from './eighty-days.paint';

/** The places as they were drawn, and how they become letters. */
const [drawnByHand] = Object.values(import.meta.glob<{ COASTS: unknown[]; letters(land: unknown): unknown }>('../../../../docs/design/pinball/coasts.mjs', { eager: true }));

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
  /** The story goes to a step, as the rules say it. */
  const go = (to: number) => {
    round.step = to;
    round.left = table.story[to].goals.map(({ id }) => ({ id, count: 1 }));
    round.events.push({ type: 'step', step: to } as never);
    view.see();
    round.events.length = 0;
  };
  return { round, sim: round.sim, view, step, mood, go };
};
/** The ball at the start of a ride. */
function ride(rail: string) {
  const all = open();
  const to = all.sim.world.rails.find(({ part }) => part.id === rail)!;
  all.sim.balls.length = 0;
  return { ...all, ball: all.sim.add({ x: to.pts[0][0], y: to.pts[0][1], z: to.pts[0][2], rail: to, v: 14 })! };
}
const top = (t: Triangle) => Math.max(t[1], t[4], t[7]);

describe('the light goes round the world', () => {
  it('turns little by little to the light of each country, and stays there', () => {
    const { view, go, mood } = open();
    const lights = [mood()];
    for (const step of [1, 2, 3]) {
      go(step);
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
    const [dawn, noon, evening, night] = lights.map(({ key }) => key);
    expect(dawn.direction[0]).toBeGreaterThan(0.3); // from the east, at the right
    expect(noon.direction[1]).toBeGreaterThan(0.85); // from high
    expect(evening.direction[0]).toBeLessThan(-0.3); // from the west
    expect(night.color[0]).toBeLessThan(dawn.color[0] / 2);
    expect(night.color[2]).toBeGreaterThan(night.color[0]); // blue
    expect(evening.color[0]).toBeGreaterThan(2 * evening.color[2]); // gold
  });

  it('shows only its ends with reduced motion', () => {
    const { view, go, mood } = open(true);
    const seen = new Set([mood().key.color[0]]);
    for (const step of [1, 2, 3]) {
      go(step);
      for (let i = 0; i < 30; i++) {
        view.update(STEP);
        seen.add(mood().key.color[0]);
      }
    }
    expect(seen.size).toBe(4);
  });

  it('keeps the ball brighter or darker than what it rolls on, in each of them', () => {
    const { view, go, mood } = open();
    for (const step of [0, 1, 2, 3]) {
      if (step > 0) go(step);
      for (let i = 0; i < 240; i++) view.update(STEP);
      const now = mood();
      const ball = shade(now, [0, 1, 0], hex('f4f4ff'), { lit: 1, air: 1, material: 'ceramic' });
      const edge = shade(now, [0, -0.5, 0.87], hex('f4f4ff'), { lit: 0, air: 0.5, material: 'ceramic' });
      for (const [what, floor] of Object.entries({ lining: '6b1e2c', sea: '1d6673', land: 'e3b45c', page: 'f3e6c8' })) {
        const under = shade(now, [0, 1, 0], hex(floor), { lit: 1, air: 1, material: 'satin' });
        expect(Math.max(contrast(ball, under), contrast(edge, under)), `${step} ${what}`).toBeGreaterThan(1.8);
      }
    }
  });
});

/** What is drawn of the planet: its quarters, without the windows, which are a smaller model. */
const quarters = ({ batches }: Pick<FluidScene, 'batches'>, y = -4.2) => batches.filter(({ count, fixed, model, data }) => count > 0 && !fixed && model && model.indices.length / 3 > 600 && Math.abs(data[7] - y) < 1e-3);

it.each([[1280, 800], [1280, 720], [1024, 768]])('shows the top of the small planet whole on a wide screen of %i x %i, after every step', (width, height) => {
  const { view, go, step } = open();
  const scene = new FluidScene({ view: { width: 360, height: 592 }, theme: testTheme, reducedMotion: false, level: 'medium' });
  scene.free = screenOf(width, height).free;
  for (const n of [0, 1, 2, 3]) {
    if (n) go(n);
    step(400);
    view.render(scene, null);
    const { view: eye, projection } = scene.camera!.views[0];
    const shown = quarters(scene, -1.58);
    expect(shown.length).toBe(2);
    for (const { data } of shown) expect(data[11], 'before the waves, that would hide it').toBeGreaterThan(-0.98);
    let top = -9;
    for (const { model, data: m } of shown) for (let i = 0; i < model!.vertices.length; i += 10) {
      const [x, y, z] = model!.vertices.slice(i, i + 3);
      const at = [0, 4, 8].map((k) => m[k] * x + m[k + 1] * y + m[k + 2] * z + m[k + 3]);
      const e = [0, 1, 2, 3].map((k) => eye[k] * at[0] + eye[4 + k] * at[1] + eye[8 + k] * at[2] + eye[12 + k]);
      const [up, w] = [1, 3].map((k) => projection[k] * e[0] + projection[4 + k] * e[1] + projection[8 + k] * e[2] + projection[12 + k] * e[3]);
      top = Math.max(top, up / w);
    }
    expect(top, `step ${n}: ${top}`).toBeLessThan(1);
    expect(top, `step ${n}, still a large part of the sky`).toBeGreaterThan(0.9);
  }
});

describe('the planet, on a device that keeps the scenery in a picture', () => {
  const start = () => {
    const all = open();
    const scene = new FluidScene({ view: { width: 360, height: 592 }, theme: testTheme, reducedMotion: false, level: 'medium' });
    scene.allowed = true;
    /** What the picture was asked to show, and how many quarters of the planet are in it and among what moves: it is what stands so low, behind the quay. */
    const look = () => {
      all.view.render(scene, null);
      const { state } = scene.asked[0];
      const count = (one: typeof scene | typeof scene.behind) => quarters(one).length;
      const moves = count(scene);
      scene.compose();
      return { state, moves, rests: count(scene.behind) };
    };
    return { ...all, look };
  };

  it('is in the picture while it rests, and turns by itself: it is never missing, and the picture is asked again without it, then with it', () => {
    const { view, go, look } = start();
    const first = look();
    expect(first).toMatchObject({ moves: 0, rests: 2 });
    let last = first;
    for (const step of [1, 2, 3]) {
      go(step);
      for (let i = 0; i < 400; i++) {
        view.update(STEP);
        const now = look();
        expect(now.moves + now.rests, `step ${step}, ${i}`).toBeGreaterThan(0);
        // What the picture shows only changes with the state.
        if (now.rests !== last.rests) expect(now.state).not.toBe(last.state);
        if (now.rests === 2 && last.rests === 0) expect(now.moves, 'it waits for the picture').toBe(2);
        last = now;
      }
      expect(last).toMatchObject({ moves: 0, rests: 2 });
    }
  });
});

describe('a story that ends inside the last turn', () => {
  const trip = (more: Partial<Trip>): Trip => ({ time: 1, step: 3, since: 0, told: -1, age: () => 1e9, left: () => 0, riding: () => undefined, ...more });

  it('goes on from where the planet is to London, in 0.6 s at most, and the calendar with it', () => {
    for (const began of [0, 0.5, 1, 2, 2.9, 3, 40]) {
      let last = way(trip({ since: began }));
      let days = day(trip({ since: began }));
      for (let told = 0; told < 0.7; told += STEP) {
        const now = trip({ since: began + told, told });
        expect(way(now)).toBeGreaterThanOrEqual(last);
        expect(way(now) - last, `${began} ${told}`).toBeLessThan(0.05);
        if (days < 80) expect(day(now)).toBeGreaterThanOrEqual(days);
        [last, days] = [way(now), day(now)];
        if (told > 0.6) expect([way(now), day(now)]).toEqual([4, 79]);
      }
    }
    expect(day(trip({ since: 3 }))).toBe(80); // then one day is given back
  });

  it('brings the light with it, and is there at once with reduced motion', () => {
    const lights = [false, true].map((reducedMotion) => {
      const { round, view, go, mood } = open(reducedMotion);
      go(3);
      for (let i = 0; i < 60; i++) view.update(STEP);
      const seen = [mood()];
      round.told = true;
      round.events.push({ type: 'step', step: 3 }, { type: 'told' }); // as the rules say it
      view.see();
      round.events.length = 0;
      for (let i = 0; i < 60; i++) {
        seen.push(mood());
        view.update(STEP);
      }
      return seen.map(({ key }) => key.color[0]);
    });
    const [lively, calm] = lights;
    expect(new Set(lively).size).toBeGreaterThan(6);
    const whole = Math.abs(lively[0] - lively.at(-1)!);
    for (let i = 1; i < lively.length; i++) expect(Math.abs(lively[i] - lively[i - 1])).toBeLessThan(whole / 4);
    expect(new Set(calm).size).toBe(1);
    expect(calm[0]).toBe(lively.at(-1));
  });
});

it.each(DRAWN)('stands the three stamps exactly where the targets are, and lays them down: %s', (level) => {
  const scene = openScene(level);
  const { view, sim, step } = open();
  const ids = ['stamp1', 'stamp2', 'stamp3'] as const;
  const tops = () => {
    const all = drawn(view, scene).filter((t) => Math.min(t[1], t[4], t[7]) > 0.35 && top(t) < 1.1);
    return ids.map((id) => {
      const [a, b] = table.parts[id].p;
      return [0.25, 0.5, 0.75].every((k) => all.some((t) => Math.hypot(t[0] - a[0] - (b[0] - a[0]) * k, t[2] - a[1] - (b[1] - a[1]) * k) < 0.16));
    });
  };
  for (const id of ids) sim.set(id, true);
  view.see();
  for (let i = 0; i < 30; i++) view.update(STEP);
  expect(tops()).toEqual([true, true, true]);
  sim.set('stamp2', false);
  step(12);
  expect(tops()).toEqual([true, false, true]);
});

it.each(DRAWN)('draws nothing in the ways of the ball: %s', (level) => {
  const { over, places, wrong } = crossed(table, level);
  expect(over).toBe(false);
  expect(places).toBeGreaterThan(400);
  expect(wrong).toEqual([]);
});

it.each(DRAWN.flatMap((level) => [[level, false], [level, true]] as const))('lets the ball be seen wherever it goes: nothing before it, or its picture nearer to the eye: %s, the low camera: %s', (level, low) => {
  const { places, behind, lost } = hidden(table, level, 12, low ? 19.7 : 20.4, low);
  expect(places).toBeGreaterThan(1000);
  expect(behind, 'the train and the quay do pass over the lanes').toBeGreaterThan(5);
  expect(lost).toEqual([]);
});

it('takes the ball along in the wagon and on the deck: something of them is always right under it', () => {
  for (const [id, frames] of [['train', 10], ['steamer', 8]] as const) {
    const { view, step, ball } = ride(id);
    const scene = openScene();
    let seen = 0;
    for (; ball.rail?.part.id === id; step(16), seen++) {
      const near = drawn(view, scene).filter((t) => Math.hypot((t[0] + t[3] + t[6]) / 3 - ball.x, (t[2] + t[5] + t[8]) / 3 - ball.z) < 0.75 && top(t) > ball.y - 0.35 && top(t) < ball.y + 0.3);
      expect(near.length, `${id} at ${ball.x.toFixed(1)} ${ball.z.toFixed(1)}`).toBeGreaterThan(4);
    }
    expect(seen).toBeGreaterThan(frames);
  }
});

/** Places, not triangles nearby: the middle of the wagon and that of the ball. */
describe('the wagon', () => {
  it.each([['calm', false], ['classic', false], ['quick', false], ['classic', true]] as const)('is under its ball in every picture of the ride, from the station to the floor: %s, reduced motion %s', (level, reducedMotion) => {
    const { sim, view, step } = open(reducedMotion, level);
    const scene = openScene();
    scene.reducedMotion = reducedMotion;
    sim.balls.length = 0;
    // Drawn first where it waits, high over the table; then the ball falls in the station.
    const waits = placed(view, scene).wagon[0].slice();
    expect(waits[7]).toBeGreaterThan(0.95);
    const ball = sim.add({ x: -2.35, z: 5.8 })!;
    let [rides, held]: [number, number] = [0, 0];
    let last: Float32Array = waits;
    for (let i = 0; i < 700; i++) {
      step();
      const { wagon: [wagon] } = placed(view, scene);
      if (ball.rail) {
        rides++;
        expect(Math.hypot(wagon[3] - ball.x, wagon[11] - ball.z), `${rides}`).toBeLessThan(0.001);
        expect(wagon[7] - ball.y).toBeCloseTo(0.12, 2); // its floor is at the foot of the ball
        expect(wagon[5]).toBeGreaterThan(0.8); // it leans, and never turns over
      }
      // It comes down for the ball, takes it and goes back: it is never at another place all at once.
      if (!ball.rail && rides === 0) {
        // From the first picture after the catch, from its waiting place, down to the station: it never goes back up.
        if (held++ === 0 && !reducedMotion) expect(Math.hypot(wagon[3] - waits[3], wagon[7] - waits[7], wagon[11] - waits[11])).toBeLessThan(0.02);
        if (!reducedMotion) expect(wagon[7]).toBeLessThanOrEqual(last[7] + 1e-6);
      }
      if (!reducedMotion) expect(Math.hypot(wagon[3] - last[3], wagon[7] - last[7], wagon[11] - last[11]), `${i}`).toBeLessThan(0.25);
      last = wagon;
    }
    expect(held, 'the 1.2 s in the station').toBeGreaterThan(70);
    expect(rides).toBeGreaterThan(230);
    expect(ball.rail).toBeNull();
    // Then it waits over the head of a ball that would pass.
    expect(last[7]).toBeGreaterThan(0.95);
  });
});

describe('the bridge of the quay', () => {
  const ramp = curve(table.parts.quay.path, 0.3);
  const hinge = ramp.find(([, , z]) => z < 2.35)!;
  /** How far it stands up, in radians, while a ball rides the train and another one comes `after` some updates, at the speed `v`. */
  const rides = (after: number, v: number) => {
    const { sim, view, step } = open();
    const scene = openScene();
    const on = (id: string, speed: number) => {
      const rail: Rail = sim.world.byId[id].rail!;
      const [[x, y, z]] = rail.pts;
      return sim.add({ x, y, z, rail, v: speed })!;
    };
    sim.balls.length = 0;
    on('train', 4);
    const seen: { up: number; quay: number | null; engine: number; steamer: number | null }[] = [];
    for (let i = 0; i < 440; i++) {
      if (i === after) on('quay', v);
      step();
      const { bridge: [bridge], engine: [engine] } = placed(view, scene);
      const [quay, steamer] = ['quay', 'steamer'].map((id) => riding(sim, id));
      seen.push({ up: Math.acos(Math.min(1, bridge[5])), quay: quay ? quay.z : null, engine: engine[3], steamer: steamer ? Math.hypot(steamer.x - 0.3, steamer.z + 1.1) : null });
    }
    return seen;
  };

  it('stands up while the train passes under it, then lies down again', () => {
    const seen = rides(-1, 0);
    const passes = seen.filter(({ engine }) => engine > -0.6 && engine < 2.2);
    expect(passes.length).toBeGreaterThan(10);
    for (const { up } of passes.slice(0, 20)) expect(up).toBeCloseTo(1.2, 2);
    expect(seen.at(-1)!.up).toBeCloseTo(0, 3);
  });

  it('is flat under a second ball, whenever it comes, and moves without a jump', () => {
    let [over, carried] = [0, 0];
    // Fast, just enough, and too slow: this one rolls back.
    for (const [after, v] of [[0, 34], [20, 24], [60, 18], [90, 34], [130, 24], [150, 12], [200, 34], [260, 24], [320, 18]]) {
      const seen = rides(after, v);
      seen.forEach(({ up, quay, steamer }, i) => {
        // The front of the ball too, before it is on the bridge.
        if (quay !== null && quay < hinge[2] + 0.36) {
          over++;
          expect(up, `after ${after} at ${v}: ${quay}`).toBeLessThan(0.001);
        }
        if (steamer !== null && steamer < 0.3) {
          carried++;
          expect(up, `after ${after} at ${v}, on the deck`).toBeLessThan(0.001);
        }
        if (i > 0) expect(Math.abs(up - seen[i - 1].up)).toBeLessThan(0.35);
      });
    }
    expect(over).toBeGreaterThan(60);
    expect(carried).toBeGreaterThan(60);
  });
});

it('keeps the ball on the deck of the steamer, at its place behind the funnel', () => {
  const { view, step, ball } = ride('steamer');
  const scene = openScene();
  let seen = 0;
  for (; ball.rail?.part.id === 'steamer'; step(), seen++) {
    const { ship: [m] } = placed(view, scene);
    const [dx, dz] = [ball.x - m[3], ball.z - m[11]];
    // Along the ship, then across it.
    const [along, across] = [m[0] * dx + m[8] * dz, m[2] * dx + m[10] * dz];
    expect(along).toBeGreaterThan(-1);
    expect(along).toBeLessThan(0.1);
    expect(Math.abs(across)).toBeLessThan(0.4);
    expect(Math.abs(ball.y - m[7])).toBeLessThan(0.15);
  }
  expect(seen).toBeGreaterThan(150);
});

it.each(DRAWN)('costs 38 calls at most in its worst pictures, those with all of it: a ball in the train, another one on the quay, the trail, the sparks, the lamps, the smoke, the wake, the arrival: %s', (level) => {
  const r = new RecordingRenderer3D({ width: 360, height: 592, level });
  const full = { train: 0, wake: 0, told: 0, falls: 0, steamer: 0 };
  let most = 0;
  for (const last of [290, 330, 370]) tell(table, solidView, (view, { step, told, since, seconds }, { sim }) => {
    const { drawCalls } = r.record({ render3d: (r3) => view.render(r3, null) }).stats();
    most = Math.max(most, drawCalls);
    const { sparks, discs, lamps, balls, rings } = loose(r);
    if (since < 8 || sparks < 40 || discs < 8) return;
    if (step === 1 && seconds < 0.1) full.falls++; // the three stamps still fall, and their prints are there
    if (riding(sim, 'steamer') && riding(sim, 'train')) full.steamer++;
    if (!riding(sim, 'train') || !riding(sim, 'quay')) return;
    // Three balls, each one with its rings: what covers them lets them be found.
    if (balls === 3 && rings === 3 && lamps >= 4) full.train++;
    const halos = r.shapes('halo');
    // Six puffs over the engine; five behind the sledge, on the snow.
    const wake = halos.filter(({ position: [x, y], size: [size] }) => x > 6.5 && x < 7 && Math.abs(y - 0.5) < 1e-6 && Math.abs(size - 0.5) < 1e-6).length;
    const smoke = halos.filter(({ color: [red, green, blue] }) => red === 1 && Math.abs(green - 0.98) < 1e-6 && Math.abs(blue - 0.95) < 1e-6).length;
    if (wake === 5 && smoke >= 10) full.wake++;
    if (wake === 5 && told) full.told++;
  }, 'calm', last);
  for (const [what, count] of Object.entries(full)) expect(count, what).toBeGreaterThan(3);
  expect(most).toBeLessThanOrEqual(38);
});

it('prints each stamp on the passport once it is down, and keeps it', () => {
  const { view, round } = open();
  const inked = () => {
    const scene = openScene();
    const all = drawn(view, scene);
    return [0, 1, 2].map((n) => all.filter((t) => top(t) > 0.055 && top(t) < 0.075 && Math.hypot(t[0] - printAt(n)[0], t[2] - printAt(n)[1]) < 0.36).length > 20);
  };
  expect(inked()).toEqual([false, false, false]);
  round.left.find(({ id }) => id === 'stamp2')!.count = 0;
  expect(inked()).toEqual([false, true, false]);
  round.step = 2;
  expect(inked()).toEqual([true, true, true]);
});

it('keeps the coasts that were drawn by hand', () => {
  expect(drawnByHand.COASTS.map(drawnByHand.letters)).toEqual(COASTS);
});
