import { createPerspectiveCamera, type CameraRig } from './camera';
import type { Renderer3D, SceneLook } from './types';
import type { Pose } from '../carousel/pose';
import type { ShowcaseSpec } from '../core/contract';

const START = (32 * Math.PI) / 180;

/** Time in milliseconds, distance in CSS pixels. A quick swipe goes to a neighbour. A slower drag inspects this item. */
export class TurntableRig {
  angle = START;
  private speed = 0;
  private drag?: { start: number; y: number; pointer: number; axis?: 'turn' | 'scroll'; x: number; time: number; last: number };
  private spin: number;

  constructor(spec: ShowcaseSpec) {
    this.spin = spec.spinRadPerSec ?? 0.45;
  }

  get moving() {
    return !this.drag && !!(this.spin || this.speed);
  }

  cancel(pointer: number) {
    if (this.drag?.pointer !== pointer) return;
    this.drag = undefined;
    this.speed = 0;
  }

  down(x: number, time: number, y = 0, pointer = 0) {
    this.drag = { start: x, pointer, y, x, time, last: time };
    this.speed = 0;
  }

  move(x: number, time: number, y = 0, pointer = 0) {
    const d = this.drag;
    if (!d || d.pointer !== pointer) return;
    if (!d.axis) {
      const dx = Math.abs(x - d.start), dy = Math.abs(y - d.y);
      if (Math.max(dx, dy) <= 8) return;
      d.axis = dx > dy ? 'turn' : 'scroll';
    }
    if (d.axis === 'scroll') return;
    const turn = (x - d.x) * 0.014;
    this.angle += turn;
    if (turn) this.speed = Math.max(-4, Math.min(4, (turn * 1000) / Math.max(8, time - d.last)));
    d.x = x;
    d.last = time;
  }

  release(x: number, time: number, y = 0, pointer = 0): number {
    const d = this.drag;
    if (!d || d.pointer !== pointer) return 0;
    if (time - d.last > 80) this.speed = 0;
    this.move(x, time, y, pointer);
    this.drag = undefined;
    return d.axis === 'turn' && time - d.time < 260 && Math.abs(x - d.start) >= 44 ? Math.sign(d.start - x) : 0;
  }

  reset() {
    this.angle = START;
    this.drag = undefined;
    this.speed = 0;
  }

  step(seconds: number, reduced: boolean) {
    if (this.drag || reduced) return;
    this.angle += (this.spin + this.speed) * seconds;
    this.speed *= Math.exp(-6 * seconds);
    if (Math.abs(this.speed) < 0.001) this.speed = 0;
  }
}

/** The origin is at the foot of the exhibit. Frame the full sweep, including a little space under the plinth. */
export function stand(spec: ShowcaseSpec, radius: number, height: number) {
  const pitch = ((spec.pitchDeg ?? 19) * Math.PI) / 180;
  const distance = radius * 5;
  const target = height * 0.35;
  let camera: CameraRig | undefined;
  let span = 0;
  const look: SceneLook = { whole: true };
  return (r: Renderer3D, pose: Pose, draw: () => void) => {
    const { width, height: high, theme } = r;
    const area = camera?.views[0].area;
    if (!camera || area?.width !== width || area.height !== high) {
      span = Math.max((radius * 2.56 * high) / width, height * 1.18 + radius * 2 * Math.sin(pitch));
      camera = createPerspectiveCamera(
        { width, height: high },
        { pitch, target: [0, target, 0], distance, fov: 2 * Math.atan(span / (2 * distance)) },
      );
    }
    look.background = theme.surface;
    r.begin(camera, look);
    r.cylinder(0, -0.131, 0, radius, 0.12, theme.accent);
    r.cylinder(0, -0.035, 0, radius * 1.01, 0.07, theme.raised);
    r.push();
    r.translate(pose.place * span * width / high * 0.82, 0, 0);
    r.scale(pose.size);
    r.rotateY(pose.angle);
    r.shadow(0, 0.008, 0, radius * 1.28, radius * 1.84);
    draw();
    r.pop();
  };
}
