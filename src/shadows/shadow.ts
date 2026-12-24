/**
 * Shadows of things on a wall. A thing is a few convex solids; seen from a point, each one is the hull of its points on the wall: that is its shadow when the
 * point is a lamp, and its drawing when it is an eye. No canvas and no library. Units: those of the wall, y upwards, z from the wall (0) to the room.
 */
import type { Translated } from '../core/i18n';

export type Point = readonly [x: number, y: number, z: number];
/** Convex. `tone`, from 0 to 1: how light it is in the hand. */
export interface Solid { readonly points: readonly Point[]; readonly tone: number }

export interface Thing {
  /** Round its own upright axis. */
  readonly solids: readonly Solid[];
  readonly at: Point;
  /** In steps, `TURNS` to a whole one. */
  readonly turn?: number;
}

/** What is in front of the wall. With two lamps each thing has two shadows, and only what both of them cover is dark. */
export interface Scene {
  readonly lamps: readonly Point[];
  readonly things: readonly Thing[];
  /** Already painted on the wall: it counts as shadow. */
  readonly painted?: readonly Outline[];
}

/**
 * One thing to do. `turn`: a thing round its axis, without an end. `slide`: from one end to the other, the lamp or a thing. `pick`: one thing out of
 * several, none at first. `switch`: one button, two states.
 */
export interface Control {
  readonly kind: 'turn' | 'slide' | 'pick' | 'switch';
  readonly name: Translated<string>;
  /** What each of its places is, in words: as many as there are places. For a switch, what the button does from there. */
  readonly says: readonly Translated<string>[];
  /** Under both ends of a slide. */
  readonly ends?: readonly [Translated<string>, Translated<string>];
  /** Drawn on it, as in the hand; for `pick`, one for each place after the first. */
  readonly draws?: readonly (readonly Solid[])[];
  /** One step beside the right place is good enough. */
  readonly loose?: true;
}

/** The place of each control. Whole numbers, except for a turn or a slide under the finger. */
export type Pose = readonly number[];

export interface Stage {
  readonly controls: readonly Control[];
  scene(pose: Pose): Scene;
  /** The wall that is seen. */
  readonly wall: { readonly left: number; readonly bottom: number; readonly width: number; readonly height: number };
  readonly start: Pose;
  /** The shape to find is the shadow of this one. */
  readonly goal: Pose;
  /** In the place of `REST`, for a shape with a small part that has to be right: a string, a tail. */
  readonly rest?: number;
  /** What the shape is: told once it is found. */
  readonly shape: Translated<string>;
  /** The outline part by part, without its name, for who does not see it. */
  readonly outline: Translated<string>;
  /** What the shadow of this control looks like now. */
  shade(pose: Pose, control: number): Translated<string>;
}

/** Steps in a whole turn. */
export const TURNS = 8;
/** Squares between the edge of the shadow and that of the shape that count for nothing. */
const SLACK = 1;
/** Of the shape: what may still be light in it, or dark around it, beyond `SLACK`. */
const REST = 0.03;
/** And what both have in common, at least: a small part can be all wrong within `REST`. */
const COMMON = 0.85;

/** Convex. */
export type Outline = readonly (readonly [number, number])[];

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
export function seenFrom([ex, ey, ez]: Point, { solids, at, turn = 0 }: Thing): { outline: Outline; tone: number }[] {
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

/** By lamp. */
export const shadowsOf = ({ lamps, things }: Scene): Outline[][] => lamps.map((lamp) => things.flatMap((thing) => seenFrom(lamp, thing).map(({ outline }) => outline)));

/** Between two places of a list: a finger can be there. */
export function between(list: readonly number[], place: number): number {
  const low = Math.max(0, Math.min(list.length - 1, Math.floor(place)));
  const high = Math.min(list.length - 1, low + 1);
  return list[low] + (list[high] - list[low]) * Math.max(0, place - low);
}

/** For the `d` of an SVG path, y downwards. */
export const pathOf = (outlines: readonly Outline[]) =>
  outlines.map((outline) => `M${outline.map(([x, y]) => `${x.toFixed(1)} ${(-y).toFixed(1)}`).join('L')}Z`).join('');

/** Side of the squares that the wall is counted in. */
const SQUARE = 4;

/** Which squares of the wall these outlines cover. */
function covered({ wall }: Stage, outlines: readonly Outline[]): Uint8Array {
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

function dark(stage: Stage, pose: Pose): Uint8Array {
  const scene = stage.scene(pose);
  const lamps = shadowsOf(scene).map((outlines) => covered(stage, outlines));
  const painted = covered(stage, scene.painted ?? []);
  return painted.map((cell, i) => (cell || lamps.every((cells) => cells[i]) ? 1 : 0));
}

export type Side = 'left' | 'right' | 'top' | 'bottom';
/** Of the shape, what has to be light to say that it is so everywhere. */
const MOST = 0.9;
export interface Match {
  /** The shape, to the eye: a trunk on the wrong side is not. */
  readonly exact: boolean;
  /** Common to the shape and to the shadow, of both together: from 0 to 1. */
  readonly share: number;
  /** Where most of what is still light in the shape is, and most of what is dark around it. Null: nothing that has to be corrected. */
  readonly empty: Side | 'all' | null;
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
    const cells = dark(stage, stage.goal);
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
  const all = dark(stage, pose);
  const both = all.reduce((sum, cell, i) => sum + (cell && goal.cells[i]), 0);
  const wide = wider(stage, all);
  const [light, around] = [goal.cells.map((cell, i) => (cell && !wide[i] ? 1 : 0)), all.map((cell, i) => (cell && !goal.wide[i] ? 1 : 0))];
  /** From the middle of the shape. */
  const sideOf = (cells: Uint8Array): Side | null => {
    const at = middle(stage, cells);
    if (at.count < goal.count * (stage.rest ?? REST)) return null;
    const [x, y] = [at.x - goal.x, at.y - goal.y];
    return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'bottom' : 'top';
  };
  const [empty, beyond] = [sideOf(light), sideOf(around)];
  const share = both / (goal.count + all.reduce((sum, cell) => sum + cell, 0) - both);
  return {
    exact: !empty && !beyond && share > COMMON,
    share,
    empty: middle(stage, light).count > goal.count * MOST ? 'all' : empty,
    beyond,
  };
}

/** This pose with one control moved, or null at the end of its way. */
export function moved({ controls }: Stage, pose: Pose, index: number, by: number): Pose | null {
  const { kind, says } = controls[index];
  const to = pose[index] + by;
  if (kind !== 'turn' && !says[to]) return null;
  return pose.map((old, i) => (i === index ? (to + says.length * TURNS) % says.length : old));
}

/** The pose that draws the shape, when this one does or is one step of a loose control away from it: the page can put the things at their place. Null: not yet. */
export function foundFrom(stage: Stage, pose: Pose): Pose | null {
  const near = stage.controls.flatMap(({ loose }, index) => (loose ? [moved(stage, pose, index, 1), moved(stage, pose, index, -1)] : []));
  return [pose, ...near].find((one) => one && match(stage, one).exact) ?? null;
}
