import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, STEP, tap } from '../../core/testing';
import { createRandom } from '../../core/random';
import type { RecordingRenderer } from '../../core/testing';
import gameModule from './index';
import {
  BALL_RADIUS,
  BRICK_COLS,
  BRICK_RIGHT,
  END_TIME,
  HEIGHT,
  LEVELS,
  LEVEL_CLEAR_TIME,
  MAX_SPEED,
  MIN_VERTICAL_ANGLE,
  PADDLE_HEIGHT,
  PADDLE_TOP,
  PADDLE_WIDTH,
  PADDLE_WIDTH_WIDE,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  SCORE_PER_BRICK,
  SCORE_PER_HIT,
  SCORE_PER_LEVEL,
  START_BALLS,
  WIDTH,
  buildBricks,
  clampPaddleX,
  createGame,
  launchBall,
  paddleBounceVelocity,
  paddleCenter,
  stepGame,
  withMinVertical,
  type Brick,
  type BrickEvent,
  type GameState,
} from './rules';
import { toCard } from '../../shell/build/card';
import { energyOf } from '../../shell/catalogue/organise';

const EPS = 1e-6;

function stepFor(state: GameState, seconds: number): void {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) stepGame(state, STEP);
}

/** Steps 1/60 at a time until `done` holds; returns false on timeout. */
function stepUntil(state: GameState, done: () => boolean, maxSteps = 60 * 30): boolean {
  for (let i = 0; i < maxSteps && !done(); i++) stepGame(state, STEP);
  return done();
}

function playingState(): GameState {
  const state = createGame({ widePaddle: false });
  state.phase = 'playing';
  return state;
}

/** A Brick from one of the lowest rows, so a shot from below meets it first. */
function lowestBrick(state: GameState, hits: number): Brick {
  const candidates = state.bricks.filter((brick) => brick.maxHits === hits);
  candidates.sort((a, b) => b.y - a.y);
  const brick = candidates[0];
  if (!brick) throw new Error('no brick with the requested hits');
  return brick;
}

/** Places the ball under a brick, aimed straight at its centre. */
function shootAtBrick(state: GameState, brick: Brick, speed = 300): void {
  state.phase = 'playing';
  state.ball.x = brick.x + brick.w / 2;
  state.ball.y = brick.y + brick.h + BALL_RADIUS + 30;
  state.ball.vx = 0;
  state.ball.vy = -speed;
}

/** Finds the ball disc in the recorded calls: full radius, fully opaque. */
function findBall(r: RecordingRenderer): { x: number; y: number } | null {
  for (const call of r.calls) {
    if (call.method !== 'circle') continue;
    const [cx, cy, radius, color] = call.args;
    if (radius === BALL_RADIUS && color[3] === 1) return { x: cx, y: cy };
  }
  return null;
}

/** Finds the paddle fill rect: paddle height at the paddle top. */
function findPaddle(r: RecordingRenderer): { x: number; width: number } | null {
  for (const call of r.calls) {
    if (call.method !== 'rect') continue;
    const [x, y, width, height] = call.args;
    if (y === PADDLE_TOP && height === PADDLE_HEIGHT) return { x, width };
  }
  return null;
}

describe('levels', () => {
  it('defines at least six garden motifs with both brick kinds', () => {
    expect(LEVELS.length).toBeGreaterThanOrEqual(6);
    LEVELS.forEach((level, levelIndex) => {
      for (const row of level.rows) expect(row).toHaveLength(BRICK_COLS);
      const bricks = buildBricks(levelIndex);
      expect(bricks.length).toBeGreaterThan(0);
      expect(bricks.some((brick) => brick.maxHits === 1)).toBe(true);
      expect(bricks.some((brick) => brick.maxHits === 2)).toBe(true);
      for (const brick of bricks) {
        expect(brick.x).toBeGreaterThanOrEqual(PLAY_LEFT);
        expect(brick.x + brick.w).toBeLessThanOrEqual(BRICK_RIGHT + EPS);
        expect(brick.y + brick.h).toBeLessThan(PADDLE_TOP);
      }
    });
  });
});

