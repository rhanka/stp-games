import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, press, STEP, testTheme } from '../../core/testing';
import type { Color, Theme } from '../../gl/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D, type RecordedShape } from '../../gl3d/testing';
import type { Camera, MutableVec3, Renderer3D } from '../../gl3d/types';
import module from './index';
import {
  BALL_RADIUS, buildBricks, clampPaddleX, createGame, type GameState, launchBall, LEVELS, PADDLE_WIDTH, PLAY_LEFT,
  PLAY_RIGHT, stepGame,
} from './rules';
import { createView3D, PADDLE_Z, sceneX, sceneZ, type View3D } from './view3d';

const { meta } = module;
const { view } = meta;
/** On a phone of 360 x 640, the canvas has 336 x 494 CSS px at most. */
const CSS = Math.min(336 / view.width, 494 / view.height);
const darkTheme: Theme = {
  ...testTheme, dark: true, background: testTheme.inverse, surface: testTheme.inverse, raised: testTheme.inverse,
  inverse: testTheme.background, text: testTheme.background,
};

const create = (options: Record<string, string> = {}, seed = 3) => module.create(createTestContext({ seed, meta, options }));
const cameraOf = (game: Pick<GameInstance, 'render3d'>) => createRecordingRenderer3D(view).record(game).camera!;
const shown = (camera: Camera, x: number, y: number, z: number): MutableVec3 => {
  const out: MutableVec3 = [0, 0, 0];
  expect(project(camera, x, y, z, out)).toBe(true);
  return out;
};
/** Where a place of the rules, along x, is seen on the row of the paddle. */
const screenX = (camera: Camera, place: number) => shown(camera, sceneX(place), 0.32, PADDLE_Z)[0];

/** The view alone over a state that a test can change. */
function createBench(levelIndex = 0) {
  const state = createGame({ widePaddle: false });
  state.levelIndex = levelIndex;
  state.bricks = buildBricks(levelIndex);
  const solid = createView3D(state);
  const step = (seconds: number, each = () => {}) => {
    for (let i = 0; i < seconds / STEP; i++) {
      stepGame(state, STEP, solid.tell);
      solid.update(STEP);
      each();
    }
  };
  return { state, solid, step, launch: () => launchBall(state, () => 0.5, solid.tell) };
}
const shapesOf = (solid: View3D, reducedMotion = false, theme = testTheme) =>
  createRecordingRenderer3D({ ...view, reducedMotion, theme }).record({ render3d: solid.draw }).shapes();

/** Boxes of the size of a brick, whatever its height. */
const brickBoxes = (shapes: RecordedShape[], { bricks }: GameState) => shapes.filter(({ shape, size }) =>
  shape === 'roundedBox' && Math.abs(size[0] - bricks[0].w / 20) < 1e-4 && Math.abs(size[2] - bricks[0].h / 20) < 1e-4);

/** Keeps the paddle under the ball, off its centre so that the angles change. */
const followBall = (state: GameState, i: number) => {
  state.paddleX = clampPaddleX(state.ball.x - state.paddleWidth * (0.1 + ((i * 37) % 101) * 0.008), state.paddleWidth);
};

