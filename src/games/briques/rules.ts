/**
 * Pure rules for "Briques du jardin": a paddle-and-ball brick game.
 * No DOM, no rendering, no Math.random: the caller passes the seeded random
 * source to `launchBall`. The state is a plain mutable object advanced by
 * `stepGame`, which the tests exercise directly.
 *
 * Ball movement uses swept collision: each step casts the ball centre as a
 * moving point against walls, the paddle and the bricks expanded by the ball
 * radius, moves to the earliest contact, reflects, and repeats with the
 * remaining time. A fast ball therefore cannot tunnel through a thin brick.
 */

export const WIDTH = 360;
export const HEIGHT = 640;

/** Inner playfield bounds. The bottom stays open: a ball that falls out is lost. */
export const PLAY_LEFT = 16;
export const PLAY_RIGHT = WIDTH - 16;
export const PLAY_TOP = 64;

export const BALL_RADIUS = 8;

export const PADDLE_TOP = 556;
export const PADDLE_HEIGHT = 14;
export const PADDLE_WIDTH = 76;
export const PADDLE_WIDTH_WIDE = 112;
/** Keyboard paddle speed, in logical units per second. */
export const PADDLE_KEY_SPEED = 430;

export const BRICK_COLS = 9;
export const BRICK_GAP_X = 6;
export const BRICK_GAP_Y = 6;
export const BRICK_TOP = 80;
export const BRICK_HEIGHT = 24;
export const BRICK_LEFT = PLAY_LEFT + 8;
export const BRICK_RIGHT = PLAY_RIGHT - 8;
export const BRICK_WIDTH = (BRICK_RIGHT - BRICK_LEFT - BRICK_GAP_X * (BRICK_COLS - 1)) / BRICK_COLS;

export const START_BALLS = 3;
export const BASE_SPEED = 305;
export const SPEED_PER_LEVEL = 18;
export const SPEED_PER_DESTROYED_BRICK = 0.6;
export const MAX_SPEED = 560;

/** Steepest bounce off the paddle edge, measured from the vertical. */
export const MAX_PADDLE_ANGLE = (65 * Math.PI) / 180;
/** The ball always keeps at least this angle from the horizontal. */
export const MIN_VERTICAL_ANGLE = (24 * Math.PI) / 180;

export const SCORE_PER_HIT = 5;
export const SCORE_PER_BRICK = 10;
export const SCORE_PER_LEVEL = 50;

export const LEVEL_CLEAR_TIME = 1.3;
export const END_TIME = 1.4;

export interface LevelDef {
  /** French motif name, shown to the player. */
  name: string;
  /** One string per row: '.' empty, '1' one-hit brick, '2' two-hit brick. */
  rows: readonly string[];
}

/** Six original garden motifs. Two-hit bricks are the canopy/disc/head parts. */
export const LEVELS: readonly LevelDef[] = [
  {
    name: 'La tulipe',
    rows: [
      '....2....',
      '...222...',
      '...222...',
      '..22222..',
      '....1....',
      '.1.....1.',
      '..1...1..',
      '.1111111.',
    ],
  },
  {
    name: 'Le soleil',
    rows: [
      '..1...1..',
      '.1..2..1.',
      '...222...',
      '.1222221.',
      '.1222221.',
      '...222...',
      '.1..2..1.',
      '..1...1..',
    ],
  },
  {
    name: 'Le papillon',
    rows: [
      '1...2...1',
      '11..2..11',
      '111.2.111',
      '.1112111.',
      '..11211..',
      '.11...11.',
      '11.....11',
    ],
  },
  {
    name: "L'arrosoir",
    rows: [
      '.....222.',
      '....2...2',
      '.1..22222',
      '111222222',
      '..1222222',
      '....2222.',
      '....2222.',
      '....1111.',
    ],
  },
  {
    name: "L'abeille",
    rows: [
      '..11.11..',
      '.1111111.',
      '.2121212.',
      '221212122',
      '.2121212.',
      '.1111111.',
    ],
  },
  {
    name: 'Le pommier',
    rows: [
      '...222...',
      '.2222222.',
      '.2122212.',
      '222222222',
      '.2221222.',
      '..22222..',
      '....1....',
      '....1....',
      '...111...',
    ],
  },
];

export interface Brick {
  id: number;
  col: number;
  row: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hits: number;
  maxHits: number;
  alive: boolean;
  /** Index into theme.pieces; colour always backs up the hit pattern. */
  tone: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  tone: number;
}

export type Phase =
  | 'ready'
  | 'playing'
  | 'level-clear'
  | 'won-pending'
  | 'lost-pending'
  | 'won'
  | 'lost';

