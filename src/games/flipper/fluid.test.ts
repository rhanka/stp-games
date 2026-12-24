// What makes the pinball fluid on a weak tablet: few pixels, calls, triangles, bytes and objects for each frame, and a game that keeps its pace whatever
// the frames are. A number that goes over its limit here is a slower game there.
import { memoryUsage } from 'node:process';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixedStep } from '../../core/loop';
import { createTestContext, STEP, testTheme } from '../../core/testing';
import { BACK, FluidRenderer, FluidScene } from '../../gl3d/fluid';
import { keyOf, STEPS } from '../../gl3d/fluidMeter';
import type { Level } from '../../gl3d/quality';
import type { Scene } from '../../gl3d/scene';
import { setup } from '../../gl3d/testContext';
import { fillOf } from '../../gl3d/testFill';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { soon } from './cabinet';
import { BALLS } from './kit';
import { compile } from './physics';
import { createRound } from './rules';
import { TABLES } from './tables';
import { READY } from './tables/ready';
import { game as module, solidView } from './testing/parts';
import { screenOf } from './testing/screen';

const VIEW = { width: 360, height: 592 };
const NAMES = Object.entries(TABLES).filter(([, table]) => READY.some(({ value }) => value === table.id)).map(([name]) => name as keyof typeof TABLES);

/** The share of the balls still seen, that says there is something to measure: 0.97, but on the open floor of the Moon table only 2.8 % of them is hidden. */
const OPEN: Partial<Record<keyof typeof TABLES, number>> = { 'earth-to-moon': 0.98 };

afterEach(() => vi.unstubAllGlobals());

/** A round a second and a half after the launch, or in a later step. */
function open(name: keyof typeof TABLES, updates = 90) {
  const round = createRound(compile(TABLES[name], 'classic'), 3);
  const view = solidView(round);
  const step = () => {
    view.before();
    round.update();
    view.see();
    view.update(STEP);
  };
  round.sim.launch(1);
  for (let i = 0; i < updates; i++) step();
  return { round, view, step };
}

/** Under the best level: shaded pixels for each pixel of the screen, triangles and calls of what is drawn at each frame. */
const LIMITS: readonly (readonly [level: Level, solid: number, glass: number, discs: number, triangles: number])[] = [
  ['medium', 0.18, 0.09, 0.08, 32_000], ['low', 0.18, 0.07, 0.08, 13_000], ['plain', 0.18, 0.06, 0.08, 9_500],
];
it.each(NAMES)('shows the scenery on both sides of %s at the level low when it is drawn once, and only then', (name) => {
  const { view } = open(name);
  const drawn = (allowed: boolean) => {
    const scene = new FluidScene({ view: VIEW, theme: testTheme, reducedMotion: false, level: 'low' });
    scene.allowed = allowed;
    view.render(scene, null);
    return scene.batches.filter(({ fixed, count }) => fixed && count > 0).length;
  };
  expect(drawn(true)).toBe(2);
  expect(drawn(false)).toBe(1);
});

