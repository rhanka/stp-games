/**
 * Shadows of things on a wall. A thing is a few convex solids; seen from a point, each one is the hull of its points on the wall: that is its shadow when the
 * point is a lamp, and its drawing when it is an eye. No canvas and no library. Units: those of the wall, y upwards, z from the wall (0) to the room.
 */
import type { Translated } from '../core/i18n';

export type Point = readonly [x: number, y: number, z: number];
/** Convex. `tone`, from 0 to 1: how light it is in the hand. */
export interface Solid { readonly points: readonly Point[]; readonly tone: number }

export interface Thing {
  readonly id: string;
  readonly name: Translated<string>;
  /** Round its own upright axis. */
  readonly solids: readonly Solid[];
  readonly at: Point;
  /** What is seen of it at each of its turns, the first one as it is built: `TURNS` texts. */
  readonly faces: readonly Translated<string>[];
}

export interface Stage {
  readonly things: readonly Thing[];
  /** `far`: its distances from the wall, from the nearest to the things to the farthest. */
  readonly lamp: { readonly x: number; readonly y: number; readonly far: readonly number[] };
  /** The wall that is seen. */
  readonly wall: { readonly left: number; readonly bottom: number; readonly width: number; readonly height: number };
  readonly start: Pose;
  /** The shape to find is the shadow of this one. */
  readonly goal: Pose;
  readonly shape: Translated<string>;
}

/** The lamp: a place in `far`. The turns: steps, whole once the finger is up. */
export interface Pose { readonly lamp: number; readonly turns: readonly number[] }

/** Steps in a whole turn. */
export const TURNS = 8;
/** Squares between the edge of the shadow and that of the shape that count for nothing. */
const SLACK = 1;
/** Of the shape: what may still be light in it, or dark around it, beyond `SLACK`. */
const REST = 0.03;

type Outline = readonly (readonly [number, number])[];

/** Around the points, always the same way: hulls drawn in one path make one shape. */
function hull(points: [number, number][]): Outline {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: typeof points) => {
    const out: typeof points = [];
    for (const point of list) {
      for (; out.length > 1; out.pop()) {
        const [a, b] = out.slice(-2);
        if ((b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]) > 0) break;
      }
      out.push(point);
    }
    return out.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}

/** The solids of a thing on the wall, as seen from `eye`, the farthest from it first. */
export function seenFrom([ex, ey, ez]: Point, { solids, at }: Pick<Thing, 'solids' | 'at'>, turn: number): { outline: Outline; tone: number }[] {
  const [cos, sin] = [Math.cos((turn / TURNS) * Math.PI * 2), Math.sin((turn / TURNS) * Math.PI * 2)];
  return solids
    .map(({ points, tone }) => {
      let depth = 0;
      const flat = points.map(([x, y, z]): [number, number] => {
        const near = at[2] + z * cos + x * sin;
        depth += near / points.length;
        const grow = ez / (ez - near);
        return [ex + (at[0] + x * cos - z * sin - ex) * grow, ey + (at[1] + y - ey) * grow];
      });
      return { outline: hull(flat), tone, depth };
    })
    .sort((a, b) => a.depth - b.depth);
}

const lampAt = ({ lamp: { x, y, far } }: Stage, place: number): Point => {
  const low = Math.min(far.length - 1, Math.floor(place));
  const high = Math.min(far.length - 1, low + 1);
  return [x, y, far[low] + (far[high] - far[low]) * (place - low)];
};

export const shadowOf = (stage: Stage, pose: Pose, index: number): Outline[] =>
  seenFrom(lampAt(stage, pose.lamp), stage.things[index], pose.turns[index]).map(({ outline }) => outline);
export const shadowsOf = (stage: Stage, pose: Pose): Outline[] => stage.things.flatMap((_, index) => shadowOf(stage, pose, index));

/** For the `d` of an SVG path, y downwards. */
export const pathOf = (outlines: readonly Outline[]) =>
  outlines.map((outline) => `M${outline.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join('L')}Z`).join('');

/** Side of the squares that the wall is counted in. */
const SQUARE = 4;