describe('paddle bounce', () => {
  it('sends the ball straight up from the centre and diagonally from the edges', () => {
    const speed = 400;
    const centre = paddleBounceVelocity(speed, 0);
    expect(centre.vx).toBeCloseTo(0, 9);
    expect(centre.vy).toBeCloseTo(-speed, 9);

    const left = paddleBounceVelocity(speed, -1);
    const right = paddleBounceVelocity(speed, 1);
    const half = paddleBounceVelocity(speed, 0.5);
    expect(left.vx).toBeLessThan(0);
    expect(right.vx).toBeGreaterThan(0);
    expect(Math.abs(half.vx)).toBeLessThan(Math.abs(right.vx));
    for (const velocity of [left, right]) {
      expect(Math.hypot(velocity.vx, velocity.vy)).toBeCloseTo(speed, 6);
      expect(Math.abs(velocity.vy)).toBeGreaterThanOrEqual(speed * Math.sin(MIN_VERTICAL_ANGLE) - EPS);
    }
  });

  it('clamps the impact offset and the paddle position', () => {
    expect(paddleBounceVelocity(300, 5).vx).toBeCloseTo(paddleBounceVelocity(300, 1).vx, 9);
    expect(clampPaddleX(-100, PADDLE_WIDTH)).toBe(PLAY_LEFT);
    expect(clampPaddleX(10_000, PADDLE_WIDTH)).toBe(PLAY_RIGHT - PADDLE_WIDTH);
  });

  it('bounces off the paddle according to where the ball lands', () => {
    const hitAt = (offsetX: number): GameState => {
      const state = playingState();
      state.ball.x = paddleCenter(state) + offsetX;
      state.ball.y = PADDLE_TOP - 30;
      state.ball.vx = 0;
      state.ball.vy = 220;
      expect(stepUntil(state, () => state.ball.vy < 0)).toBe(true);
      return state;
    };
    const centre = hitAt(0);
    expect(Math.abs(centre.ball.vx)).toBeLessThan(1);
    const rightState = playingState();
    rightState.ball.x = paddleCenter(rightState) + rightState.paddleWidth / 2 - 4;
    rightState.ball.y = PADDLE_TOP - 30;
    rightState.ball.vx = 0;
    rightState.ball.vy = 220;
    expect(stepUntil(rightState, () => rightState.ball.vy < 0)).toBe(true);
    expect(rightState.ball.vx).toBeGreaterThan(120);
  });

  it('never leaves the ball near-horizontal', () => {
    const nearHorizontal = withMinVertical(300, 2, 300);
    expect(Math.hypot(nearHorizontal.vx, nearHorizontal.vy)).toBeCloseTo(300, 6);
    expect(Math.abs(nearHorizontal.vy)).toBeGreaterThanOrEqual(300 * Math.sin(MIN_VERTICAL_ANGLE) - EPS);
    expect(nearHorizontal.vy).toBeGreaterThan(0);

    const upward = withMinVertical(-300, -2, 300);
    expect(upward.vy).toBeLessThan(0);
    expect(upward.vx).toBeLessThan(0);

    // A whole rally with an auto-tracking paddle keeps the invariant.
    const state = createGame({ widePaddle: false });
    expect(launchBall(state, createRandom(7))).toBe(true);
    let steps = 0;
    while (state.phase === 'playing' && steps < 60 * 60) {
      state.paddleX = clampPaddleX(state.ball.x - state.paddleWidth / 2, state.paddleWidth);
      stepGame(state, STEP);
      steps += 1;
      if (state.phase !== 'playing') break;
      const speed = Math.hypot(state.ball.vx, state.ball.vy);
      expect(speed).toBeGreaterThan(0);
      expect(Math.abs(state.ball.vy)).toBeGreaterThanOrEqual(speed * Math.sin(MIN_VERTICAL_ANGLE) - 1e-6);
    }
    expect(steps).toBeGreaterThan(120);
  });
});

