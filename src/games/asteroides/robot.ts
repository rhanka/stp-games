/**
 * A player made of rules, to measure the levels and to compare the two ways of steering. It sees the field as it was `reaction` seconds
 * ago, as a child does, watches a few comets only, moves its finger at a limited speed and points beside its aim. Used by the tests only.
 */
import type { InputEvent } from '../../core/contract';
import { STEP } from '../../core/loop';
import { createRandom } from '../../core/random';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { createControls, steerBar } from './controls';
import { createEffects } from './effects';
import { locate2D, locate3D, sceneX, sceneZ } from './eye';
import { BUTTON, FLAT, inside, VIEW } from './layout';
import {
  across, aimAt, angleOf, clamp, createGame, createHelm, DEPTH, type Game, isOver, launch, type Point, radiusOf, SHIP_RADIUS, stepGame,
  TOP_SPEED, turnTo, useLine, WIDTH,
} from './rules';
import type { Level, Trip } from './sectors';
import { flatX, flatY } from './view';
import { createView3D } from './view3d';

export type Way = 'doigt' | 'barre';
export interface RobotInit {
  seed: number;
  level: Level;
  trip: Trip;
  way?: Way;
  reaction?: number;
  /** Largest error of the finger, in metres. */
  error?: number;
  /** Speed of the finger, in metres of the field per second. */
  speed?: number;
  /** Number of comets watched at once. */
  attention?: number;
  /** Presses the button of the line. */
  throws?: boolean;
  /** Longest round, in seconds. */
  limit?: number;
  each?: (game: Game) => void;
}

interface Seen { ship: Point & { vx: number; vy: number }; comets: { x: number; y: number; vx: number; vy: number; r: number }[]; wish: Point }

/** What the player wants to reach. */
function wishOf(game: Game): Point {
  const { ship, line, crystals, comets, lighthouse, sector } = game;
  const load = line.filter(({ what }) => what === 'crystal').length;
  const to = ({ x, y }: Point) => ({ x: across(ship.x, x, WIDTH), y: across(ship.y, y, DEPTH) });
  const home = to(lighthouse);
  if (load >= 4 || (load > 0 && game.brought + load >= sector.goal)) return home;
  let best: Point | null = null;
  let least = Infinity;
  for (const crystal of crystals) {
    const way = to(crystal);
    const far = Math.hypot(way.x, way.y);
    if (crystal.wait === 0 && far < least) [best, least] = [way, far];
  }
  if (best && (load === 0 || least < 5)) return best;
  if (load > 0) return home;
  // Nothing to take: within range of a comet, no nearer.
  for (const comet of comets) {
    const way = to(comet);
    const far = Math.hypot(way.x, way.y);
    if (far >= least) continue;
    least = far;
    const keep = 3.4 + radiusOf(comet);
    best = { x: way.x * (1 - keep / far), y: way.y * (1 - keep / far) };
  }
  return best ?? { x: 0, y: 0 };
}

function look(game: Game, attention: number): Seen {
  const { ship, comets } = game;
  const all = comets.map((comet) => ({
    x: comet.entering ? comet.x - ship.x : across(ship.x, comet.x, WIDTH), y: comet.entering ? comet.y - ship.y : across(ship.y, comet.y, DEPTH),
    vx: comet.vx + (game.sector.current?.[0] ?? 0), vy: comet.vy + (game.sector.current?.[1] ?? 0), r: radiusOf(comet),
  }));
  all.sort((a, b) => Math.hypot(a.x, a.y) - a.r - Math.hypot(b.x, b.y) + b.r);
  return { ship: { x: ship.x, y: ship.y, vx: ship.vx, vy: ship.vy }, comets: all.slice(0, attention), wish: wishOf(game) };
}

const LOOKS = 5;
const AHEAD = 0.2;
/** Steps between two decisions. */
const DECIDE = 18;

