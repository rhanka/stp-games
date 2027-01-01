/**
 * Physics of the storybook pinball: pure, seeded, fixed step, no drawing. Port of `docs/design/pinball/physics.mjs`, which stays the reference:
 * the same operations in the same order, so the same bits. `testing/trace.test.ts` proves it. Time in seconds, angles of the data in degrees.
 *
 * Only + - * / and Math.sqrt, floor, round, min, max, abs, imul: they give the same bits on every device, Math.sin does not. Unlike the
 * reference, a step makes no object: loops go by index, the events and the small vectors are used again.
 */
import { createRandom } from '../../core/random';
import type { AnyDef, Feel, HoleDef, Pair, PartDef, Place, Point, RailDef, Stuff, Table } from './tables/types';

export const BALL = 0.36; //        radius; a real ball would be 0.26, too small to follow on a phone
export const SUBSTEPS = 8; //       in one update of 1/60 s
export const PULL = 16; //          units/s2, towards the player
export const LIFT = 110; //         energy of one unit of height on a rail
export const DRAG = 0.08; //        1/s
export const TOP_SPEED = 60; //     0.125 unit in a substep, a third of a radius: no wall is ever jumped
export const REST_SPEED = 0.8; //   slower than that against a wall, no rebound: the ball rolls
/** Each kick of the slings in a row is that much weaker, and a row ends after 2.5 s without one: else a ball can go from one to the other for ever. */
export const TIRE = 0.28;
export const BOUNCE: Readonly<Record<Stuff, number>> = { wood: 0.42, soft: 0.15, rubber: 0.68, metal: 0.5, target: 0.45, flipper: 0.28 };
/** Half the thickness of every wall, target and door. One value: where a thin wall met a thick one, the step held a ball that rolled slowly. */
export const THICK = 0.06;
/** Degrees, units, rad/s2, rad/s. */
export const FLIPPER = { rest: 28, up: 27, base: 0.3, tip: 0.18, push: 900, pushSpeed: 15.5, fall: 500, fallSpeed: 12 } as const;

export type LevelName = 'calm' | 'classic' | 'quick';
/**
 * What a level changes. The world is the same for everybody: `pace` plays the same film slower, `flipper` is a length, `help` the most
 * degrees by which a shot bends towards a lit goal, `save` the seconds during which a lost ball comes back.
 */
export interface Level { readonly pace: number; readonly flipper: number; readonly help: number; readonly save: number; readonly balls: number }
export const LEVELS: Readonly<Record<LevelName, Level>> = {
  calm: { pace: 0.74, flipper: 2.42, help: 10, save: 20, balls: 5 },
  classic: { pace: 0.9, flipper: 2.24, help: 5, save: 10, balls: 3 },
  quick: { pace: 1, flipper: 2.14, help: 0, save: 8, balls: 3 },
};

/**
 * The lower third, the same for the ten tables. Left side; the right side is its mirror around x = AXIS. The guide leads a ball that comes
 * down the side to the flipper: there is no outer lane, so a ball is lost only between the flippers, where the player could do something.
 */
export const AXIS = -0.4;
export const PIVOT = { x: 2.75, z: 18.6 } as const;
export const LOWER: { readonly guide: readonly Place[]; readonly sling: readonly [Place, Place, Place] } = {
  guide: [[-5, 12.7], [-4.25, 13.2], [-4.25, 16.65], [-3.32, 18.33]], sling: [[-3.18, 14.2], [-3.18, 15.75], [-2.25, 16.9]],
};
export const mirror = ([x, z]: Place): Place => [2 * AXIS - x, z];
interface Side { readonly c: Place; readonly r: number; readonly a: Place; readonly target: PartDef }
/** Above it, two soft walls lead the ball to the middle, and two targets close their foot: the left one is a goal, the right one throws the ball back. */
export const SIDES: { readonly left: Side; readonly right: Side } = {
  left: { c: [0, 8.65], r: 5, a: [180, 220.5], target: { kind: 'target', p: [[-3.8, 11.98], [-4.95, 12.95]], aim: [-3.8, 11.7] } },
  right: { c: [-0.8, 8.65], r: 5, a: [319.5, 360], target: { kind: 'target', p: [[3, 11.98], [4.15, 12.95]], aim: [3, 11.7], kick: 20 } },
};
/** Wall of the lane of the launcher, its top, and the line where a ball is lost. */
export const LANE = 4.2;
export const LANE_TOP = 4.7;
export const DRAIN = 20.9;