describe('walls and bricks', () => {
  it('bounces off the left, right and top walls', () => {
    const left = playingState();
    left.bricks = [];
    left.ball.x = PLAY_LEFT + BALL_RADIUS + 3;
    left.ball.y = 420;
    left.ball.vx = -220;
    left.ball.vy = 160;
    stepFor(left, 0.2);
    expect(left.ball.vx).toBeGreaterThan(0);
    expect(left.ball.x).toBeGreaterThanOrEqual(PLAY_LEFT + BALL_RADIUS - EPS);

    const right = playingState();
    right.bricks = [];
    right.ball.x = PLAY_RIGHT - BALL_RADIUS - 3;
    right.ball.y = 420;
    right.ball.vx = 220;
    right.ball.vy = 160;
    stepFor(right, 0.2);
    expect(right.ball.vx).toBeLessThan(0);

    const top = playingState();
    top.bricks = [];
    top.ball.x = WIDTH / 2;
    top.ball.y = PLAY_TOP + BALL_RADIUS + 3;
    top.ball.vx = 90;
    top.ball.vy = -260;
    stepFor(top, 0.2);
    expect(top.ball.vy).toBeGreaterThan(0);
  });

  it('bounces out of an exact wall corner instead of escaping', () => {
    const state = playingState();
    state.bricks = [];
    state.ball.x = PLAY_LEFT + BALL_RADIUS + 2;
    state.ball.y = PLAY_TOP + BALL_RADIUS + 2;
    state.ball.vx = -212;
    state.ball.vy = -212;
    stepFor(state, 0.3);
    expect(state.ball.x).toBeGreaterThanOrEqual(PLAY_LEFT + BALL_RADIUS - EPS);
    expect(state.ball.y).toBeGreaterThanOrEqual(PLAY_TOP + BALL_RADIUS - EPS);
    expect(state.ball.vx).toBeGreaterThan(0);
    expect(state.ball.vy).toBeGreaterThan(0);
  });

  it('catches a ball when the paddle slides under it', () => {
    const state = playingState();
    state.ball.x = paddleCenter(state) + state.paddleWidth; // just right of the paddle
    state.ball.y = PADDLE_TOP + 2;
    state.ball.vx = 0;
    state.ball.vy = 200;
    state.paddleX = clampPaddleX(state.ball.x - state.paddleWidth / 2, state.paddleWidth);
    expect(stepUntil(state, () => state.ball.vy < 0)).toBe(true);
  });

  it('destroys a one-hit brick and scores for it', () => {
    const state = playingState();
    const brick = lowestBrick(state, 1);
    shootAtBrick(state, brick);
    expect(stepUntil(state, () => !brick.alive)).toBe(true);
    expect(brick.hits).toBe(0);
    expect(state.score).toBeGreaterThanOrEqual(SCORE_PER_BRICK);
    // The ball bounced back below the brick instead of passing through.
    expect(state.ball.y).toBeGreaterThan(brick.y + brick.h - EPS);
  });

  it('needs two hits for a two-hit brick, scoring on each hit', () => {
    const state = playingState();
    const brick = lowestBrick(state, 2);
    shootAtBrick(state, brick);
    expect(stepUntil(state, () => brick.hits === 1)).toBe(true);
    expect(brick.alive).toBe(true);
    expect(state.score).toBe(SCORE_PER_HIT);

    shootAtBrick(state, brick);
    expect(stepUntil(state, () => !brick.alive)).toBe(true);
    expect(state.score).toBe(SCORE_PER_HIT + SCORE_PER_BRICK);
  });

  it('cannot tunnel through a brick at maximum speed in one long step', () => {
    const state = playingState();
    state.speed = MAX_SPEED;
    const brick = lowestBrick(state, 1);
    // Park the ball just under the brick: one 0.08 s step at MAX_SPEED moves
    // it further than the brick height plus its own diameter.
    state.ball.x = brick.x + brick.w / 2;
    state.ball.y = brick.y + brick.h + BALL_RADIUS + 2;
    state.ball.vx = 0;
    state.ball.vy = -MAX_SPEED;
    stepGame(state, 0.08);
    expect(brick.alive).toBe(false);
    expect(state.ball.y).toBeGreaterThan(brick.y + brick.h);
  });
});

