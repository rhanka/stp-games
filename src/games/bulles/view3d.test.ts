import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, STEP } from '../../core/testing';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { type Aim, createAim } from './aim';
import { drawCreature3D } from './creatures3d';
import { createEffects } from './effects';
import { drawWay, type Locate } from './hud';
import { SLING, VIEW } from './layout';
import { LEVELS } from './levels';
import { paletteOf } from './palette';
import {
  canShoot, CLAM, columnsOf, createGame, flightAt, type GameInit, isEmpty, KINDS, LAUNCH, LINE, MAX_ANGLE, RISE, ROWS, shoot, step, WIDTH,
} from './rules';
import { createBoatCamera, createLens, toScene } from './space';
import { createView, locateFlat, pointFlat } from './view';
import { createView3D } from './view3d';

const DEGREE = Math.PI / 180;

function stage(init: Partial<GameInit> = {}, seed = 1) {
  const fx = createEffects();
  const state = createGame({ random: createRandom(seed), tell: fx.tell, ...init });
  const aim = createAim(state);
  const view = createView3D(state, fx.effects, aim);
  return {
    state, aim, view, effects: fx.effects,
    run(seconds: number) {
      for (let t = 0; t < seconds; t += STEP) {
        fx.update(STEP);
        step(state, STEP);
      }
      aim.refresh();
    },
    scene: (reducedMotion = false) => createRecordingRenderer3D({ ...VIEW, reducedMotion }).record({ render3d: view.draw }),
  };
}

/** Centres of the white dots of the way, then of the ring where the bubble will hang. */
function dotsOf(game: { state: ReturnType<typeof stage>['state']; aim: Aim }, locate: Locate) {
  const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
  drawWay(r, paletteOf(r.theme), game.state, game.aim.path, game.aim.spot, 0, locate);
  const circles = r.calls.flatMap((call) => (call.method === 'circle' ? [call.args] : []));
  const white = circles.filter(([, , , color, options]) => color[0] === 1 && !options?.stroke);
  const ring = circles.findLast(([, , , , options]) => options?.stroke);
  return { dots: white.map(([x, y]) => ({ x, y })), ring: ring && { x: ring[0], y: ring[1] } };
}

/** From a point to the broken line of the dots. */
function awayFrom(dots: { x: number; y: number }[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 1; i < dots.length; i++) {
    const [a, b] = [dots[i - 1], dots[i]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, y - a.y - dy * t));
  }
  return best;
}