/** Two numbers written again and again. */
type Two = [number, number];
const PI = 3.141592653589793;
/** Sine and cosine, written in `into`. */
export function sincos(angle: number, into: Two = [0, 0]): Two {
  const quarter = Math.round(angle / (PI / 2));
  const x = angle - quarter * (PI / 2);
  const q = x * x;
  const s = x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q / 362880))));
  const c = 1 + q * (-1 / 2 + q * (1 / 24 + q * (-1 / 720 + q * (1 / 40320 - q / 3628800))));
  const turn = ((quarter % 4) + 4) % 4;
  into[0] = turn === 0 ? s : turn === 1 ? c : turn === 2 ? -s : -c;
  into[1] = turn === 0 ? c : turn === 1 ? -s : turn === 2 ? -c : s;
  return into;
}
export const radians = (degrees: number) => (degrees * PI) / 180;
const length = (x: number, z: number) => Math.sqrt(x * x + z * z);
/** Length of a way in space. `**` is left out on purpose: its last bit is not the same everywhere. */
const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
const smooth = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Points about every 0.2 on a smooth line through the given points (Catmull-Rom). */
export function curve(points: readonly Point[], step = 0.2): Point[] {
  const at = (i: number): Point => {
    if (points[i]) return points[i];
    const [end, next] = i < 0 ? [points[0], points[1]] : [points.at(-1)!, points.at(-2)!];
    return [2 * end[0] - next[0], 2 * end[1] - next[1], 2 * end[2] - next[2]];
  };
  const out: Point[] = [[...points[0]]];
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const size = length3(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
    const n = Math.max(1, Math.round(size / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      const on = (k: 0 | 1 | 2) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t
        + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
      out.push([on(0), on(1), on(2)]);
    }
  }
  return out;
}

/** `sling` and `wall` belong to the machine; the others are kinds of the data. */
export type PartKind = PartDef['kind'] | 'sling' | 'wall';
export interface Part<Def = AnyDef> {
  readonly id: string;
  readonly kind: PartKind;
  readonly def: Def;
  /** Its place in `World.parts` and in `Sim.on`, `spin` and `turns`. */
  readonly index: number;
  /** There when the round begins. */
  readonly on: boolean;
  rail: Rail | null;
}

export const SEG = 0;
export const ARC = 1;
export const DISC = 2;
export const GATE = 3;
/** What a ball bounces on. Every solid has the same fields, so that the inner loop stays fast. */
export interface Solid {
  readonly k: typeof SEG | typeof ARC | typeof DISC | typeof GATE;
  /** Segment and gate: from a to b, of length `len` in the direction u. */
  readonly ax: number; readonly az: number; readonly bx: number; readonly bz: number; readonly ux: number; readonly uz: number; readonly len: number;
  /** Arc and disc: middle and radius; half the thickness of a segment. */
  readonly cx: number; readonly cz: number; readonly r: number;
  /** Directions of the start and of the end of an arc. */
  readonly sx: number; readonly sz: number; readonly ex: number; readonly ez: number;
  /** The way through a gate. */
  nx: number; nz: number;
  /** Bounce; speed given by a kick, and the least impact that asks for it. */
  readonly e: number; readonly kick: number; readonly from: number;
  /** A ball smaller than that passes under. */
  readonly lets: number;
  readonly part: Part | null;
  readonly floor: number;
}
/** A lane, a spinner or the mouth of a rail: a line on the floor. */
export interface Line {
  readonly a: Place; readonly b: Place; readonly len: number; readonly ux: number; readonly uz: number;
  readonly part: Part; readonly rail: Rail | null; readonly floor: number;
  readonly x0: number; readonly x1: number; readonly z0: number; readonly z1: number;
}
export interface Spot { readonly part: Part; readonly floor: number; readonly x: number; readonly z: number; readonly r: number }
export interface Hole { readonly part: Part<HoleDef>; readonly floor: number; readonly x: number; readonly z: number; readonly r: number }
export interface Zone extends Spot { readonly pull: number; readonly swirl: number; readonly wx: number; readonly wz: number }
/** A ramp, a wire, a tunnel, a flight or a ride. */
export interface Rail {
  readonly part: Part;
  readonly pts: readonly Point[];
  /** At each point: distance from the start, or beats on a ride that has them; and energy that the place asks for. */
  readonly s: Float64Array;
  readonly energy: Float64Array;
  readonly len: number;
  /** Distance of the highest place. */
  readonly crest: number;
  readonly max: number;
  readonly ride: number;
  readonly to: string | null;
  readonly fork: readonly [string, string, string] | null;
  readonly out: number;
  readonly spread: number;
  readonly floor: number;
  readonly lands: number;
  /** The walls at its foot: left, right, then the end between them; empty without `solid`. */
  sides: Place[][];
  /** The way in. */
  readonly dx: number;
  readonly dz: number;
}
export interface Floor { readonly pull: number; readonly cells: Solid[][] }
/** `rest`: degrees under the horizontal. */
export interface FlipperShape {
  readonly side: -1 | 1; readonly x: number; readonly z: number; readonly len: number; readonly base: number; readonly tip: number; readonly rest: number;
  readonly floor: number;
}
export interface World {
  readonly table: Table;
  readonly level: Level;
  readonly levelName: LevelName;
  readonly parts: readonly Part[];
  readonly byId: Readonly<Record<string, Part>>;
  readonly solids: readonly Solid[];
  readonly lines: readonly Line[];
  readonly spots: readonly Spot[];
  readonly holes: readonly Hole[];
  readonly zones: readonly Zone[];
  readonly rails: readonly Rail[];
  readonly floors: readonly Floor[];
  /** Left, right, then those of the table. */
  readonly flippers: readonly FlipperShape[];
}

/** The grid: cells of one unit, x from -6, z from -1. */
const COLUMNS = 12;
const ROWS = 24;
/** Radius of the largest ball, for the grid. */
const LARGEST = 0.45;

/** Turns the description of a table and a level into solids on a grid. Everything here stays as it is during a round. */
export function compile(table: Table, levelName: LevelName = 'classic'): World {
  const level = LEVELS[levelName];
  const parts: Part[] = [];
  const byId: Record<string, Part> = {};
  const solids: Solid[] = [];
  const lines: Line[] = [];
  const spots: Spot[] = [];
  const holes: Hole[] = [];
  const zones: Zone[] = [];
  const rails: Rail[] = [];

  const part = (id: string, kind: PartKind, def: AnyDef = {}): Part => {
    const made: Part = { id, kind, def, index: parts.length, on: !def.off, rail: null };
    parts.push(made);
    byId[id] = made;
    return made;
  };
  type Fields = Partial<Solid>;
  const solid = (k: Solid['k'], fields: Fields): Solid => {
    const made: Solid = {
      k, ax: 0, az: 0, bx: 0, bz: 0, ux: 0, uz: 0, len: 0, cx: 0, cz: 0, r: 0, sx: 0, sz: 0, ex: 0, ez: 0, nx: 0, nz: 0,
      e: 0.4, kick: 0, from: 0, lets: 0, part: null, floor: 0, ...fields,
    };
    solids.push(made);
    return made;
  };
  const seg = (a: Place, b: Place, fields: Fields = {}, k: Solid['k'] = SEG): Solid => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = length(dx, dz);
    return solid(k, { ax: a[0], az: a[1], bx: b[0], bz: b[1], ux: dx / len, uz: dz / len, len, ...fields });
  };
  const disc = (at: Place, r: number, fields: Fields = {}) => solid(DISC, { cx: at[0], cz: at[1], r, ...fields });
  const chain = (points: readonly Place[], fields: Fields) => {
    for (let i = 0; i + 1 < points.length; i++) seg(points[i], points[i + 1], { r: THICK, ...fields });
  };
  /** Degrees: 0 to the right, 90 far, 180 to the left. From `a0` up to `a1`. */
  const arc = (c: Place, r: number, a0: number, a1: number, fields: Fields = {}) => {
    while (a1 - a0 > 170) {
      arc(c, r, a0, a0 + 170, fields);
      a0 += 170;
    }
    const [s0, c0] = sincos(radians(a0));
    const [s1, c1] = sincos(radians(a1));
    solid(ARC, { cx: c[0], cz: c[1], r, sx: c0, sz: -s0, ex: c1, ez: -s1, ...fields });
  };
  /** Lets a ball pass one way only. */
  const gate = (a: Place, b: Place, pass: Place, fields: Fields = {}) => {
    const made = seg(a, b, { e: 0.3, ...fields }, GATE);
    const sign = -made.uz * pass[0] + made.ux * pass[1] < 0 ? -1 : 1;
    made.nx = sign * -made.uz;
    made.nz = sign * made.ux;
  };
  const line = (a: Place, b: Place, owner: Part, rail: Rail | null = null, floor = 0) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = length(dx, dz);
    lines.push({
      a, b, len, ux: dx / len, uz: dz / len, part: owner, rail, floor,
      x0: Math.min(a[0], b[0]) - 0.2, x1: Math.max(a[0], b[0]) + 0.2, z0: Math.min(a[1], b[1]) - 0.2, z1: Math.max(a[1], b[1]) + 0.2,
    });
  };

  // Frame, launcher, and the one-way gate over the top of its lane. The gate reaches over the wall: a ball that falls there rolls to the left.
  seg([-5, 21.4], [-5, 5]);
  seg([5, 5], [5, 21.4]);
  arc([0, 5], 5, 0, 180, { e: BOUNCE.metal });
  chain([[LANE, LANE_TOP], [LANE, 21.4]], {});
  seg([LANE, 20.55], [5, 20.55], { e: 0.15 });
  gate([LANE - 0.16, LANE_TOP - 0.03], [5, LANE_TOP - 0.9], [0.6, -0.8]);

  // Lower third: guides, slings, lanes to the flippers.
  for (const [name, m] of [['L', (p: Place) => p], ['R', mirror]] as const) {
    const [A, B, C] = LOWER.sling.map(m);
    chain(LOWER.guide.map(m), { e: 0.3 });
    chain([A, C], { e: 0.6, kick: 11, from: 3, part: part('sling' + name, 'sling') });
    chain([A, B, C], { e: 0.35 });
    for (const p of [A, B, C]) disc(p, 0.1, { e: 0.5 }); // the corners do not kick
    line(m([-4.25, 15.4]), m([-3.18, 15.4]), part('in' + name, 'lane'));
  }

  // What belongs to the table.
  for (const w of table.walls ?? []) {
    chain(w.p, { e: BOUNCE[w.of ?? 'wood'], floor: w.floor ?? 0, part: w.id ? part(w.id, 'wall', w) : null });
  }
  for (const a of table.arcs ?? []) arc(a.c, a.r, a.a[0], a.a[1], { e: BOUNCE[a.of ?? 'metal'], floor: a.floor ?? 0 });
  const { left, right, from = 180 } = table.sides;
  arc(SIDES.left.c, SIDES.left.r, from, SIDES.left.a[1], { e: BOUNCE.soft });
  arc(SIDES.right.c, SIDES.right.r, SIDES.right.a[0], SIDES.right.a[1], { e: BOUNCE.soft });
  const all: Record<string, PartDef> = { ...table.parts, [left]: SIDES.left.target, [right]: SIDES.right.target };
  for (const [id, d] of Object.entries(all)) {
    const owner = part(id, d.kind, d);
    const own = { part: owner, floor: d.floor ?? 0 };
    switch (d.kind) {
      case 'bumper':
        disc(d.at, d.r ?? 0.62, { ...own, e: 0.6, kick: d.kick ?? 17 }); // kicks at the least touch: no ball rests on it
        break;
      case 'target': case 'drop': case 'door':
        if (d.way) gate(d.p[0], d.p[1], d.way, { ...own, e: BOUNCE.target, lets: d.lets ?? 0 }); // a flap: whoever is behind it gets out
        else seg(d.p[0], d.p[1], { ...own, r: THICK, e: BOUNCE.target, kick: d.kick ?? 0, from: 2 });
        break;
      case 'lane': case 'spinner':
        line(d.p[0], d.p[1], owner, null, own.floor);
        break;
      case 'spot':
        spots.push({ ...own, x: d.at[0], z: d.at[1], r: d.r });
        break;
      case 'hole':
        holes.push({ part: owner as Part<HoleDef>, floor: own.floor, x: d.at[0], z: d.at[1], r: d.r });
        break;
      case 'zone':
        zones.push({ ...own, x: d.at[0], z: d.at[1], r: d.r, pull: d.pull ?? 0, swirl: d.swirl ?? 0, wx: d.wind?.[0] ?? 0, wz: d.wind?.[1] ?? 0 });
        break;
      case 'rail':
        owner.rail = rail(owner, d);
        break;
    }
  }

  /** The ball follows a line in space and keeps its energy. */
  function rail(owner: Part, d: RailDef): Rail {
    const pts = d.beats ? d.path : curve(d.path);
    const n = pts.length;
    const s = new Float64Array(n);
    const energy = new Float64Array(n);
    let crest = 0;
    for (let i = 0; i < n; i++) {
      const [x, y, z] = pts[i];
      if (i) s[i] = s[i - 1] + (d.beats ? 1 : length3(x - pts[i - 1][0], y - pts[i - 1][1], z - pts[i - 1][2]));
      energy[i] = LIFT * y - PULL * z;
      if (energy[i] > energy[crest]) crest = i;
    }
    const wayX = pts[2][0] - pts[0][0];
    const wayZ = pts[2][2] - pts[0][2];
    const way = length(wayX, wayZ) || 1;
    const made: Rail = {
      part: owner, pts, s, energy, len: s[n - 1], crest: s[crest], max: d.max ?? 10, ride: d.ride ?? 0, to: d.to ?? null, fork: d.fork ?? null,
      out: d.out ?? 0, spread: d.spread ?? 0, floor: d.floor ?? 0, lands: d.lands ?? 0, sides: [],
      dx: d.dir ? d.dir[0] : wayX / way, dz: d.dir ? d.dir[1] : wayZ / way,
    };
    if (d.mouth) {
      line(d.mouth[0], d.mouth[1], owner, made, made.floor);
      if (d.solid) wallsOf(made, d.mouth, d.wide!, d.solid, d.roof ?? 0.5);
    }
    rails.push(made);
    return made;
  }

  /** Two walls from the mouth of a ramp to the place where it is `high`, then an end like a roof: a ball that falls on it rolls off. */
  function wallsOf(made: Rail, [a, b]: Pair, wide: number, high: number, up: number) {
    const { pts, s } = made;
    const half = length(a[0] - b[0], a[1] - b[1]) / 2;
    const w = wide / 2;
    const n = pts.length;
    let end = 0;
    while (end < n - 1 && pts[end][1] < high) end++;
    const left: Place[] = [];
    const right: Place[] = [];
    for (let i = 0; i <= end; i += 2) {
      const after = pts[Math.min(n - 1, i + 1)];
      const before = pts[Math.max(0, i - 1)];
      const ex = after[0] - before[0];
      const ez = after[2] - before[2];
      const el = length(ex, ez) || 1;
      const g = THICK + half + (w - half) * Math.min(1, s[i] / 1.2); // as wide as the mouth, then `wide`
      left.push([pts[i][0] + (ez / el) * g, pts[i][2] - (ex / el) * g]);
      right.push([pts[i][0] - (ez / el) * g, pts[i][2] + (ex / el) * g]);
    }
    made.sides = [left, right];
    const side = { e: 0.4, floor: made.floor };
    chain(left, side);
    chain(right, side);
    const g0 = left.at(-1)!;
    const g1 = right.at(-1)!;
    const after = pts[Math.min(n - 1, end + 1)];
    const ex = after[0] - pts[end - 1][0];
    const ez = after[2] - pts[end - 1][2];
    const el = length(ex, ez) || 1;
    const close: Place[] = up ? [g0, [(g0[0] + g1[0]) / 2 + (ex / el) * up, (g0[1] + g1[1]) / 2 + (ez / el) * up], g1] : [g0, g1];
    made.sides.push(close);
    chain(close, side);
  }

  const floors: Floor[] = (table.floors ?? [{}]).map((f) => ({ pull: f.pull ?? PULL, cells: Array.from({ length: COLUMNS * ROWS }, () => []) }));
  for (const s of solids) {
    for (let i = 0; i < COLUMNS; i++) {
      for (let j = 0; j < ROWS; j++) {
        const mx = i - 5.5;
        const mz = j - 0.5;
        let d: number;
        if (s.k === SEG || s.k === GATE) {
          const t = Math.max(0, Math.min(s.len, (mx - s.ax) * s.ux + (mz - s.az) * s.uz));
          d = length(mx - s.ax - s.ux * t, mz - s.az - s.uz * t);
        } else d = length(mx - s.cx, mz - s.cz);
        const near = s.k === ARC ? Math.abs(d - s.r) < 0.7072 + LARGEST : d < 0.7072 + LARGEST + s.r; // half a diagonal of the cell
        if (near) floors[s.floor].cells[j * COLUMNS + i].push(s);
      }
    }
  }

  const flippers: FlipperShape[] = ([-1, 1] as const).map((side) => (
    { side, x: AXIS + side * PIVOT.x, z: PIVOT.z, len: level.flipper, base: FLIPPER.base, tip: FLIPPER.tip, rest: FLIPPER.rest, floor: 0 }));
  for (const { at, ...f } of table.flippers ?? []) flippers.push({ ...f, floor: f.floor ?? 0, x: at[0], z: at[1] });
  return { table, level, levelName, parts, byId, solids, lines, spots, holes, zones, rails, floors, flippers };
}

