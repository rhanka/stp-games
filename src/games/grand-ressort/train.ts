/** Trains of the toy: wagons that follow one another along a track. For the rules each one is a floor that carries; `wagon` is only for the drawing. */
import { type Level, type Mover, placeMover } from '../../platform';

export interface Wagon extends Mover {
  /** 0 pulls the train, the others follow. */
  readonly wagon: number;
  /** Of one wagon in each track: how many places of its path have a rail under them. */
  readonly track?: { readonly places: number };
  /** The columns, for its left end, over which it flies without a rail. */
  readonly flight?: readonly [number, number];
}
export const isWagon = (one: Mover): one is Wagon => 'wagon' in one;

/** Width of a wagon, from one to the next, and how far under the floor the rail is. */
export const CAR = { w: 3, step: 3.4, h: 0.4, rail: 1.5 } as const;
/** The places of a track where a rail lies, from one to the next, under the middle of a wagon. */
export function railsOf(one: Mover): readonly (readonly [ax: number, ay: number, bx: number, by: number])[] {
  if (!isWagon(one) || !one.track) return [];
  const { track: { places }, flight } = one;
  const at = (i: number): Point => { const [dx, dy] = i ? one.path![i - 1] : [0, 0]; return [one.x + one.w / 2 + dx, one.y + one.h - CAR.rail + dy]; };
  return Array.from({ length: places - 1 }, (_, i) => [...at(i), ...at(i + 1)] as const).filter(([ax, , bx]) => !flight || bx - one.w / 2 <= flight[0] || ax - one.w / 2 >= flight[1]);
}

/** Deep enough that nobody sees it go back. */
const UNDER = -24;

type Point = readonly [x: number, y: number];

/** One wagon that goes there and back. */
export const shuttle = (x: number, y: number, dx: number, every: number): Wagon => ({ x, y: y - CAR.h, w: CAR.w, h: CAR.h, every, path: [[dx, 0]], wagon: 1, track: { places: 2 } });

/**
 * Trains that all go the same way: one every `headway` seconds. `points`: where the left end of a wagon passes, and the height of its floor. The first and the last one are
 * inside something solid, where they come from below and go back below.
 */
export function train(points: readonly Point[], { headway = 6, wagons = 3, speed = 5.2, flight }: { headway?: number; wagons?: number; speed?: number; flight?: readonly [number, number] } = {}): Wagon[] {
  const lengths = points.slice(1).map(([x, y], i) => Math.hypot(x - points[i][0], y - points[i][1]));
  const long = lengths.reduce((sum, one) => sum + one, 0);
  // Every leg of a path takes the same time: places at the same distance give one speed.
  const legs = Math.ceil(long / 2);
  const at = (far: number): Point => {
    let i = 0;
    while (i < lengths.length - 1 && far > lengths[i]) far -= lengths[i++];
    const [[ax, ay], [bx, by], part] = [points[i], points[i + 1], Math.min(1, far / lengths[i])];
    return [ax + (bx - ax) * part, ay + (by - ay) * part];
  };
  const [x0, y0] = points[0];
  const places = Array.from({ length: legs }, (_, i) => at(((i + 1) * long) / legs));
  const path = [...places, [places[legs - 1][0], UNDER] as const, [x0, UNDER] as const].map(([x, y]) => [x - x0, y - y0] as const);
  const all = path.length + 1;
  const trains = Math.max(1, Math.round((all * long) / legs / speed / headway));
  const every = trains * headway;
  const lag = (CAR.step / (long / legs)) * (every / all);
  return Array.from({ length: trains * wagons }, (_, i) => {
    const wagon = i % wagons;
    return { x: x0, y: y0 - CAR.h, w: CAR.w, h: CAR.h, every, ahead: Math.floor(i / wagons) * headway + every - wagon * lag, path, round: true, wagon, ...(i === 0 && { track: { places: legs + 1 } }), ...(flight && { flight }) };
  });
}

const box = [0, 0, 0, 0, 0, 0];
/** The column of the left end of a mover. */
export function placed(one: Mover, steps: number): number { placeMover(one, steps, box); return box[0]; }
export const isFlying = (one: Mover, x: number): boolean => isWagon(one) && !!one.flight && x > one.flight[0] && x < one.flight[1];
/** How near the nearest wagon that rolls is, from 0 to 1: what one hears of it. In the air, nothing; and little of one that goes alone. */
export function nearness(level: Level, steps: number, x: number, y: number): number {
  let near = 0;
  for (const one of level.movers ?? []) if (isWagon(one)) {
    placeMover(one, steps, box);
    if (!isFlying(one, box[0])) near = Math.max(near, (one.round ? 1 : 0.4) * (1 - Math.hypot(box[0] + one.w / 2 - x, box[1] - y) / 14));
  }
  return near;
}

/** The same mover further to the right and higher, its track with it. */
export function moved(one: Mover, dx: number, dy: number): Mover {
  const flight = isWagon(one) ? one.flight : undefined;
  return { ...one, x: one.x + dx, y: one.y + dy, ...(flight && { flight: [flight[0] + dx, flight[1] + dx] }) };
}
