import { TILE, tileAt } from './level';
import { type Boxes, BOX, floorOf } from './movers';

/** A box that stands on things. `x`, `y`: the middle of its feet. */
export interface Body {
  x: number; y: number; vx: number; vy: number; w: number; h: number;
  ground: boolean;
  /** The mover under its feet, or -1. */
  rider: number;
}

const EPS = 1e-6;
/** How far under the ground of a slope a foot is still on it. */
const SUNK = 0.35;
const isSlope = (tile: number) => (tile & (TILE.up | TILE.down)) !== 0;
export const isWall = (tile: number): boolean => (tile & (TILE.solid | TILE.spring)) !== 0;
const isSolid = ({ level }: Boxes, i: number) => level.movers![i / BOX].solid === true;

export const overlaps = (body: Body, x: number, y: number, w: number, h: number): boolean =>
  body.x + body.w / 2 > x + EPS && body.x - body.w / 2 < x + w - EPS && body.y + body.h > y + EPS && body.y < y + h - EPS;

/** Moves to one side, up to a wall. Returns whether there was one. */
export function moveX(boxes: Boxes, body: Body, by: number): boolean {
  if (by === 0) return false;
  const { level, now, count } = boxes;
  const side = by > 0 ? 1 : -1;
  const half = body.w / 2;
  let to = body.x + by;
  let hit = false;
  // What is already inside, which a push can do, can always leave.
  const stop = (edge: number, inside: number) => { if ((to - edge) * side > 0 && (body.x - edge) * side <= inside) { to = edge; hit = true; } };
  const [low, high] = [Math.floor(body.y + EPS), Math.floor(body.y + body.h - EPS)];
  const column = Math.floor(to + side * (half - EPS));
  // On a slope the feet are lower than the floor where it leads: this is not a wall.
  const middle = Math.floor(body.x);
  const climbs = isSlope(tileAt(level, middle, low)) || (body.ground && isSlope(tileAt(level, middle, Math.floor(body.y - EPS))));
  for (let row = low; row <= high; row++) {
    if (!isWall(tileAt(level, column, row)) || (climbs && row === low && !isWall(tileAt(level, column, row + 1)))) continue;
    stop(side > 0 ? column - half : column + 1 + half, 0.5);
  }
  for (let i = 0; i < count * BOX; i += BOX) {
    if (!isSolid(boxes, i) || body.y + body.h <= now[i + 1] + EPS || body.y >= now[i + 1] + now[i + 3] - EPS) continue;
    stop(side > 0 ? now[i] - half : now[i] + now[i + 2] + half, EPS);
  }
  body.x = to;
  return hit;
}

/**
 * Falls to `to`, or to the first thing under the feet. Returns the tile where it lands, -1 for a mover, 0 for nothing. `through`: the ledges do not hold it.
 * `down`: how far lower a floor that leans is still followed, for what was standing.
 */
export function fallTo(boxes: Boxes, body: Body, to: number, through = false, down = 0): number {
  const { level, was, now, count } = boxes;
  const from = body.y;
  const half = body.w / 2 - EPS;
  const middle = Math.floor(body.x);
  let [best, found, rider] = [-Infinity, 0, -1];
  for (let row = Math.floor(from + SUNK); row >= Math.floor(to - down - EPS); row--) {
    const tile = tileAt(level, middle, row);
    if (!isSlope(tile)) continue;
    const top = row + (tile & TILE.up ? body.x - middle : 1 - (body.x - middle));
    if (to - down <= top && from >= top - SUNK && top > best) [best, found] = [top, tile];
  }
  const slope = found !== 0;
  for (let row = Math.floor(from + EPS); row >= Math.floor(to - down - EPS) - 1; row--) for (let column = Math.floor(body.x - half); column <= Math.floor(body.x + half); column++) {
    const tile = tileAt(level, column, row);
    const top = row + 1;
    // The last step of a slope ends a little under the floor where it leads up, or a little over the one where it leads down.
    const joins = (at: number) => down > 0 && column === middle && isSlope(tileAt(level, column - 1, at) | tileAt(level, column + 1, at));
    const [sunk, dip] = [joins(row) ? SUNK : EPS, joins(row + 1) ? down : 0];
    // Beside a slope only what is under the middle holds: else the feet would leave the slope too early.
    if ((!isWall(tile) && (!(tile & TILE.ledge) || through)) || top > from + sunk || to - dip > top || top <= best || (slope && column !== middle)) continue;
    [best, found] = [top, tile];
  }
  for (let i = 0; i < count * BOX; i += BOX) {
    const leans = now[i + 4] !== 0 || now[i + 5] !== 0;
    const reach = leans ? 0 : half;
    if (body.x + reach <= now[i] || body.x - reach >= now[i] + now[i + 2] || (through && !isSolid(boxes, i))) continue;
    const top = floorOf(now, i, body.x);
    if (from < Math.min(floorOf(was, i, body.x), top) - (leans ? SUNK : 1e-4) || to - (leans ? down : 0) > top + EPS || top < best) continue;
    [best, found, rider] = [top, -1, i / BOX];
  }
  body.ground = found !== 0;
  body.rider = rider;
  body.y = found === 0 ? to : best;
  return found;
}

