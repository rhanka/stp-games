/**
 * The same round with real volumes: a garden bed in a wooden frame, seen from a chair. One metre is 20 units of the rules,
 * the lawn lies at height 0. The scene reads the state of the rules, and their events for what moves only on the screen.
 * It draws no text: `index.ts` writes over it.
 */
import { createRandom } from '../../core/random';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { approach, createPerspectiveCamera } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import {
  BALL_RADIUS, type Brick, type BrickEvent, BRICK_COLS, HEIGHT, LEVELS, PADDLE_KEY_SPEED, PADDLE_TOP, PLAY_LEFT, PLAY_RIGHT,
  PLAY_TOP, WIDTH, type GameState, paddleCenter,
} from './rules';

const UNIT = 20;
export const sceneX = (x: number): number => (x - WIDTH / 2) / UNIT;
export const sceneZ = (y: number): number => (y - 350) / UNIT;

const RADIANS = Math.PI / 180;
/** The whole frame fills the width of the view; the score is above it, the launch button below. */
const TARGET_Z = 1.6;
const DISTANCE = 51.5;

const LAWN_TOP = 56;
const LAWN_END = 600;
const LAWN_FAR = sceneZ(LAWN_TOP);
const LAWN_NEAR = sceneZ(LAWN_END);
const LAWN_WIDTH = (PLAY_RIGHT - PLAY_LEFT) / UNIT;
const LAWN_THICKNESS = 0.6;
const STRIPES = 8;
const RAIL = 0.7;
const RAIL_TOP = 1.3;
/** The flowers stand on a lower step, where a lost ball drops. */
const BED_DEPTH = 2.1;
const BED_TOP = -0.5;

const LOW = 0.62;
const HIGH = 1;
const BALL = BALL_RADIUS / UNIT;
const PADDLE_HEIGHT = 0.64;
const PADDLE_DEPTH = 0.7;
export const PADDLE_Z = sceneZ(PADDLE_TOP) + PADDLE_DEPTH / 2;

// Durations in seconds.
const DROP_TIME = 0.32;
const REBOUND_TIME = 0.09;
const ROW_DELAY = 0.028;
const COLUMN_DELAY = 0.008;
const CHANGE_TIME = 0.16;
const BRIGHT_TIME = 0.15;
const GHOST_TIME = 0.22;
const SINK_TIME = 0.12;
const GROW_TIME = 0.18;
const BLOOM_TIME = 0.5;
const HOP_TIME = 0.28;
const HOP_DELAY = 0.09;
const SPARK_TIME = 0.45;
const NUDGE_TIME = 0.16;

const DROP_HEIGHT = 4;
/** Metres along the lawn, about 3 CSS px. */
const NUDGE = 0.22;
const LEAN = 4 * RADIANS;
const ROCK = 3 * RADIANS;
const GRAVITY = 16;
const MAX_SPARKS = 120;
const MAX_GHOSTS = 12;
const MAX_BRICKS = BRICK_COLS * Math.max(...LEVELS.map(({ rows }) => rows.length));
/** Longer than any motion: what never happened is over. */
const LONG_AGO = -100;

/** Of the petals of each flower, from left to right. One flower opens for each garden. */
const PETALS = [7, 1, 6, 0, 2, 5] as const;
const FLOWER_X = [-7, -4.6, -2.2, 2.2, 4.6, 7] as const;
const FLOWER_Z = LAWN_NEAR + 1.05;
const BUD = 0.42;

/** A brick of one colour. The marks also tell the two kinds apart: two dots, or two bars. */
interface BrickColors { low: Color; high: Color; lowBright: Color; mark: Color }

/** Every colour of a frame, mixed once for each theme. */
interface Colors {
  look: SceneLook;
  lawn: Color;
  stripe: Color;
  wood: Color;
  soil: Color;
  bricks: readonly BrickColors[];
  ball: Color;
  band: Color;
  /** Behind the ball, from the nearest to the furthest. */
  trail: readonly Color[];
  paddle: Color;
  paddleEnd: Color;
  stem: Color;
  heart: Color;
}

const WHITE: Color = [1, 1, 1, 1];
/** The garden around the bed, by day and in the evening. */
const MEADOW: readonly [Color, Color] = [[0.72, 0.82, 0.62, 1], [0.13, 0.2, 0.12, 1]];