describe('3D view', () => {
  it('is the default, and gives way to the choice of the player', () => {
    expect(create().render3d).toBeDefined();
    expect(create({ vue: '2d' }).render3d).toBeUndefined();
  });

  it('keeps the rules: the same gestures give the same round in both views', () => {
    for (const paddle of ['classique', 'large']) {
      // The gestures, as places of the board, are those of a player of the 2D view who follows the ball.
      const gestures: number[] = [];
      const play = (vue: string) => {
        const game = create({ vue, paddle });
        const camera = vue === '3d' ? cameraOf(game) : null;
        const random = createRandom(5);
        const r = createRecordingRenderer(view);
        const story: unknown[] = [];
        for (let i = 0; i < 90 / STEP && !game.outcome.value; i++) {
          if (i % 3 === 0) {
            if (!camera) {
              r.reset();
              game.render(r);
              const ball = r.calls.find((call) => call.method === 'circle' && call.args[2] === BALL_RADIUS)!;
              const place = (ball.args[0] as number) + (random() - 0.5) * (i < 45 / STEP ? 60 : 200);
              gestures.push(Math.round(Math.min(PLAY_RIGHT, Math.max(PLAY_LEFT, place))));
            }
            const place = gestures[i / 3];
            const x = camera ? screenX(camera, place) : place;
            game.input({ type: 'pointer', phase: i % 60 === 0 ? 'up' : 'move', x, y: 300 + (i % 200) });
          }
          game.update(STEP);
          story.push(game.status.value, game.score.value, game.outcome.value);
        }
        return story;
      };
      const flat = play('2d');
      expect(play('3d')).toEqual(flat);
      expect(flat.at(-2)).toBeGreaterThan(50);
    }
  });

  it('shows the whole frame between the score and the launch button', () => {
    const camera = cameraOf(create());
    for (const side of [-1, 1]) {
      for (const [x, y, z] of [[8.9, 1.3, -15], [8.9, 1.3, 12.5], [8.9, -0.6, 12.5], [8.2, -0.8, 14.6]]) {
        const [screen, height] = shown(camera, side * x, y, z);
        expect(screen).toBeGreaterThan(0);
        expect(screen).toBeLessThan(view.width);
        expect(height).toBeGreaterThan(60);
        expect(height).toBeLessThan(584);
      }
    }
  });

  it('looks solid at first glance', () => {
    const camera = cameraOf(create());
    const width = (y: number) => shown(camera, sceneX(PLAY_RIGHT), 0, sceneZ(y))[0] - shown(camera, sceneX(PLAY_LEFT), 0, sceneZ(y))[0];
    expect(width(56) / width(600)).toBeGreaterThan(0.72);
    expect(width(56) / width(600)).toBeLessThan(0.8);
    const front = (height: number, z: number) => (shown(camera, 0, 0, z)[1] - shown(camera, 0, height, z)[1]) * CSS;
    expect(front(0.62, sceneZ(80 + 24))).toBeGreaterThan(3);
    expect(front(0.64, PADDLE_Z + 0.35)).toBeGreaterThan(3);
  });

  it('keeps the paddle under the finger, whatever its height', () => {
    const game = create();
    const camera = cameraOf(game);
    const half = PADDLE_WIDTH / 2;
    const [left, right] = [PLAY_LEFT + half, PLAY_RIGHT - half].map((place) => screenX(camera, place));
    for (let finger = 0; finger <= view.width; finger += 4) {
      game.input({ type: 'pointer', phase: 'move', x: finger, y: (finger * 7) % view.height });
      advance(game, 20 * STEP);
      const ends = createRecordingRenderer3D(view).record(game).shapes('roundedBox').filter(({ size }) => Math.abs(size[0] - 0.4) < 1e-5);
      expect(ends).toHaveLength(2);
      const middle = shown(camera, (ends[0].position[0] + ends[1].position[0]) / 2, 0.32, PADDLE_Z)[0];
      // Only a rail stops it before the finger.
      expect(Math.abs(middle - Math.min(right, Math.max(left, finger))) * CSS).toBeLessThan(1.5);
    }
  });

  it('launches on release anywhere, and from the keyboard', () => {
    for (const y of [20, 300, 620]) {
      const game = create();
      const before = game.status.value;
      game.input({ type: 'pointer', phase: 'down', x: 180, y });
      advance(game, 0.2);
      expect(game.status.value).toBe(before);
      game.input({ type: 'pointer', phase: 'up', x: 180, y });
      expect(game.status.value).not.toBe(before);
    }
    const game = create();
    const before = game.status.value;
    press(game, 'primary');
    expect(game.status.value).not.toBe(before);
  });

  it('stands one box for each living brick, at the place of the rules, in every level', () => {
    LEVELS.forEach((_, levelIndex) => {
      const { state, solid, step } = createBench(levelIndex);
      state.bricks[3].alive = false;
      step(0.7);
      const boxes = brickBoxes(shapesOf(solid), state);
      const living = state.bricks.filter(({ alive }) => alive);
      expect(boxes).toHaveLength(living.length);
      living.forEach((brick, i) => {
        const { position, size } = boxes[i];
        expect(position[0]).toBeCloseTo(sceneX(brick.x + brick.w / 2), 4);
        expect(position[1]).toBeCloseTo(size[1] / 2, 4);
        expect(position[2]).toBeCloseTo(sceneZ(brick.y + brick.h / 2), 4);
        expect(size[1]).toBeCloseTo(brick.hits === 2 ? 1 : 0.62, 5);
      });
    });
  });

  it('rolls the ball on the lawn, never inside a brick', () => {
    const { state, solid, step, launch } = createBench();
    let i = 0;
    let turned = 0;
    let played = 0;
    step(60, () => {
      launch();
      followBall(state, i++);
      if (state.phase !== 'playing') return;
      played++;
      const [ball] = shapesOf(solid).filter(({ shape, color }) => shape === 'sphere' && color[3] === 1);
      expect(ball.position[1]).toBeCloseTo(0.4, 5);
      if (Math.abs(ball.up[1]) < 0.5) turned++;
      for (const brick of state.bricks) {
        if (!brick.alive) continue;
        const x = Math.max(sceneX(brick.x) - ball.position[0], 0, ball.position[0] - sceneX(brick.x + brick.w));
        const z = Math.max(sceneZ(brick.y) - ball.position[2], 0, ball.position[2] - sceneZ(brick.y + brick.h));
        expect(Math.hypot(x, z)).toBeGreaterThan(0.35);
      }
    });
    expect(played).toBeGreaterThan(1000);
    expect(turned).toBeGreaterThan(played / 5);
    expect(state.bricks.some(({ alive }) => !alive)).toBe(true);
  });
});