describe('aim in perspective', () => {
  // A reef for each kind of way: free, with rebounds, at high tide, in one current, in two.
  const cases = [['free', 0, 0], ['rebounds', 5, 0], ['high tide', 10, RISE], ['current', 15, 0], ['two currents', 17, 0]] as const;
  it.each(cases)('sends the bubble where the dots say, for every angle and on both sides: %s', (_, level, reef) => {
    for (let degrees = -76; degrees <= 76; degrees += 2) {
      const game = stage({ plan: LEVELS[level] });
      const { state, aim, view } = game;
      state.reef = reef;
      game.run(1);
      state.angle = degrees * DEGREE;
      aim.refresh();
      const { dots, ring } = dotsOf(game, view.locate);
      const around = { x: 0, y: 0 };
      const point: MutableVec3 = [0, 0, 0];
      shoot(state);
      let steps = 0;
      while (state.phase === 'flight') {
        const { x, y } = flightAt(state);
        if (steps++ % 4 === 0 && state.flown > 1) {
          // The ball of glass of the flying bubble, as the scene holds it.
          const scene = game.scene();
          toScene(x, y, point);
          const ball = scene.shapes('sphere').find(({ position, size }) => size[0] === Math.fround(0.94)
            && position.every((value, i) => Math.abs(value - point[i]) < 1e-4));
          expect(ball).toBeDefined();
          expect(project(scene.camera!, ...ball!.position, point)).toBe(true);
          [around.x, around.y] = point;
          // Between two dots, a way that bounces or bends leaves their straight line a little.
          if (state.flown < (state.path.count - 12) * 0.05) expect(awayFrom(dots, around.x, around.y)).toBeLessThan(7);
        }
        step(state, STEP);
      }
      // Drawn at its place, once at rest, where the ring was.
      const { row, column } = state.path;
      const kept = state.board.cells[row * WIDTH + column] >= 0;
      if (!kept) continue;
      const x = column + ((row + state.board.parity) % 2 === 0 ? 0.5 : 1);
      const seen = view.locate(x, aim.spot.y);
      expect(Math.hypot(seen.x - ring!.x, seen.y - ring!.y)).toBeLessThan(0.01);
    }
  });

  it('brings a finger back to the point of the board that is seen under it', () => {
    const { locate, pointAt } = createLens(createBoatCamera());
    const out = { x: 0, y: 0 };
    for (let x = 0; x <= WIDTH; x += 0.5) {
      for (let y = 0; y <= LAUNCH.y; y += 0.5) {
        const seen = locate(x, y);
        pointAt(seen.x, seen.y, out);
        expect(out.x).toBeCloseTo(x, 6);
        expect(out.y).toBeCloseTo(y, 6);
        const flat = locateFlat(x, y);
        pointFlat(flat.x, flat.y, out);
        expect([out.x, out.y]).toEqual([expect.closeTo(x, 6), expect.closeTo(y, 6)]);
      }
    }
  });

  it('shoots straight at the place that is tapped, on both sides', () => {
    const game = stage();
    const { state, aim, view } = game;
    const out = { x: 0, y: 0 };
    for (let x = 20; x <= 340; x += 16) {
      for (let y = 100; y <= 400; y += 25) {
        view.pointAt(x, y, out);
        expect(aim.point(out.x, out.y)).toBe(true);
        if (Math.abs(Math.atan2(out.x - LAUNCH.x, LAUNCH.y - out.y)) > MAX_ANGLE) continue;
        // On the screen, the slingshot, the tap and the way are on one line.
        const from = view.locate(LAUNCH.x, LAUNCH.y);
        const on = view.locate(LAUNCH.x + Math.sin(state.angle) * 2, LAUNCH.y - Math.cos(state.angle) * 2);
        const cross = (on.x - from.x) * (y - from.y) - (on.y - from.y) * (x - from.x);
        expect(Math.abs(cross) / Math.hypot(on.x - from.x, on.y - from.y)).toBeLessThan(0.5);
      }
    }
  });

  it('gives up the shot when the finger goes back to the boat', () => {
    const { aim, state } = stage();
    aim.point(5, 5);
    const { angle } = state;
    expect(aim.point(2, LAUNCH.y)).toBe(false);
    expect(state.angle).toBe(angle);
  });
});