function createColors(theme: Theme): Colors {
  const { dark, background, surface, raised, text, accent, vivid: pieces } = theme;
  const lawn = mix(surface, pieces[4], dark ? 0.22 : 0.35);
  const wood = mix(raised, pieces[1], dark ? 0.34 : 0.55);
  const ink = dark ? background : text;
  const ball = dark ? theme.inverse : text;
  return {
    // The light comes from the far left, so that the front of a box is darker than its top.
    look: { background: dark ? MEADOW[1] : MEADOW[0], light: [-0.45, 0.8, -0.4] },
    lawn,
    stripe: mix(lawn, dark ? text : raised, dark ? 0.05 : 0.14),
    wood,
    soil: mix(wood, ink, 0.45),
    bricks: pieces.map((piece): BrickColors => {
      const low = mix(piece, raised, 0.2);
      return { low, high: piece, lowBright: mix(low, WHITE, 0.3), mark: mix(piece, ink, 0.8) };
    }),
    ball,
    band: mix(ball, dark ? background : raised, 0.45),
    trail: [0.3, 0.15, 0.1].map((alpha) => withAlpha(accent, alpha)),
    paddle: accent,
    // Pale in both themes: the ends tell how long the paddle is.
    paddleEnd: mix(accent, dark ? text : raised, 0.6),
    stem: mix(pieces[4], ink, 0.25),
    heart: pieces[5],
  };
}

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; size: number; life: number; tone: number }
/** `tone` of a spark off the frame, instead of an index in `theme.vivid`. */
const WOOD = -1;
/** The same for a spark off the paddle. */
const PADDLE_TONE = -2;

/** What is left of a broken brick for a moment. `heading` is the way the ball was going, around y. */
interface Ghost { x: number; z: number; heading: number; tone: number; at: number }

export interface View3D {
  /** Hears the events of the rules. */
  tell(event: BrickEvent): void;
  /** Moves everything, once per step of the rules. */
  update(dt: number): void;
  draw(r3: Renderer3D): void;
  /** Place of the rules, along x, where the paddle is seen under a finger at `x`. The height of the finger does not matter. */
  paddleAt(x: number): number;
}

/** From 0 to 1, and it stays there. */
const progress = (age: number, duration: number) => Math.min(1, Math.max(0, age / duration));
/** There and back: 0 at both ends. */
const bump = (age: number, duration: number) => Math.sin(Math.PI * progress(age, duration));
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Height of a brick that falls into place, `age` seconds after its start: one fall, then one rebound of 8 %. */
function dropHeight(age: number): number {
  if (age >= DROP_TIME + REBOUND_TIME) return 0;
  if (age < DROP_TIME) return DROP_HEIGHT * (1 - progress(age, DROP_TIME) ** 2);
  const t = (age - DROP_TIME) / REBOUND_TIME;
  return DROP_HEIGHT * 0.08 * 4 * t * (1 - t);
}