export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface GameState {
  phase: Phase;
  phaseTimer: number;
  levelIndex: number;
  score: number;
  ballsLeft: number;
  speed: number;
  paddleX: number;
  paddleWidth: number;
  ball: BallState;
  bricks: Brick[];
  particles: Particle[];
  /** Id of the brick most recently hit, for a short flash in the renderer. */
  flashBrickId: number;
  /** Signed launch angle from the vertical for the next waiting ball, shown by the aiming arrow. */
  launchAngle: number;
  flashTimer: number;
  time: number;
  /** Current French status message, mirrored into the instance signal. */
  message: string;
}

/**
 * What has just happened, for a view that needs to know when. Told just before the state changes: the place and the
 * velocity are those of the ball before the rebound. The rules never read anything back.
 */
export type BrickEvent =
  | { type: 'hit'; what: 'rail' | 'paddle'; x: number; y: number; vx: number; vy: number }
  /** A two-hit brick took its first hit. */
  | { type: 'changed'; brick: number; x: number; y: number; vx: number; vy: number }
  | { type: 'removed'; what: 'broken'; brick: number; x: number; y: number; vx: number; vy: number }
  | { type: 'noted'; what: 'launched' | 'ball-lost' | 'cleared' | 'next-level' };
export type Tell = (event: BrickEvent) => void;

const clamp = (value: number, min: number, max: number): number =>
  value < min ? min : value > max ? max : value;

export function speedForLevel(levelIndex: number): number {
  return Math.min(MAX_SPEED, BASE_SPEED + levelIndex * SPEED_PER_LEVEL);
}

export function levelIntroMessage(levelIndex: number): string {
  return `Niveau ${levelIndex + 1} — ${LEVELS[levelIndex].name}. Lancez la balle !`;
}

export function levelMessage(levelIndex: number): string {
  return `Niveau ${levelIndex + 1} — ${LEVELS[levelIndex].name}`;
}

export function buildBricks(levelIndex: number): Brick[] {
  const level = LEVELS[levelIndex];
  const bricks: Brick[] = [];
  level.rows.forEach((rowText, row) => {
    [...rowText].forEach((cell, col) => {
      if (cell === '.') return;
      const hits = cell === '2' ? 2 : 1;
      bricks.push({
        id: bricks.length,
        col,
        row,
        x: BRICK_LEFT + col * (BRICK_WIDTH + BRICK_GAP_X),
        y: BRICK_TOP + row * (BRICK_HEIGHT + BRICK_GAP_Y),
        w: BRICK_WIDTH,
        h: BRICK_HEIGHT,
        hits,
        maxHits: hits,
        alive: true,
        tone: (row * 3 + col) % 8,
      });
    });
  });
  return bricks;
}

export function clampPaddleX(x: number, paddleWidth: number): number {
  return clamp(x, PLAY_LEFT, PLAY_RIGHT - paddleWidth);
}

export function paddleCenter(state: GameState): number {
  return state.paddleX + state.paddleWidth / 2;
}

/** Velocity after a paddle bounce: the impact point steers the ball. */
export function paddleBounceVelocity(speed: number, offset: number): { vx: number; vy: number } {
  const angle = clamp(offset, -1, 1) * MAX_PADDLE_ANGLE;
  return { vx: speed * Math.sin(angle), vy: -speed * Math.cos(angle) };
}

/**
 * Rescales a velocity to `speed` and guarantees a minimum vertical component,
 * so the ball can never settle into a near-horizontal endless loop.
 */
export function withMinVertical(vx: number, vy: number, speed: number): { vx: number; vy: number } {
  const length = Math.hypot(vx, vy);
  if (length === 0) return { vx: 0, vy: -speed };
  let nextVx = (vx / length) * speed;
  let nextVy = (vy / length) * speed;
  const minVy = speed * Math.sin(MIN_VERTICAL_ANGLE);
  if (Math.abs(nextVy) < minVy) {
    const signY = nextVy < 0 ? -1 : 1;
    const signX = nextVx < 0 ? -1 : 1;
    nextVy = signY * minVy;
    nextVx = signX * Math.sqrt(Math.max(0, speed * speed - nextVy * nextVy));
  }
  return { vx: nextVx, vy: nextVy };
}

function applySpeed(state: GameState): void {
  const next = withMinVertical(state.ball.vx, state.ball.vy, state.speed);
  state.ball.vx = next.vx;
  state.ball.vy = next.vy;
}

export function stickBallToPaddle(state: GameState): void {
  state.ball.x = paddleCenter(state);
  state.ball.y = PADDLE_TOP - BALL_RADIUS - 1;
  state.ball.vx = 0;
  state.ball.vy = 0;
}

