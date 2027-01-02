/** Nothing that is drawn comes into the ball on a rail or on what carries it, nor into the wires that hold it: on every table, as each level draws it. */
import { describe, expect, it } from 'vitest';
import { bake } from '../../../gl3d/bake';
import type { Level } from '../../../gl3d/quality';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, type Model, type Scene } from '../../../gl3d/scene';
import type { Point2 } from '../../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { BALLS, LIP, Pen, sideAt, WIRE_GAUGE } from '../kit';
import { VEILS } from '../lamps';
import { BALL, compile, curve, distance, GATE, type Rail, type World } from '../physics';
import { createRound } from '../rules';
import { caveHill, jarBody, jarLid, terraceRamp } from '../scenes/arabian-nights';
import { JARS } from '../scenes/arabian-nights.journey';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import type { Point } from '../tables/types';
import type { View3D } from '../view3d';
import { carry, play, unlock } from './carry';
import { type State, statesOf } from './check';
import { PARTS, solidView } from './parts';
import { apart, apartWay, DRAWN, drawn, onFloor, openScene, steelAt, type Triangle } from './space';

const shipped = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]);
const spacing = 0.04;
/**
 * How far a thing may come into the ball, or into a wire. The landings on the floor leave 0.023 in the rope or the cap of a sling, the quay of Eighty Days
 * 0.025 in the steamer, whose lighter deck leaves 0.029. On a ride, more where the ball comes and where it leaves; hands press on it all along.
 */
const contact = 0.03;
const wireContact = 0.01;
const [handover, hands] = [0.08, 0.045];
/** The same for a ball that comes on a ramp at the very side of its mouth, against the posts and the ropes. */
const leans = 0.065;
/** Frames before each look at the figures that move by themselves: at rest, then at several places of their swing. The lighter drawings have the same moves. */
const PHASES = [90, 84, 102, 114] as const;
const axes = [0, 1, 2] as const;

/** The rails of wire of every table that has some: how many wires, arms that lean on a wall, and feet. The Nine Worlds only have a bridge of glass. */
const WIRE_RETURNS: Partial<Record<TableName, Readonly<Record<string, readonly [wires: number, arms: number, feet: number]>>>> = {
  'treasure-island': { wire: [4, 3, 4] },
  'twenty-thousand-leagues': { lock: [2, 4, 0] },
  'eighty-days': { coast: [2, 3, 3] },
  odyssey: { shore: [2, 3, 3] },
  'arabian-nights': { tower1: [2, 3, 3], tower2: [2, 0, 0], tower3: [2, 3, 3] },
  'jungle-book': { kaaL: [2, 3, 3], kaaR: [2, 3, 3] },
  'hansel-and-gretel': { duck: [2, 3, 3] },
  'sleeping-beauty': { tower: [2, 3, 3] },
  theseus: { ship: [2, 3, 3] },
  momotaro: { road: [2, 3, 3] },
};
/**
 * What can be seen through, and how many there are in a picture, at every level: the cloud of the sunset, the tube of the lock with two shafts of light, the
 * nine curtains of the northern lights. They are checked as all the rest. Only the discs and the halos of light are left out.
 */
const GLASS: Partial<Record<TableName, readonly string[]>> = {
  'treasure-island': ['mesh x 1'], 'twenty-thousand-leagues': ['mesh x 1', 'mesh x 2'], 'norse-myths': ['mesh x 9'],
};

/** Rails whose scenery moves with the place of the ball. */
const BALL_DRIVEN = new Set(['quay', 'bifrost']);

/** Cull whole models far from the current section of path before reading their triangles. */
function modelNear() {
  const extents = new WeakMap<Model, readonly [Point, Point]>();
  return (batch: Batch, point: Point, reach: number) => {
    const { model, data, count } = batch;
    if (!model) return true;
    let box = extents.get(model);
    if (!box) {
      const min: [number, number, number] = [Infinity, Infinity, Infinity];
      const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      const { vertices } = model;
      for (let i = 0; i < vertices.length; i += MODEL_FLOATS) for (const axis of axes) {
        min[axis] = Math.min(min[axis], vertices[i + axis]);
        max[axis] = Math.max(max[axis], vertices[i + axis]);
      }
      box = [min, max];
      extents.set(model, box);
    }
    const [min, max] = box;
    for (let i = 0; i < count; i++) {
      const offset = i * INSTANCE_FLOATS;
      if (axes.every((axis) => {
        let lo = data[offset + axis * 4 + 3], hi = lo;
        for (const input of axes) {
          const factor = data[offset + axis * 4 + input];
          lo += factor * (factor < 0 ? max[input] : min[input]);
          hi += factor * (factor < 0 ? min[input] : max[input]);
        }
        return point[axis] + reach >= lo && point[axis] - reach <= hi;
      })) return true;
    }
    return false;
  };
}

const separation = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function direction(a: Point, b: Point): Point {
  const length = separation(a, b);
  return [(b[0] - a[0]) / length, (b[1] - a[1]) / length, (b[2] - a[2]) / length];
}

const triKey = (t: Triangle) => t.map((n) => Math.round(n * 1e4)).join(',');

/** Subdivide a polyline so no step exceeds `step`. */
function subdivide(line: readonly Vec3[], step = spacing): Vec3[] {
  const out: Vec3[] = [line[0]];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const length = separation(a, b);
    const count = Math.max(1, Math.ceil(length / step));
    for (let j = 1; j <= count; j++) {
      const t = j / count;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
    }
  }
  return out;
}

