/**
 * The table in 3D, shared by every story: camera, light, ball, lamps, sparks, and the poses that a scene reads. Section 7 of docs/PINBALL.md.
 * Like the flat view, it reads the round after each update and never changes it. A frame makes no object.
 */
import type { Rect } from '../../core/contract';
import type { Color, Theme } from '../../gl/types';
import type { Mesh } from '../../gl3d/shapes';
import { bake } from '../../gl3d/bake';
import { createStageCamera, fitPose, lensFor, type Pose } from '../../gl3d/stage';
import type { Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { STEP } from '../../core/loop';
import { createMachine, keepOut, porthole } from './cabinet';
import { BALLS, BEADS, type Cut, cutOf, dim, hex, Pen, RAD, VEILS } from './kit';
import { arrowAt, createLamps } from './lamps';
import { ENDED, left, pushed, smooth, standing, TIME } from './motion';
import type { Ball, Rail, World } from './physics';
import { leftOf, riding, type Round } from './rules';
import type { Scenery, TableView } from './scenes/types';
import { CLEAR } from './order3d';
import { ORIGIN, UNIT, VIEW } from './place';
import { BALL, steelSeed } from './steel3d';

/** Degrees. On a tall screen the player looks from higher up, step by step, until the table takes the height too. */
const [LOW, STEEP] = [52, 62];
/** On a large screen, where nothing lies over the table, it goes up to the edge, with the scenery beyond it: he looks from higher still. */
const STEEPEST = 66;
/** The far edge of the frame as a share of the near one. */
const FAR_END = 0.66;
/**
 * A large screen wider than high: he sits low behind the flippers. The far edge is small and the near one wide, so that the table takes the height and
 * the width too: the angle goes down until the near edge has this share of the width, and never under `LYING`.
 */
const [LYING, WIDE_FAR_END, WIDTH] = [34, 0.46, 0.74];
/** What stays free over the scenery on a phone, in logical units: the message of the moment is there. */
const OVER = 60;
/** The middle of the table lies at the origin of the camera. */
const MIDDLE = 11;
/** What stays in view: the near corners of the frame, then the top of the far scenery. */
const [SIDE, HIGH, NEAR_END] = [5.62, 0.85, 21.9];
const SHOWN: readonly Vec3[] = [[-SIDE, HIGH, NEAR_END - MIDDLE], [SIDE, HIGH, NEAR_END - MIDDLE], [0, 5, -1.6 - MIDDLE]];
/** The far edge of the frame, and what a ball needs over a rail, with the camera that comes nearer during a ride. */
const EDGE: readonly Vec3[] = [40, 65, 90, 115, 140].map((a) => [SIDE * Math.cos(a * RAD), HIGH, 5 - SIDE * Math.sin(a * RAD) - MIDDLE]);
const ROUND_BALL = 0.9;
const STAGE = { min: [-6.2, -0.6, -4], max: [6.2, 5, 22.5] } as const;

/** The trail: speed that asks for it, places kept. */
const FAST = 22;
const TRAIL = 8;
/** Bubbles come at a lower speed than a trail of light. */
const BUBBLES = 9;
const SPARKS = 40;
const STEEL = hex(BALL);
const GREEN = hex('5fd08a');
const AMBER = hex('ffb347');
const SHEEN = hex('dfe8ff');
/** Balls that glide, and the way of a ball in one step that no speed explains: it was put there. */
const BALLS_AT_MOST = 4;
const LEAP = 2;

const SIDES = [-1, 1] as const;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** The height where the glass of a lock ends: from there the ball is in the open. */
const GLASS_END = 0.86;

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: Color }