/** A random signed launch angle, 16 to 31 degrees from the vertical. */
function randomLaunchAngle(random: () => number): number {
  const sign = random() < 0.5 ? -1 : 1;
  return sign * (0.28 + random() * 0.27);
}

/** Launches a ball waiting on the paddle. Returns false when not ready. */
export function launchBall(state: GameState, random: () => number, tell?: Tell): boolean {
  if (state.phase !== 'ready') return false;
  tell?.({ type: 'noted', what: 'launched' });
  const angle = state.launchAngle;
  state.ball.vx = state.speed * Math.sin(angle);
  state.ball.vy = -state.speed * Math.cos(angle);
  applySpeed(state);
  state.phase = 'playing';
  state.message = levelMessage(state.levelIndex);
  // Roll the next waiting ball's angle now, so the aiming arrow can show it.
  state.launchAngle = randomLaunchAngle(random);
  return true;
}

export function createGame(options: { widePaddle: boolean }): GameState {
  const paddleWidth = options.widePaddle ? PADDLE_WIDTH_WIDE : PADDLE_WIDTH;
  const state: GameState = {
    phase: 'ready',
    phaseTimer: 0,
    levelIndex: 0,
    score: 0,
    ballsLeft: START_BALLS,
    speed: speedForLevel(0),
    paddleX: clampPaddleX(WIDTH / 2 - paddleWidth / 2, paddleWidth),
    paddleWidth,
    ball: { x: 0, y: 0, vx: 0, vy: 0 },
    bricks: buildBricks(0),
    particles: [],
    flashBrickId: -1,
    flashTimer: 0,
    launchAngle: 0.35,
    time: 0,
    message: levelIntroMessage(0),
  };
  stickBallToPaddle(state);
  return state;
}

function spawnParticles(state: GameState, brick: Brick, count: number): void {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + brick.col * 0.7;
    const speed = 60 + ((i * 37) % 70);
    state.particles.push({
      x: brick.x + brick.w / 2,
      y: brick.y + brick.h / 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 40,
      life: 0.45,
      maxLife: 0.45,
      tone: brick.tone,
    });
  }
  if (state.particles.length > 90) state.particles.splice(0, state.particles.length - 90);
}

function damageBrick(state: GameState, brick: Brick): void {
  brick.hits -= 1;
  state.flashBrickId = brick.id;
  state.flashTimer = 0.15;
  if (brick.hits > 0) {
    state.score += SCORE_PER_HIT;
    spawnParticles(state, brick, 4);
    return;
  }
  brick.alive = false;
  state.score += SCORE_PER_BRICK;
  spawnParticles(state, brick, 10);
  state.speed = Math.min(MAX_SPEED, state.speed + SPEED_PER_DESTROYED_BRICK);
}

interface Contact {
  t: number;
  kind: 'wall-x' | 'wall-top' | 'paddle' | 'brick';
  brick?: Brick;
  reflectX: boolean;
  reflectY: boolean;
  /** For a paddle contact entered through its top face. */
  paddleTop: boolean;
}

/** Earliest entry of the ray (x,y)+t*(vx,vy) into an axis-aligned box. */
function rayVsBox(
  x: number,
  y: number,
  vx: number,
  vy: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  maxT: number,
): { t: number; axisX: boolean; axisY: boolean } | null {
  let txEnter = -Infinity;
  let txExit = Infinity;
  let tyEnter = -Infinity;
  let tyExit = Infinity;
  if (vx > 0) {
    txEnter = (minX - x) / vx;
    txExit = (maxX - x) / vx;
  } else if (vx < 0) {
    txEnter = (maxX - x) / vx;
    txExit = (minX - x) / vx;
  } else if (x < minX || x > maxX) {
    return null;
  }
  if (vy > 0) {
    tyEnter = (minY - y) / vy;
    tyExit = (maxY - y) / vy;
  } else if (vy < 0) {
    tyEnter = (maxY - y) / vy;
    tyExit = (minY - y) / vy;
  } else if (y < minY || y > maxY) {
    return null;
  }
  const tEnter = Math.max(txEnter, tyEnter);
  const tExit = Math.min(txExit, tyExit);
  if (tEnter > tExit || tExit < 0 || tEnter > maxT || tEnter < -1e-9) return null;
  const t = Math.max(0, tEnter);
  const corner = Math.abs(txEnter - tyEnter) <= 1e-9;
  return { t, axisX: corner || txEnter > tyEnter, axisY: corner || tyEnter > txEnter };
}