describe('3D view', () => {
  it('has real perspective: the reef is smaller than the row near the boat, and everything stays in view', () => {
    const { locate } = createLens(createBoatCamera());
    const ratio = locate(3.5, 0.5).scale / locate(3.5, LAUNCH.y).scale;
    expect(ratio).toBeGreaterThan(0.55);
    expect(ratio).toBeLessThan(0.8);
    for (const x of [0, WIDTH]) {
      for (const y of [0, LINE, LAUNCH.y]) {
        const seen = locate(x, y);
        expect(seen.x).toBeGreaterThan(4);
        expect(seen.x).toBeLessThan(VIEW.width - 4);
        expect(seen.y).toBeGreaterThan(40);
      }
    }
    // Both views put the slingshot at the same place: the same finger, the same help.
    const sling = locate(LAUNCH.x, LAUNCH.y);
    expect(Math.hypot(sling.x - SLING.x, sling.y - SLING.y)).toBeLessThan(6);
  });

  it('casts a shadow on the water under each bubble', () => {
    const game = stage({ stage: 4 });
    game.run(1);
    const bubbles = [...game.state.board.cells].filter((cell) => cell >= 0).length;
    const onWater = game.scene().shapes('shadow').filter(({ position, size }) => position[1] < 0.05 && size[0] === Math.fround(1.05));
    expect(onWater).toHaveLength(bubbles);
  });

  it('stays within the budget, with a full board and its largest fall', () => {
    let most = 0;
    let draws = 0;
    const look = (game: ReturnType<typeof stage>) => {
      const { drawCalls, triangles } = game.scene().stats();
      most = Math.max(most, triangles);
      draws = Math.max(draws, drawCalls);
    };
    for (const [kind, bubble] of [0, 1, 2, 3, 4, 5].entries()) {
      const game = stage({ mode: 'sansfin', difficulty: 'difficile' }, kind + 1);
      const { state } = game;
      // Ten full rows: more than a round can hold for one shot.
      for (let row = 0; row < 10; row++) {
        for (let column = 0; column < columnsOf(state.board.parity, row); column++) state.board.cells[row * WIDTH + column] = row === 9 ? bubble : (kind + row) % KINDS;
      }
      state.loaded = bubble;
      game.run(1);
      look(game);
      shoot(state);
      for (let i = 0; i < 30; i++) {
        game.run(0.05);
        look(game);
      }
    }
    for (const plan of LEVELS) {
      const game = stage({ plan });
      game.run(0.6);
      look(game);
      // Cut at the top: the whole reef falls at once.
      const { state } = game;
      state.board.cells.forEach((cell, i) => {
        if (i < WIDTH && cell >= 0) state.board.cells[i] = 0;
      });
      const places = [...state.board.cells].flatMap((kind, i) => (kind >= 0 ? [{ x: (i % WIDTH) + 0.5, y: 0.5 + Math.floor(i / WIDTH) * 0.87, kind }] : []));
      state.tell({ type: 'fell', places, points: 0 });
      for (let i = 0; i < 6; i++) {
        game.run(0.1);
        look(game);
      }
    }
    console.log(`3D: ${most} triangles and ${draws} draws at most`);
    expect(most).toBeLessThanOrEqual(50_000);
    expect(draws).toBeLessThanOrEqual(60);
  });

  it('gives each creature its own outline, without any colour', () => {
    const outline = (kind: number) => {
      const r3 = createRecordingRenderer3D(VIEW).record({
        render3d(r) {
          r.begin(createBoatCamera());
          drawCreature3D(r, paletteOf(r.theme), kind, 0, false);
        },
      });
      const shapes = r3.shapes();
      for (const { position } of shapes) expect(Math.hypot(position[0], position[1])).toBeLessThan(0.47);
      return JSON.stringify(shapes.map(({ shape, size, position }) => [shape, size, position]));
    };
    expect(new Set(Array.from({ length: CLAM + 1 }, (_, kind) => outline(kind))).size).toBe(CLAM + 1);
  });

  it('moves in depth when creatures leap, and shows only rests with reduced motion', () => {
    const game = stage({ plan: LEVELS[0] });
    const { state } = game;
    game.run(1);
    const still = JSON.stringify(game.scene(true).shapes());
    game.run(0.4);
    expect(JSON.stringify(game.scene(true).shapes())).toBe(still);
    expect(JSON.stringify(game.scene().shapes())).not.toBe(still);
    state.angle = -7 * DEGREE;
    shoot(state);
    while (!canShoot(state)) game.run(STEP);
    game.run(0.2);
    expect(game.effects.flyers).toHaveLength(3);
    expect(game.scene().stats().instances).toBeGreaterThan(game.scene(true).stats().instances);
    game.run(3.2);
    expect(game.effects.flyers).toHaveLength(0);
    expect(isEmpty(state.board)).toBe(false);
    expect(ROWS).toBeGreaterThan(10);
  });

  it('keeps the same round as the flat view, which draws the same number of bubbles', () => {
    const game = stage({ stage: 2 });
    game.run(1);
    const r = createRecordingRenderer(VIEW);
    createView(game.state, game.effects, game.aim, ({ theme }) => paletteOf(theme)).draw(r);
    const rims = r.calls.filter((call) => call.method === 'circle' && call.args[2] === 36 * 0.48 && call.args[4]?.stroke !== undefined);
    const bubbles = [...game.state.board.cells].filter((cell) => cell >= 0).length;
    expect(rims.length).toBeGreaterThanOrEqual(bubbles);
  });
});