/** Rises to `to`, or to the first ceiling. Within `corner` of the edge of what stops it, the body is moved aside instead. Returns whether it was stopped. */
export function riseTo(boxes: Boxes, body: Body, to: number, corner = 0): boolean {
  const { level, now, count } = boxes;
  body.ground = false;
  body.rider = -1;
  const half = body.w / 2 - EPS;
  const goal = to + body.h;
  const ceiling = (x: number) => {
    let top = goal;
    const row = Math.floor(goal - EPS);
    for (let column = Math.floor(x - half); column <= Math.floor(x + half); column++) if (isWall(tileAt(level, column, row))) top = Math.min(top, row);
    for (let i = 0; i < count * BOX; i += BOX) if (isSolid(boxes, i) && x + half > now[i] && x - half < now[i] + now[i + 2] && body.y + body.h <= now[i + 1] + 0.05) top = Math.min(top, now[i + 1]);
    return top;
  };
  const top = ceiling(body.x);
  if (top < goal) {
    for (let aside = 0.05; aside <= corner + EPS; aside += 0.05) for (const side of [1, -1]) if (ceiling(body.x + side * aside) >= goal) {
      moveX(boxes, body, side * aside);
      body.y = to;
      return false;
    }
    body.y = Math.max(body.y, top - body.h);
    return true;
  }
  body.y = to;
  return false;
}

/**
 * The highest floor under the feet between two heights, or `to`. A ledge is none: a lift goes through it with who stands on it, from one storey to the next. The body is
 * moved aside until its middle is over that floor: held by its edge alone, it would stand over a hole.
 */
function landOn(boxes: Boxes, body: Body, from: number, to: number): number {
  const { level } = boxes;
  const half = body.w / 2 - EPS;
  const middle = Math.floor(body.x);
  for (let row = Math.floor(from + EPS) - 1; row + 1 > to + EPS; row--) {
    if (isWall(tileAt(level, middle, row))) return row + 1;
    for (const [column, edge] of [[Math.floor(body.x + half), Math.ceil(body.x) + 0.05], [Math.floor(body.x - half), middle - 0.05]]) if (column !== middle && isWall(tileAt(level, column, row))) {
      body.y = row + 1;
      moveX(boxes, body, edge - body.x);
      return row + 1;
    }
  }
  return to;
}

/** What stands on a mover or on a belt goes with it, but not into the ground: a floor where the mover goes down keeps it. Returns the speed that it gives, and whether it crushed the body against a ceiling. */
export function carry(boxes: Boxes, body: Body): { readonly vx: number; readonly vy: number; readonly crushed: boolean } {
  const { level, was, now } = boxes;
  if (!body.ground) return { vx: 0, vy: 0, crushed: false };
  if (body.rider < 0) {
    const [column, row] = [Math.floor(body.x), Math.floor(body.y - 0.01)];
    const belt = column >= 0 && column < level.width && row >= 0 && row < level.height ? level.belts[row * level.width + column] : 0;
    moveX(boxes, body, belt / 60);
    return { vx: belt, vy: 0, crushed: false };
  }
  const i = body.rider * BOX;
  const [dx, before] = [now[i] - was[i] + (level.movers![body.rider].spin ?? 0) / 60, body.y];
  const rider = body.rider;
  moveX(boxes, body, dx);
  const top = floorOf(now, i, body.x);
  const floor = landOn(boxes, body, before, top);
  if (floor > top) {
    body.y = floor;
    body.rider = -1;
    return { vx: 0, vy: 0, crushed: false };
  }
  const crushed = top > before && riseTo(boxes, body, top) && top - body.y > 0.02;
  body.y = top;
  [body.ground, body.rider] = [true, rider];
  return { vx: dx * 60, vy: (now[i + 1] - was[i + 1]) * 60, crushed };
}

/** The solid movers push what they meet. Returns whether one of them crushed it. */
export function push(boxes: Boxes, body: Body): boolean {
  const { now, count } = boxes;
  for (let i = 0; i < count * BOX; i += BOX) {
    if (i / BOX === body.rider || !isSolid(boxes, i) || !overlaps(body, now[i], now[i + 1], now[i + 2], now[i + 3])) continue;
    const right = now[i] + now[i + 2] - (body.x - body.w / 2);
    const left = body.x + body.w / 2 - now[i];
    const lift = now[i + 1] + now[i + 3] - body.y;
    const under = body.y + body.h - now[i + 1];
    const aside = Math.min(left, right);
    if (lift < 0.35 && lift <= aside) { if (!riseTo(boxes, body, body.y + lift)) { [body.ground, body.rider] = [true, i / BOX]; body.vy = 0; continue; } }
    else if (under < aside && under < 0.6) { fallTo(boxes, body, body.y - under); body.vy = Math.min(body.vy, 0); }
    else moveX(boxes, body, left < right ? -left : right);
    // Against something: it still slips aside when little is caught.
    if (overlaps(body, now[i] + 0.02, now[i + 1] + 0.02, now[i + 2] - 0.04, now[i + 3] - 0.04)) {
      if (aside < 0.35) moveX(boxes, body, left < right ? -left : right);
      if (overlaps(body, now[i] + 0.02, now[i + 1] + 0.02, now[i + 2] - 0.04, now[i + 3] - 0.04)) return true;
    }
  }
  return false;
}
