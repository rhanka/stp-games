/** What the edges announce, for both views: whatever leaves on one side lights up the place where it comes back. */
import { across, ANNOUNCE, type Body, clamp, type Comet, DEPTH, type Game, radiusOf, type Side, SHIP_RADIUS, WIDTH } from './rules';

/** Metres before an edge at which its other side lights up. */
export const NOTICE = 1.8;

export interface Passage {
  side: Side;
  /** Metres along this side. */
  at: number;
  /** From 0 to 1, just before something comes out. */
  strength: number;
  what: 'ship' | 'comet' | 'arrival';
}

/** Filled again on each frame, with the same objects: only the first `count` are of this frame. */
export interface Passages { count: number; readonly items: Passage[] }
export const createPassages = (): Passages => ({ count: 0, items: [] });

function add(found: Passages, side: Side, at: number, strength: number, what: Passage['what']) {
  if (found.count === found.items.length) found.items.push({ side, at, strength, what });
  const passage = found.items[found.count++];
  passage.side = side;
  passage.at = at;
  passage.strength = strength;
  passage.what = what;
}

function look(found: Passages, gap: number, speed: number, radius: number, side: Side, at: number, what: Passage['what']) {
  // Its front edge counts: a large comet comes out before its middle does.
  if (speed > 0.15 && gap < NOTICE + radius) add(found, side, at, Math.min(1, 1 - (gap - radius) / NOTICE), what);
}

function leaves(found: Passages, body: Pick<Body, 'x' | 'y' | 'vx' | 'vy'>, radius: number, what: Passage['what']) {
  look(found, body.x, -body.vx, radius, 'right', body.y, what);
  look(found, WIDTH - body.x, body.vx, radius, 'left', body.y, what);
  look(found, body.y, -body.vy, radius, 'bottom', body.x, what);
  look(found, DEPTH - body.y, body.vy, radius, 'top', body.x, what);
}

/** Finds each place where something is about to come in. */
export function findPassages(game: Game, found: Passages): void {
  found.count = 0;
  if (game.phase !== 'play') return;
  const { ship, comets, arrivals } = game;
  leaves(found, ship, SHIP_RADIUS, 'ship');
  for (let i = 0; i < comets.length; i++) if (!comets[i].entering) leaves(found, comets[i], radiusOf(comets[i]), 'comet');
  for (let i = 0; i < arrivals.length; i++) {
    const { side, at, time } = arrivals[i];
    if (time < ANNOUNCE) add(found, side, at, 1 - Math.max(0, time) / ANNOUNCE, 'arrival');
  }
}

/** Places written by `findCopies`. */
export const copyX = [0.5, 0.5, 0.5, 0.5];
export const copyY = [0.5, 0.5, 0.5, 0.5];

/** Finds where a body of this radius is seen: itself, and its other halves over the edges that it crosses. Returns their number. */
export function findCopies(x: number, y: number, radius: number, direct = false): number {
  copyX[0] = x;
  copyY[0] = y;
  if (direct) return 1;
  const dx = x < radius ? WIDTH : x > WIDTH - radius ? -WIDTH : 0;
  const dy = y < radius ? DEPTH : y > DEPTH - radius ? -DEPTH : 0;
  let count = 1;
  if (dx) {
    copyX[count] = x + dx;
    copyY[count++] = y;
  }
  if (dy) {
    copyX[count] = x;
    copyY[count++] = y + dy;
  }
  if (dx && dy) {
    copyX[count] = x + dx;
    copyY[count++] = y + dy;
  }
  return count;
}

/** True when a comet is about to touch the tug: its ring then changes, before the shock. */
export function threatens({ ship }: Game, comet: Comet): boolean {
  if (comet.calm > 0) return false;
  const dx = comet.entering ? comet.x - ship.x : across(ship.x, comet.x, WIDTH);
  const dy = comet.entering ? comet.y - ship.y : across(ship.y, comet.y, DEPTH);
  const vx = comet.vx - ship.vx;
  const vy = comet.vy - ship.vy;
  const speed = vx * vx + vy * vy;
  const time = speed > 0.01 ? clamp(-(dx * vx + dy * vy) / speed, 0, 1.1) : 0;
  return Math.hypot(dx + vx * time, dy + vy * time) < radiusOf(comet) + SHIP_RADIUS + 0.1;
}