describe.each(NAMES)('a frame of %s on a device that keeps the scenery in a picture', (name) => {
  it.each(LIMITS)('shades few pixels at the level %s', (level, solid, glass, discs, triangles) => {
    const { view } = open(name);
    for (const [width, height] of [[1280, 800], [800, 1280], [360, 640]]) {
      const scene = new FluidScene({ view: VIEW, theme: testTheme, reducedMotion: false, level });
      const screen = screenOf(width, height);
      scene.free = screen.free;
      scene.allowed = true;
      view.render(scene, null);
      expect(scene.keeps).toBe(true);
      const about = `${width} x ${height}`;
      const fill = fillOf(scene, screen, ({ fixed }) => fixed === true, 6);
      expect(fill.solid, `opaque, ${about}`).toBeLessThan(solid);
      expect(fill.glass, `translucent, ${about}`).toBeLessThan(glass);
      expect(fill.discs, `discs and halos, ${about}`).toBeLessThan(discs);
      const movers = scene.batches.filter((batch) => batch.count > 0 && !batch.fixed);
      expect(movers.length, about).toBeLessThanOrEqual(34);
      const kept = scene.batches.filter(({ fixed, count }) => fixed && count > 0).reduce((sum, { model }) => sum + model!.indices.length / 3, 0);
      expect(scene.stats().triangles - kept, about).toBeLessThan(triangles);
      expect(kept, `the picture, ${about}`).toBeLessThan({ medium: 80_000, low: 50_000, plain: 20_000 }[level as string]!);
    }
  });

  it.each(LIMITS)('has few triangles to move at the level %s, whatever the step of the story, while it changes and once it is told', (level, _solid, _glass, _discs, triangles) => {
    const scene = new FluidScene({ view: VIEW, theme: testTheme, reducedMotion: false, level });
    scene.allowed = true;
    scene.free = screenOf(1280, 800).free;
    const { round, view } = open(name);
    const { story } = TABLES[name];
    // One ball: a round never has two in play. From the first frame of a step: what turns then counts too.
    const moved = [...story, null].map((chapter, step) => {
      if (chapter === null) round.told = true;
      else {
        round.step = step;
        round.left = chapter.goals.map(({ id }) => ({ id, count: 1 }));
        round.events.push({ type: 'step', step } as never);
        view.see();
        round.events.length = 0;
      }
      let most = 0;
      // What turns from one step to the next is there for five seconds at the most.
      for (let i = 0; i < 480; i++) {
        view.update(STEP);
        if (i % 9) continue;
        scene.reset();
        view.render(scene, null);
        const kept = scene.batches.filter(({ fixed, count }) => fixed && count > 0).reduce((sum, { model }) => sum + model!.indices.length / 3, 0);
        most = Math.max(most, scene.stats().triangles - kept);
      }
      return most;
    });
    expect(Math.max(...moved), moved.join(', ')).toBeLessThan(triangles);
  });

  it('does not let the ball through the rails and the walls, on a canvas with few pixels', () => {
    const { view } = open(name);
    /** Where a ball really goes, on the floor and on the rails, far enough from each other to be drawn together. */
    const places: number[][] = [];
    for (let seed = 1; seed < 6; seed++) {
      const round = createRound(compile(TABLES[name], 'classic'), seed);
      for (let i = 0; i < 4000 && !round.over; i++) {
        if (i % 120 === 0) round.sim.launch(1);
        for (const side of [-1, 1] as const) round.sim.hold(side, i % 50 < 12);
        round.update();
        const [q] = round.sim.balls;
        if (!q?.live || q.hole || q.floor || q.rail?.lands || q.z > 20) continue; // lower, it sinks into the apron; the upper floor is not in the still picture
        const up = q.y + q.r;
        if (places.every(([, y, z], n) => Math.hypot(places[n][0] - q.x, z - 0.6 * y - q.z + 0.6 * up) > 1.3)) places.push([q.x, up, q.z, q.r]);
      }
    }
    expect(places.length).toBeGreaterThan(40);
    const screen = screenOf(1280, 800);
    const init = { view: VIEW, theme: testTheme, reducedMotion: false, level: 'low' as const };
    const [scene, balls] = [new FluidScene(init), new FluidScene(init)];
    scene.free = screen.free;
    scene.allowed = true;
    view.render(scene, null);
    balls.begin(scene.camera!, { whole: true });
    for (const [x, y, z, r] of places) balls.sphere(x, y, z, r, testTheme.accent);
    const seen = (scenery: boolean, back?: typeof BACK) => {
      const batches = [...(scenery ? scene.batches.filter(({ fixed }) => fixed) : []), ...balls.batches];
      return fillOf({ batches, camera: scene.camera, width: scene.width, height: scene.height } as unknown as Scene, screen, ({ fixed }) => fixed === true, 1 / 0.64, back).solid;
    };
    const [whole, exact, drawn] = [seen(false), seen(true), seen(true, BACK)];
    expect(exact, 'some are hidden in part').toBeLessThan((OPEN[name] ?? 0.97) * whole);
    expect((drawn - exact) / whole, 'share of the balls that should be hidden').toBeLessThan(0.0015);
  });

  it('sends little to the graphics card, and seldom draws the scenery again', () => {
    let now = 1000;
    vi.stubGlobal('performance', { now: () => now });
    const stored = new Map([[keyOf('game'), JSON.stringify({ step: STEPS.findIndex(({ level }) => level === 'low'), wait: 99, next: 1, room: false })]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: () => {} });
    const { renderer, calls } = setup(true, undefined, undefined, VIEW, FluidRenderer);
    const { view, step, round } = open(name, 0);
    const frames = 600;
    let [bytes, uploads, draws, bands] = [0, 0, 0, 0];
    for (let i = 0; i < frames + 5; i++) {
      now += 16;
      if (i % 40 === 0) for (const side of [-1, 1] as const) round.sim.hold(side, i % 80 === 0);
      step();
      calls.length = 0;
      renderer.frame(() => {}, (r) => view.render(r, null));
      if (i < 5) continue; // the first picture
      for (const { name: call, args } of calls) {
        if (call === 'bufferData') {
          uploads++;
          bytes += args[4] === undefined ? (args[1] as Float32Array).byteLength : (args[4] as number) * 4; // the triangles of a new shape, or places
        } else if (call === 'drawElementsInstanced' || call === 'drawArrays') draws++;
        else if (call === 'enable' && args[0] === 'SCISSOR_TEST') bands++;
      }
    }
    expect(renderer.level).toBe('low');
    expect(uploads / frames).toBeLessThan(14);
    expect(bytes / frames).toBeLessThan(6000);
    expect(draws / frames).toBeLessThan(36);
    expect(bands / frames, 'bands of the still picture').toBeLessThan(0.1);
  });

  it('makes almost nothing for the garbage collector', () => {
    const { view, step } = open(name);
    const scene = new FluidScene({ view: VIEW, theme: testTheme, reducedMotion: false, level: 'low' });
    scene.allowed = true;
    const run = (frames: number) => {
      for (let i = 0; i < frames; i++) {
        step();
        scene.reset();
        view.render(scene, null);
      }
    };
    // Until the compiler has done its work. Before that, each number that a function gives takes some bytes, up to 13,000 more for a frame, and the moment
    // when this ends moves with the order of the files and with the shared code: between 600 and 1,800 frames. After it, no table takes more than 7,300.
    run(2400);
    // A collection in the middle of a series makes it too small: the middle one of many is right.
    const series = Array.from({ length: 15 }, () => {
      const before = memoryUsage().heapUsed;
      run(40);
      return (memoryUsage().heapUsed - before) / 40;
    }).sort((a, b) => a - b);
    expect(series[7], 'bytes for each frame').toBeLessThan(24_000);
  });
});

