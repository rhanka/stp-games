/**
 * Turns around a board, comes back, and flattens into its 2D drawing. No WebGL, no DOM: events and time come in, a pose comes
 * out. The camera never moves by itself under a finger: a game stops calling `update` while a touch of its own is down.
 */
import { type ReadonlySignal, signal } from '@preact/signals';
import type { InputEvent, ShownView, ViewEvent, ViewKey } from '../core/contract';
import { createStageCamera, fitPose, lensFor, type Pose, type StageCamera } from './stage';
import type { Area, Vec3 } from './types';

const degrees = (value: number) => (value * Math.PI) / 180;

/** Logical units, which are the CSS px of a phone 360 wide: before that, a gesture is still a tap. */
export const TURN_DISTANCE = 8;
/** For one logical unit of the finger. */
const YAW_UNIT = degrees(0.5);
const PITCH_UNIT = degrees(0.25);
export const LOWEST = degrees(28);
export const HIGHEST = degrees(78);
/** Beyond a limit: a part of the movement, and no further than this. */
const GIVE = 0.3;
export const MOST_BEYOND = degrees(6);

/** Seconds. */
const COME_BACK = 0.2;
const TO_BASE = 0.45;
const TO_QUARTER = 0.18;
const TO_OTHER_SIDE = 0.7;
const ARRIVAL = 0.8;
/** Between the scene and its flat drawing: the pieces lie down in a part of it, and the drawing appears at the end. */
export const CHANGE = 0.5;
const LYING = { from: 0.125, to: 0.425 };
const INKING = { from: 0.38, to: 0.5 };

/** A finger that leaves in movement: its last moments give the speed, which fades. */
const GLIDE_SAMPLES = 5;
const GLIDE_FADE = 0.28;
const GLIDE_MOST = degrees(360);
const GLIDE_LEAST = degrees(4);
const QUARTER = Math.PI / 2;
const NEAR_QUARTER = degrees(5);

/** One press of a key, then the speed while it is held. */
const KEY_YAW = degrees(15);
const KEY_PITCH = degrees(8);
const KEY_YAW_SPEED = degrees(90);
const KEY_PITCH_SPEED = degrees(45);

const ARRIVAL_PITCH = degrees(80);
/** The eye rises half way to the other side. */
const OVER = degrees(8);
/** Further from the base view, "come back" has something to do. */
const AWAY = degrees(3);

const clamp = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));
const smooth = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const part = (time: number, { from, to }: { from: number; to: number }) => clamp((time - from) / (to - from), 0, 1);
/** The same direction as `goal`, by the shortest way from `yaw`. */
const nearest = (goal: number, yaw: number) => goal + 2 * Math.PI * Math.round((yaw - goal) / (2 * Math.PI));

export interface OrbitInit {
  view: { width: number; height: number };
  /** Part of the view for the scene. The arc needs 44 more under it. */
  free: Area;
  /** What must stay in view, for a yaw: the frame, and the heads of the tallest pieces on the corner squares. */
  points(yaw: number): readonly Vec3[];
  /** Base view. */
  pitch: number;
  converge: number;
  depth: number;
  /** Place of the 2D drawing, for a target in its middle. Without it, there is no 2D view to go to. `pitch`: 0 for a thing that stands. */
  flat?: { scale: number; x: number; y: number; pitch?: number };
  /** The player sits at the back. */
  back?: boolean;
  /** Starts from high above, then sits down. */
  arrives?: boolean;
}

export interface Orbit {
  readonly camera: StageCamera;
  readonly shown: ReadonlySignal<ShownView>;
  /** The view is away from its base. */
  readonly moved: ReadonlySignal<boolean>;
  /** The player has turned the view since the start of the round. */
  readonly turned: boolean;
  /** Nothing of the camera moves, by itself or under a finger. */
  readonly still: boolean;
  /** 1 for a scene, 0 when it is flat: the pieces lie down with it. */
  readonly depth: number;
  /** Opacity of the 2D drawing over the scene. */
  readonly ink: number;
  /** Direction of the player of this side, in radians: 0 at the front, `PI` at the back. */
  readonly home: number;
  /**
   * True when the view took the event: the game ignores it, and forgets a touch that began before. `isFree` is false where
   * a drag means something for the game: near a useful thing, on a piece or on a button.
   */
  input(event: InputEvent, isFree: (x: number, y: number) => boolean): boolean;
  /** Two fingers, or a key. */
  turn(event: ViewEvent): void;
  /** Gives the board to the player at the back, or at the front, in the base view. Waits for the end of a gesture: ask again. */
  face(back: boolean): void;
  /** Goes to the other view, or is there `atOnce`. */
  show(view: '2d' | '3d', atOnce?: boolean): void;
  /** Ends a change of view at once. */
  endChange(): void;
  /** Comes back to the base view. */
  reset(): void;
  /** From now on, this angle is the base view: the eye keeps the turn the player gave it, by the same difference. */
  setBasePitch?(pitch: number, converge?: number): void;
  /** With reduced motion, everything is at its end at once and nothing glides. */
  update(dt: number, reducedMotion: boolean): void;
}