export function createView3D(state: GameState): View3D {
  const camera = createPerspectiveCamera({ width: WIDTH, height: HEIGHT }, {
    target: [0, 0, TARGET_Z],
    distance: DISTANCE,
    pitch: 60 * RADIANS,
    fov: 40 * RADIANS,
    near: 25,
    far: 90,
  });
  // With no yaw, the depth is the same all along the paddle row: one straight line links the screen to the rules.
  const point: MutableVec3 = [0, 0, 0];
  const shownAt = (x: number) => {
    project(camera, sceneX(x), PADDLE_HEIGHT / 2, PADDLE_Z, point);
    return point[0];
  };
  const firstX = shownAt(PLAY_LEFT);
  const slope = (PLAY_RIGHT - PLAY_LEFT) / (shownAt(PLAY_RIGHT) - firstX);

  /** Its own generator: `ctx.random` belongs to the rules. */
  const random = createRandom(1);
  let theme: Theme | null = null;
  let colors: Colors;

  /** Seconds since the start, pauses excluded. Every motion keeps the time of its start. */
  let clock = 0;
  let dealtAt = 0;
  let sunkAt = LONG_AGO;
  let lostAt = LONG_AGO;
  let clearedAt = LONG_AGO;
  let roll = 0;
  let lean = 0;
  let paddleX = state.paddleX;
  /** Way of the ball around y, for its band. */
  let heading = 0;
  /** Where the last ball left the lawn, with its speed, in metres. */
  const lost = { x: 0, z: 0, vx: 0, vz: 0 };
  const changedAt = new Float64Array(MAX_BRICKS).fill(LONG_AGO);
  const changedHeading = new Float64Array(MAX_BRICKS);
  const sparks = Array.from({ length: MAX_SPARKS }, (): Spark => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0, life: 0, tone: 0 }));
  let nextSpark = 0;
  const ghosts = Array.from({ length: MAX_GHOSTS }, (): Ghost => ({ x: 0, z: 0, heading: 0, tone: 0, at: LONG_AGO }));
  let nextGhost = 0;
  /** Where the last brick was broken: the petals of a finished garden fly from there. */
  let lastX = 0;
  let lastZ = 0;

  const deal = () => {
    dealtAt = clock;
    changedAt.fill(LONG_AGO);
  };

  /** Throws sparks from a point, more or less along `vx`, `vz`. `tone` null takes the colours of the petals in turn. */
  const burst = (count: number, x: number, y: number, z: number, vx: number, vz: number, spread: number, tone: number | null) => {
    for (let i = 0; i < count; i++) {
      const spark = sparks[nextSpark];
      nextSpark = (nextSpark + 1) % MAX_SPARKS;
      const angle = ((i + random()) / count) * 2 * Math.PI;
      const speed = spread * (0.5 + random() * 0.5);
      spark.x = x;
      spark.y = y;
      spark.z = z;
      spark.vx = vx + Math.sin(angle) * speed;
      spark.vy = 3 + random() * 3;
      spark.vz = vz + Math.cos(angle) * speed;
      spark.size = 0.16 + random() * 0.16;
      spark.life = SPARK_TIME;
      spark.tone = tone ?? PETALS[i % PETALS.length];
    }
  };

  const note = (what: Extract<BrickEvent, { type: 'noted' }>['what']) => {
    if (what === 'next-level') {
      deal();
    } else if (what === 'launched') {
      // The round never waits for the bricks nor for the new ball.
      dealtAt = LONG_AGO;
      lostAt = LONG_AGO;
    } else if (what === 'cleared') {
      clearedAt = clock;
      burst(24, lastX, LOW, lastZ, 0, 0, 5, null);
    } else {
      const { ball } = state;
      lostAt = clock;
      lost.x = sceneX(ball.x);
      lost.z = sceneZ(ball.y);
      lost.vx = ball.vx / UNIT;
      lost.vz = ball.vy / UNIT;
    }
  };

  const tell = (event: BrickEvent) => {
    if (event.type === 'noted') {
      note(event.what);
      return;
    }
    const { vx, vy } = event;
    const speed = Math.hypot(vx, vy) || 1;
    // The contact is on the edge of the ball. The sparks come back from there.
    const x = sceneX(event.x) + (vx / speed) * BALL;
    const z = sceneZ(event.y) + (vy / speed) * BALL;
    const backX = (-vx / speed) * 2;
    const backZ = (-vy / speed) * 2;
    if (event.type === 'hit') {
      if (event.what === 'paddle') sunkAt = clock;
      burst(4, x, BALL, z, backX, backZ, 2.5, event.what === 'paddle' ? PADDLE_TONE : WOOD);
      return;
    }
    const brick = state.bricks[event.brick];
    const way = Math.atan2(vx, vy);
    if (event.type === 'changed') {
      changedAt[brick.id] = clock;
      changedHeading[brick.id] = way;
      burst(4, x, HIGH, z, backX, backZ, 2.5, brick.tone);
      return;
    }
    const ghost = ghosts[nextGhost];
    nextGhost = (nextGhost + 1) % MAX_GHOSTS;
    ghost.x = lastX = sceneX(brick.x + brick.w / 2);
    ghost.z = lastZ = sceneZ(brick.y + brick.h / 2);
    ghost.heading = way;
    ghost.tone = brick.tone;
    ghost.at = clock;
    burst(10, lastX, LOW, lastZ, -backX, -backZ, 3.5, brick.tone);
  };

  const update = (dt: number) => {
    clock += dt;
    const { ball } = state;
    if (state.phase === 'playing') {
      roll = (roll + (Math.hypot(ball.vx, ball.vy) * dt) / BALL_RADIUS) % (2 * Math.PI);
      heading = Math.atan2(ball.vx, ball.vy);
    }
    const speed = dt > 0 ? (state.paddleX - paddleX) / dt / PADDLE_KEY_SPEED : 0;
    paddleX = state.paddleX;
    lean = approach(lean, LEAN * Math.max(-1, Math.min(1, speed)), 1 / 0.08, dt);
    for (let i = 0; i < MAX_SPARKS; i++) {
      const spark = sparks[i];
      if (spark.life <= 0) continue;
      spark.life -= dt;
      spark.vy -= GRAVITY * dt;
      spark.x += spark.vx * dt;
      spark.y = Math.max(spark.size / 2, spark.y + spark.vy * dt);
      spark.z += spark.vz * dt;
    }
    const nudge = progress(clock - clearedAt, NUDGE_TIME);
    camera.moveTo(0, 0, TARGET_Z + NUDGE * bump(clock - clearedAt, NUDGE_TIME) * (1 - nudge));
  };

  const drawBrick = (r3: Renderer3D, brick: Brick, still: boolean) => {
    const x = sceneX(brick.x + brick.w / 2);
    const z = sceneZ(brick.y + brick.h / 2);
    const width = brick.w / UNIT;
    const depth = brick.h / UNIT;
    const { low, high, lowBright, mark } = colors.bricks[brick.tone];
    const strong = brick.hits > 1;
    const hitAge = still ? Infinity : clock - changedAt[brick.id];
    const height = strong ? HIGH : LOW + (HIGH - LOW) * (1 - easeOut(progress(hitAge, CHANGE_TIME)));
    const y = still ? 0 : dropHeight(clock - dealtAt - brick.row * ROW_DELAY - brick.col * COLUMN_DELAY);
    // Moved away from the light: it shows on the right of the brick, and in front of it.
    r3.shadow(x + 0.4, 0.005, z + 0.4, width + 0.5, depth + 0.55);
    r3.push();
    r3.translate(x, y, z);
    if (hitAge < CHANGE_TIME) {
      const way = changedHeading[brick.id];
      r3.rotateY(way);
      r3.rotateX(ROCK * bump(hitAge, CHANGE_TIME));
      r3.rotateY(-way);
    }
    r3.box(0, height / 2, 0, width, height, depth, strong ? high : hitAge < BRIGHT_TIME ? lowBright : low, 0.15);
    if (strong) {
      r3.box(0, height, -0.22, 0.95, 0.05, 0.13, mark);
      r3.box(0, height, 0.22, 0.95, 0.05, 0.13, mark);
    } else {
      // On the diagonal: side by side, they would look like eyes.
      r3.cylinder(-0.36, height, 0.24, 0.12, 0.05, mark);
      r3.cylinder(0.36, height, -0.24, 0.12, 0.05, mark);
    }
    r3.pop();
  };

  const drawGhosts = (r3: Renderer3D) => {
    for (let i = 0; i < MAX_GHOSTS; i++) {
      const ghost = ghosts[i];
      const t = progress(clock - ghost.at, GHOST_TIME);
      if (t >= 1) continue;
      const way = 0.6 * easeOut(t);
      r3.push();
      r3.translate(ghost.x + Math.sin(ghost.heading) * way, LOW / 2 + 0.6 * Math.sin(Math.PI * t), ghost.z + Math.cos(ghost.heading) * way);
      r3.rotateY(ghost.heading);
      r3.rotateX(70 * RADIANS * t);
      r3.rotateY(-ghost.heading);
      r3.scale(0.8 * (1 - t)); // smaller at once: it is not a brick to hit any more
      r3.box(0, 0, 0, 1.45, LOW, 1.2, colors.bricks[ghost.tone].lowBright, 0.15);
      r3.pop();
    }
  };

  const drawSparks = (r3: Renderer3D) => {
    for (let i = 0; i < MAX_SPARKS; i++) {
      const { life, size, tone, x, y, z } = sparks[i];
      if (life <= 0) continue;
      const side = size * (0.4 + (0.6 * life) / SPARK_TIME);
      const color = tone === WOOD ? colors.wood : tone === PADDLE_TONE ? colors.paddleEnd : colors.bricks[tone].high;
      r3.box(x, y, z, side, side, side, color);
    }
  };

  /** The ball at any place, rolling the way it goes. */
  const drawBall = (r3: Renderer3D, x: number, y: number, z: number, size: number, turn: number) => {
    r3.push();
    r3.translate(x, y, z);
    r3.rotateY(heading);
    r3.rotateX(turn);
    r3.scale(size);
    r3.sphere(0, 0, 0, BALL, colors.ball);
    r3.cylinder(0, 0, 0, BALL + 0.012, 0.16, colors.band);
    r3.pop();
  };

  const drawBalls = (r3: Renderer3D, still: boolean) => {
    const { ball, phase } = state;
    const lostAge = still ? Infinity : clock - lostAt;
    if (lostAge < GROW_TIME) {
      const fall = progress(lostAge, GROW_TIME);
      const y = Math.max(BED_TOP + BALL, overLawnEnd(lost.z) - 3 * fall);
      drawBall(r3, lost.x + lost.vx * lostAge * 0.3, y, lost.z + lost.vz * lostAge * 0.3, 1 - fall, roll);
    }
    if (phase === 'lost-pending' || phase === 'lost') return;
    const x = sceneX(ball.x);
    const z = sceneZ(ball.y);
    if (z < LAWN_NEAR) r3.shadow(x + 0.12, 0.01, z + 0.1, 1.05, 0.95);
    drawBall(r3, x, overLawnEnd(z), z, phase === 'ready' ? easeOut(progress(lostAge, GROW_TIME)) : 1, still ? 0 : roll);
    if (phase !== 'playing' || still) return;
    const speed = Math.hypot(ball.vx, ball.vy) || 1;
    for (let k = 1; k <= colors.trail.length; k++) {
      const back = (k * 11) / UNIT / speed;
      const behind = z - ball.vy * back;
      r3.sphere(x - ball.vx * back, overLawnEnd(behind), behind, BALL * (1 - k * 0.16), colors.trail[k - 1]);
    }
  };

  const drawPaddle = (r3: Renderer3D, still: boolean) => {
    const width = state.paddleWidth / UNIT;
    const x = sceneX(paddleCenter(state));
    r3.shadow(x + 0.3, 0.008, PADDLE_Z + 0.35, width + 0.4, PADDLE_DEPTH + 0.6);
    r3.push();
    r3.translate(x, still ? 0 : -0.12 * bump(clock - sunkAt, SINK_TIME), PADDLE_Z);
    r3.rotateZ(still ? 0 : -lean);
    r3.box(0, PADDLE_HEIGHT / 2, 0, width - 0.3, PADDLE_HEIGHT, PADDLE_DEPTH, colors.paddle, 0.3);
    for (let side = -1; side <= 1; side += 2) {
      r3.box(side * (width / 2 - 0.2), PADDLE_HEIGHT / 2 + 0.02, 0, 0.4, PADDLE_HEIGHT + 0.04, PADDLE_DEPTH + 0.06, colors.paddleEnd, 0.2);
    }
    r3.pop();
  };

  /** An arrow on the lawn, along the way the waiting ball will go. */
  const drawAim = (r3: Renderer3D) => {
    r3.push();
    r3.translate(sceneX(state.ball.x), 0.03, sceneZ(state.ball.y));
    r3.rotateY(-state.launchAngle);
    r3.box(0, 0, -1.15, 0.15, 0.05, 1.1, colors.paddle);
    r3.translate(0, 0, -1.7);
    for (let side = -1; side <= 1; side += 2) {
      r3.push();
      r3.rotateY(side * 40 * RADIANS);
      r3.box(0, 0, 0.25, 0.15, 0.05, 0.6, colors.paddle);
      r3.pop();
    }
    r3.pop();
  };

  /** One flower is open for each finished garden: the scene itself tells the progress. */
  const drawFlowers = (r3: Renderer3D, still: boolean) => {
    const { phase, levelIndex } = state;
    const won = phase === 'won-pending' || phase === 'won';
    const cleared = won || phase === 'level-clear';
    const age = still ? Infinity : clock - clearedAt;
    for (let i = 0; i < LEVELS.length; i++) {
      const open = i < levelIndex ? 1 : i === levelIndex && cleared ? easeOut(progress(age, BLOOM_TIME)) : 0;
      const hop = won ? 0.45 * bump(age - i * HOP_DELAY, HOP_TIME) : 0;
      const petal = colors.bricks[PETALS[i]].high;
      r3.shadow(FLOWER_X[i] + 0.25, BED_TOP + 0.005, FLOWER_Z + 0.2, 1.1, 0.8);
      r3.push();
      r3.translate(FLOWER_X[i], BED_TOP + hop, FLOWER_Z);
      r3.box(0, 0.35, 0, 0.12, 0.7, 0.12, colors.stem);
      r3.translate(0, 0.7, 0);
      r3.rotateX(30 * RADIANS);
      r3.scale(BUD + (1 - BUD) * open);
      for (let k = 0; k < 6; k++) {
        const angle = (k * Math.PI) / 3;
        r3.cylinder(Math.sin(angle) * 0.36, 0, Math.cos(angle) * 0.36, 0.27, 0.1, petal);
      }
      r3.cylinder(0, 0.06, 0, 0.23, 0.12, petal === colors.heart ? colors.soil : colors.heart);
      r3.pop();
    }
  };

  return {
    tell,
    update,
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme);
      }
      const still = r3.reducedMotion;
      if (still) camera.moveTo(0, 0, TARGET_Z);
      r3.begin(camera, colors.look);
      drawGarden(r3, colors);
      const { bricks } = state;
      for (let i = 0; i < bricks.length; i++) if (bricks[i].alive) drawBrick(r3, bricks[i], still);
      if (!still) {
        drawGhosts(r3);
        drawSparks(r3);
      }
      if (state.phase === 'ready') drawAim(r3);
      drawPaddle(r3, still);
      drawBalls(r3, still);
      drawFlowers(r3, still);
    },
    // Rounded to a fraction that no eye sees: the same place then gives the same round as in 2D, to the last digit.
    paddleAt: (x) => Math.round((PLAY_LEFT + (x - firstX) * slope) * 64) / 64,
  };
}