describe('lost ball, level change and win', () => {
  it('loses a ball and waits on the paddle again', () => {
    const state = playingState();
    state.ball.x = WIDTH / 2;
    state.ball.y = HEIGHT - 4;
    state.ball.vx = 40;
    state.ball.vy = 260;
    expect(stepUntil(state, () => state.phase === 'ready')).toBe(true);
    expect(state.ballsLeft).toBe(START_BALLS - 1);
    expect(state.ball.y).toBeCloseTo(PADDLE_TOP - BALL_RADIUS - 1, 6);
    expect(state.message).toContain('Il reste 2 balles');
  });

  it('ends the round when the last ball is lost', () => {
    const state = playingState();
    state.ballsLeft = 1;
    state.ball.x = WIDTH / 2;
    state.ball.y = HEIGHT - 4;
    state.ball.vx = 0;
    state.ball.vy = 260;
    expect(stepUntil(state, () => state.phase === 'lost-pending')).toBe(true);
    stepFor(state, 1);
    expect(state.phase).toBe('lost');
  });

  it('moves to the next level with score and balls preserved', () => {
    const state = playingState();
    state.ballsLeft = 2;
    const last = lowestBrick(state, 1);
    for (const brick of state.bricks) brick.alive = brick === last;
    last.hits = 1;
    shootAtBrick(state, last);
    expect(stepUntil(state, () => state.phase === 'level-clear')).toBe(true);
    const scoreAtClear = state.score;
    expect(scoreAtClear).toBeGreaterThanOrEqual(SCORE_PER_LEVEL);

    stepFor(state, LEVEL_CLEAR_TIME + 0.1);
    expect(state.levelIndex).toBe(1);
    expect(state.phase).toBe('ready');
    expect(state.ballsLeft).toBe(2);
    expect(state.score).toBe(scoreAtClear);
    expect(state.bricks).toHaveLength(buildBricks(1).length);
    expect(state.bricks.every((brick) => brick.alive)).toBe(true);
    expect(state.message).toContain('Niveau 2');
  });

  it('wins after the last brick of the last level', () => {
    const state = playingState();
    state.levelIndex = LEVELS.length - 1;
    state.bricks = buildBricks(state.levelIndex);
    const last = lowestBrick(state, 1);
    for (const brick of state.bricks) brick.alive = brick === last;
    last.hits = 1;
    shootAtBrick(state, last);
    expect(stepUntil(state, () => state.phase === 'won-pending')).toBe(true);
    stepFor(state, END_TIME + 0.1);
    expect(state.phase).toBe('won');
    expect(state.message).toContain('Bravo');
  });
});