describe('movements', () => {
  it('drops the bricks into place in 0.7 s, and a launch ends it', () => {
    const { state, solid, step, launch } = createBench(5);
    const highest = () => Math.max(...brickBoxes(shapesOf(solid), state).map(({ position }) => position[1]));
    expect(highest()).toBeGreaterThan(4);
    step(0.2);
    expect(highest()).toBeGreaterThan(1);
    launch();
    expect(highest()).toBeCloseTo(0.5, 5);
  });

  it('breaks the top layer of a two-hit brick, then leaves a small ghost that is soon gone', () => {
    const { state, solid, step } = createBench();
    step(1);
    const brick = state.bricks.find(({ hits }) => hits === 2)!;
    const at = { brick: brick.id, x: brick.x + brick.w / 2, y: brick.y + brick.h + BALL_RADIUS, vx: 100, vy: -300 };
    const box = () => brickBoxes(shapesOf(solid), state)[brick.id];
    const sparks = () => shapesOf(solid).filter(({ shape, size }) => shape === 'box' && size[0] === size[1] && size[1] === size[2]);
    solid.tell({ type: 'changed', ...at });
    brick.hits = 1;
    step(0.05);
    expect(box().size[1]).toBeLessThan(1);
    expect(box().size[1]).toBeGreaterThan(0.62);
    // It rocks away from the ball: its top goes the way of the ball.
    expect(box().up[2]).toBeLessThan(-0.02);
    expect(sparks()).toHaveLength(4);
    step(0.2);
    expect(box().size[1]).toBeCloseTo(0.62, 5);
    expect(box().up[1]).toBeCloseTo(1, 5);

    step(0.5);
    expect(sparks()).toHaveLength(0);
    solid.tell({ type: 'removed', what: 'broken', ...at });
    brick.alive = false;
    const ghosts = () => shapesOf(solid).filter(({ shape, size }) => shape === 'roundedBox' && Math.abs(size[0] - 1.45) < 1e-5);
    step(STEP);
    expect(ghosts()).toHaveLength(1);
    expect(Math.hypot(...ghosts()[0].up)).toBeLessThan(0.8);
    expect(sparks()).toHaveLength(10);
    step(0.22);
    expect(ghosts()).toHaveLength(0);
  });

  it('opens one flower for each finished garden', () => {
    const { state, solid, step } = createBench(2);
    /** Scale of each flower, from the length of the axis of its petals. */
    const flowers = () => shapesOf(solid).filter(({ shape, size }) => shape === 'cylinder' && Math.abs(size[0] - 0.46) < 1e-5)
      .map(({ up }) => Math.hypot(...up)).map((scale) => (scale > 0.99 ? 'open' : scale > 0.45 ? 'opening' : 'bud'));
    expect(flowers()).toEqual(['open', 'open', 'bud', 'bud', 'bud', 'bud']);
    solid.tell({ type: 'noted', what: 'cleared' });
    state.phase = 'level-clear';
    state.phaseTimer = 1.3;
    step(0.1);
    expect(flowers()).toEqual(['open', 'open', 'opening', 'bud', 'bud', 'bud']);
    step(0.5);
    expect(flowers()).toEqual(['open', 'open', 'open', 'bud', 'bud', 'bud']);
    step(0.8);
    expect(state.levelIndex).toBe(3);
    expect(flowers()).toEqual(['open', 'open', 'open', 'bud', 'bud', 'bud']);
  });

  it('drops a lost ball over the end of the lawn, then grows a new one', () => {
    const { state, solid, step, launch } = createBench();
    launch();
    state.ball = { x: 60, y: 590, vx: 0, vy: 300 };
    const balls = () => shapesOf(solid).filter(({ shape, color }) => shape === 'sphere' && color[3] === 1);
    step(0.1);
    expect(balls()[0].position[1]).toBeLessThan(0.4);
    while (state.phase === 'playing') step(STEP);
    const sizes = () => balls().map(({ up }) => Math.hypot(...up));
    expect(sizes()).toHaveLength(2);
    expect(sizes()[1]).toBeLessThan(0.5);
    step(0.2);
    expect(sizes()).toHaveLength(1);
    expect(sizes()[0]).toBeCloseTo(1, 5);
  });

  it('shows everything at its end with reduced motion, straight after any event', () => {
    const { state, solid, step, launch } = createBench();
    const compare = () => {
      // A view that has seen nothing happen draws the same picture.
      const fresh = shapesOf(createView3D(state), true);
      expect(shapesOf(solid, true)).toEqual(fresh);
    };
    compare();
    let i = 0;
    step(30, () => {
      launch();
      followBall(state, i++);
      if (i % 5 === 0) compare();
    });
    for (const brick of state.bricks) brick.alive = false;
    solid.tell({ type: 'noted', what: 'cleared' });
    state.phase = 'won-pending';
    state.phaseTimer = 1;
    step(STEP);
    compare();
    expect(cameraOf({ render3d: solid.draw }).views[0].view).toEqual(cameraOf({ render3d: createView3D(state).draw }).views[0].view);
  });
});