export interface View3D {
  /** Before each update of the round: the ball is drawn on its way from this place to the next one. */
  before(): void;
  /** Before a frame: the seconds since the last update. */
  between(ahead: number): void;
  /** Reads what has just happened: after each update of the round. */
  see(): void;
  update(dt: number): void;
  /** The table has been pushed. */
  push(dx: number, dz: number): void;
  /** `pull`: 0 to 1 while the launcher is pulled. */
  render(r: Renderer3D, pull: number | null): void;
  /** Where a rectangle of the flat view is seen, from the floor to the top of the frame. Null before the first frame. */
  seen(target: Rect): Rect | null;
}

/** The top of these places on the view. */
const highest = ({ pitch, lens, scale, y: middle }: Pose, places: readonly Vec3[]) => {
  const [cos, sin] = [Math.cos(pitch), Math.sin(pitch)];
  return Math.min(...places.map(([, y, z]) => middle - (scale * (y * cos - z * sin)) / (1 - lens * (z * cos + y * sin))));
};

/** `sceneOf`: what the table adds. */
export function createView3D(round: Round, sceneOf: (world: World) => Scenery): View3D {
  const { sim } = round;
  const { world } = sim;
  const { table, parts, byId } = world;
  const scene = sceneOf(world);
  const { lamps: lights, trail: wake, bubbles } = scene;
  /** The sun is on it: darker than it looks. */
  const [red, green, blue] = dim(wake, 0.42);

  /** For each part: seconds since it was hit, since it came or went, and since a goal on the way through it was reached. */
  const hit = parts.map(() => ENDED);
  const changed = parts.map(() => ENDED);
  const reached = parts.map(() => ENDED);
  const there = [...sim.on];
  /** The part that leads to a goal. */
  const wayTo = new Map(table.story.flatMap(({ goals }) => goals.map(({ id, by }) => [id, byId[by ?? id]] as const)));
  const ages = [hit, changed, reached];
  const push = { dx: 0, dz: 0, age: ENDED };
  let time = 0;
  let since = ENDED;
  let told = -1;
  let lost = 0;
  let calm = false;

  const view: TableView = {
    time: 0, pace: world.level.pace, ball: () => sim.balls[0], balls: sim.balls, step: 0, since: ENDED, told: -1,
    on: (id) => sim.on[byId[id].index],
    age: (id) => (calm ? ENDED : hit[byId[id].index]),
    reached: (id) => (calm ? ENDED : reached[byId[id].index]),
    up: (id) => standing(sim.on[byId[id].index], calm ? ENDED : changed[byId[id].index]),
    turns: (id) => sim.turns[byId[id].index],
    riding: (rail) => riding(sim, rail),
    left: (goal) => leftOf(round, goal),
  };

  /** Where each ball was before the last update, and the seconds since that update. */
  const from = Array.from({ length: BALLS_AT_MOST }, () => ({ ball: null as Ball | null, x: 0, y: 0, z: 0 }));
  let ahead = STEP;
  /** The same seconds for the flippers, which never wait for the next update. */
  let lead = 0;
  const at = { x: 0, y: 0, z: 0 };
  /** The place of a ball in this frame. A ball that was carried away in one step is at once where it is. */
  const glide = (q: Ball) => {
    const last = from.find(({ ball }) => ball === q);
    const far = !last || Math.abs(q.x - last.x) + Math.abs(q.y - last.y) + Math.abs(q.z - last.z) > LEAP;
    const back = far || calm ? 0 : 1 - ahead / STEP;
    at.x = q.x - back * (q.x - (last?.x ?? 0));
    at.y = q.y - back * (q.y - (last?.y ?? 0));
    at.z = q.z - back * (q.z - (last?.z ?? 0));
    if (!q.rail && !q.hole) keepOut(sim.flippers, q, at, lead);
    return at;
  };

  // Places used again and again.
  const fast = bubbles ? BUBBLES : FAST;
  const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, z: 0 }));
  let trailed = 0;
  let trailEnd = 0;
  const sparks = Array.from({ length: SPARKS }, (): Spark => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: ENDED, color: GREEN }));
  let nextSpark = 0;
  /** They only decorate: their chances are not those of the round. */
  const burst = (x: number, y: number, z: number, count: number, color: Color, speed = 3) => {
    for (let i = 0; i < count; i++) {
      const s = sparks[nextSpark];
      nextSpark = (nextSpark + 1) % SPARKS;
      const a = nextSpark * 2.4;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(a) * speed * (0.6 + 0.4 * ((i * 7) % 5) / 4);
      s.vz = Math.sin(a) * speed * (0.6 + 0.4 * ((i * 3) % 5) / 4);
      s.vy = 2.4 + (i % 3);
      s.age = 0;
      s.color = color;
    }
  };

  // Camera and look.
  const pose: Pose = { yaw: 0, pitch: 0, lens: 0, scale: 1, x: 0, y: 0 };
  const shown: Pose = { ...pose };
  const fitted: { x: number; y: number; width: number; height: number; clear?: boolean } = { x: NaN, y: NaN, width: NaN, height: NaN };
  /** On a large screen: the frame, and every place where a ball goes. */
  const played: Vec3[] = [...SHOWN.slice(0, 2), ...EDGE, ...world.rails.flatMap(({ pts }) => pts.map(([x, y, z]): Vec3 => [x, y + ROUND_BALL, z - MIDDLE]))];
  let camera: ReturnType<typeof createStageCamera> | null = null;
  /** The eye is behind the flippers. */
  let low = false;
  const lookFrom = (degrees: number, farEnd: number, points: readonly Vec3[]) => {
    pose.pitch = degrees * RAD;
    pose.lens = lensFor(farEnd, 22, pose.pitch);
    fitPose(pose, points, fitted, 1);
  };
  let look: SceneLook & { shadows: number } | null = null;
  let lookFor: Theme | null = null;
  let { mood } = scene;
  /** Light that the ball gives by itself, on a dark table. */
  let shine = 0;
  const seed = steelSeed(world.table.id);

  /** 0 to 1 while a ride carries the ball, and back before the ball is free. */
  const aboard = () => {
    for (const { rail, wait } of sim.balls) if (rail?.ride) return smooth(Math.min(wait, rail.ride - 0.2 - wait) / TIME.camera);
    return 0;
  };
  function place(r: Renderer3D) {
    const { x, y, width, height, clear } = r.free;
    if (!camera || x !== fitted.x || y !== fitted.y || width !== fitted.width || height !== fitted.height || clear !== fitted.clear) {
      Object.assign(fitted, { x, y, width, height, clear });
      low = clear === true && width > height;
      if (low) for (let degrees = STEEPEST; degrees >= LYING; degrees--) {
        lookFrom(degrees, WIDE_FAR_END, played);
        const near = pose.scale / (1 - pose.lens * ((NEAR_END - MIDDLE) * Math.cos(pose.pitch) + HIGH * Math.sin(pose.pitch)));
        if (2 * SIDE * near >= WIDTH * width) break;
      } else for (let degrees = LOW; degrees <= (clear ? STEEPEST : STEEP); degrees++) {
        lookFrom(degrees, FAR_END, clear ? played : SHOWN);
        if (highest(pose, clear ? played : SHOWN.slice(2)) <= y + (clear ? 1 : OVER)) break; // the table takes the height too
      }
      Object.assign(shown, pose);
      camera ??= createStageCamera(VIEW, pose);
    }
    const ride = calm ? 0 : aboard();
    const away = calm ? 0 : smooth(told / TIME.camera);
    const shift = calm ? 0 : pushed(push.age);
    shown.scale = pose.scale * (1 + 0.05 * ride - 0.04 * away);
    shown.x = pose.x + shift * push.dx;
    shown.y = pose.y + 10 * ride + shift * push.dz - 0.04 * away * (pose.y - fitted.y - fitted.height);
    camera.set(shown);
    // The table keeps its own places: the world moves, and not the things.
    const m = camera.views[0].view;
    for (let i = 0; i < 3; i++) m[12 + i] -= MIDDLE * m[8 + i];
    return camera;
  }

  // Models: made at the first frame in 3D. The device can go down one level or two in its first seconds: the picture loses its lights in that very
  // frame, and that is where the lighter drawing comes. It comes back before the first frame of a later round, which makes its own models.
  const make = (cut: Cut) => {
    const machine = createMachine(world, sim.flippers, scene);
    const lamps = createLamps(world, round, scene.colors);
    const still = (inner: Renderer3D) => {
      const w = new Pen(inner);
      machine.still(w);
      if (!cut) scene.around?.(w);
      lamps.still(w);
    };
    return { cut, machine, lamps, still, icon: porthole(scene, view), ball: BALLS[cut], bead: BEADS[cut], veil: VEILS[cut] };
  };
  let made: ReturnType<typeof make> | null = null;

  const glint: [number, number, number, number] = [0, 0, 0, 0];
  const halo = (r: Renderer3D, x: number, y: number, z: number, size: number, color: Color, alpha: number, flat?: boolean) => {
    for (let i = 0; i < 3; i++) glint[i] = color[i];
    glint[3] = alpha;
    r.halo(x, y, z, size, glint, flat);
  };
  /** A light turned to the eye, at its true depth: the renderer brings it nearer, so it starts that much further. */
  const spot = (r: Renderer3D, x: number, y: number, z: number, size: number, color: Color, alpha: number) => {
    const { view: v, projection: p } = camera!.views[0];
    const [a, b, c] = [0, 1, 2].map((i) => p[11] * (v[i] * x + v[4 + i] * y + v[8 + i] * z + v[12 + i]));
    const far = c + p[15];
    const back = Math.min(size, CLEAR) / Math.hypot(a, b, far);
    halo(r, x - back * (v[0] * a + v[1] * b + v[2] * far), y - back * (v[4] * a + v[5] * b + v[6] * far), z - back * (v[8] * a + v[9] * b + v[10] * far), size, color, alpha);
  };
  /** The height of the lowest thing over a place of the floor, or so near that a bubble would touch it. */
  const roofOver = (x: number, z: number) => {
    let low = Infinity;
    for (const { part, pts } of sim.world.rails) if (!part.def.ride) for (const [px, py, pz] of pts) {
      if (py > 0.8 && py < low && Math.hypot(px - x, pz - z) < 0.45 + (part.def.wide ?? 0.9) / 2) low = py;
    }
    // The caps of the bumpers lean over the ball that touches them.
    for (const { def: { kind, at } } of parts) if (kind === 'bumper' && Math.hypot(at![0] - x, at![1] - z) < 0.95) low = Math.min(low, 0.9);
    return low;
  };

  function sphere(r: Renderer3D, x: number, y: number, z: number, radius: number, mesh: Mesh = made!.ball) {
    r.push();
    r.translate(x, y, z);
    r.scale(radius);
    r.material('steel', seed);
    r.mesh(mesh, 0, 0, 0, STEEL);
    r.pop();
  }
  /** The rails whose way passes no light: planks, glass, a hull. */
  const closed = world.rails.filter(({ part: { id } }) => !scene.open?.includes(id));
  /** Of a ball on a rail: 1 when nothing is around it any more, on open wire or after the end of a glass, and 0 when all of its shadow stays inside. */
  const free = (rail: Rail, s: number, foot: number) =>
    !closed.includes(rail) ? 1 : rail.part.def.solid || rail.ride || rail.to || s < rail.crest ? 0 : clamp((GLASS_END - foot) / 0.2);
  /** Where planks or a carrier meet the floor, the shadow along the light goes with the ball for a moment: 1 at the very end, 0 from 0.6 on. */
  const meets = ({ part: { def }, ride, to, len }: Rail, s: number, foot: number) => {
    const end = to ? Infinity : len - s;
    if (ride) return (1 - clamp(end / 0.6)) * clamp((0.4 - foot) / 0.2);
    return def.solid ? 1 - clamp(Math.min(s, end) / 0.6) : 0;
  };
  /**
   * The shadow of a ball lies on the first thing under it, and never on the floor through a roof. A small one says where the ball touches what carries
   * it; a larger one along the light says how high the ball is. It is no wider than the room that it has, on a rail or beside it, so that it goes from
   * one to the other through nothing, and never in one step. `sunk`: from 0 to 1 while a hole takes the ball.
   */
  function drawShadow(r: Renderer3D, { r: radius, rail, s }: Ball, x: number, y: number, z: number, foot: number, sunk: number) {
    const out = rail ? free(rail, s, foot) : 1;
    if (out < 1) r.shadow(x, foot + 0.07, z, radius * 1.9 * (1 - out), radius * 1.9 * (1 - out));
    const touch = out * clamp(1 - foot / 0.5);
    if (touch > 0) r.shadow(x, 0.05, z, radius * 1.9 * touch, radius * 1.9 * touch);
    const [kx, ky, kz] = mood.key.direction;
    const [dx, dz] = [-kx / ky, -kz / ky];
    const kept = rail !== null && out === 0;
    let room = radius * 1.35 * (rail && kept ? meets(rail, s, foot) : out) * (1 - sunk);
    let high = kept ? foot : 0;
    if (!kept && foot > 0 && room > 0) {
      let beside = Infinity;
      for (const other of closed) {
        if (other === rail) continue; // the ball has left it: the rest of the way is air
        const { part: { def }, pts, ride } = other;
        // Where the way of the light is nearest to this rail, both at the same height.
        let [near, level] = [Infinity, 0];
        for (let i = 0; i + 1 < pts.length; i++) {
          const [p, q] = [pts[i], pts[i + 1]];
          if (Math.min(p[1], q[1]) >= foot) continue;
          const [ax, az] = [p[0] - x - dx * (y - p[1]), p[2] - z - dz * (y - p[1])];
          const [bx, bz] = [q[0] - p[0] + dx * (q[1] - p[1]), q[2] - p[2] + dz * (q[1] - p[1])];
          const t = clamp(-(ax * bx + az * bz) / (bx * bx + bz * bz || 1));
          const aside = Math.hypot(ax + t * bx, az + t * bz);
          if (aside >= near) continue;
          near = aside;
          level = p[1] + t * (q[1] - p[1]);
        }
        if (level >= foot) continue;
        // A thing just under the ball is what it comes from or goes to: it takes the light little by little.
        const wide = (ride ? 1.25 : (def.wide ?? 0.9) / 2) * clamp((foot - level) / 0.3);
        if (near >= wide) beside = Math.min(beside, near - wide);
        else if (ride) room = 0; // it moves, and is no floor
        else if (level > high) {
          high = level;
          beside = wide - near;
        }
      }
      for (const { def: { kind, at } } of parts) {
        if (kind === 'bumper' && foot > 0.9) room = Math.min(room, Math.max(0, Math.hypot(at![0] - x - dx * (y - 0.9), at![1] - z - dz * (y - 0.9)) - 0.95 * clamp((foot - 0.9) / 0.3)));
      }
      // A hill or a trunk: a whole circle of the table.
      for (const { c, r: reach, a } of table.arcs ?? []) {
        if (Math.abs(a[1] - a[0]) < 360) continue;
        const [mx, mz, wx, wz] = [c[0] - x, c[1] - z, dx * (y - high), dz * (y - high)];
        const t = clamp((mx * wx + mz * wz) / (wx * wx + wz * wz));
        room = Math.min(room, Math.max(0, Math.hypot(mx - t * wx, mz - t * wz) - reach * clamp(foot / 0.3)));
      }
      room = Math.min(room, beside);
    }
    if (room > 0.02) r.shadow(x + dx * (y - high), high + (high ? 0.07 : 0.045), z + dz * (y - high), room * 2, room * 2);
  }
  function drawBall(r: Renderer3D, q: Ball) {
    const sunk = q.hole ? 0.3 * (calm ? 1 : smooth(((q.hole.part.def.hold ?? 1) - q.wait) / TIME.sink)) : 0;
    const { x, y: foot, z } = glide(q);
    const y = foot + q.r - sunk;
    sphere(r, x, y, z, q.r);
    drawShadow(r, q, x, y, z, foot, sunk / 0.3);
    if (shine) {
      halo(r, x, q.rail ? foot + 0.08 : 0.06, z, q.r * 2.6, SHEEN, 0.7 * shine, true); // no wider than its shadow: it must not come out beside what hides the ball
    }
    if (calm || !q.rail || q.rail.ride) return;
    // Small lamps run along the rail, ahead of the ball.
    const { pts } = q.rail;
    for (let i = 1; i < 4; i++) {
      const at = pts[Math.min(pts.length - 1, q.i + (q.v < 0 ? -3 : 3) * i)];
      if (at) halo(r, at[0], at[1] + 0.12, at[2], 0.8, AMBER, 0.55 / i, true);
    }
  }

  /** Drawn once when the renderer keeps a still picture. */
  const around = (inner: Renderer3D) => scene.around!(new Pen(inner));
  const far = (r: Renderer3D) => scene.far!.draw(r, view);
  return {
    before() {
      for (let i = 0; i < from.length; i++) {
        const last = from[i];
        const ball = (last.ball = sim.balls[i] ?? null);
        if (!ball) continue;
        last.x = ball.x;
        last.y = ball.y;
        last.z = ball.z;
      }
    },
    between(seconds) {
      ahead = lead = seconds;
    },
    seen({ x, y, width, height }) {
      if (!camera) return null;
      const [cos, sin] = [Math.cos(pose.pitch), Math.sin(pose.pitch)];
      const [xs, ys]: [number[], number[]] = [[], []];
      for (const u of [x, x + width]) for (const v of [y, y + height]) for (const up of [0, HIGH]) {
        // As in stage.ts. A target may go on beside the table; its frame does not.
        const across = Math.min(SIDE, Math.max(-SIDE, (u - ORIGIN.x) / UNIT));
        const back = Math.min(NEAR_END, (v - ORIGIN.y) / UNIT) - MIDDLE;
        const near = shown.scale / (1 - shown.lens * (back * cos + up * sin));
        xs.push(shown.x + across * near);
        ys.push(Math.min(shown.y - (up * cos - back * sin) * near, fitted.y + fitted.height));
      }
      const [left, top] = [Math.min(...xs), Math.min(...ys)];
      return { x: left, y: top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
    },
    see() {
      for (const { type, id, x, z } of sim.events) {
        const part = byId[id];
        if (!part || (type !== 'hit' && type !== 'pass' && type !== 'catch' && type !== 'arrive')) continue;
        hit[part.index] = 0;
        if (type === 'hit' && (part.kind === 'bumper' || part.kind === 'target')) burst(x, 0.5, z, 4, wake);
      }
      for (const e of round.events) {
        if (e.type === 'goal') {
          const { index, id: way } = wayTo.get(e.id)!;
          reached[index] = 0;
          const lamp = arrowAt(world, way); // on its lamp, for the ball may be hidden
          burst(lamp.x, 0.4, lamp.z, 10, GREEN);
        } else if (e.type === 'step' && !round.told) since = 0; // the last step stays
        else if (e.type === 'told') {
          told = 0;
          burst(0, 1, 6, 24, AMBER, 6);
        }
      }
      for (let i = 0; i < there.length; i++) {
        if (there[i] === sim.on[i]) continue;
        there[i] = sim.on[i];
        changed[i] = 0;
      }
    },
    push(dx, dz) {
      push.dx = dx;
      push.dz = dz;
      push.age = 0;
    },
    update(dt) {
      time += dt;
      since += dt;
      push.age += dt;
      if (told >= 0) told += dt;
      if (round.over) lost = Math.min(1, lost + dt / TIME.lost);
      for (const list of ages) for (let i = 0; i < list.length; i++) list[i] += dt;
      for (const s of sparks) {
        if (s.age > TIME.spark) continue;
        s.age += dt;
        s.vy -= 12 * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
      }
      const [first] = sim.balls;
      if (first && !first.rail && !first.hole && first.vx * first.vx + first.vz * first.vz > fast * fast) {
        const at = trail[trailEnd];
        trailEnd = (trailEnd + 1) % TRAIL;
        at.x = first.x;
        at.y = first.r;
        at.z = first.z;
        trailed = Math.min(TRAIL, trailed + 1);
      } else trailed = Math.max(0, trailed - 1);
    },
    render(r, pull) {
      calm = r.reducedMotion;
      const cut = cutOf(r.level);
      const again = made?.cut !== cut;
      if (!made || again) made = make(cut);
      view.time = calm ? 0 : time;
      view.step = round.step;
      view.since = calm ? ENDED : since;
      view.told = calm && told >= 0 ? ENDED : told;
      const now = scene.moodAt?.(view) ?? scene.mood;
      shine = scene.shine?.(view) ?? 0;
      if (!look || again || lookFor !== r.theme || mood !== now) {
        lookFor = r.theme;
        mood = now;
        look = {
          // Every name of a model belongs to one table, one level of play and one cut.
          set: `${table.id} ${world.levelName} ${cut}`,
          mood: { ...mood, exposure: mood.exposure * (r.theme.dark ? 1 : 1.12) },
          lamps: lights, stage: STAGE, whole: true, shadow: [0.1, 0.09, 0.2, 0.5], shadows: 0,
        };
      }
      look.shadows = scene.settled(view);
      r.begin(place(r), look);
      r.still('table', bake, made.still);
      if (cut === 1 && r.keeps && scene.around) r.still('around', bake, around);
      if (scene.far) r.under(scene.far.state(view), far);
      made.machine.draw(r, view, pull ?? 0, lead);
      made.icon(r);
      made.lamps.draw(r, view, calm, lost);
      r.push();
      scene.draw(r, view);
      r.pop();
      for (let i = 0; i < round.balls - 1; i++) sphere(r, -4.2 + 0.62 * i, 1.23, 20.66 + 0.115 * i, 0.27, made.bead);
      for (const q of sim.balls) if (q.live) drawBall(r, q);
      if (calm) return;
      for (let i = 1; i <= trailed; i++) {
        const at = trail[(trailEnd + TRAIL - i) % TRAIL];
        if (bubbles) {
          // They burst under what lies over the ball.
          const roof = roofOver(at.x, at.z) - 0.3;
          for (const s of SIDES) {
            const high = at.y + 0.09 * i * (1.4 + s * 0.4);
            if (high < roof) spot(r, at.x + s * (0.1 + 0.025 * i), high, at.z + 0.1 * s, 0.34 - 0.02 * i, wake, 0.9 - 0.08 * i);
          }
          continue;
        }
        glint[0] = red;
        glint[1] = green;
        glint[2] = blue;
        glint[3] = 0.16 * (1 - i / (TRAIL + 1)) * made.veil.strong;
        r.push();
        r.translate(at.x, 0.08, at.z);
        r.scale(0.62 - 0.045 * i);
        r.material('matte');
        r.glow(0.6);
        r.mesh(made.veil.mesh, 0, 0, 0, glint);
        r.pop();
      }
      r.push();
      r.material('matte');
      r.glow(0.6);
      for (const { x, y, z, age, color } of sparks) {
        if (age >= TIME.spark) continue;
        const size = 0.17 * left(age, TIME.spark);
        const high = Math.max(0.08, y);
        r.box(x, high, z, size, size, size, color, 0);
        spot(r, x, high, z, 0.5, color, 0.6 * left(age, TIME.spark));
      }
      r.pop();
    },
  };
}