/** Best place to point at, relative to the tug. */
function choose({ ship, comets, wish }: Seen, late: number): Point {
  let best: Point = { x: 0, y: 0 };
  let least = Infinity;
  const far = Math.hypot(wish.x, wish.y);
  const near = far > 4 ? { x: (wish.x / far) * 4, y: (wish.y / far) * 4 } : wish;
  for (let i = 0; i <= 25; i++) {
    const reach = i > 12 ? 3.4 : 1.6;
    const goal = i === 0 ? near : i === 25 ? { x: 0, y: 0 } : { x: Math.sin((i * Math.PI) / 6) * reach, y: Math.cos((i * Math.PI) / 6) * reach };
    let x = ship.vx * late;
    let y = ship.vy * late;
    let { vx, vy } = ship;
    let cost = 0;
    for (let k = 1; k <= LOOKS; k++) {
      const dx = goal.x - x;
      const dy = goal.y - y;
      const way = Math.hypot(dx, dy) || 1;
      const speed = Math.min(TOP_SPEED, way * 2.6);
      const ease = 0.75;
      vx += ((dx / way) * speed - vx) * ease;
      vy += ((dy / way) * speed - vy) * ease;
      x += vx * AHEAD;
      y += vy * AHEAD;
      const time = late + k * AHEAD;
      for (const comet of comets) {
        const gap = Math.hypot(comet.x + comet.vx * time - x, comet.y + comet.vy * time - y) - comet.r - SHIP_RADIUS;
        if (gap < 0.1) cost += 30 / k;
        else if (gap < 0.9) cost += (4 * (0.9 - gap)) / k;
      }
    }
    cost += Math.hypot(wish.x - x, wish.y - y) * 1.1;
    if (cost < least) [best, least] = [goal, cost];
  }
  return best;
}

export interface Report {
  won: boolean; score: number; sectors: number; brought: number; seconds: number; hits: number;
  /** Sector where the round was lost, from 1. */
  lostAt: number | null;
}

export function playRobot({
  seed, level, trip, way = 'doigt', reaction = 0.4, error = 0.6, speed = 10, attention = 3, throws = false, limit = 900, each,
}: RobotInit): Report {
  const game = createGame({ random: createRandom(seed), level, trip });
  const hand = createRandom(seed ^ 0x2f6e2b1);
  const helm = createHelm();
  const delay = Math.round(reaction / STEP);
  let memory: { at: number; seen: Seen }[] = [];
  /** The finger, relative to the tug. */
  let finger: Point = { x: 0, y: 0 };
  let goal: Point = { x: 0, y: 0 };
  let hits = 0;
  let steps = 0;
  for (; !isOver(game) && steps * STEP < limit; steps++) {
    if (game.phase === 'ready') {
      memory = [];
      helm.goal = null;
      helm.turn = 0;
      helm.thrust = false;
      if (game.phaseTime > 1) {
        const { x, y } = wishOf(game);
        aimAt(game, game.ship.x + x, game.ship.y + y);
        launch(game);
      }
    } else if (game.phase === 'play') {
      // It looks only as often as it decides: what it sees now serves `delay` steps later.
      if ((steps + delay) % DECIDE === 0) memory.push({ at: steps + delay, seen: look(game, attention) });
      if (memory[0]?.at === steps) {
        const { x, y } = choose(memory.shift()!.seen, reaction);
        goal = { x: x + (hand() * 2 - 1) * error, y: y + (hand() * 2 - 1) * error };
      }
      if (throws && steps % 40 === 0 && (game.line.at(-1)?.what === 'comet' || game.line.length === 0)) useLine(game);
      const most = speed * STEP;
      const dx = goal.x - finger.x;
      const dy = goal.y - finger.y;
      const far = Math.hypot(dx, dy);
      finger = far <= most ? goal : { x: finger.x + (dx / far) * most, y: finger.y + (dy / far) * most };
      if (way === 'doigt') {
        helm.goal = { x: game.ship.x + finger.x, y: game.ship.y + finger.y };
        helm.held = true;
      } else {
        const wanted = Math.hypot(finger.x, finger.y);
        const off = turnTo(game.ship.angle, angleOf(finger.x, finger.y));
        // The slide of a finger, in logical units, is as unsure as its place.
        helm.turn = wanted < 0.3 ? 0 : steerBar(clamp(off * 60, -70, 70) + (hand() * 2 - 1) * error * 10);
        helm.thrust = wanted > 0.8 && Math.abs(off) < 0.9;
      }
    }
    stepGame(game, helm, STEP);
    for (const event of game.events) if (event.type === 'hit') hits++;
    each?.(game);
    game.events.length = 0;
  }
  return reportOf(game, steps, hits);
}

function reportOf(game: Game, steps: number, hits: number): Report {
  const won = game.phase === 'won';
  return {
    won, score: game.score, sectors: game.index + (won ? 1 : 0), brought: game.total, seconds: steps * STEP, hits,
    lostAt: game.phase === 'lost' ? game.index + 1 : null,
  };
}

export interface FingerInit extends Pick<RobotInit, 'seed' | 'level' | 'trip' | 'reaction' | 'error' | 'speed' | 'attention' | 'limit'> {
  vue: '2d' | '3d';
  /** The real game, on the same seed: it receives the same finger and the same time. */
  real: { input(event: InputEvent): void; tick(): void };
}