type CapturedCall =
  | { kind: 'tube'; points: readonly Vec3[]; radius: number; sides?: number; closed?: boolean }
  | { kind: 'cylinder'; x: number; y: number; z: number; radius: number; height: number }
  | { kind: 'lathe'; x: number; y: number; z: number; profile: readonly Point2[]; sides?: number };

interface CapturedWire {
  id: string;
  wires: { line: readonly Vec3[]; radius: number }[];
  arms: { line: readonly Vec3[]; radius: number }[];
  posts: { x: number; y0: number; y1: number; z: number; radius: number; footRadius: number }[];
  calls: CapturedCall[];
}

/** Capture every wire, tie/hoop, arm and foot drawn in `still` for the wire returns of a table. */
function captureWireReturns(view: View3D, scene: Scene, world: World, ids: readonly string[]) {
  const rails = ids.map((id) => world.byId[id].rail!);
  const byId = new Map<string, CapturedWire>(ids.map((id) => [id, { id, wires: [], arms: [], posts: [], calls: [] }]));
  const armEnds = new Map<string, { x: number; y: number; z: number }[]>();
  const highPts = new Map(rails.map((r) => [r.part.id, r.pts.filter(([, y]) => y > LIP - 0.15)]));
  const nearestRail = (points: readonly Vec3[], limit: number) => {
    let bestId = '';
    let bestScore = Infinity;
    for (const r of rails) {
      const pts = highPts.get(r.part.id)!;
      let worst = 0;
      let sum = 0;
      for (const p of points) {
        let d = Infinity;
        for (const q of pts) {
          const dist = separation(p, q);
          if (dist < d) d = dist;
        }
        if (d > worst) worst = d;
        sum += d;
      }
      if (worst < limit && sum / points.length < bestScore) {
        bestScore = sum / points.length;
        bestId = r.part.id;
      }
    }
    return bestId;
  };
  const { tube, cylinder, lathe } = Pen.prototype;
  /** Inside a cylinder: on a weak device it is made of a lathe, which is not one more thing. */
  let inside = false;
  Pen.prototype.tube = function record(this: Pen, points, radius, sides, closed) {
    if ((this.r as Scene).depth === 0 && typeof radius === 'number' && radius <= 0.07) {
      // A wire is long. Its ties are short, and so are the ropes and the handles near it.
      if (!closed && points.slice(1).reduce((sum, p, i) => sum + separation(points[i], p), 0) > 2 && points.length > 2) {
        const id = nearestRail(points, 0.85);
        if (id) {
          const entry = byId.get(id)!;
          entry.wires.push({ line: points, radius });
          entry.calls.push({ kind: 'tube', points, radius, sides, closed });
        }
      } else if (points.length >= 5) {
        const id = nearestRail(points, 0.85);
        if (id) byId.get(id)!.calls.push({ kind: 'tube', points, radius, sides, closed });
      } else if (points.length === 2) {
        // Horizontal or angled leg arm from under/beside the rail to a wall or frame.
        const id = nearestRail([points[0]], 0.65);
        if (id && separation(points[0], points[1]) > 1e-4 && (Math.abs(points[0][1] - points[1][1]) < 0.05 || Math.abs(points[1][0] + 5.2) < 0.05)) {
          const entry = byId.get(id)!;
          entry.arms.push({ line: points, radius });
          entry.calls.push({ kind: 'tube', points, radius, sides, closed });
          (armEnds.get(id) ?? (armEnds.set(id, []), armEnds.get(id)!)).push({ x: points[1][0], y: points[1][1], z: points[1][2] });
        }
      }
    }
    tube.call(this, points, radius, sides, closed);
  };
  const matchPost = (x: number, topY: number, z: number) => {
    for (const [id, ends] of armEnds) {
      if (ends.some((e) => Math.hypot(e.x - x, e.z - z) < 0.05 && Math.abs(e.y - topY) < 0.12)) return id;
    }
    return nearestRail([[x, topY, z]], 0.25);
  };
  Pen.prototype.cylinder = function record(this: Pen, x, y, z, radius, height) {
    if ((this.r as Scene).depth === 0 && radius <= 0.13) {
      const top = y + height / 2;
      const isShaft = radius < 0.06;
      const id = isShaft ? matchPost(x, top, z) : (() => {
        for (const [rid, entry] of byId) {
          if (entry.posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.02 && Math.abs(p.y0 - (y - height / 2)) < 0.02)) return rid;
        }
        return '';
      })();
      if (id) {
        const entry = byId.get(id)!;
        if (isShaft) entry.posts.push({ x, y0: y - height / 2, y1: top, z, radius, footRadius: radius });
        else {
          const p = entry.posts.find((q) => Math.hypot(q.x - x, q.z - z) < 0.02);
          if (p) p.footRadius = Math.max(p.footRadius, radius);
        }
        entry.calls.push({ kind: 'cylinder', x, y, z, radius, height });
      }
    }
    inside = true;
    cylinder.call(this, x, y, z, radius, height);
    inside = false;
  };
  Pen.prototype.lathe = function record(this: Pen, x, y, z, profile, sides) {
    if ((this.r as Scene).depth === 0 && !inside) {
      const maxR = Math.max(...profile.map((p) => p[0]));
      const maxH = Math.max(...profile.map((p) => p[1]));
      if (maxR <= 0.18 && maxH > 0.2) {
        const id = matchPost(x, y + maxH, z);
        if (id) {
          const entry = byId.get(id)!;
          entry.posts.push({ x, y0: y, y1: y + maxH, z, radius: 0.07, footRadius: maxR });
          entry.calls.push({ kind: 'lathe', x, y, z, profile, sides });
        }
      }
    }
    lathe.call(this, x, y, z, profile, sides);
  };
  try {
    scene.reset();
    view.render(scene, null);
  } finally {
    Object.assign(Pen.prototype, { tube, cylinder, lathe });
  }
  return [...byId.values()];
}

