import { orbit, orthographic, perspective } from './matrix';
import type { Area, Camera, MutableVec3, Vec3 } from './types';

/** An eye that looks at a target from a fixed direction. Moving it allocates nothing. */
export interface CameraRig extends Camera {
  /** Point shown in the middle of the area. */
  readonly target: Vec3;
  /** Moves the target at once. */
  moveTo(x: number, y: number, z: number): void;
  /** Glides towards a moving point. Call it once per `update`, with the same `dt`. */
  follow(x: number, y: number, z: number, dt: number): void;
  /** Turns around the target, for instance to give the board to the other player. */
  turnTo(yaw: number, pitch: number): void;
}

export interface RigInit {
  /** Part of the view that shows the scene, in logical units. Default: the whole view. */
  area?: Area;
  target?: Vec3;
  /** Direction of the eye around the target: 0 looks along -z, a positive angle moves the eye to the right. */
  yaw?: number;
  /** Height of the eye above the horizon, up to `PI / 2` for a view from the top. */
  pitch?: number;
  /** How fast `follow` closes the gap, per second: about 63 % of it after `1 / speed` seconds. Default: 6. */
  speed?: number;
}

export interface IsometricCameraInit extends RigInit {
  /** Size in metres of a box centred on the target that must stay in view, such as a board with its pieces. */
  show: { width: number; height: number; depth: number };
}

export interface PerspectiveCameraInit extends RigInit {
  /** From the eye to the target, in metres. */
  distance: number;
  /** Vertical angle of view in radians. Default: 40 degrees. */
  fov?: number;
  /** Nothing is drawn nearer than `near` or further than `far`. Default: a tenth and five times the distance. */
  near?: number;
  far?: number;
}

type ViewSize = { width: number; height: number };

const wholeView = ({ width, height }: ViewSize): Area => ({ x: 0, y: 0, width, height });

/** Exponential smoothing that does not depend on the frame rate. */
export const approach = (value: number, goal: number, speed: number, dt: number): number =>
  value + (goal - value) * (1 - Math.exp(-speed * dt));

/**
 * The base of every camera here. `project` writes the projection for a direction, and returns the distance from the eye to the
 * target: it is called again at each turn.
 */
export function createRig(init: RigInit, area: Area, yaw: number, pitch: number, project: (projection: Float32Array, yaw: number, pitch: number) => number): CameraRig {
  const { speed = 6 } = init;
  const eye = { projection: new Float32Array(16), view: new Float32Array(16), area };
  const target: MutableVec3 = [...(init.target ?? [0, 0, 0])];
  let distance = project(eye.projection, yaw, pitch);
  const place = () => orbit(eye.view, target[0], target[1], target[2], yaw, pitch, distance);
  const rig: CameraRig = {
    views: [eye],
    target,
    moveTo(x, y, z) {
      target[0] = x;
      target[1] = y;
      target[2] = z;
      place();
    },
    follow(x, y, z, dt) {
      rig.moveTo(approach(target[0], x, speed, dt), approach(target[1], y, speed, dt), approach(target[2], z, speed, dt));
    },
    turnTo(newYaw, newPitch) {
      yaw = newYaw;
      pitch = newPitch;
      distance = project(eye.projection, yaw, pitch);
      place();
    },
  };
  place();
  return rig;
}

/** Parallel lines stay parallel and every cell keeps its size: made for boards. `view` is `meta.view`. */
export function createIsometricCamera(view: ViewSize, init: IsometricCameraInit): CameraRig {
  const area = init.area ?? wholeView(view);
  const { width, height, depth } = init.show;
  // Far enough for a scene ten times larger than the box to stay between the near and the far plane.
  const distance = 10 * Math.hypot(width, height, depth);
  return createRig(init, area, init.yaw ?? Math.PI / 4, init.pitch ?? Math.atan(Math.SQRT1_2), (projection, yaw, pitch) => {
    const cos = Math.abs(Math.cos(yaw));
    const sin = Math.abs(Math.sin(yaw));
    const across = width * cos + depth * sin;
    const up = height * Math.cos(pitch) + (width * sin + depth * cos) * Math.sin(pitch);
    const shown = Math.max(across, (up * area.width) / area.height);
    orthographic(projection, shown, (shown * area.height) / area.width, 0, 2 * distance);
    return distance;
  });
}

/** Near things look larger: made for a character followed across a world. `view` is `meta.view`. */
export function createPerspectiveCamera(view: ViewSize, init: PerspectiveCameraInit): CameraRig {
  const area = init.area ?? wholeView(view);
  const { distance, fov = (40 * Math.PI) / 180, near = distance / 10, far = distance * 5 } = init;
  return createRig(init, area, init.yaw ?? 0, init.pitch ?? Math.PI / 4, (projection) => {
    perspective(projection, fov, area.width / area.height, near, far);
    return distance;
  });
}