/** Height of the centre of a ball that rolls on the lawn, then drops over its end. */
const overLawnEnd = (z: number) => (z <= LAWN_NEAR ? BALL : Math.max(BED_TOP + BALL, BALL - 0.35 * (z - LAWN_NEAR) ** 2));

/** What never moves: the lawn, its stripes, the frame and the bed of the flowers. */
function drawGarden(r3: Renderer3D, c: Colors): void {
  const length = LAWN_NEAR - LAWN_FAR;
  const middle = (LAWN_NEAR + LAWN_FAR) / 2;
  r3.box(0, -LAWN_THICKNESS / 2, middle, LAWN_WIDTH, LAWN_THICKNESS, length, c.lawn);
  const stripe = LAWN_WIDTH / STRIPES;
  for (let i = 0; i < STRIPES; i += 2) {
    r3.box((i + 0.5 - STRIPES / 2) * stripe, 0.002, middle, stripe, 0.004, length, c.stripe);
  }
  const height = RAIL_TOP + LAWN_THICKNESS;
  const y = (RAIL_TOP - LAWN_THICKNESS) / 2;
  const far = sceneZ(PLAY_TOP);
  for (let side = -1; side <= 1; side += 2) {
    const x = side * (LAWN_WIDTH / 2 + RAIL / 2);
    r3.box(x, y, (far - RAIL + LAWN_NEAR) / 2, RAIL, height, LAWN_NEAR - far + RAIL, c.wood, 0.18);
  }
  r3.box(0, y, far - RAIL / 2, LAWN_WIDTH + RAIL * 2, height, RAIL, c.wood, 0.18);
  // The left rail and the far one shade the lawn beside them.
  r3.shadow(-LAWN_WIDTH / 2 + 0.2, 0.006, middle, 1.4, length);
  r3.shadow(0, 0.006, far + 0.2, LAWN_WIDTH, 1.4);
  r3.box(0, BED_TOP - 0.15, LAWN_NEAR + BED_DEPTH / 2, LAWN_WIDTH, 0.3, BED_DEPTH, c.soil, 0.1);
}
