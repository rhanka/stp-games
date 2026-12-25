import type { Level, Mover, Rope, Timed } from './level';
import { DT, ease, wave } from './maths';

/** The share of its turn where a thing is after a number of steps. The time alone tells it: a drawing can ask for any moment, between two steps too. */
export const partOf = ({ every = 1, ahead = 0 }: Partial<Timed>, steps: number): number => {
  const turns = (steps * DT + ahead) / every;
  return turns - Math.floor(turns);
};
/** Whether something that comes and goes is there now: always, without `every`. */
export const isOn = (timed: Partial<Timed> & { readonly on?: number }, steps: number): boolean => !timed.every || partOf(timed, steps) < (timed.on ?? 0.5);

/** The movers of a step, six numbers for each: x, y of the lower left corner, width, height, how much the floor rises for one tile to the right, and the radius of a round one. */
export const BOX = 6;

/** The steps that a mover has gone, now or in the step before. */
export const goneOf = ({ runs }: Mover, { steps, own }: { readonly steps: number; readonly own: readonly number[] }, before = 0): number => (runs === undefined ? steps - before : own[runs] - before * own[runs + 1]);

/** Puts a mover in `out`, at `at`. */
export function placeMover(mover: Mover, steps: number, out: { [i: number]: number }, at = 0): void {
  const { x, y, w, h, path, turn, strike, round, high, lean = 0, dome = 0 } = mover;
  const part = partOf(mover, steps);
  let [dx, dy] = [0, 0];
  if (turn) [dx, dy] = [turn * wave(part + 0.25) - w / 2, (high ?? Math.abs(turn)) * wave(part) - h / 2];
  else if (path && strike) {
    const [wait, go, stay] = strike;
    const far = part < wait ? 0 : part < wait + go ? ((part - wait) / go) ** 2 : part < wait + go + stay ? 1 : 1 - ease((part - wait - go - stay) / (1 - wait - go - stay));
    [dx, dy] = [path[0][0] * far, path[0][1] * far];
  } else if (path) {
    const count = path.length;
    const legs = round ? count + 1 : count * 2;
    const leg = Math.min(legs - 1, Math.floor(part * legs));
    // The places are 0, the rest, then those of the path; the way back goes through them from the last one.
    const place = (i: number) => { const one = round ? i % (count + 1) : i <= count ? i : 2 * count - i; return one ? path[one - 1] : [0, 0] as const; };
    const [from, to] = [place(leg), place(leg + 1)];
    const along = round ? part * legs - leg : ease(part * legs - leg);
    [dx, dy] = [from[0] + (to[0] - from[0]) * along, from[1] + (to[1] - from[1]) * along];
  }
  out[at] = x + dx;
  out[at + 1] = y + dy;
  out[at + 2] = w;
  out[at + 3] = h;
  out[at + 4] = lean && lean * wave(part);
  out[at + 5] = dome;
}

/** The movers of a step and of the one before. */
export interface Boxes { readonly level: Level; readonly was: Float64Array; readonly now: Float64Array; readonly count: number }
const kept = new WeakMap<Level, Boxes>();
export function boxesOf(level: Level, state: Parameters<typeof goneOf>[1]): Boxes {
  const movers = level.movers ?? [];
  let boxes = kept.get(level);
  if (!boxes) kept.set(level, (boxes = { level, was: new Float64Array(movers.length * BOX), now: new Float64Array(movers.length * BOX), count: movers.length }));
  for (let i = 0; i < movers.length; i++) {
    placeMover(movers[i], goneOf(movers[i], state, 1), boxes.was, i * BOX);
    placeMover(movers[i], goneOf(movers[i], state), boxes.now, i * BOX);
  }
  return boxes;
}
/** The height of the floor of a mover under x. */
export function floorOf(box: { readonly [i: number]: number }, i: number, x: number): number {
  const [top, radius] = [box[i + 1] + box[i + 3], box[i + 5]];
  const aside = Math.min(box[i] + box[i + 2], Math.max(box[i], x)) - box[i] - box[i + 2] / 2;
  return radius ? top - radius + Math.sqrt(radius * radius - aside * aside) : top + box[i + 4] * aside;
}

/** The way of a rope from its point: the sine and the cosine of its angle, 0 and 1 when it hangs straight. */
export function wayOf(rope: Rope, steps: number): readonly [number, number] {
  const angle = rope.swing * wave(partOf(rope, steps));
  return [wave(angle), wave(angle + 0.25)];
}