/** Times between frames, in milliseconds, always the same ones. */
function uneven(count: number, from: number, to: number) {
  let state = 7;
  return Array.from({ length: count }, () => {
    state = (state * 16807) % 2147483647;
    return from + ((to - from) * state) / 2147483647;
  });
}

describe('the pace of the game', () => {
  const placeAfter = (times: readonly number[], updates: number) => {
    const round = createRound(compile(TABLES[NAMES[0]], 'classic'), 5);
    round.sim.launch(1);
    let done = 0;
    let most = 0;
    const steps = createFixedStep(() => {
      if (done < updates) round.update();
      done++;
    });
    for (const time of times) {
      const before = done;
      steps.advance(time / 1000);
      most = Math.max(most, done - before);
    }
    const [ball] = round.sim.balls;
    return { place: [ball?.x, ball?.z, ball?.vx, ball?.vz, round.score], done, most };
  };

  it('is the same with late and uneven frames, bit for bit', () => {
    const steady = placeAfter(Array.from({ length: 700 }, () => 1000 / 60), 500);
    for (const [from, to] of [[4, 12], [10, 45], [30, 95]]) expect(placeAfter(uneven(1400, from, to), 500).place, `${from} to ${to} ms`).toEqual(steady.place);
  });

  it('never runs after its lateness: a very late frame costs six steps, and no more later', () => {
    const { most, done } = placeAfter([...Array.from({ length: 20 }, () => 900), ...Array.from({ length: 20 }, () => 1000 / 60)], 0);
    expect(most).toBeLessThanOrEqual(6);
    expect(done).toBeLessThanOrEqual(20 * 6 + 21);
  });
});

describe('what glides between two steps', () => {
  /** Where the ball is drawn after each frame of these times, with the time that has really gone by. */
  function drawn(times: readonly number[], glides: boolean) {
    const game = module.create(createTestContext({ meta: module.meta, prepared: 'push', options: { niveau: 'facile' } }));
    const steps = createFixedStep(() => game.update(STEP));
    const ball = BALLS[0];
    let time = 0;
    return times.map((elapsed) => {
      steps.advance(elapsed / 1000);
      time += elapsed / 1000;
      if (glides) game.between!(steps.ahead);
      const r = new RecordingRenderer3D(VIEW);
      r.record(game);
      const batch = r.batches.find(({ mesh, count }) => mesh === ball && count > 0)!;
      return { time, z: batch.data[11] };
    });
  }
  /** The largest change of speed from one frame to the next, in units per second. */
  const jolt = (places: ReturnType<typeof drawn>) => {
    // The first step has no place to come from.
    const seen = places.slice(3);
    const speeds = seen.slice(1).map(({ time, z }, i) => (z - seen[i].z) / (time - seen[i].time));
    return Math.max(...speeds.slice(1).map((speed, i) => Math.abs(speed - speeds[i])));
  };

  it('is the ball: its way on the screen is even when the frames are not', () => {
    const times = uneven(20, 9, 22);
    const [rough, smooth] = [jolt(drawn(times, false)), jolt(drawn(times, true))];
    expect(rough).toBeGreaterThan(3);
    expect(smooth).toBeLessThan(rough / 4);
  });

  it('is a flipper too, which rises in the frame of the touch, before any step', () => {
    const rest = { a: 0, w: 0, held: true };
    expect(soon(rest, 0)).toBe(0);
    expect(soon(rest, STEP / 2)).toBeGreaterThan(0.02);
    expect(soon(rest, STEP)).toBeLessThan(0.2);
    expect(soon({ a: 0.95, w: 15, held: true }, STEP)).toBeLessThan(0.02); // never over its stop
    expect(soon({ a: 0, w: 0, held: false }, STEP)).toBe(0);
  });
});