/** Bake captured Pen calls in isolation to get their exact triangle signatures. */
function ownTriangleKeys(calls: readonly CapturedCall[], camera: NonNullable<Scene['camera']>, level: Level) {
  const scratch = openScene(level);
  const tris = drawn({
    render(r: Renderer3D) {
      r.begin(camera);
      r.still('own', bake, (inner: Renderer3D) => {
        const w = new Pen(inner);
        for (const call of calls) {
          if (call.kind === 'tube') w.tube(call.points, call.radius, call.sides, call.closed);
          else if (call.kind === 'cylinder') w.cylinder(call.x, call.y, call.z, call.radius, call.height);
          else w.lathe(call.x, call.y, call.z, call.profile, call.sides);
        }
      });
    },
  } as unknown as View3D, scratch);
  const counts = new Map<string, number>();
  for (const t of tris) {
    const k = triKey(t);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return { counts, total: tris.length };
}

it('joins the terrace, carpet and tower rails at the same height and heading', () => {
  const { byId } = compile(TABLES['arabian-nights']);
  for (const [from, to] of [['terrace', 'carpet'], ['carpet', 'tower1'], ['carpet', 'tower2'], ['carpet', 'tower3']]) {
    const incoming = byId[from].rail!.pts;
    const outgoing = byId[to].rail!.pts;
    expect(separation(incoming.at(-1)!, outgoing[0]), `${from} to ${to}`).toBeLessThan(1e-6);
    const a = direction(incoming.at(-2)!, incoming.at(-1)!);
    const b = direction(outgoing[0], outgoing[1]);
    expect(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], `${from} to ${to}`).toBeGreaterThan(Math.cos(Math.PI / 6));
  }
});

it('clears the terrace, cave and jars with the whole middle-return ball and its wires', () => {
  const world = compile(TABLES['arabian-nights']);
  const { byId } = world;
  const view = solidView(createRound(world, 1, true));
  const scene = openScene();
  view.render(scene, null);
  const camera = scene.camera!;
  const obstacles = drawn({ ...view, render(r) {
    r.begin(camera);
    const pen = new Pen(r);
    terraceRamp(pen, curve(byId.terrace.def.path!, 0.3));
    caveHill(pen);
    for (const id of JARS) {
      const { at: [x, z] = [0, 0], r = 0.62 } = byId[id].def;
      pen.at(x, 0, z, () => pen.scaled(r / 0.62, 1, r / 0.62, () => {
        jarBody(pen);
        pen.at(0, 1.1, 0, () => jarLid(pen));
      }));
    }
  } }, scene);
  const near = onFloor(obstacles, 0, 5, BALL + 2 * spacing);
  for (const { a, b } of pieces(byId.tower2.rail!, BALL)) {
    const closest = Math.min(9, ...near(b[0], b[2]).map((t) => apartWay(t, a, b)));
    expect(closest, `ball at ${say(b)}`).toBeGreaterThan(BALL + spacing / 2);
  }
  const line = curve(byId.tower2.def.path!, 0.24).filter(([, y]) => y > LIP);
  for (const [x, y, z] of line.slice(6).flatMap(([x, y, z], i) => {
    const [nx, nz] = sideAt(line, i + 6);
    return [-WIRE_GAUGE, WIRE_GAUGE].map((side) => [x + nx * side, y + 0.12, z + nz * side]);
  })) {
    const closest = Math.min(9, ...near(x, z).map((t) => apart(t, x, y, z)));
    expect(closest, `wire at ${x}, ${y}, ${z}`).toBeGreaterThan(0.036 + 0.09);
  }
});

const say = (place: readonly number[]) => place.map((n) => n.toFixed(2)).join(' ');

/** The way of the middle of a ball on a rail, in short pieces: it is the line of the rules, so nothing is missed between two places. */
function pieces({ pts, s }: Rail, radius: number, most = 0.1) {
  return pts.slice(1).flatMap((end, i) => {
    const start = pts[i];
    const count = Math.ceil(separation(start, end) / most);
    const at = (t: number): Point => [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t + radius, start[2] + (end[2] - start[2]) * t];
    return Array.from({ length: count }, (_, j) => ({ a: at(j / count), b: at((j + 1) / count), s: s[i] + ((s[i + 1] - s[i]) * (j + 1)) / count, i }));
  });
}

/** What a light is made of, and the balls. */
const isLight = ({ mesh }: Batch) => VEILS.some((one) => one.mesh === mesh);
const isBall = ({ mesh }: Batch) => BALLS.some((one) => one === mesh);
/** The tube of the lock: its own sides of brass hug it. The two shafts of light of the same table are checked against them. */
const isTube = (name: TableName, { translucent, count }: Batch) => name === 'twenty-thousand-leagues' && translucent && count === 1;