/** From a place to the surface of a solid. */
export function distance(s: Solid, x: number, z: number): number {
  if (s.k === SEG || s.k === GATE) {
    const t = Math.max(0, Math.min(s.len, (x - s.ax) * s.ux + (z - s.az) * s.uz));
    return length(x - s.ax - s.ux * t, z - s.az - s.uz * t) - s.r;
  }
  const nx = x - s.cx;
  const nz = z - s.cz;
  const d = length(nx, nz);
  if (s.k === DISC) return d - s.r;
  const inside = s.sx * nz - s.sz * nx <= 0 && s.ex * nz - s.ez * nx >= 0; // in front of the arc, else nearest to one of its ends
  return inside ? Math.abs(d - s.r) : Math.min(length(nx - s.sx * s.r, nz - s.sz * s.r), length(nx - s.ex * s.r, nz - s.ez * s.r));
}

export interface Ball {
  /** `y` is the height on a rail, 0 on a floor. On a rail `vx` and `vz` mean nothing. */
  x: number; y: number; z: number; vx: number; vz: number; r: number; floor: number;
  /** False once lost: it leaves `balls` at the end of the update. */
  live: boolean;
  /** On a rail: distance, speed, index of the point. */
  rail: Rail | null; s: number; v: number; i: number;
  /** In a hole, or on a ride: time. */
  hole: Hole | null; wait: number;
  /** Last flipper that pushed it, spot under it, kicks of slings in a row. */
  side: number; over: number; row: number; kickedAt: number;
  /** How long it has not moved from (mx, mz). */
  still: number; mx: number; mz: number;
}
/** `a`: angle from the rest, in radians; `w`: rad/s; (ux, uz): direction from the pivot to the tip. */
export interface Flipper extends FlipperShape { a: number; w: number; held: boolean; ux: number; uz: number }

