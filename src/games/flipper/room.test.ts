// The share of the screen that the table takes in 3D, on tablets and on phones, with every place of a ball in sight.
import { describe, expect, it } from 'vitest';
import { STEP, testTheme } from '../../core/testing';
import { FluidScene } from '../../gl3d/fluid';
import type { Scene } from '../../gl3d/scene';
import { fillOf } from '../../gl3d/testFill';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { compile } from './physics';
import { createRound } from './rules';
import { TABLES } from './tables';
import { READY } from './tables/ready';
import { solidView } from './testing/parts';
import { screenOf } from './testing/screen';
import { VIEW } from './place';

const NAMES = Object.entries(TABLES).filter(([, table]) => READY.some(({ value }) => value === table.id)).map(([name]) => name as keyof typeof TABLES);
/** Half the width of the frame, and its height. */
const [SIDE, HIGH] = [5.62, 0.85];

/** In percent of the screen: before this layout, and what each size must keep. */
const SCREENS: readonly (readonly [width: number, height: number, before: number, least: number])[] = [
  [1280, 800, 22, 45], [1280, 720, 19.3, 40], [1920, 1080, 21.1, 41], [1024, 768, 26.2, 47],
  [800, 1280, 61.5, 67], [768, 1024, 49.5, 58], [720, 1280, 57.5, 66],
  [360, 640, 57.5, 57.4], [412, 915, 51.6, 51.5], [640, 360, 14.6, 39], [740, 360, 13, 34], [915, 412, 12.6, 31],
];

/** The view on this screen: where each place of the table is, in CSS pixels. */
function seen(view: ReturnType<typeof solidView>, width: number, height: number) {
  const screen = screenOf(width, height);
  const r = new RecordingRenderer3D(VIEW);
  r.free = screen.free;
  r.record({ render3d: (r3) => view.render(r3, null) });
  const [{ projection: p, view: v }] = r.camera!.views;
  const at = (x: number, y: number, z: number) => {
    const e = [0, 1, 2, 3].map((i) => v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]);
    const c = [0, 1, 2, 3].map((i) => p[i] * e[0] + p[4 + i] * e[1] + p[8 + i] * e[2] + p[12 + i] * e[3]);
    return [screen.left + screen.scale * (c[0] / c[3] + 1) * (VIEW.width / 2), screen.top + screen.scale * (1 - c[1] / c[3]) * (VIEW.height / 2)] as const;
  };
  /** The width of a ball on the floor of this row. */
  const ball = (z: number) => at(0.36, 0.36, z)[0] - at(-0.36, 0.36, z)[0];
  return { at, ball, screen, r };
}

/** On a screen wider than high: the width of a ball in pixels, at the flippers then at the far end: before the low camera, then what each size must keep. */
const BALLS: readonly (readonly [width: number, height: number, before: readonly [number, number], least: readonly [number, number]])[] = [
  [1280, 800, [32.9, 23.7], [49, 27]], [1280, 720, [29.6, 21.3], [44, 24]], [1024, 768, [31.6, 22.8], [40, 22]], [740, 360, [14.5, 10.5], [21, 12]],
];