/** A table at one of its steps, as one level draws it. Each triangle keeps the name of what it belongs to. */
function open(name: TableName, level: Level, state: State, glass: Set<string>) {
  const world = compile(TABLES[name]);
  const round = createRound(world, 1, true);
  const { sim } = round;
  round.step = state.step;
  round.left = world.table.story[state.step].goals.map(({ id }) => ({ id, count: 1 }));
  state.prepare(sim);
  sim.balls.length = 0;
  round.balls = 1;
  const view = solidView(round);
  const scene = openScene(level);
  const names = new Map<Batch, string>();
  const labels = new WeakMap<Triangle, readonly [Batch, number]>();
  const still = scene.still.bind(scene);
  scene.still = (id, ...args) => {
    const counts = new Map(scene.batches.map((batch) => [batch, batch.count]));
    still(id, ...args);
    for (const batch of scene.batches) if (batch.model && batch.count > (counts.get(batch) ?? 0)) names.set(batch, id);
  };
  const nameOf = (batch: Batch) => names.get(batch) ?? batch.shape;
  const look = (keep: (batch: Batch) => boolean, shown = false) => drawn(view, scene, {
    shown,
    keep(batch) {
      if (isLight(batch) || isBall(batch)) return false;
      if (batch.translucent && batch.count > 0) glass.add(`${nameOf(batch)} x ${batch.count}`);
      return keep(batch);
    },
    visit: (triangle, batch, vertex) => labels.set(triangle, [batch, vertex]), translucent: true,
  });
  return {
    world, round, sim, view, scene, nameOf,
    /** The ball of this step: one of them makes it grow. */
    radius: Math.max(BALL, sim.size),
    wait(frames: number) { for (let i = 0; i < frames; i++) view.update(1 / 60); },
    still: () => look(({ fixed }) => fixed === true),
    moving: (keep: (batch: Batch) => boolean = () => true, shown = false) => look((batch) => !batch.fixed && keep(batch), shown),
    modelOf: (triangle: Triangle) => nameOf(labels.get(triangle)![0]),
    label(triangle: Triangle) {
      const [batch, vertex] = labels.get(triangle)!;
      const paint = batch.model && new Uint8Array(batch.model.vertices.buffer, vertex * MODEL_FLOATS * 4 + 20, 3);
      return nameOf(batch) + (batch.translucent ? '[glass]' : '') + (paint ? ` #${Array.from(paint, (byte) => byte.toString(16).padStart(2, '0')).join('')}` : '');
    },
  };
}
type Stage = ReturnType<typeof open>;

/** What comes the deepest into a ball or a rod on its way between two places, and its distance. `foot`: what is lower than this over its foot is under it. */
function deepest(near: readonly Triangle[], a: readonly number[], b: readonly number[], radius: number, foot = 0) {
  let gap = radius;
  let what: Triangle | undefined;
  const low = axes.map((axis) => Math.min(a[axis], b[axis]) - radius);
  const high = axes.map((axis) => Math.max(a[axis], b[axis]) + radius);
  low[1] += foot;
  for (const t of near) {
    if (axes.some((i) => Math.max(t[i], t[i + 3], t[i + 6]) < low[i] || Math.min(t[i], t[i + 3], t[i + 6]) > high[i])) continue;
    const distance = apartWay(t, a, b);
    if (distance < gap) [gap, what] = [distance, t];
  }
  return { into: radius - gap, what };
}
const FOOT = 0.13;

/** The wires of a rail, its arms and its feet, as rods with a name: each one is checked all along, so that no thin thing passes between two points. */
function rodsOf(name: TableName, { id, wires, arms, posts }: CapturedWire, moving: boolean) {
  const rods: { part: string; line: readonly Vec3[]; radius: number }[] = [];
  // The sides of the lock start in the ring of its door.
  wires.forEach(({ line, radius }, i) => rods.push({ part: `wire ${id}[${i}]`, line: id === 'lock' ? line.slice(1) : line, radius }));
  // An arm ends in the wall that holds it, that of the lock in the frame.
  arms.forEach(({ line: [from, to], radius }, i) => {
    const k = moving ? 1 : Math.max(0, 1 - 0.08 / separation(from, to));
    rods.push({ part: `arm ${id}[${i}]`, line: [from, [0, 1, 2].map((axis) => from[axis] + k * (to[axis] - from[axis])) as unknown as Vec3], radius });
  });
  posts.forEach(({ x, y0, y1, z, radius }, i) => {
    // A foot stands on the floor, or on a wall whose trim of brass is 0.03 higher. The first one of Treasure Island stands in the sea, under its foam.
    const pier = name === 'treasure-island' && z < 0 && y0 === 0;
    const from = moving ? y0 : pier ? 0.68 : y0 + 0.03 + radius;
    if (y1 - 0.06 > from) rods.push({ part: `post ${id}[${i}]`, line: [[x, from, z], [x, y1 - 0.06, z]], radius });
  });
  return rods;
}
/** Writes down what comes into the rods. */
function press(rods: ReturnType<typeof rodsOf>, things: readonly Triangle[], { label }: Stage, when: string, wrong: Map<string, string>) {
  const near = onFloor(things, 0, 15, 0.2);
  for (const { part, line, radius } of rods) {
    const places = subdivide(line, 0.25);
    for (let i = 1; i < places.length; i++) {
      const [a, b] = [places[i - 1], places[i]];
      const { into, what } = deepest(near((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), a, b, radius);
      if (what && into > wireContact) wrong.set(`${part} ${Math.round(a[0] * 2)} ${Math.round(a[2] * 2)}`, `${part} at ${say(a)}, ${when}: ${label(what)} comes ${into.toFixed(3)} into it`);
    }
  }
}

/** Calls `go` for each rail that a ball can take in this state, with its door or its switch open. */
function onRails({ world, sim }: Stage, go: (rail: Rail) => void) {
  for (const rail of world.rails) {
    const { id, def: { swap }, index } = rail.part;
    const from = world.parts.filter(({ def }) => def.to === id || def.fork?.includes(id));
    if (from.length && from.every((part) => !sim.on[part.index])) continue;
    const was = sim.on[index];
    if (!was && !swap) continue;
    const other = swap && sim.on[world.byId[swap].index];
    if (swap) {
      sim.set(swap, false);
      sim.set(id, true);
    }
    go(rail);
    if (swap) {
      sim.set(swap, !!other);
      sim.set(id, was);
    }
  }
}

/** The highest place of these triangles at a place of the floor, under a height. */
function highest(things: readonly Triangle[], x: number, z: number, under: number) {
  let top = -Infinity;
  let what: Triangle | undefined;
  for (const t of things) {
    const area = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2]);
    if (Math.abs(area) < 1e-9) continue;
    const p = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / area;
    const q = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / area;
    if (p < 0 || q < 0 || p + q > 1) continue;
    const y = t[1] + p * (t[4] - t[1]) + q * (t[7] - t[1]);
    if (y > top && y < under) [top, what] = [y, t];
  }
  return { top, what };
}

