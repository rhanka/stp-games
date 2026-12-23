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

function leaves(body: Pick<Body, 'x' | 'y' | 'vx' | 'vy'>, radius: number, what: Passage['what'], tell: (passage: Passage) => void) {
  const look = (gap: number, speed: number, side: Side, at: number) => {
    // Its front edge counts: a large comet comes out before its middle does.
    if (speed > 0.15 && gap < NOTICE + radius) tell({ side, at, strength: Math.min(1, 1 - (gap - radius) / NOTICE), what });
  };
  look(body.x, -body.vx, 'right', body.y);
  look(WIDTH - body.x, body.vx, 'left', body.y);
  look(body.y, -body.vy, 'bottom', body.x);
  look(DEPTH - body.y, body.vy, 'top', body.x);
}

/** Calls `tell` for each place where something is about to come in. */
export function eachPassage(game: Game, tell: (passage: Passage) => void): void {
  if (game.phase !== 'play') return;
  leaves(game.ship, SHIP_RADIUS, 'ship', tell);
  for (const comet of game.comets) if (!comet.entering) leaves(comet, radiusOf(comet), 'comet', tell);
  for (const { side, at, time } of game.arrivals) if (time < ANNOUNCE) tell({ side, at, strength: 1 - Math.max(0, time) / ANNOUNCE, what: 'arrival' });
}

/** Calls `draw` where a body of this radius is seen: itself, and its other halves over the edges that it crosses. */
export function eachCopy(x: number, y: number, radius: number, draw: (x: number, y: number) => void, direct = false): void {
  draw(x, y);
  if (direct) return;
  const dx = x < radius ? WIDTH : x > WIDTH - radius ? -WIDTH : 0;
  const dy = y < radius ? DEPTH : y > DEPTH - radius ? -DEPTH : 0;
  if (dx) draw(x + dx, y);
  if (dy) draw(x, y + dy);
  if (dx && dy) draw(x + dx, y + dy);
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