export type SimEventType = 'hit' | 'pass' | 'spin' | 'catch' | 'leave' | 'climb' | 'back' | 'arrive' | 'shot' | 'lost' | 'stuck';
/**
 * What happened to a part, at the place of the ball. `speed` of a `pass` is positive away from the player. A turn of a spinner (`spin`) has no
 * ball and no place. The object is used again by a later update: copy what must last.
 */
export interface SimEvent { type: SimEventType; id: string; x: number; z: number; speed: number; ball: Ball | null }

/** The moving state. `step()` is one update of 1/60 s; what happened is in `events`, emptied at the next step. */
export interface Sim {
  readonly world: World;
  readonly balls: Ball[];
  readonly flippers: readonly Flipper[];
  readonly events: SimEvent[];
  /** Which parts are there, by `Part.index`. */
  readonly on: boolean[];
  /** Turns per second and turns of each spinner. */
  readonly spin: number[];
  readonly turns: number[];
  random(): number;
  time: number;
  /** Seconds before the table can be pushed again. */
  rested: number;
  /** How often the last resort has served. */
  stuck: number;
  /** Places of the lit goals. Shots bend towards them, see `help`. */
  goals: readonly { readonly x: number; readonly z: number }[];
  /** What a step of the story changes for the ball: under water it falls slower and tires. */
  feel: Feel;
  /** New radius of the balls, reached at 0.5 per second. From 0.24 to 0.45. */
  size: number;
  /** A new ball, at rest on the launcher unless `more` says otherwise. */
  add(more?: Partial<Ball>): Ball;
  /** `side` -1 left, 1 right, 0 both. */
  hold(side: -1 | 0 | 1, down: boolean): void;
  set(id: string, value: boolean): void;
  /** No ball touches the part, or comes nearer than `margin`: only then may something solid appear. */
  clear(id: string, margin?: number): boolean;
  /** `pull` from 0 to 1. Up to a quarter the ball comes back by the right, up to 0.6 it reaches the top, beyond it goes all the way round. */
  launch(pull: number): boolean;
  /** A push of the whole table. Never punished; it only needs a rest of 0.7 s. */
  nudge(dx: number, dz: number): boolean;
  step(): void;
}