describe('events', () => {
  /** Plays with a paddle that follows the ball, a little off centre so that the angles change. */
  const play = (seconds: number, tell?: (event: BrickEvent) => void) => {
    const state = createGame({ widePaddle: true });
    const random = createRandom(7);
    const story: unknown[] = [];
    for (let i = 0; i < seconds / STEP; i++) {
      launchBall(state, random, tell);
      state.paddleX = clampPaddleX(state.ball.x - state.paddleWidth * (0.1 + ((i * 37) % 101) * 0.008), state.paddleWidth);
      stepGame(state, STEP, tell);
      story.push(state.phase, state.score, state.ball.x, state.ball.y, state.paddleX);
    }
    return { state, story };
  };

  it('tells what happens without changing the round', () => {
    const events: BrickEvent[] = [];
    const told = play(600, (event) => events.push(event));
    expect(told.story).toEqual(play(600).story);
    const count = (type: BrickEvent['type']) => events.filter((event) => event.type === type).length;
    const cleared = events.filter((event) => event.type === 'noted' && event.what === 'cleared').length;
    expect(cleared).toBeGreaterThan(0);
    expect(told.state.score).toBe(
      count('changed') * SCORE_PER_HIT + count('removed') * SCORE_PER_BRICK + cleared * SCORE_PER_LEVEL,
    );
  });

  it('gives the ball as it was before the rebound', () => {
    const state = createGame({ widePaddle: false });
    const brick = lowestBrick(state, 2);
    shootAtBrick(state, brick);
    for (const other of state.bricks) if (other !== brick) other.alive = false;
    const events: BrickEvent[] = [];
    for (let i = 0; i < 60 && events.length === 0; i++) stepGame(state, STEP, (event) => events.push(event));
    expect(events).toEqual([{
      type: 'changed', brick: brick.id, x: brick.x + brick.w / 2, y: expect.closeTo(brick.y + brick.h + BALL_RADIUS, 6),
      vx: 0, vy: -300,
    }]);
    expect(state.ball.vy).toBeGreaterThan(0);
  });

  it('names the launch, a lost ball and a new level', () => {
    const state = createGame({ widePaddle: false });
    const events: BrickEvent[] = [];
    const tell = (event: BrickEvent) => events.push(event);
    launchBall(state, createRandom(1), tell);
    launchBall(state, createRandom(1), tell);
    state.ball.y = HEIGHT + BALL_RADIUS + 30;
    stepGame(state, STEP, tell);
    state.phase = 'level-clear';
    state.phaseTimer = 0;
    stepGame(state, STEP, tell);
    expect(events).toEqual(['launched', 'ball-lost', 'next-level'].map((what) => ({ type: 'noted', what })));
  });
});