/** Which squares of the wall are dark. */
function dark({ wall }: Stage, outlines: readonly Outline[]): Uint8Array {
  const [across, up] = [Math.ceil(wall.width / SQUARE), Math.ceil(wall.height / SQUARE)];
  const out = new Uint8Array(across * up);
  for (const outline of outlines) {
    for (let row = 0; row < up; row++) {
      const y = wall.bottom + (row + 0.5) * SQUARE;
      let [from, to] = [Infinity, -Infinity];
      outline.forEach(([ax, ay], i) => {
        const [bx, by] = outline[(i + 1) % outline.length];
        if (ay > y === by > y) return;
        const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
        [from, to] = [Math.min(from, x), Math.max(to, x)];
      });
      const last = Math.min(across - 1, Math.floor((to - wall.left) / SQUARE - 0.5));
      for (let column = Math.max(0, Math.ceil((from - wall.left) / SQUARE - 0.5)); column <= last; column++) out[row * across + column] = 1;
    }
  }
  return out;
}

export type Side = 'left' | 'right' | 'top' | 'bottom';
export interface Match {
  /** The shape, to the eye: a trunk on the wrong side is not. */
  readonly exact: boolean;
  /** Common to the shape and to the shadow, of both together: from 0 to 1. */
  readonly share: number;
  /** Of the shape, for the shadow of each thing alone. */
  readonly covers: readonly number[];
  /** Where most of what is still light in the shape is, and most of what is dark around it. Null: nothing that has to be corrected. */
  readonly empty: Side | null;
  readonly beyond: Side | null;
}

/** With `SLACK` squares more all around. */
function wider({ wall }: Stage, cells: Uint8Array): Uint8Array {
  const across = Math.ceil(wall.width / SQUARE);
  let out = cells;
  for (const [step, side] of [[1, across], [across, cells.length]]) {
    const from = out;
    out = from.map((_, i) => {
      for (let by = -SLACK; by <= SLACK; by++) {
        const at = i + by * step;
        if (from[at] && Math.floor(at / side) === Math.floor(i / side)) return 1;
      }
      return 0;
    });
  }
  return out;
}

const goals = new WeakMap<Stage, { cells: Uint8Array; wide: Uint8Array; count: number; x: number; y: number }>();

function goalOf(stage: Stage) {
  let goal = goals.get(stage);
  if (!goal) {
    const cells = dark(stage, shadowsOf(stage, stage.goal));
    goals.set(stage, goal = { cells, wide: wider(stage, cells), ...middle(stage, cells) });
  }
  return goal;
}

function middle({ wall }: Stage, cells: Uint8Array) {
  const across = Math.ceil(wall.width / SQUARE);
  let [count, x, y] = [0, 0, 0];
  cells.forEach((cell, i) => {
    if (cell) [count, x, y] = [count + 1, x + (i % across), y + Math.floor(i / across)];
  });
  return { count, x: x / (count || 1), y: y / (count || 1) };
}

export function match(stage: Stage, pose: Pose): Match {
  const goal = goalOf(stage);
  const each = stage.things.map((_, index) => dark(stage, shadowOf(stage, pose, index)));
  const all = goal.cells.map((_, i) => (each.some((cells) => cells[i]) ? 1 : 0));
  const count = (cells: Uint8Array) => cells.reduce((sum, cell, i) => sum + (cell && goal.cells[i]), 0);
  const both = count(all);
  const wide = wider(stage, all);
  const [light, around] = [goal.cells.map((cell, i) => (cell && !wide[i] ? 1 : 0)), all.map((cell, i) => (cell && !goal.wide[i] ? 1 : 0))];
  /** From the middle of the shape. */
  const sideOf = (cells: Uint8Array): Side | null => {
    const at = middle(stage, cells);
    if (at.count < goal.count * REST) return null;
    const [x, y] = [at.x - goal.x, at.y - goal.y];
    return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'bottom' : 'top';
  };
  const [empty, beyond] = [sideOf(light), sideOf(around)];
  return {
    exact: !empty && !beyond,
    share: both / (goal.count + all.reduce((sum, cell) => sum + cell, 0) - both),
    covers: each.map((cells) => count(cells) / goal.count),
    empty,
    beyond,
  };
}

/**
 * The pose that draws the shape, when this one is it or is one step away from it, by the lamp or by one thing. Null: not yet. Nobody hunts for the last
 * step, and the page can put the things at their place.
 */
export function foundFrom(stage: Stage, pose: Pose): Pose | null {
  const near = [pose];
  for (const by of [1, -1]) {
    if (stage.lamp.far[pose.lamp + by] !== undefined) near.push({ ...pose, lamp: pose.lamp + by });
    pose.turns.forEach((turn, index) => near.push({ ...pose, turns: pose.turns.map((old, i) => (i === index ? (turn + by + TURNS) % TURNS : old)) }));
  }
  return near.find((one) => match(stage, one).exact) ?? null;
}