function earliestContact(state: GameState, remaining: number): Contact | null {
  const { ball } = state;
  let best: Contact | null = null;
  const consider = (candidate: Contact): void => {
    if (!best || candidate.t < best.t - 1e-9) {
      best = candidate;
      return;
    }
    if (candidate.t <= best.t + 1e-9 && candidate.kind === 'paddle' && best.kind !== 'paddle') {
      best = candidate;
    }
  };

  if (ball.vx < 0) {
    const t = (PLAY_LEFT + BALL_RADIUS - ball.x) / ball.vx;
    if (t >= 0 && t <= remaining) consider({ t, kind: 'wall-x', reflectX: true, reflectY: false, paddleTop: false });
  }
  if (ball.vx > 0) {
    const t = (PLAY_RIGHT - BALL_RADIUS - ball.x) / ball.vx;
    if (t >= 0 && t <= remaining) consider({ t, kind: 'wall-x', reflectX: true, reflectY: false, paddleTop: false });
  }
  if (ball.vy < 0) {
    const t = (PLAY_TOP + BALL_RADIUS - ball.y) / ball.vy;
    if (t >= 0 && t <= remaining) consider({ t, kind: 'wall-top', reflectX: false, reflectY: true, paddleTop: false });
  }

  // The paddle only catches a ball falling onto its top face (or a side face).
  // A ball already below the top and rising passes through, so it cannot stick.
  // A ball that suddenly finds itself inside the paddle box (the player slid
  // the paddle under it) is caught on the top face right away.
  if (
    ball.vy > 0 &&
    ball.x >= state.paddleX - BALL_RADIUS &&
    ball.x <= state.paddleX + state.paddleWidth + BALL_RADIUS &&
    ball.y >= PADDLE_TOP - BALL_RADIUS &&
    ball.y < PADDLE_TOP + PADDLE_HEIGHT
  ) {
    consider({ t: 0, kind: 'paddle', brick: undefined, reflectX: false, reflectY: false, paddleTop: true });
  }
  if (ball.vy > 0) {
    const hit = rayVsBox(
      ball.x, ball.y, ball.vx, ball.vy,
      state.paddleX - BALL_RADIUS, PADDLE_TOP - BALL_RADIUS,
      state.paddleX + state.paddleWidth + BALL_RADIUS, PADDLE_TOP + PADDLE_HEIGHT + BALL_RADIUS,
      remaining,
    );
    if (hit) {
      consider({
        t: hit.t, kind: 'paddle', brick: undefined,
        reflectX: hit.axisX && !hit.axisY, reflectY: hit.axisY && !hit.axisX,
        paddleTop: hit.axisY,
      });
    }
  }

  for (const brick of state.bricks) {
    if (!brick.alive) continue;
    const hit = rayVsBox(
      ball.x, ball.y, ball.vx, ball.vy,
      brick.x - BALL_RADIUS, brick.y - BALL_RADIUS,
      brick.x + brick.w + BALL_RADIUS, brick.y + brick.h + BALL_RADIUS,
      remaining,
    );
    if (hit) {
      consider({
        t: hit.t, kind: 'brick', brick,
        reflectX: hit.axisX, reflectY: hit.axisY, paddleTop: false,
      });
    }
  }
  return best;
}

function tellContact(state: GameState, { kind, brick }: Contact, tell: Tell): void {
  const { x, y, vx, vy } = state.ball;
  if (!brick) tell({ type: 'hit', what: kind === 'paddle' ? 'paddle' : 'rail', x, y, vx, vy });
  else if (brick.hits > 1) tell({ type: 'changed', brick: brick.id, x, y, vx, vy });
  else tell({ type: 'removed', what: 'broken', brick: brick.id, x, y, vx, vy });
}