describe('game instance, 2D view', () => {
  it('exposes a portrait meta with the wide-paddle option', () => {
    expect(gameModule.meta.id).toBe('briques');
    expect(gameModule.meta.view.height).toBeGreaterThan(gameModule.meta.view.width);
    const paddle = gameModule.meta.options?.find((option) => option.id === 'paddle');
    expect(paddle?.default).toBe('classique');
    expect(paddle?.choices.map((choice) => choice.value)).toContain('large');
    expect(gameModule.meta.rules.join(' ')).toContain('trois balles');
  });

  it('renders the HUD, the bricks, the paddle and the ball', () => {
    const game = gameModule.create(createTestContext({ seed: 3, meta: gameModule.meta, options: { vue: '2d' } }));
    press(game, 'primary');
    advance(game, 0.5);
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(r.calls.length).toBeGreaterThan(20);
    expect(r.texts().some((text) => text.startsWith('Score'))).toBe(false); // the page shows it
    expect(r.texts().some((text) => text.includes('Niveau 1'))).toBe(true);
    expect(findBall(r)).not.toBeNull();
    const paddle = findPaddle(r);
    expect(paddle?.width).toBe(PADDLE_WIDTH);
  });

  it('is playable by keyboard alone', () => {
    const game = gameModule.create(createTestContext({ seed: 5, meta: gameModule.meta, options: { vue: '2d' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    const start = findPaddle(r);
    expect(start).not.toBeNull();

    game.input({ type: 'action', action: 'right', phase: 'down' });
    advance(game, 0.5);
    game.input({ type: 'action', action: 'right', phase: 'up' });
    r.reset();
    game.render(r);
    const moved = findPaddle(r);
    expect(moved).not.toBeNull();
    expect(moved!.x).toBeGreaterThan(start!.x + 80);

    const before = findBall(r);
    press(game, 'primary');
    advance(game, 0.3);
    r.reset();
    game.render(r);
    const after = findBall(r);
    expect(before).not.toBeNull();
    expect(after).not.toBeNull();
    expect(after!.y).toBeLessThan(before!.y - 20);
  });

  it('follows the pointer and widens the paddle with the large option', () => {
    const game = gameModule.create(
      createTestContext({ seed: 9, meta: gameModule.meta, options: { paddle: 'large', vue: '2d' } }),
    );
    const r = createRecordingRenderer(gameModule.meta.view);
    game.render(r);
    expect(findPaddle(r)?.width).toBe(PADDLE_WIDTH_WIDE);

    game.input({ type: 'pointer', phase: 'move', x: 90, y: 300 });
    advance(game, 0.3);
    r.reset();
    game.render(r);
    const paddle = findPaddle(r);
    expect(paddle).not.toBeNull();
    expect(paddle!.x + paddle!.width / 2).toBeCloseTo(90, 0);
  });

  it('places the paddle on pointer down without launching, then launches on release', () => {
    const game = gameModule.create(createTestContext({ seed: 4, meta: gameModule.meta, options: { vue: '2d' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    const waitingY = PADDLE_TOP - BALL_RADIUS - 1;

    game.input({ type: 'pointer', phase: 'down', x: 90, y: 300 });
    advance(game, 0.3);
    r.reset();
    game.render(r);
    const placed = findPaddle(r);
    expect(placed).not.toBeNull();
    expect(placed!.x + placed!.width / 2).toBeCloseTo(90, 0);
    // The ball is still waiting on the placed paddle: placement did not launch it.
    expect(findBall(r)?.y).toBeCloseTo(waitingY, 6);

    game.input({ type: 'pointer', phase: 'move', x: 210, y: 300 });
    advance(game, 0.3);
    r.reset();
    game.render(r);
    const moved = findPaddle(r);
    expect(moved!.x + moved!.width / 2).toBeCloseTo(210, 0);
    expect(findBall(r)?.y).toBeCloseTo(waitingY, 6);

    game.input({ type: 'pointer', phase: 'up', x: 210, y: 300 });
    advance(game, 0.3);
    r.reset();
    game.render(r);
    expect(findBall(r)!.y).toBeLessThan(waitingY - 20);

    // A quick tap (down + up with no update between) launches from the tap position.
    const tapped = gameModule.create(createTestContext({ seed: 3, meta: gameModule.meta, options: { vue: '2d' } }));
    tap(tapped, 90, 300);
    advance(tapped, 0.1);
    const tr = createRecordingRenderer(gameModule.meta.view);
    tapped.render(tr);
    const tapBall = findBall(tr);
    expect(tapBall).not.toBeNull();
    expect(tapBall!.y).toBeLessThan(waitingY - 10);
    expect(tapBall!.x).toBeGreaterThan(88);
    expect(tapBall!.x).toBeLessThan(120);
  });

  it('drives a full round to a lost outcome through input and update', () => {
    const game = gameModule.create(createTestContext({ seed: 11, meta: gameModule.meta, options: { vue: '2d' } }));
    const r = createRecordingRenderer(gameModule.meta.view);
    const minX = PLAY_LEFT + BALL_RADIUS;
    const maxX = PLAY_RIGHT - BALL_RADIUS;
    const span = maxX - minX;
    const fold = (raw: number): number => {
      const period = 2 * span;
      const m = (((raw - minX) % period) + period) % period;
      return m <= span ? minX + m : maxX - (m - span);
    };

    let previous: { x: number; y: number } | null = null;
    let steps = 0;
    while (!game.outcome.value && steps < 60 * 240) {
      r.reset();
      game.render(r);
      const ball = findBall(r);
      if (ball && previous) {
        const vx = (ball.x - previous.x) / STEP;
        const vy = (ball.y - previous.y) / STEP;
        let target: number;
        if (vy > 1 && ball.y < PADDLE_TOP) {
          const landing = fold(ball.x + (vx * (PADDLE_TOP - BALL_RADIUS - ball.y)) / vy);
          target = landing < WIDTH / 2 ? PLAY_RIGHT - 10 : PLAY_LEFT + 10;
        } else {
          target = ball.x < WIDTH / 2 ? PLAY_RIGHT - 10 : PLAY_LEFT + 10;
        }
        game.input({ type: 'pointer', phase: 'move', x: target, y: ball.y });
      }
      previous = ball;
      if (steps % 5 === 0) press(game, 'primary');
      game.update(STEP);
      steps += 1;
    }

    expect(game.outcome.value).not.toBeNull();
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.outcome.value?.message).toContain('partie');
    expect(typeof game.outcome.value?.score).toBe('number');
  }, 60_000);
});

it('is lively for the time limits', () => {
  expect(energyOf(toCard(gameModule).meta)).toBe('lively');
});