describe('drawing', () => {
  it('stays within the budget in the fullest position of every level', () => {
    let most = 0;
    LEVELS.forEach((_, levelIndex) => {
      const { state, solid } = createBench(levelIndex);
      state.phase = 'playing';
      // More breaks at once than a round can give: every spark and every ghost is in the air.
      for (const { id, x, y } of state.bricks) solid.tell({ type: 'removed', what: 'broken', brick: id, x, y, vx: 9, vy: 300 });
      solid.update(STEP);
      const r3 = createRecordingRenderer3D(view).record({ render3d: solid.draw });
      const { triangles, drawCalls } = r3.stats();
      expect(drawCalls).toBeLessThanOrEqual(60);
      // The budget is the one of the solid shapes; a soft shadow has two triangles.
      most = Math.max(most, triangles - 2 * r3.shapes('shadow').length);
    });
    expect(most).toBeLessThan(15_000);
    expect(most).toBeGreaterThan(5_000);
  });

  it('makes its colours once for a theme, and no other during the round', () => {
    const { state, solid, step, launch } = createBench();
    const colors = new Set<Color>();
    const r3 = createRecordingRenderer3D(view);
    const at = { box: 6, cylinder: 5, cone: 5, sphere: 4 } as const;
    const spy = new Proxy<Renderer3D>(r3, {
      get(target, name) {
        const value = Reflect.get(target, name, target);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          if (name in at) colors.add(args[at[name as keyof typeof at]] as Color);
          return value.apply(target, args);
        };
      },
    });
    let i = 0;
    step(40, () => {
      launch();
      followBall(state, i++);
      r3.reset();
      solid.draw(spy);
    });
    // Eight colours of bricks in four tones, and about a dozen for the rest.
    expect(colors.size).toBeLessThan(50);
  });

  it('writes the texts of the 2D view over the scene, without a clear, in both themes', () => {
    const texts = (vue: string) => {
      const game = create({ vue });
      const r = createRecordingRenderer(view);
      const seen = new Set<string>();
      for (let i = 0; i < 60 / STEP && !game.outcome.value; i++) {
        press(game, 'primary');
        game.update(STEP);
        r.reset();
        game.render(r);
        for (const text of r.texts()) seen.add(text);
        if (vue === '3d') {
          expect(r.calls.some(({ method }) => method === 'clear')).toBe(false);
          for (const call of r.calls) if (call.method === 'text') expect(call.args[3] * CSS).toBeGreaterThanOrEqual(12);
        }
      }
      return [...seen];
    };
    expect(texts('3d')).toEqual(texts('2d'));
    expect(texts('3d')).toContain('Plus de balles');

    const { solid } = createBench();
    const light = shapesOf(solid);
    const dark = shapesOf(solid, false, darkTheme);
    expect(dark).toHaveLength(light.length);
    expect(dark.map(({ color }) => color)).not.toEqual(light.map(({ color }) => color));
  });
});