interface Tween {
  /** `side` and `base` end in the base view. */
  goal: 'side' | 'base' | 'quarter' | 'limit';
  fromYaw: number;
  toYaw: number;
  fromPitch: number;
  toPitch: number;
  time: number;
  duration: number;
}

interface Gesture {
  startX: number;
  startY: number;
  x: number;
  y: number;
  /** False until the gesture has gone far enough. */
  turning: boolean;
  sideways: boolean;
  upright: boolean;
  /** The table follows the finger: its far part goes the other way. */
  way: 1 | -1;
}

/** Something held turns the view: `owed` is what is left of the last press. */
interface Drive { held: number; way: number; owed: number; since: number }

export function createOrbit({ view, free, points, pitch: basePitch, converge, depth: ground, flat, back = false, arrives = false }: OrbitInit): Orbit {
  let base = basePitch;
  let converging = converge;
  let lens = lensFor(converging, ground, base);
  const shown = signal<ShownView>('3d');
  const moved = signal(false);
  let home = back ? Math.PI : 0;
  let yaw = home;
  /** As the finger asks, so possibly beyond the limits. */
  let pitch = base;
  let turned = false;
  let tween: Tween | null = null;
  let gesture: Gesture | null = null;
  let speed = 0;
  let arrival = arrives ? 0 : 1;
  /** From 0, the scene, to `CHANGE`, the 2D drawing. */
  let change = 0;
  let changeGoal = 0;
  let calm = false;
  const sideways: Drive = { held: 0, way: 0, owed: 0, since: 0 };
  const upright: Drive = { held: 0, way: 0, owed: 0, since: 0 };

  /** Turn of each of the last steps, while a finger turns the view. */
  const steps = new Float64Array(GLIDE_SAMPLES);
  const times = new Float64Array(GLIDE_SAMPLES);
  let step = 0;
  let sampledYaw = 0;

  const shownPitch = () => {
    let shown = pitch;
    if (tween) {
      // From a high view, it does not go over the top.
      if (tween.goal === 'side') shown = Math.max(shown, Math.min(HIGHEST, shown + OVER * Math.sin(Math.PI * clamp(tween.time / tween.duration, 0, 1))));
    } else if (pitch < LOWEST) shown = LOWEST - Math.min(MOST_BEYOND, (LOWEST - pitch) * GIVE);
    else if (pitch > HIGHEST) shown = HIGHEST + Math.min(MOST_BEYOND, (pitch - HIGHEST) * GIVE);
    return shown + (ARRIVAL_PITCH - base) * (1 - arrival) ** 3;
  };

  const pose: Pose = { yaw, pitch, lens, scale: 1, x: 0, y: 0 };
  const compose = () => {
    pose.yaw = yaw;
    pose.pitch = shownPitch();
    pose.lens = lens;
    fitPose(pose, points(yaw), free);
    if (flat && change > 0) {
      // At the end, exactly the 2D drawing.
      const way = smooth(change / CHANGE);
      pose.yaw = way === 1 ? home : yaw + (nearest(home, yaw) - yaw) * way;
      pose.pitch += ((flat.pitch ?? Math.PI / 2) - pose.pitch) * way;
      pose.lens = lens * (1 - way);
      pose.scale *= (flat.scale / pose.scale) ** way;
      pose.x += (flat.x - pose.x) * way;
      pose.y += (flat.y - pose.y) * way;
    }
  };
  compose();
  const camera = createStageCamera(view, pose);

  const refresh = () => {
    compose();
    camera.set(pose);
    shown.value = change === 0 ? '3d' : change === CHANGE ? '2d' : 'both';
    const goesHome = tween?.goal === 'side' || tween?.goal === 'base';
    moved.value = !goesHome && changeGoal === 0
      && (Math.abs(yaw - nearest(home, yaw)) > AWAY || Math.abs(shownPitch() - base) > AWAY) && arrival === 1;
  };

  const goTo = (goal: Tween['goal'], toYaw: number, toPitch: number, duration: number) => {
    const fromPitch = shownPitch();
    speed = 0;
    arrival = 1;
    tween = { goal, fromYaw: yaw, toYaw, fromPitch, toPitch, time: 0, duration };
    pitch = fromPitch;
  };
  const endTween = () => {
    if (!tween) return;
    const { goal, toYaw, toPitch } = tween;
    tween = null;
    yaw = goal === 'side' || goal === 'base' ? home : toYaw;
    pitch = toPitch;
  };
  /** The player takes the camera where it is seen now. */
  const take = () => {
    pitch = clamp(shownPitch(), LOWEST - MOST_BEYOND, HIGHEST + MOST_BEYOND);
    // As a finger would have brought it there.
    if (pitch < LOWEST) pitch = LOWEST - (LOWEST - pitch) / GIVE;
    else if (pitch > HIGHEST) pitch = HIGHEST + (pitch - HIGHEST) / GIVE;
    tween = null;
    arrival = 1;
    speed = 0;
    turned = true;
  };
  const drop = (drive: Drive) => {
    drive.held = 0;
    drive.owed = 0;
  };

  const begin = (x: number, y: number): Gesture =>
    ({ startX: x, startY: y, x, y, turning: false, sideways: true, upright: true, way: y < camera.pose.y ? -1 : 1 });
  const startTurning = (by: Gesture) => {
    by.turning = true;
    take();
    drop(sideways);
    drop(upright);
    steps.fill(0);
    times.fill(0);
    sampledYaw = yaw;
  };
  const drag = (by: Gesture, x: number, y: number) => {
    if (by.sideways) yaw -= by.way * (x - by.x) * YAW_UNIT;
    if (by.upright) {
      pitch += (y - by.y) * PITCH_UNIT;
      // The way back starts at once, however far the finger went.
      pitch = clamp(pitch, LOWEST - MOST_BEYOND / GIVE, HIGHEST + MOST_BEYOND / GIVE);
    }
    by.x = x;
    by.y = y;
  };
  const sample = (dt: number) => {
    steps[step] = yaw - sampledYaw;
    times[step] = dt;
    step = (step + 1) % GLIDE_SAMPLES;
    sampledYaw = yaw;
  };
  const comeBack = () => {
    const limit = clamp(pitch, LOWEST, HIGHEST);
    if (limit !== pitch) goTo('limit', yaw, limit, COME_BACK);
  };
  const letGo = (glides: boolean) => {
    const last = yaw - sampledYaw;
    comeBack();
    if (!glides || calm || tween) return;
    let turn = last;
    let time = 0;
    for (let i = 0; i < GLIDE_SAMPLES; i++) {
      turn += steps[i];
      time += times[i];
    }
    speed = time > 0 ? clamp(turn / time, -GLIDE_MOST, GLIDE_MOST) : 0;
    if (Math.abs(speed) < GLIDE_LEAST) speed = 0;
  };

  /** The rest of a gesture that turns. */
  const follow = (by: Gesture, phase: 'move' | 'up' | 'cancel', x: number, y: number) => {
    if (phase !== 'cancel') drag(by, x, y);
    if (phase !== 'move') {
      gesture = null;
      letGo(phase === 'up');
    }
    refresh();
  };

  const show = (next: '2d' | '3d', atOnce = false) => {
    if (!flat) return;
    if (gesture?.turning) comeBack();
    gesture = null;
    speed = 0;
    changeGoal = next === '2d' ? CHANGE : 0;
    if (atOnce) change = changeGoal;
    drop(sideways);
    drop(upright);
    refresh();
  };
  const endChange = () => {
    if (change === changeGoal) return;
    change = changeGoal;
    refresh();
  };
  const reset = () => {
    if (change !== 0 || changeGoal !== 0) return;
    gesture = null;
    drop(sideways);
    drop(upright);
    goTo('base', nearest(home, yaw), base, TO_BASE);
    refresh();
  };

  const press = (key: ViewKey, phase: 'down' | 'up') => {
    const drive = key === 'left' || key === 'right' ? sideways : upright;
    // To the right, the near side of the board goes to the right. Up, the eye rises.
    const way = key === 'left' || key === 'up' ? 1 : -1;
    if (phase === 'up') {
      if (key !== 'base' && key !== 'switch' && drive.held === way) drive.held = 0;
      return;
    }
    if (key === 'switch') {
      show(changeGoal === 0 ? '2d' : '3d');
    } else if (key === 'base') {
      reset();
    } else if (change === 0 && changeGoal === 0 && !gesture?.turning) {
      take();
      if (drive.way !== way) drive.owed = 0;
      drive.held = way;
      drive.way = way;
      drive.owed += drive === sideways ? KEY_YAW : KEY_PITCH;
      drive.since = 0;
    }
  };
  /** What a held key turns in this step. */
  const drive = (by: Drive, dt: number, once: number, perSecond: number): number => {
    if (!by.held && by.owed <= 0) return 0;
    let turn = perSecond * dt;
    if (calm) {
      // From place to place: nothing glides.
      by.since += by.owed > 0 ? 0 : turn;
      turn = by.owed > 0 ? by.owed : by.since >= once ? once : 0;
      if (turn > 0) by.since = 0;
    } else if (!by.held) {
      turn = Math.min(turn, by.owed);
    }
    by.owed = Math.max(0, by.owed - turn);
    if (by.owed < 1e-9) by.owed = 0;
    return by.way * turn;
  };

  return {
    camera,
    shown,
    moved,
    get turned() { return turned; },
    get still() {
      return !tween && speed === 0 && !gesture?.turning && !sideways.held && !upright.held && sideways.owed === 0 && upright.owed === 0
        && change === changeGoal && arrival === 1;
    },
    get depth() { return 1 - smooth(part(change, LYING)); },
    get ink() { return part(change, INKING); },
    get home() { return home; },

    input(event, isFree) {
      if (event.type !== 'pointer') return false;
      const { phase, x, y } = event;
      if (phase === 'down') {
        endChange();
        speed = 0;
        gesture = change === 0 && isFree(x, y) ? begin(x, y) : null;
        return false;
      }
      if (!gesture) return false;
      if (!gesture.turning) {
        const across = x - gesture.startX;
        const down = y - gesture.startY;
        if (phase !== 'move' || Math.hypot(across, down) <= TURN_DISTANCE) {
          if (phase !== 'move') gesture = null;
          return false;
        }
        startTurning(gesture);
        gesture.sideways = Math.abs(across) >= Math.abs(down);
        gesture.upright = !gesture.sideways;
        // What it took to be sure does not count, so that the view does not jump.
        const share = TURN_DISTANCE / Math.hypot(across, down);
        gesture.x += across * share;
        gesture.y += down * share;
      }
      follow(gesture, phase, x, y);
      return true;
    },

    turn(event) {
      if ('key' in event) {
        press(event.key, event.phase);
      } else if (event.phase !== 'down') {
        if (gesture) follow(gesture, event.phase, event.x, event.y);
      } else {
        endChange();
        gesture = null;
        if (change !== 0) return;
        gesture = begin(event.x, event.y);
        startTurning(gesture);
        refresh();
      }
    },

    face(toBack) {
      const next = toBack ? Math.PI : 0;
      if (next === home || gesture?.turning) return;
      home = next;
      if (change === CHANGE) {
        // Nobody sees the scene.
        tween = null;
        yaw = home;
        pitch = base;
      } else {
        drop(sideways);
        drop(upright);
        goTo('side', nearest(home, yaw), base, TO_OTHER_SIDE);
      }
      refresh();
    },
    show,
    endChange,
    reset,
  setBasePitch(next: number, nextConverge = converging) {
    if (tween) endTween();
    const delta = next - base;
    base = next;
    converging = nextConverge;
    lens = lensFor(converging, ground, base);
    if (delta !== 0) pitch = clamp(pitch + delta, LOWEST - MOST_BEYOND / GIVE, HIGHEST + MOST_BEYOND / GIVE);
    refresh();
  },

    update(dt, reducedMotion) {
      calm = reducedMotion;
      if (arrival < 1) arrival = calm ? 1 : Math.min(1, arrival + dt / ARRIVAL);
      if (change !== changeGoal) {
        const way = Math.sign(changeGoal - change);
        change = calm ? changeGoal : clamp(change + way * dt, 0, CHANGE);
      }
      if (gesture?.turning) sample(dt);
      if (tween) {
        tween.time += dt;
        if (calm || tween.time >= tween.duration) {
          endTween();
        } else {
          const way = smooth(tween.time / tween.duration);
          yaw = tween.fromYaw + (tween.toYaw - tween.fromYaw) * way;
          pitch = tween.fromPitch + (tween.toPitch - tween.fromPitch) * way;
        }
      } else if (speed !== 0) {
        if (calm) speed = 0;
        yaw += speed * dt;
        speed *= Math.exp(-dt / GLIDE_FADE);
        if (Math.abs(speed) < GLIDE_LEAST) {
          speed = 0;
          const quarter = QUARTER * Math.round(yaw / QUARTER);
          if (quarter !== yaw && Math.abs(quarter - yaw) < NEAR_QUARTER) goTo('quarter', quarter, pitch, TO_QUARTER);
        }
      }
      yaw += drive(sideways, dt, KEY_YAW, KEY_YAW_SPEED);
      const rise = drive(upright, dt, KEY_PITCH, KEY_PITCH_SPEED);
      if (rise !== 0) pitch = clamp(pitch + rise, LOWEST, HIGHEST);
      refresh();
    },
  };
}