describe.each(NAMES)('the room of %s', (name) => {
  it.each(BALLS)('has a larger ball where the player strikes it, and as large a one far away, on %i x %i', (width, height, before, [near, far]) => {
    const { ball } = seen(solidView(createRound(compile(TABLES[name], 'classic'), 3)), width, height);
    expect(ball(18.6)).toBeGreaterThan(near);
    expect(ball(1)).toBeGreaterThan(far);
    expect(ball(18.6) / before[0]).toBeGreaterThan(1.25);
    expect(ball(1) / before[1]).toBeGreaterThan(0.95);
  });

  it('keeps the ball in sight when the device is turned during a round, with the same camera on each side: the ball does not lead it', () => {
    const open = () => createRound(compile(TABLES[name], 'classic'), 3);
    const [flat, upright] = [solidView(open()), solidView(open())].map((view, i) => (i === 0 ? seen(view, 1280, 800) : seen(view, 800, 1280)).at(0, 0, 0));
    const round = open();
    const view = solidView(round);
    round.sim.launch(1);
    let turned = 0;
    for (let i = 1; i <= 240; i++) {
      view.before();
      round.update();
      view.see();
      view.update(1 / 60);
      const [q] = round.sim.balls;
      if (i % 20 > 0 || !q?.live || q.rail?.ride) continue;
      const lies = i % 40 > 0;
      const { at } = lies ? seen(view, 1280, 800) : seen(view, 800, 1280);
      const [x, y] = at(q.x, q.y + q.r, q.z);
      expect(x > 0 && x < (lies ? 1280 : 800) && y > 0 && y < (lies ? 800 : 1280), `update ${i}`).toBe(true);
      const [far, was] = [at(0, 0, 0), lies ? flat : upright];
      expect(Math.hypot(far[0] - was[0], far[1] - was[1])).toBeLessThan(0.01);
      turned++;
    }
    expect(turned).toBeGreaterThan(4);
  });

  it.each([[1280, 800], [740, 360]])('never hides a ball on its way to the flippers, seen from low behind them: %i x %i', (width, height) => {
    const init = { view: VIEW, theme: testTheme, reducedMotion: false, level: 'medium' as const };
    const [scene, balls] = [new FluidScene(init), new FluidScene(init)];
    const screen = screenOf(width, height);
    scene.free = screen.free;
    scene.allowed = true;
    solidView(createRound(compile(TABLES[name], 'classic'), 3)).render(scene, null);
    // Further up, every ball shows through what is before it. On both edges, beside what stands on the shoulders.
    balls.begin(scene.camera!, { whole: true });
    for (let z = 12.5; z < 18; z += 1.5) for (const x of [-4.2, 3.3]) balls.sphere(x, 0.36, z, 0.36, testTheme.accent);
    const shown = (scenery: boolean) => fillOf({ batches: [...(scenery ? scene.batches.filter(({ fixed }) => fixed) : []), ...balls.batches], camera: scene.camera, width: scene.width, height: scene.height } as unknown as Scene, screen, ({ fixed }) => fixed === true, 2).solid;
    expect(shown(true) / shown(false)).toBeGreaterThan(0.6);
  });

  it.each(SCREENS)('on a screen of %i x %i', (width, height, before, least) => {
    const world = compile(TABLES[name], 'classic');
    const { at, screen } = seen(solidView(createRound(world, 3)), width, height);
    const round = Array.from({ length: 19 }, (_, i) => at(SIDE * Math.cos((i * Math.PI) / 18), HIGH, 5 - SIDE * Math.sin((i * Math.PI) / 18)));
    const frame = [at(SIDE, HIGH, 21.9), ...round, at(-SIDE, HIGH, 21.9)];
    const area = Math.abs(frame.reduce((sum, [x, y], i) => sum + x * frame[(i + 1) % frame.length][1] - y * frame[(i + 1) % frame.length][0], 0)) / 2;
    const share = (100 * area) / (width * height);
    expect(share).toBeGreaterThan(least);
    expect(share).toBeGreaterThan(before - 0.1);
    // All of the frame, and a ball anywhere on a rail, are under what the page keeps for itself: on a wide screen it is on both sides.
    const top = screen.top + screen.free.y * screen.scale;
    for (const [x, y] of [...frame, ...world.rails.filter(({ lands }) => !lands).flatMap(({ pts }) => pts.map(([a, b, c]) => at(a, b + 0.72, c)))]) {
      expect(y).toBeGreaterThan(top - 0.5);
      expect(y).toBeLessThan(height);
      expect(x).toBeGreaterThan(-0.5);
      expect(x).toBeLessThan(width + 0.5);
    }
    // The capsule and the message of a wide screen are beside the frame: at their height it is not yet wide.
    if (width / height >= 6 / 5) expect(Math.min(...frame.filter(([, y]) => y < 190).map(([x]) => x)), 'the column at the left').toBeGreaterThan(Math.min(0.2 * width, 160));
  });
});

