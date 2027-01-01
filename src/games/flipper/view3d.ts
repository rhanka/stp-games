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
import { BALLS, BEADS, type Cut, cutOf, hex, LIP, Pen, RAD, VEILS } from './kit';
import { ENDED, pushed, smooth, standing, TIME } from './motion';
import { FLAT } from './part';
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
 * A large screen wider than high: he sits low behind the flippers, and sees the far scenery up to its top. The far edge is small and the near one wide,
 * so that the table takes the height and the width too: the angle goes down until the near edge has this share of the width, and never under `LYING`.
 */
const [LYING, WIDE_FAR_END, WIDTH] = [26, 0.4, 0.84];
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

const STEEL = hex(BALL);
const AMBER = hex('ffb347');
const SHEEN = hex('dfe8ff');
/** Balls that glide, and the way of a ball in one step that no speed explains: it was put there. */
const BALLS_AT_MOST = 4;
const LEAP = 2;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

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
  /** Projects a place of the table into logical view coordinates. False before the first frame or behind the eye. */
  at(x: number, y: number, z: number, out: [number, number]): boolean;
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
  let dust: ReturnType<NonNullable<typeof FLAT.dust>> | undefined;
  let lamps: ReturnType<NonNullable<typeof FLAT.lamps>> | undefined;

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
  const seed = steelSeed(table.id, scene.floorRGB);

  /** 0 to 1 while a ride carries the ball, and back before the ball is free. */
  const aboard = () => {
    if (round.loose) return 0;
    for (const { rail, wait } of sim.balls) if (rail?.ride) return smooth(Math.min(wait, rail.ride - 0.2 - wait) / TIME.camera);
    return 0;
  };
  function place(r: Renderer3D) {
    const { x, y, width, height, clear } = r.free;
    if (!camera || x !== fitted.x || y !== fitted.y || width !== fitted.width || height !== fitted.height || clear !== fitted.clear) {
      Object.assign(fitted, { x, y, width, height, clear });
      low = clear === true && width > height;
      if (low) for (let degrees = STEEPEST; degrees >= LYING; degrees--) {
        lookFrom(degrees, WIDE_FAR_END, [...played, SHOWN[2]]);
        const near = pose.scale / (1 - pose.lens * ((NEAR_END - MIDDLE) * Math.cos(pose.pitch) + HIGH * Math.sin(pose.pitch)));
        if (2 * SIDE * near >= WIDTH * width) break;
      } else {
        const far = clear ? scene.portraitFar : undefined;
        for (let degrees = far ? 32 : LOW; degrees <= (clear ? STEEPEST : STEEP); degrees++) {
          lookFrom(degrees, far ?? FAR_END, clear ? played : SHOWN);
          if (highest(pose, clear ? played : SHOWN.slice(2)) <= y + (clear ? 1 : OVER)) break; // the table takes the height too
        }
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
    const withLamps = !!lamps;
    const still = (inner: Renderer3D) => {
      const w = new Pen(inner);
      machine.still(w);
      if (!cut) scene.around?.(w);
      lamps?.still(w);
    };
    return { cut, withLamps, machine, still, icon: porthole(scene, view), ball: BALLS[cut], bead: BEADS[cut], veil: VEILS[cut] };
  };
  let made: ReturnType<typeof make> | null = null;

  const glint: [number, number, number, number] = [0, 0, 0, 0];
  const halo = (r: Renderer3D, x: number, y: number, z: number, size: number, color: Color, alpha: number, flat?: boolean) => {
    for (let i = 0; i < 3; i++) glint[i] = color[i];
    glint[3] = alpha;
    r.halo(x, y, z, size, glint, flat);
  };
  /** The renderer of the current frame, for `spot` passed to `dust.solid`. */
  let frame: Renderer3D;
  /** A light turned to the eye, at its true depth: the renderer brings it nearer, so it starts that much further. */
  const spot = (x: number, y: number, z: number, size: number, color: Color, alpha: number) => {
    const { view: v, projection: p } = camera!.views[0];
    const a = p[11] * (v[0] * x + v[4] * y + v[8] * z + v[12]);
    const b = p[11] * (v[1] * x + v[5] * y + v[9] * z + v[13]);
    const far = p[11] * (v[2] * x + v[6] * y + v[10] * z + v[14]) + p[15];
    const back = Math.min(size, CLEAR) / Math.hypot(a, b, far);
    halo(frame, x - back * (v[0] * a + v[1] * b + v[2] * far), y - back * (v[4] * a + v[5] * b + v[6] * far),
      z - back * (v[8] * a + v[9] * b + v[10] * far), size, color, alpha);
  };

  function sphere(r: Renderer3D, x: number, y: number, z: number, radius: number, mesh: Mesh = made!.ball) {
    r.push();
    r.translate(x, y, z);
    r.scale(radius);
    r.material('steel', seed);
    r.mesh(mesh, 0, 0, 0, STEEL);
    r.pop();
  }
  /** How much of the shadow stays on what carries the ball: all of it on planks, in glass and in a hull, nothing on open wire and after the end of the glass. */
  const kept = ({ part: { id, def }, ride, to, crest }: Rail, s: number, foot: number) =>
    scene.open?.includes(id) ? 0 : def.solid || ride || to || s < crest ? 1 : clamp(1 - (LIP - foot) / 0.2);
  /**
   * The shadow of a ball lies on the first thing under it. A small one says where the ball touches; a larger one, along the light, only comes near the
   * floor and grows as the ball comes down. From higher up the light has gone all around the ball, and what stands between is not known here: nothing
   * is drawn through a roof, a wall or the frame. `sunk`: from 0 to 1 while a hole takes the ball.
   */
  function drawShadow(r: Renderer3D, { r: radius, rail, s }: Ball, x: number, y: number, z: number, foot: number, sunk: number) {
    const held = rail ? kept(rail, s, foot) : 0;
    const disc = (high: number, shift: number, size: number) => {
      const [kx, ky, kz] = mood.key.direction;
      if (size > 0) r.shadow(x - (kx / ky) * shift, high, z - (kz / ky) * shift, radius * size, radius * size);
    };
    // On planks, which are narrow, and on a ride it goes sooner, but for the very end: a ball that leaves its rail keeps the shadow that it had there.
    const near = clamp(1 - foot / (held ? 0.08 + 0.17 * clamp(1 - (rail!.len - s) / 0.3) : 0.25));
    disc(foot + 0.07, 0, 1.9 * held);
    disc(0.05, 0, 1.9 * (rail ? clamp(1 - foot / 0.5) * (1 - held) : 1));
    const lies = held ? foot : 0;
    disc(lies + 0.045, y - lies, 2.7 * near * (1 - sunk));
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
    at(x, y, z, out) {
      if (!camera) return false;
      const { view: v, projection: p } = camera.views[0];
      const e0 = v[0] * x + v[4] * y + v[8] * z + v[12];
      const e1 = v[1] * x + v[5] * y + v[9] * z + v[13];
      const e2 = v[2] * x + v[6] * y + v[10] * z + v[14];
      const e3 = v[3] * x + v[7] * y + v[11] * z + v[15];
      const c0 = p[0] * e0 + p[4] * e1 + p[8] * e2 + p[12] * e3;
      const c1 = p[1] * e0 + p[5] * e1 + p[9] * e2 + p[13] * e3;
      const c3 = p[3] * e0 + p[7] * e1 + p[11] * e2 + p[15] * e3;
      if (c3 <= 0) return false;
      out[0] = (c0 / c3 + 1) * (VIEW.width / 2);
      out[1] = (1 - c1 / c3) * (VIEW.height / 2);
      return true;
    },
    see() {
      for (const { type, id } of sim.events) {
        const part = byId[id];
        if (!part || (type !== 'hit' && type !== 'pass' && type !== 'catch' && type !== 'arrive')) continue;
        hit[part.index] = 0;
      }
      for (const e of round.events) {
        if (e.type === 'goal') {
          const { index } = wayTo.get(e.id)!;
          reached[index] = 0;
        } else if (e.type === 'step' && !round.told) since = 0; // the last step stays
        else if (e.type === 'told') told = 0;
        else if (e.type === 'restart') { told = -1; since = 0; }
      }
      for (let i = 0; i < there.length; i++) {
        if (there[i] === sim.on[i]) continue;
        there[i] = sim.on[i];
        changed[i] = 0;
      }
      dust ??= FLAT.dust?.(round, wake, bubbles);
      dust?.see(wayTo);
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
      dust ??= FLAT.dust?.(round, wake, bubbles);
      dust?.update(dt);
    },
    render(r, pull) {
      calm = r.reducedMotion;
      frame = r;
      lamps ??= FLAT.lamps?.(world, round, scene.colors);
      const cut = cutOf(r.level);
      const withLamps = !!lamps;
      const again = made?.cut !== cut || made?.withLamps !== withLamps;
      if (!made || again) made = make(cut);
      view.time = calm ? 0 : time;
      view.step = round.step;
      view.since = calm ? ENDED : since;
      view.told = calm && told >= 0 ? ENDED : told;
      view.dark = r.theme.dark;
      const now = scene.moodAt?.(view, cut) ?? scene.mood;
      shine = scene.shine?.(view) ?? 0;
      if (!look || again || lookFor !== r.theme || mood !== now) {
        lookFor = r.theme;
        mood = now;
        look = {
          // Every name of a model belongs to one table, one level of play and one cut; bare until the lamps arrive.
          set: `${table.id} ${world.levelName} ${cut}${made.withLamps ? '' : ' bare'}`,
          mood: { ...mood, exposure: mood.exposure * (r.theme.dark ? 1 : 1.12) },
          // Without the lights, the dark of the page makes the evening, more of it far away.
          ...(cut > 1 && r.theme.dark && { fog: { near: -14, far: 51 } }),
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
      lamps?.draw(r, view, calm, lost);
      r.push();
      scene.draw(r, view);
      r.pop();
      let live = 0;
      for (const q of sim.balls) if (q.live) { drawBall(r, q); live++; }
      const bead = live > 2 && !cut ? BEADS[1] : made.bead;
      for (let i = 0; i < round.balls - 1; i++) sphere(r, -4.2 + 0.62 * i, 1.23, 20.66 + 0.115 * i, 0.27, bead);
      dust ??= FLAT.dust?.(round, wake, bubbles);
      dust?.solid(r, made.veil, spot, bead, sphere, glide);
    },
  };
}