/**
 * The same child, with a finger on the screen: it never writes the helm. Its touches go through the camera, the picking and the
 * controls. It sees the field in a copy of the round, made of the same parts as `index.ts`; the real game is played beside it.
 */
export function playByFinger({ seed, level, trip, vue, real, reaction = 0.4, error = 0.6, speed = 10, attention = 3, limit = 400 }: FingerInit): Report {
  const game = createGame({ random: createRandom(seed), level, trip });
  const fx = createEffects(game);
  const solid = vue === '3d' ? createView3D(game, fx) : null;
  const controls = createControls({
    game, way: 'doigt', locate: (x, y) => (solid ? locate3D(solid.camera, x, y) : locate2D(x, y)), onButton: (x, y) => inside(BUTTON, x, y),
  });
  const hand = createRandom(seed ^ 0x2f6e2b1);
  const delay = Math.round(reaction / STEP);
  let memory: { at: number; seen: Seen }[] = [];
  let hits = 0;
  let crossed = false;
  /** The finger, in logical units, and where it goes. */
  let finger: Point | null = null;
  let target: Point = { x: 0, y: 0 };

  const seenAt: MutableVec3 = [0, 0, 0];
  /** On the screen, clear of its sides. */
  const screen = ({ x, y }: Point): Point => {
    if (solid) project(solid.camera, sceneX(x), 0, sceneZ(y), seenAt);
    else [seenAt[0], seenAt[1]] = [flatX(x), flatY(y)];
    return { x: clamp(seenAt[0], 6, VIEW.width - 6), y: clamp(seenAt[1], 6, VIEW.height - 6) };
  };
  const listen = () => {
    for (const event of game.events) {
      fx.hear(event);
      if (event.type === 'hit') hits++;
      if (event.type === 'crossed') crossed = true;
    }
    game.events.length = 0;
  };
  const touch = (phase: 'down' | 'move' | 'up', { x, y }: Point) => {
    const event: InputEvent = { type: 'pointer', phase, x, y };
    controls.input(event);
    listen();
    real.input(event);
    finger = phase === 'up' ? null : { x, y };
  };

  let steps = 0;
  for (; !isOver(game) && steps * STEP < limit; steps++) {
    if (game.phase === 'ready' && game.phaseTime > 1) {
      const { x, y } = wishOf(game);
      const far = Math.hypot(x, y) || 1;
      touch('down', screen({ x: game.ship.x + (x / far) * 3, y: game.ship.y + (y / far) * 3 }));
      touch('up', finger!);
      memory = [];
    } else if (game.phase === 'play') {
      if ((steps + delay) % DECIDE === 0) memory.push({ at: steps + delay, seen: look(game, attention) });
      // The tug has come out on the other side: the finger has to leave, and to come down again near it.
      if (crossed && finger) touch('up', finger);
      crossed = false;
      while (memory.length > 0 && memory[0].at < steps) memory.shift();
      if (memory[0]?.at === steps) {
        const { x, y } = choose(memory.shift()!.seen, reaction);
        target = screen({ x: game.ship.x + x + (hand() * 2 - 1) * error, y: game.ship.y + y + (hand() * 2 - 1) * error });
        // It comes down beside the button, and can slide over it: the lower edge of the 2D view is just above.
        if (!finger) touch('down', inside(BUTTON, target.x, target.y) ? { x: target.x, y: BUTTON.y - 2 } : target);
      }
      if (finger) {
        const { x, y }: Point = finger;
        const far = Math.hypot(target.x - x, target.y - y);
        const share = Math.min(1, (speed * FLAT.unit * STEP) / (far || 1));
        if (far > 0) touch('move', { x: x + (target.x - x) * share, y: y + (target.y - y) * share });
      }
    } else if (finger) touch('up', finger);
    stepGame(game, controls.helm, STEP);
    listen();
    fx.update(STEP);
    solid?.update(STEP);
    real.tick();
  }
  return reportOf(game, steps, hits);
}

/** The trips that can be won. */
export const ROUTES = ['proche', 'anneaux', 'large'] as const;
export const percent = (value: number): string => `${Math.round(value * 100)} %`;

/** Share of the rounds won, with the seeds from 1 on. */
export function rate({ rounds, ...init }: Omit<RobotInit, 'seed'> & { rounds: number }): number {
  let won = 0;
  for (let seed = 1; seed <= rounds; seed++) if (playRobot({ limit: 400, ...init, seed }).won) won++;
  return won / rounds;
}