it.each([[1280, 800], [740, 360], [800, 1280], [360, 640]])('steps back while a ball is on an upper floor or flies to it, and only then, on %i x %i', (width, height) => {
  for (const still of [false, true]) {
    const round = createRound(compile(TABLES['earth-to-moon'], 'classic'), 3);
    const { sim } = round;
    const flight = sim.world.rails.find(({ lands }) => lands > 0)!;
    const view = solidView(round);
    const screen = screenOf(width, height);
    const r = new RecordingRenderer3D({ ...VIEW, reducedMotion: still });
    r.free = screen.free;
    const look = () => {
      r.record({ render3d: (r3) => view.render(r3, null) });
      const [{ projection: p, view: v }] = r.camera!.views;
      return (x: number, y: number, z: number) => {
        const e = [0, 1, 2, 3].map((i) => v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]);
        const c = [0, 1, 2, 3].map((i) => p[i] * e[0] + p[4 + i] * e[1] + p[8 + i] * e[2] + p[12 + i] * e[3]);
        return [screen.left + screen.scale * (c[0] / c[3] + 1) * (VIEW.width / 2), screen.top + screen.scale * (1 - c[1] / c[3]) * (VIEW.height / 2)] as const;
      };
    };
    const wide = () => { const at = look(); return at(4, 0, 18)[0] - at(-4, 0, 18)[0]; };
    const before = wide();
    // A real shot of the gun, from its hole to the upper floor.
    sim.set('gun', true);
    sim.launch(1);
    const [ball] = sim.balls;
    Object.assign(ball, { x: -0.4, z: 6.5, vx: 0, vz: -3 });
    const frame = () => {
      view.before();
      round.update();
      view.see();
      view.update(STEP);
    };
    let flown = 0;
    for (let i = 0; i < 900 && !(ball.floor === 1 && !ball.rail); i++) {
      frame();
      if (ball.rail !== flight) continue;
      flown++;
      const [px, py] = look()(ball.x, ball.y + 0.72, ball.z);
      expect(Math.min(px, width - px, py, height - py), `${still ? 'still, ' : ''}frame ${flown}`).toBeGreaterThan(0);
    }
    expect(flown).toBeGreaterThan(10);
    expect(ball.floor).toBe(1);
    // As long as it plays up there: the ball, and the whole round floor under it.
    const top = flight.pts.at(-1)![1];
    const [{ c: [cx, cz], r: radius }] = sim.world.table.arcs!.filter(({ floor }) => floor);
    let played = 0;
    for (let i = 0; i < 3000 && ball.floor === 1 && !ball.rail; i++) {
      frame();
      if (!(ball.floor === 1 && !ball.rail) || i % 6) continue;
      played++;
      const at = look();
      for (const [x, z] of [[ball.x, ball.z], ...Array.from({ length: 12 }, (_, n) => [cx + radius * Math.cos((n * Math.PI) / 6), cz + radius * Math.sin((n * Math.PI) / 6)])]) {
        const [px, py] = at(x, top + 0.36, z);
        expect(Math.min(px, width - px, py, height - py), `${still ? 'still, ' : ''}up there, frame ${i}, ${x.toFixed(1)} ${z.toFixed(1)}`).toBeGreaterThan(0);
      }
    }
    expect(played).toBeGreaterThan(5);
    expect(ball.floor === 1 && !ball.rail, 'it has left').toBe(false);
    // It is back before the ball is free again.
    for (let i = 0; i < 600 && ball.rail; i++) frame();
    expect(ball.rail).toBeNull();
    expect(wide() / before, 'back once it has left').toBeCloseTo(1, 2);
  }
});