export function createSim(world: World, seed = 1): Sim {
  const { level, floors, lines, spots, holes, zones, parts, solids } = world;
  const random = createRandom(seed);
  const h = level.pace / (60 * SUBSTEPS);
  const dt = h * SUBSTEPS;
  const stroke = radians(FLIPPER.rest + FLIPPER.up);
  const helpCos = level.help ? sincos(radians(level.help))[1] : 2;
  const events: SimEvent[] = [];
  /** Events already made: the first of an update takes the first of them, and so on. */
  const made: SimEvent[] = [];
  const balls: Ball[] = [];
  const on = parts.map((p) => p.on);
  const spin = parts.map(() => 0);
  const turns = parts.map(() => 0);
  /** Results of `sincos` and `spread`, and place of the ball before the substep. */
  const turned: Two = [0, 0];
  const way: Two = [0, 0];
  const was: Two = [0, 0];
  const flippers = world.flippers.map((f): Flipper => ({ ...f, a: 0, w: 0, held: false, ux: 0, uz: 0 }));
  const point = (f: Flipper) => {
    sincos(radians(f.rest) - f.a, turned);
    f.ux = -f.side * turned[1];
    f.uz = turned[0];
  };
  flippers.forEach(point);
  const say = (type: SimEventType, id: string, b: Ball | null, speed = 0) => {
    const n = events.length;
    if (n === made.length) made.push({ type, id, x: 0, z: 0, speed, ball: b });
    const e = made[n];
    e.type = type;
    e.id = id;
    e.x = b ? b.x : 0;
    e.z = b ? b.z : 0;
    e.speed = speed;
    e.ball = b;
    events.push(e);
  };

  const sim: Sim = {
    world, balls, flippers, events, on, spin, turns, random, time: 0, rested: 0, stuck: 0,
    goals: [],
    feel: { pull: 1, drag: 0 },
    size: BALL,
    add(more) {
      const b: Ball = {
        x: 4.63, z: 20.2, y: 0, vx: 0, vz: 0, r: Math.min(sim.size, BALL), floor: 0, live: true,
        rail: null, s: 0, v: 0, i: 0, hole: null, wait: 0,
        side: 0, over: -1, row: 0, kickedAt: -9,
        still: 0, mx: 0, mz: 0, ...more,
      };
      balls.push(b);
      return b;
    },
    hold(side, down) {
      for (let i = 0; i < flippers.length; i++) if (side === 0 || flippers[i].side === side) flippers[i].held = down;
    },
    set(id, value) {
      on[world.byId[id].index] = value;
    },
    clear(id, margin = 1) {
      const owner = world.byId[id];
      for (let i = 0; i < solids.length; i++) {
        const s = solids[i];
        if (s.part !== owner) continue;
        for (let j = 0; j < balls.length; j++) {
          const b = balls[j];
          if (!b.rail && b.floor === s.floor && !(distance(s, b.x, b.z) > b.r + margin)) return false;
        }
      }
      return true;
    },
    launch(pull) {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.live && !b.rail && b.x > LANE && b.z > 19.5) {
          b.vz = -(pull < 0.6 ? 24 + (2.8 * pull) / 0.6 : 26.8 + (9.2 * (pull - 0.6)) / 0.4); // the least pull passes the gate
          return true;
        }
      }
      return false;
    },
    nudge(dx, dz) {
      if (sim.rested > 0) return false;
      sim.rested = 0.7;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (b.live && !b.rail && !b.hole && !(b.x > LANE && b.z > 5)) {
          b.vx += dx * 3.2;
          b.vz += dz * 3.2;
        }
      }
      return true;
    },
    step() {
      if (events.length) events.length = 0;
      for (let i = 0; i < SUBSTEPS; i++) {
        for (let n = 0; n < flippers.length; n++) turn(flippers[n]);
        for (let n = 0; n < balls.length; n++) if (balls[n].live) move(balls[n]);
        if (balls.length > 1) collide();
      }
      sim.time += dt;
      sim.rested = Math.max(0, sim.rested - dt);
      for (let i = 0; i < spin.length; i++) {
        if (spin[i] > 0) {
          const before = Math.floor(turns[i]);
          turns[i] += spin[i] * dt;
          spin[i] = Math.max(0, spin[i] - (1.1 * spin[i] + 0.6) * dt);
          for (let n = Math.floor(turns[i]) - before; n > 0; n--) say('spin', parts[i].id, null);
        }
      }
      for (let n = 0; n < balls.length; n++) if (balls[n].live) watch(balls[n]);
      for (let i = balls.length - 1; i >= 0; i--) if (!balls[i].live) balls.splice(i, 1);
    },
  };

  function turn(f: Flipper) {
    if (f.held) f.w = Math.min(FLIPPER.pushSpeed, f.w + FLIPPER.push * h);
    else f.w = Math.max(-FLIPPER.fallSpeed, f.w - FLIPPER.fall * h);
    let a = f.a + f.w * h;
    if (a >= stroke) {
      a = stroke;
      f.w = Math.min(0, f.w);
    }
    if (a <= 0) {
      a = 0;
      f.w = Math.max(0, f.w);
    }
    if (a !== f.a) {
      f.a = a;
      point(f);
    }
  }

  /** Pushes the ball out of a solid whose surface moves at (wx, wz), then turns its speed. Returns the speed of the impact. */
  function bounce(b: Ball, nx: number, nz: number, depth: number, wx: number, wz: number, e: number, kick = 0, from = 0, owner: Part | null = null): number {
    b.x += nx * depth;
    b.z += nz * depth;
    const v = (b.vx - wx) * nx + (b.vz - wz) * nz;
    if (v >= 0) return 0;
    const j = -(1 + (v < -REST_SPEED ? e : 0)) * v;
    b.vx += j * nx;
    b.vz += j * nz;
    if (kick && -v > from) {
      const missing = kick * strength(b, owner) - (b.vx * nx + b.vz * nz);
      if (missing > 0) {
        b.vx += missing * nx;
        b.vz += missing * nz;
      }
    }
    return -v;
  }

  /** A kick varies by 10 %; a sling tires, a bumper never does: no ball may rest on it. */
  function strength(b: Ball, owner: Part | null): number {
    if (owner?.kind !== 'sling') return 0.9 + 0.2 * random();
    if (sim.time - b.kickedAt > 2.5) b.row = 0;
    const share = 1 - TIRE * b.row;
    if (share <= 0) return 0;
    b.row++;
    b.kickedAt = sim.time;
    return share * (0.9 + 0.2 * random());
  }

  /** One substep of one ball. */
  function move(b: Ball): void {
    if (b.rail) return ride(b, b.rail);
    if (b.hole) {
      b.wait -= h;
      if (b.wait <= 0 && !isTaken(b.hole.part.def.to)) leave(b, b.hole);
      return;
    }
    const floor = floors[b.floor];
    const drag = DRAG + sim.feel.drag;
    let ax = -b.vx * drag;
    let az = floor.pull * sim.feel.pull - b.vz * drag;
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (z.floor !== b.floor || !on[z.part.index]) continue;
      const dx = b.x - z.x;
      const dz = b.z - z.z;
      const d = length(dx, dz);
      if (d < z.r && d > 1e-6) {
        const k = (1 - d / z.r) / d; // strongest in the middle, nothing on the edge
        ax += -dx * z.pull * k - dz * z.swirl * k + z.wx;
        az += -dz * z.pull * k + dx * z.swirl * k + z.wz;
      }
    }
    b.vx += ax * h;
    b.vz += az * h;
    const v = length(b.vx, b.vz);
    if (v > TOP_SPEED) {
      b.vx *= TOP_SPEED / v;
      b.vz *= TOP_SPEED / v;
    }
    was[0] = b.x;
    was[1] = b.z;
    b.x += b.vx * h;
    b.z += b.vz * h;
    if (touch(b, floor)) touch(b, floor); // twice: a corner is two solids
    let pushed = false;
    for (let i = 0; i < flippers.length; i++) {
      const f = flippers[i];
      if (f.floor === b.floor && Math.abs(b.z - f.z) < 3.2 && strike(b, f)) pushed = true;
    }
    if (b.side && !pushed) { // it has just left a flipper that was rising
      if (b.vz < -12) {
        help(b);
        say('shot', b.side < 0 ? 'left' : 'right', b, length(b.vx, b.vz));
      }
      b.side = 0;
    }
    if (b.z > DRAIN && b.x < LANE) {
      b.live = false;
      say('lost', 'drain', b);
      return;
    }
    cross(b);
  }

  /** Meets the solids of the cell of the ball. False when there is nothing to meet. */
  function touch(b: Ball, floor: Floor): boolean {
    const i = Math.floor(b.x + 6);
    const j = Math.floor(b.z + 1);
    if (i < 0 || j < 0 || i >= COLUMNS || j >= ROWS) return false;
    const cell = floor.cells[j * COLUMNS + i];
    let touched = false;
    for (let n = 0; n < cell.length; n++) {
      const s = cell[n];
      if ((s.part && !on[s.part.index]) || b.r < s.lets) continue;
      let nx: number;
      let nz: number;
      if (s.k === SEG) {
        let t = (b.x - s.ax) * s.ux + (b.z - s.az) * s.uz;
        t = t < 0 ? 0 : t > s.len ? s.len : t;
        nx = b.x - s.ax - s.ux * t;
        nz = b.z - s.az - s.uz * t;
      } else if (s.k === GATE) {
        const t = (b.x - s.ax) * s.ux + (b.z - s.az) * s.uz;
        const d = (b.x - s.ax) * s.nx + (b.z - s.az) * s.nz;
        if (t < 0 || t > s.len || d < 0 || d > b.r) continue;
        touched = true;
        if (b.vx * s.nx + b.vz * s.nz < 0) {
          const speed = bounce(b, s.nx, s.nz, Math.min(b.r - d, 0.01), 0, 0, s.e);
          if (s.part && speed > 0.8) say('hit', s.part.id, b, speed);
        }
        continue;
      } else {
        nx = b.x - s.cx;
        nz = b.z - s.cz;
        if (s.k === ARC && (s.sx * nz - s.sz * nx > 0 || s.ex * nz - s.ez * nx < 0)) continue;
      }
      const d = length(nx, nz) || 1e-9;
      nx /= d;
      nz /= d;
      let gap: number;
      if (s.k === ARC) {
        gap = d - s.r;
        if (gap < 0) {
          nx = -nx;
          nz = -nz;
          gap = -gap;
        }
        gap -= b.r;
      } else gap = d - s.r - b.r;
      if (gap >= 0) continue;
      touched = true;
      const speed = bounce(b, nx, nz, -gap, 0, 0, s.e, s.kick, s.from, s.part);
      if (s.part && (speed > 0.8 || (s.kick && speed > s.from))) say('hit', s.part.id, b, speed);
    }
    return touched;
  }

  /** What lies flat: lanes, spinners, mouths of rails, spots and holes. The ball came from `was`. */
  function cross(b: Ball): void {
    const ox = was[0];
    const oz = was[1];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.floor !== b.floor || b.x < l.x0 || b.x > l.x1 || b.z < l.z0 || b.z > l.z1 || !on[l.part.index]) continue;
      const before = (ox - l.a[0]) * l.uz - (oz - l.a[1]) * l.ux;
      const after = (b.x - l.a[0]) * l.uz - (b.z - l.a[1]) * l.ux;
      if (before * after > 0 || before === after) continue;
      const t = (b.x - l.a[0]) * l.ux + (b.z - l.a[1]) * l.uz;
      if (t < 0 || t > l.len) continue;
      if (l.rail) {
        const along = b.vx * l.rail.dx + b.vz * l.rail.dz;
        if (along > 0.5) return enter(b, l.rail, along);
        continue;
      }
      const speed = length(b.vx, b.vz);
      if (l.part.kind === 'spinner') {
        spin[l.part.index] = Math.min(9, spin[l.part.index] + speed * 0.16);
        b.vx *= 0.97;
        b.vz *= 0.97;
      }
      say('pass', l.part.id, b, b.vz < 0 ? speed : -speed);
    }
    let over = -1;
    for (let i = 0; i < spots.length; i++) {
      const q = spots[i];
      if (q.floor === b.floor && on[q.part.index] && length(b.x - q.x, b.z - q.z) < q.r) {
        over = i;
        if (b.over !== i) say('pass', q.part.id, b, length(b.vx, b.vz));
      }
    }
    b.over = over;
    for (let i = 0; i < holes.length; i++) {
      const q = holes[i];
      if (q.floor === b.floor && on[q.part.index] && length(b.x - q.x, b.z - q.z) < q.r && !balls.some((o) => o.hole === q)) return fall(b, q);
    }
  }

  /** A flipper is a capsule with two radii. Its surface moves: that is what sends the ball. */
  function strike(b: Ball, f: Flipper): boolean {
    const px = b.x - f.x;
    const pz = b.z - f.z;
    const y = px * f.ux + pz * f.uz; // along the flipper
    let x = pz * f.ux - px * f.uz; //    across it
    const sign = x < 0 ? -1 : 1;
    x *= sign;
    if (y > f.len + f.tip + b.r || y < -f.base - b.r || x > f.base + b.r) return false;
    const slope = (f.base - f.tip) / f.len;
    const flat = Math.sqrt(1 - slope * slope);
    const k = flat * y - slope * x;
    let nx: number;
    let ny: number;
    let d: number;
    if (k < 0) {
      d = length(x, y) || 1e-9;
      nx = x / d;
      ny = y / d;
      d -= f.base;
    } else if (k > flat * f.len) {
      const q = y - f.len;
      d = length(x, q) || 1e-9;
      nx = x / d;
      ny = q / d;
      d -= f.tip;
    } else {
      d = x * flat + y * slope - f.base;
      nx = flat;
      ny = slope;
    }
    const gap = d - b.r;
    if (gap >= 0) return false;
    nx *= sign;
    const wx = ny * f.ux - nx * f.uz;
    const wz = ny * f.uz + nx * f.ux;
    const cx = b.x - wx * d - f.x; // point of contact, from the pivot
    const cz = b.z - wz * d - f.z;
    const rate = f.side < 0 ? -f.w : f.w;
    bounce(b, wx, wz, -gap, -rate * cz, rate * cx, f.w > 1 ? BOUNCE.flipper : 0.3);
    if (f.w > 1) b.side = f.side;
    return true;
  }

  /** Bends a shot towards the nearest lit goal, by the angle of the level at most. The speed does not change. */
  function help(b: Ball) {
    const v = length(b.vx, b.vz);
    let best = helpCos;
    let bx = 0;
    let bz = 0;
    for (let i = 0; i < sim.goals.length; i++) {
      const g = sim.goals[i];
      const dx = g.x - b.x;
      const dz = g.z - b.z;
      const t = length(dx, dz) / v;
      const az = dz - 0.5 * PULL * sim.feel.pull * t * t; // aim above: the ball falls on its way
      const l = length(dx, az);
      const c = (b.vx * dx + b.vz * az) / (l * v);
      if (c > best) {
        best = c;
        bx = dx / l;
        bz = az / l;
      }
    }
    if (bx || bz) {
      b.vx = bx * v;
      b.vz = bz * v;
    }
  }

  /** Writes in `way` the direction (x, z), of length 1, turned at random by up to so many degrees. */
  function spread(x: number, z: number, degrees = 0) {
    let s = 0;
    let c = 1;
    if (degrees) {
      sincos(radians((random() - 0.5) * 2 * degrees), turned);
      s = turned[0];
      c = turned[1];
    }
    const l = length(x, z) || 1;
    way[0] = (x * c - z * s) / l;
    way[1] = (x * s + z * c) / l;
  }

  function fall(b: Ball, q: Hole) {
    b.x = q.x;
    b.z = q.z;
    b.vx = b.vz = 0;
    b.hole = q;
    b.wait = q.part.def.hold ?? 1;
    say('catch', q.part.id, b);
  }
  function leave(b: Ball, q: Hole): void {
    const d = q.part.def;
    b.hole = null;
    say('leave', q.part.id, b);
    if (d.to !== undefined) return enter(b, world.byId[d.to].rail!, d.speed);
    spread(d.out[0], d.out[1], d.spread);
    b.vx = way[0] * d.speed;
    b.vz = way[1] * d.speed;
    b.x += way[0] * (q.r + 0.02);
    b.z += way[1] * (q.r + 0.02);
  }

  function enter(b: Ball, rail: Rail, v: number) {
    b.rail = rail;
    b.s = 0;
    b.i = 0;
    b.v = v;
    b.wait = 0;
    say('climb', rail.part.id, b, v);
  }
  /**
   * One substep on a rail: real energy, so a weak shot rolls back. A ride is a carrier: it takes `ride` seconds whatever the speed, slow at both ends,
   * or at the speed that its beats give.
   */
  function ride(b: Ball, r: Rail): void {
    if (r.ride) {
      b.wait += h;
      const t = Math.min(1, b.wait / r.ride);
      b.s = (r.part.def.beats ? t : smooth(t)) * r.len;
      return t >= 1 ? arrive(b, r) : follow(b, r);
    }
    const slope = (r.energy[b.i + 1] - r.energy[b.i]) / (r.s[b.i + 1] - r.s[b.i]);
    b.v -= (slope + 0.25 * b.v) * h;
    if (b.s > r.crest && b.v > r.max) b.v += (r.max - b.v) * 6 * h; // held back on the way down
    b.s += b.v * h;
    if (balls.length > 1) meet(b, r);
    if (b.s <= 0) {
      const v = Math.min(12, -b.v);
      b.rail = null;
      b.y = 0;
      b.floor = r.floor;
      b.x = r.pts[0][0] - r.dx * 0.02;
      b.z = r.pts[0][2] - r.dz * 0.02;
      b.vx = -r.dx * v;
      b.vz = -r.dz * v;
      say('back', r.part.id, b, v);
      return;
    }
    if (b.s >= r.len) return arrive(b, r);
    follow(b, r);
  }
  /** A carrier takes one ball at a time. */
  function isTaken(id?: string | null): boolean {
    return !!id && balls.some((a) => a.rail?.ride && a.rail.part.id === id);
  }
  /** Two balls on one rail: the one behind gives its speed to the one ahead, as on the floor. Before a carrier that is taken, a ball stops: it rolls back to the player. */
  function meet(b: Ball, r: Rail) {
    if (b.s > r.len - 0.6 && isTaken(r.to)) {
      b.s = r.len - 0.6;
      b.v = 0;
    }
    for (const a of balls) {
      if (a === b || a.rail !== r || a.s < b.s || a.s - b.s >= 0.8) continue;
      b.s = a.s - 0.8;
      if (b.v > a.v) [a.v, b.v] = [b.v, a.v];
    }
  }
  function follow(b: Ball, r: Rail) {
    let i = b.i;
    while (i < r.s.length - 2 && b.s > r.s[i + 1]) i++;
    while (i > 0 && b.s < r.s[i]) i--;
    b.i = i;
    const t = (b.s - r.s[i]) / (r.s[i + 1] - r.s[i]);
    const p = r.pts[i];
    const q = r.pts[i + 1];
    b.x = p[0] + (q[0] - p[0]) * t;
    b.y = p[1] + (q[1] - p[1]) * t;
    b.z = p[2] + (q[2] - p[2]) * t;
  }
  function arrive(b: Ball, r: Rail): void {
    const p = r.pts[r.pts.length - 2];
    const q = r.pts[r.pts.length - 1];
    say('arrive', r.part.id, b, b.v);
    const left = flippers[0].held;
    const right = flippers[1].held;
    const to = r.fork ? r.fork[left === right ? 1 : left ? 0 : 2] : r.to;
    const next = to ? world.byId[to] : null;
    if (next?.rail) return enter(b, next.rail, Math.max(3, Math.min(b.v, 8)));
    b.rail = null;
    b.y = 0;
    b.floor = r.lands;
    b.x = q[0];
    b.z = q[2];
    for (let i = 0; next && i < holes.length; i++) {
      if (holes[i].part !== next) continue;
      b.floor = holes[i].floor;
      return fall(b, holes[i]);
    }
    const v = r.out || Math.max(2, Math.min(b.v, r.max));
    spread(q[0] - p[0], q[2] - p[2], r.spread);
    b.vx = way[0] * v;
    b.vz = way[1] * v;
  }

  function collide() {
    for (let i = 0; i < balls.length; i++) {
      for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i];
        const b = balls[j];
        if (!a.live || !b.live || a.rail || b.rail || a.hole || b.hole || a.floor !== b.floor || a.still < 0 || b.still < 0) continue; // a ball just pushed free passes the other
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = length(dx, dz);
        const depth = a.r + b.r - d;
        if (depth <= 0 || d < 1e-9) continue;
        const nx = dx / d;
        const nz = dz / d;
        const v = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
        a.x -= (nx * depth) / 2;
        a.z -= (nz * depth) / 2;
        b.x += (nx * depth) / 2;
        b.z += (nz * depth) / 2;
        if (v < 0) {
          a.vx += 0.95 * v * nx;
          a.vz += 0.95 * v * nz;
          b.vx -= 0.95 * v * nx;
          b.vz -= 0.95 * v * nz;
        }
      }
    }
  }

  /** Last resort: a ball that rests for 3 s where no flipper can reach it gets a push. The validator demands that it never happens. */
  function watch(b: Ball) {
    const size = b.x > LANE - 0.5 && b.floor === 0 ? Math.min(sim.size, BALL) : sim.size; // the lane of the launcher is narrow
    if (b.r !== size) {
      const d = size - b.r;
      const k = 0.5 * dt;
      b.r = d > k ? b.r + k : d < -k ? b.r - k : size;
    }
    const dx = b.x - b.mx;
    const dz = b.z - b.mz;
    if (b.rail || b.hole || (b.x > LANE && b.z > 19) || dx * dx + dz * dz > 0.16) {
      b.still = 0;
      b.mx = b.x;
      b.mz = b.z;
      return;
    }
    for (let i = 0; i < flippers.length; i++) { // a flipper can reach it
      const f = flippers[i];
      const along = (f.x - b.x) * f.side;
      if (f.floor === b.floor && along > -0.7 && along < f.len + 0.6 && Math.abs(b.z - f.z) < 2 && ((f.held && !f.w) || balls.length < 2)) return;
    }
    b.still += dt;
    if (b.still > 3) {
      b.still = -1;
      sim.stuck++;
      say('stuck', 'table', b);
      b.vx += (random() - 0.5) * 10;
      b.vz -= 5 + random() * 5;
    }
  }
  return sim;
}