function moveBall(state: GameState, dt: number, tell?: Tell): void {
  let remaining = dt;
  for (let iteration = 0; iteration < 8 && remaining > 0; iteration++) {
    const contact = earliestContact(state, remaining);
    if (!contact) {
      state.ball.x += state.ball.vx * remaining;
      state.ball.y += state.ball.vy * remaining;
      return;
    }
    state.ball.x += state.ball.vx * contact.t;
    state.ball.y += state.ball.vy * contact.t;
    remaining -= contact.t;
    if (tell) tellContact(state, contact, tell);

    if (contact.kind === 'paddle' && contact.paddleTop) {
      const offset = (state.ball.x - paddleCenter(state)) / (state.paddleWidth / 2);
      const velocity = paddleBounceVelocity(state.speed, offset);
      state.ball.vx = velocity.vx;
      state.ball.vy = velocity.vy;
    } else {
      if (contact.reflectX) state.ball.vx = -state.ball.vx;
      if (contact.reflectY) state.ball.vy = -state.ball.vy;
    }
    if (contact.kind === 'brick' && contact.brick) {
      damageBrick(state, contact.brick);
      if (!state.bricks.some((brick) => brick.alive)) {
        completeLevel(state, tell);
        return;
      }
    }
    applySpeed(state);
    // Nudge off the surface so the next sub-step does not re-hit it at t = 0,
    // and keep the centre inside the walls (exact corner contacts included).
    // Skip the nudge when it would push the centre inside a neighbouring
    // brick: the swept test rejects a negative entry time, so the ball would
    // pass through that brick without hitting it.
    const length = Math.hypot(state.ball.vx, state.ball.vy) || 1;
    const nextX = clamp(
      state.ball.x + (state.ball.vx / length) * 0.02,
      PLAY_LEFT + BALL_RADIUS,
      PLAY_RIGHT - BALL_RADIUS,
    );
    const nextY = Math.max(state.ball.y + (state.ball.vy / length) * 0.02, PLAY_TOP + BALL_RADIUS);
    const insideBrick = state.bricks.some(
      (brick) =>
        brick.alive &&
        nextX > brick.x - BALL_RADIUS &&
        nextX < brick.x + brick.w + BALL_RADIUS &&
        nextY > brick.y - BALL_RADIUS &&
        nextY < brick.y + brick.h + BALL_RADIUS,
    );
    if (!insideBrick) {
      state.ball.x = nextX;
      state.ball.y = nextY;
    }
  }
  state.ball.x += state.ball.vx * remaining;
  state.ball.y += state.ball.vy * remaining;
}

function loseBall(state: GameState, tell?: Tell): void {
  tell?.({ type: 'noted', what: 'ball-lost' });
  state.ballsLeft -= 1;
  state.speed = speedForLevel(state.levelIndex);
  if (state.ballsLeft <= 0) {
    state.phase = 'lost-pending';
    state.phaseTimer = 0.9;
    state.message = 'Plus de balles. La partie est terminée…';
    return;
  }
  state.phase = 'ready';
  stickBallToPaddle(state);
  state.message =
    state.ballsLeft === 1
      ? 'Balle perdue ! Il reste 1 balle.'
      : `Balle perdue ! Il reste ${state.ballsLeft} balles.`;
}

function completeLevel(state: GameState, tell?: Tell): void {
  tell?.({ type: 'noted', what: 'cleared' });
  state.score += SCORE_PER_LEVEL;
  state.ball.vx = 0;
  state.ball.vy = 0;
  if (state.levelIndex >= LEVELS.length - 1) {
    state.phase = 'won-pending';
    state.phaseTimer = END_TIME;
    state.message = 'Bravo ! Tous les jardins sont terminés !';
  } else {
    state.phase = 'level-clear';
    state.phaseTimer = LEVEL_CLEAR_TIME;
    state.message = 'Motif terminé ! Niveau suivant…';
  }
}

function loadNextLevel(state: GameState, tell?: Tell): void {
  tell?.({ type: 'noted', what: 'next-level' });
  state.levelIndex += 1;
  state.bricks = buildBricks(state.levelIndex);
  state.speed = speedForLevel(state.levelIndex);
  state.phase = 'ready';
  stickBallToPaddle(state);
  state.message = levelIntroMessage(state.levelIndex);
}

function updateParticles(state: GameState, dt: number): void {
  for (const particle of state.particles) {
    particle.life -= dt;
    particle.vy += 260 * dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((particle) => particle.life > 0);
}

/** Advances the game by dt seconds. The paddle position is set by the caller. `tell` changes nothing to the round. */
export function stepGame(state: GameState, dt: number, tell?: Tell): void {
  if (state.phase === 'won' || state.phase === 'lost') return;
  state.time += dt;
  if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);
  updateParticles(state, dt);

  switch (state.phase) {
    case 'ready':
      stickBallToPaddle(state);
      return;
    case 'playing':
      moveBall(state, dt, tell);
      if (state.phase === 'playing' && state.ball.y - BALL_RADIUS > HEIGHT) loseBall(state, tell);
      return;
    case 'level-clear':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) loadNextLevel(state, tell);
      return;
    case 'won-pending':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'won';
        state.message = 'Bravo ! Vous avez terminé les six jardins.';
      }
      return;
    case 'lost-pending':
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'lost';
        state.message = 'Partie terminée. Vous pouvez commencer une nouvelle partie.';
      }
      return;
    default:
      return;
  }
}