/** The part of a triangle that is over a height, in triangles. */
function above(t: Triangle, y: number): Triangle[] {
  const corners = [0, 3, 6].map((i) => t.slice(i, i + 3));
  const kept = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % 3];
    const k = (y - a[1]) / (b[1] - a[1]);
    return [...(a[1] >= y ? [a] : []), ...((a[1] - y) * (b[1] - y) < 0 ? [a.map((n, axis) => n + k * (b[axis] - n))] : [])];
  });
  return kept.slice(2).map((_, i) => [...kept[0], ...kept[i + 1], ...kept[i + 2]]);
}

/**
 * Every place of the floor where a ball can roll, 0.1 apart, above the slings and the flippers: from the lane of the launcher and from the end of it, in steps of
 * 0.05. It goes through a gate in one direction only. A mouth and a hole take it: their own checks look at it there.
 */
function floorOf({ solids, holes, parts }: World, on: readonly boolean[]) {
  const there = solids.filter(({ floor, part }) => floor === 0 && (!part || on[part.index]));
  const [gates, walls] = [there.filter(({ k }) => k === GATE), there.filter(({ k }) => k !== GATE)];
  const open = holes.filter(({ floor, part }) => floor === 0 && on[part.index]);
  const mouths = parts.flatMap(({ rail, def: { mouth } }) => (rail && mouth ? [mouth] : []));
  /** Which side of a line between two places, and whether the way from one place to another goes through it. */
  const side = (ax: number, az: number, bx: number, bz: number, x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
  const through = (ax: number, az: number, bx: number, bz: number, x: number, z: number, x1: number, z1: number) => side(ax, az, bx, bz, x, z) * side(ax, az, bx, bz, x1, z1) <= 0
    && Math.abs((x1 - (ax + bx) / 2) * (bx - ax) + (z1 - (az + bz) / 2) * (bz - az)) < 0.52 * ((bx - ax) ** 2 + (bz - az) ** 2);
  const seen = new Set<number>();
  const places: [number, number][] = [];
  for (const next = [[93, 240, 93, 240], [86, 66, 86, 66]]; next.length;) {
    const [i, j, i0, j0] = next.pop()!;
    const [key, x, z, x0, z0] = [(i + 200) * 1000 + j, i / 20, j / 20, i0 / 20, j0 / 20];
    if (seen.has(key) || z > 17 || open.some((hole) => Math.hypot(hole.x - x, hole.z - z) < hole.r)
      || mouths.some(([[ax, az], [bx, bz]]) => through(ax, az, bx, bz, x0, z0, x, z))
      || gates.some((s) => (x - x0) * s.nx + (z - z0) * s.nz < 0 && through(s.ax, s.az, s.bx, s.bz, x0, z0, x, z))) continue;
    const gap = Math.min(...walls.map((s) => distance(s, x, z)));
    if (gap < BALL - 0.015) continue;
    seen.add(key);
    if (i % 2 === 0 && j % 2 === 0 && gap > BALL - 0.001 && gates.every((s) => distance(s, x, z) > BALL)) places.push([x, z]);
    next.push([i + 1, j, i, j], [i - 1, j, i, j], [i, j + 1, i, j], [i, j - 1, i, j]);
  }
  return places;
}

describe.each(shipped)('%s', (name) => {
  const states = statesOf(compile(TABLES[name]));
  const returns = WIRE_RETURNS[name] ?? {};
  /** The glass that each level draws. */
  const glass = Object.fromEntries(DRAWN.map((level) => [level, new Set<string>()]));

  it.each(DRAWN)('keeps the ball clear on every rail: %s', (level) => {
    const wrong = new Map<string, string>();
    for (const state of states) {
      const stage = open(name, level, state, glass[level]);
      const { sim, radius, label, nameOf } = stage;
      const nearby = modelNear();
      const ball = sim.add({ r: radius });
      const check = (things: ReturnType<typeof onFloor>, rail: Rail, when: string) => {
        for (const { a, b } of pieces(rail, radius)) {
          const { into, what } = deepest(things((a[0] + b[0]) / 2, (a[2] + b[2]) / 2), a, b, radius, FOOT);
          if (what && into > contact) wrong.set(`${rail.part.id} ${Math.round(a[0] * 2)} ${Math.round(a[2] * 2)}`, `${rail.part.id} at ${say(b)}, ${state.name}, ${when}: ${label(what)} comes ${into.toFixed(3)} into it`);
        }
      };
      (level === 'high' ? PHASES : PHASES.slice(0, 1)).forEach((frames, phase) => {
        stage.wait(frames);
        const still = phase === 0 ? onFloor(stage.still(), 0, 15, radius + 0.1) : null;
        onRails(stage, (rail) => {
          if (rail.ride) return;
          const at = ({ b: [x, y, z], s, i }: ReturnType<typeof pieces>[number]) => Object.assign(ball, { x, y: y - radius, z, s, i, rail, wait: 0 });
          if (still) check(still, rail, 'at rest');
          const way = pieces(rail, radius, 0.08);
          at(way[way.length >> 1]);
          // The bridge of glass is large and does not move: its gate does, with the ball.
          const own = (batch: Batch) => BALL_DRIVEN.has(rail.part.id) && nameOf(batch) !== 'bridge';
          check(onFloor(stage.moving((batch) => !own(batch)), 0, 15, radius + 0.1), rail, `phase ${phase}`);
          if (BALL_DRIVEN.has(rail.part.id)) for (const piece of way) {
            at(piece);
            const { into, what } = deepest(stage.moving((batch) => own(batch) && nearby(batch, piece.b, radius)), piece.b, piece.b, radius, FOOT);
            if (what && into > contact) wrong.set(`${rail.part.id} ${Math.round(piece.s)}`, `${rail.part.id} at ${say(piece.b)}, ${state.name}, phase ${phase}: ${label(what)} comes ${into.toFixed(3)} into it`);
          }
        });
      });
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it.each(DRAWN)('keeps the ball clear as it comes on a ramp from any place of its mouth, as it is drawn: %s', (level) => {
    const wrong = new Map<string, string>();
    const stage = open(name, level, states.at(-1)!, glass[level]);
    const { label, scene, sim, world } = stage;
    const nearby = modelNear();
    stage.wait(PHASES[0]);
    const still = onFloor(stage.still(), 0, 15, BALL + 0.15);
    for (const { id, def: { mouth }, rail } of world.parts) {
      if (!mouth || !rail) continue;
      sim.set(id, true);
      const [[ax, az], [bx, bz]] = mouth;
      const wide = Math.hypot(bx - ax, bz - az);
      for (const share of [0, 0.25, 0.5, 0.75, 1]) for (const speed of [10, 24]) {
        sim.balls.length = 0;
        const t = (BALL + 0.02 + share * (wide - 2 * BALL - 0.04)) / wide;
        const ball = sim.add({ x: ax + t * (bx - ax) - 0.6 * rail.dx, z: az + t * (bz - az) - 0.6 * rail.dz, vx: speed * rail.dx, vz: speed * rail.dz });
        let from: readonly number[] | null = null;
        for (let n = 0; n < 60 && ball.live && ball.s < 4 && (ball.rail || n < 20); n++) {
          play(stage);
          const [place] = steelAt(scene);
          const close = stage.moving((batch) => nearby(batch, place as Point, ball.r + 0.1) && !!batch.model, true);
          for (const { into, what } of [deepest(close, place, place, ball.r, FOOT), deepest(still(place[0], place[2]), from ?? place, place, ball.r, FOOT)]) {
            if (what && into > leans) wrong.set(`${id} ${Math.round(place[0] * 4)} ${Math.round(place[2] * 4)}`, `${id} from ${share} of its mouth at ${speed}, ${ball.rail ? 'on it' : 'before it'} at ${say(place)}: ${label(what)} comes ${into.toFixed(3)} into it`);
          }
          from = place;
        }
      }
    }
    expect([...wrong.values()]).toEqual([]);
  });

  it.each(DRAWN)('keeps the ball clear of what carries it and of what it passes on a ride, as it is drawn: %s', (level) => {
    const wrong = new Map<string, string>();
    let seen = 0;
    for (const state of level === 'high' ? states : states.slice(-1)) {
      const stage = open(name, level, state, glass[level]);
      const { label, nameOf, scene, world } = stage;
      const nearby = modelNear();
      const rides = world.rails.filter(({ ride }) => ride);
      if (!rides.length) break;
      stage.wait(PHASES[0]);
      // The hull of a ship comes against the end of the wires, where it gives its ball.
      const rods = Object.keys(returns).length ? captureWireReturns(stage.view, scene, world, Object.keys(returns)).flatMap((wire) => rodsOf(name, wire, true)).map((rod) => (rod.part.startsWith('wire') ? { ...rod, line: rod.line.slice(2) } : rod)) : [];
      const along = rods.flatMap(({ line }) => subdivide(line, 0.5)) as readonly Point[];
      const still = onFloor(stage.still(), 0, 15, BALL + 0.15);
      for (const { ride, part: { id } } of rides) {
        let last: readonly number[] | null = null;
        let n = 0;
        carry(stage, id, (place, { rail, hole, r, wait, y }) => {
          if (n++ % (state === states.at(-1) ? 1 : 3)) return;
          const on = rail?.part.id;
          const foot = place[1] - r;
          const from = last;
          // A hole has its ball between its sides. On the floor, a ball meets what stands there; what has carried it must be away.
          last = hole || (foot < 0.05 && on !== id) ? null : place;
          if (hole || foot < 0.02) return;
          seen++;
          const close = stage.moving((batch) => nearby(batch, place as Point, r + 0.1) && (rail !== null || nameOf(batch) !== batch.shape), true);
          const most = on !== id || Math.min(wait, ride! - wait) < 0.35 ? handover : id === 'toss' ? hands : contact;
          const say2 = (what: Triangle, into: number) => wrong.set(`${id} ${Math.round(place[0] * 2)} ${Math.round(place[2] * 2)}`, `${id} after ${wait.toFixed(2)} s on ${on ?? 'the floor'} at ${say(place)}, ${state.name}: ${label(what)} comes ${into.toFixed(3)} into it`);
          const moving = deepest(close, place, place, r, FOOT);
          if (moving.what && moving.into > most) say2(moving.what, moving.into);
          if (last) {
            const fixed = deepest(still(place[0], place[2]), from ?? place, place, r, FOOT);
            if (fixed.what && fixed.into > most) say2(fixed.what, fixed.into);
          }
          if (state !== states.at(-1)) return;
          // The wires, when what carries the ball comes by.
          if (n % 3 === 0 && along.length) press(rods, stage.moving((batch) => !isTube(name, batch) && along.some((point) => nearby(batch, point, 0.35)), true), stage, `${id} after ${wait.toFixed(2)} s`, wrong);
          // Nothing that stands still comes up through the floor of what carries the ball, once it lies there. In the Nautilus it rolls on the floor of the ship,
          // and it hangs under the ram.
          if (most !== contact || id === 'salon' || id === 'ram' || n % 4 || foot > y + 0.001) return;
          const under = still(place[0], place[2]);
          expect(highest(close, place[0], place[2], foot + FOOT).top, `what carries the ball of ${id} after ${wait.toFixed(2)} s`).toBeGreaterThan(foot - 0.2);
          for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
            const [x, z] = [place[0] + 0.06 * i, place[2] + 0.06 * j];
            const floor = highest(close, x, z, foot + FOOT).top;
            const { top, what } = highest(under, x, z, foot + FOOT);
            if (floor > foot - 0.2 && top > floor + 0.08) say2(what!, top - floor); // the boards of a gangplank lie on the deck
          }
        });
      }
    }
    expect([...wrong.values()]).toEqual([]);
    if (states.length && compile(TABLES[name]).rails.some(({ ride }) => ride)) expect(seen).toBeGreaterThan(200);
  });

  it.each(DRAWN)('leaves the floor to the ball at each step, wherever it can roll, or gives way to it: %s', (level) => {
    const wrong = new Map<string, { into: number; text: string }>();
    const floors = new Map<string, ReturnType<typeof floorOf>>();
    for (const state of states) {
      const stage = open(name, level, state, glass[level]);
      stage.wait(PHASES[0]);
      const { label, modelOf, sim, world } = stage;
      const nearby = modelNear();
      const key = sim.on.join();
      const places = floors.get(key) ?? floorOf(world, sim.on);
      floors.set(key, places);
      expect(places.length).toBeGreaterThan(7000);
      // A ball presses on what stands beside it, a rope or a cushion. What hangs over it leaves its top free.
      const within = (things: readonly Triangle[], x: number, z: number) => things.flatMap((t) => {
        const over = Math.min(t[1], t[4], t[7]) > BALL + 0.12;
        const into = BALL - apart(t, x, BALL, z);
        return into > (over ? 0.07 : 0.14) ? [{ t, into, over }] : [];
      });
      const far = (things: readonly Triangle[]) => onFloor(things.filter((t) => !modelOf(t).startsWith('flipper')), FOOT, 2 * BALL, BALL);
      const [still, moving] = [far(stage.still()), far(stage.moving())];
      for (const [x, z] of places) {
        let found = within(still(x, z), x, z);
        if (within(moving(x, z), x, z).length) {
          sim.balls.length = 0;
          sim.add({ x, z });
          stage.wait(1);
          found = found.concat(within(stage.moving((batch) => nearby(batch, [x, BALL, z], BALL)), x, z));
        }
        for (const { t, into, over } of found) {
          const id = `${modelOf(t)} ${Math.round(x / 2)} ${Math.round(z / 2)}`;
          if (into > (wrong.get(id)?.into ?? 0)) wrong.set(id, { into, text: `${state.name}: ${label(t)} ${over ? 'over' : 'beside'} a ball at ${say([x, z])} comes ${into.toFixed(3)} into it` });
        }
      }
    }
    expect([...wrong.values()].map(({ text }) => text)).toEqual([]);
  });

  const drops = compile(TABLES[name]).parts.filter(({ kind }) => kind === 'drop');
  if (drops.length) it.each(DRAWN)('leaves nothing in the way of a ball where a target has fallen: %s', (level) => {
    const stage = open(name, level, states[0], glass[level]);
    const { label, sim, world } = stage;
    const wrong: string[] = [];
    const all = (on: boolean) => {
      for (const { id } of drops) sim.set(id, on);
      stage.wait(90);
    };
    all(true);
    // What stands on the plate belongs to the target.
    const plates = drops.map(({ id, def: { p } }) => {
      const [a, b] = p!;
      const places = Array.from({ length: 4 }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / 4, a[1] + ((b[1] - a[1]) * (i + 0.5)) / 4] as const);
      const names = new Set<string>();
      for (const t of stage.moving()) for (const [x, z] of places) if (apart(t, x, 0.35, z) < 0.15) names.add(stage.modelOf(t));
      return { id, a, b, places, names };
    });
    all(false);
    const moving = stage.moving();
    for (const { id, a, b, places, names } of plates) {
      expect(names.size, `${id} has a body`).toBeGreaterThan(0);
      const near = onFloor(moving.filter((t) => names.has(stage.modelOf(t))), -5, 15, BALL + 0.1);
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let most = { into: 0.06, text: '' };
      for (const [x, z] of places) for (let far = -1.2; far <= 1.2; far += 0.1) {
        const place = [x - (far * (b[1] - a[1])) / long, BALL, z + (far * (b[0] - a[0])) / long] as const;
        if (world.solids.some((s) => s.floor === 0 && s.k !== GATE && (!s.part || sim.on[s.part.index]) && distance(s, place[0], place[2]) < BALL)) continue;
        const { into, what } = deepest(near(place[0], place[2]), place, place, BALL, FOOT);
        if (what && into > most.into) most = { into, text: `${id}: ${label(what)} comes ${into.toFixed(3)} into a ball at ${say(place)}` };
      }
      if (most.text) wrong.push(most.text);
    }
    expect(wrong).toEqual([]);
  });

  it.each(DRAWN)('shows each hole, and nothing that comes out of the ball once it lies there: %s', (level) => {
    const wrong: string[] = [];
    const nearby = modelNear();
    for (const { x, z, r, part: { id } } of compile(TABLES[name]).holes) {
      // Opening this hole must not leave a hole from an earlier probe active.
      const stage = open(name, level, states.at(-1)!, glass[level]);
      const { label, round, scene, sim } = stage;
      unlock(round, id);
      round.left = [{ id, count: 0 }];
      stage.wait(90);
      // One paint from its middle to beyond its edge shows no hole, unless it is the dark of a cave.
      const floor = onFloor([...stage.still(), ...stage.moving()], -1, 0.1, 0.1);
      const paints = new Set([0.5 * r, 0.8 * r, r + 0.15].flatMap((far) => Array.from({ length: 12 }, (_, i) => {
        const [px, pz] = [x + far * Math.cos(i * Math.PI / 6), z + far * Math.sin(i * Math.PI / 6)];
        const { what } = highest(floor(px, pz), px, pz, 0.1);
        return what ? label(what).split('#')[1] : '';
      })));
      const [only] = paints;
      if (paints.size === 1 && !/^([0-3].){3}$/.test(only)) wrong.push(`${id} looks like the ground around it, #${only}`);
      sim.balls.length = 0;
      const ball = sim.add({ x, z: z + 0.2, vz: -3 });
      for (let n = 0; n < 30; n++) play(stage);
      expect(ball.hole?.part.id).toBe(id);
      const [place] = steelAt(scene);
      const things = new Map<string, { into: number; out: boolean }>();
      for (const t of [...stage.moving((batch) => nearby(batch, place, ball.r), true), ...stage.still()]) for (const piece of above(t, FOOT)) {
        const into = ball.r - apart(piece, ...place);
        if (into <= 0) continue;
        const thing = things.get(label(t)) ?? { into: 0, out: false };
        things.set(label(t), thing);
        thing.into = Math.max(thing.into, into);
        thing.out ||= [0, 3, 6].some((i) => separation([piece[i], piece[i + 1], piece[i + 2]], place) > ball.r);
      }
      // What is wholly inside is not seen.
      for (const [what, { into, out }] of things) if (out && into > 0.06) wrong.push(`${id}: ${what} comes out of the ball, from ${into.toFixed(3)} under its surface`);
    }
    expect(wrong).toEqual([]);
  });

  if (Object.keys(returns).length) it.each(DRAWN)('keeps the wires, their arms and their feet clear: %s', (level) => {
    const wrong = new Map<string, string>();
    states.forEach((state, n) => {
      const stage = open(name, level, state, glass[level]);
      stage.wait(PHASES[0]);
      const captured = captureWireReturns(stage.view, stage.scene, stage.world, Object.keys(returns));
      if (n === 0) {
        // What stands still is the same at every step.
        const camera = stage.scene.camera!;
        const fixed = stage.still();
        expect(Object.fromEntries(captured.map(({ id, wires, arms, posts }) => [id, [wires.length, arms.length, posts.length]]))).toEqual(
          name === 'twenty-thousand-leagues' && level === 'plain' ? { lock: [2, 1, 0] } : returns); // fewer hoops there, so fewer arms
        for (const wire of captured) {
          const { counts, total } = ownTriangleKeys(wire.calls, camera, level);
          let matched = 0;
          const others = fixed.filter((t) => {
            const key = triKey(t);
            const left = counts.get(key) ?? 0;
            if (left > 0) counts.set(key, left - 1);
            matched += +(left > 0);
            return left === 0;
          });
          expect(matched, `${wire.id} own triangles`).toBe(total);
          press(rodsOf(name, wire, false), others, stage, 'at rest', wrong);
        }
      }
      (level === 'high' ? PHASES : PHASES.slice(0, 1)).forEach((frames, phase) => {
        if (phase > 0) stage.wait(frames);
        const moving = stage.moving((batch) => !isTube(name, batch));
        for (const wire of captured) press(rodsOf(name, wire, true), moving, stage, `${state.name}, phase ${phase}`, wrong);
      });
    });
    expect([...wrong.values()]).toEqual([]);
  });

  it('has looked at all the glass of the table, at each level', () => {
    for (const level of DRAWN) expect([...glass[level]].sort(), level).toEqual(GLASS[name] ?? []);
  });
});
