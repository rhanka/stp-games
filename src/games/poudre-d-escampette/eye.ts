/**
 * The camera: behind the skier, turned towards what comes. It turns at a limited speed, leans in the bends and opens with the speed: from the one of the
 * kart (degringolade, eye.ts), with a slope under it. It reads the ride and never writes in it.
 */
import { orbit, perspective } from '../../gl3d/matrix';
import type { Camera, EyeView } from '../../gl3d/types';
import { VIEW } from './controls';
import { clamp, near } from './maths';
import { type Ride, speedOf } from './rules';

const DEGREES = Math.PI / 180;
const BACK = 5.7, UP = 2.55, AHEAD = 9;
const CALM_FIELD = 56 * DEGREES, FAST_FIELD = 70 * DEGREES;
/** Angles of the whole canvas, at most from top to bottom, and at least from side to side. */
const TALLEST = 78 * DEGREES;
const NARROWEST = 46 * DEGREES;
const NEAR = 0.4;
const FAR = 2600;

export interface Eye extends Camera {
  readonly x: number; readonly y: number; readonly z: number;
  /** Heading of the look, positive to the right. */
  readonly heading: number;
  /** `danger`: from 0 to 1, what follows the skier is close. `waiting`: at the station. */
  follow(ride: Ride, dt: number, danger?: number, waiting?: boolean): void;
  /** Size of the box of the game. */
  fit(width: number, height: number): void;
  /** Outline of the snow where one can ski, in the box. */
  field(ride: Ride): readonly number[];
  /** Where a place of the scene is in the box. */
  seen(x: number, y: number, z: number, out: number[]): void;
  /** `wide` and `high`: size of what is free on the screen, in units of the view. With `calm`, no lean, no opening, no shake. */
  aim(wide: number, high: number, calm: boolean): void;
  shake(amount: number): void;
}

export function createEye(ride: Ride): Eye {
  const own = { projection: new Float32Array(16), view: new Float32Array(16), area: { x: 0, y: 0, ...VIEW, height: VIEW.height + 1 } } satisfies EyeView;
  const { rider, slope } = ride;
  let [x, s, y] = [rider.x, rider.s, rider.y];
  let around = 0;
  /** At the station, the skier stands beside or over what is to be read: from 0 to 1. */
  let station = 1;
  let [heading, dip, lean, field, back, up, jolt, clock] = [0, Math.atan(slope.plan.steep) * 0.86, 0, CALM_FIELD, BACK - 1.9, UP - 0.75, 0, 0];
  let width = VIEW.width, height = VIEW.height;
  const spot = [0, 0, 0];
  const place = { x: 0, y: 0, z: 0 };

  const eye: Eye = {
    views: [own],
    get x() { return place.x; },
    get y() { return place.y; },
    get z() { return place.z; },
    get heading() { return heading; },
    fit(wide, high) {
      width = wide;
      height = high;
      own.area.width = width;
      own.area.height = height + 1;
    },
    field(now) {
      const { rider, slope } = now;
      eye.aim(width, height, true);
      // Up to 34 m from the line on each side, as far as the haze: what is out of the box is cut.
      const outline: number[] = [];
      const point = [0, 0];
      const [left, right]: [number[], number[]] = [[], []];
      for (const ahead of [120, 90, 60, 40, 25, 14, 6]) for (const side of [-1, 1]) {
        const s = rider.s + ahead;
        const x = slope.centre(s) + side * 34;
        eye.seen(x, slope.soil(slope.centre(s), s), -s, point);
        (side < 0 ? left : right).push(clamp(point[0], 0, width), clamp(point[1], 0, height));
      }
      for (let i = left.length - 2; i >= 0; i -= 2) outline.push(left[i], left[i + 1]);
      outline.push(...right, width, height, 0, height);
      return outline;
    },
    seen(px, py, pz, out) {
      const [v, p] = [own.view, own.projection];
      for (let i = 0; i < 3; i++) spot[i] = v[i] * px + v[4 + i] * py + v[8 + i] * pz + v[12 + i];
      // The centered perspective scales x and y independently, with w from camera depth.
      const w = Math.max(0.01, p[11] * spot[2]);
      out[0] = ((p[0] * spot[0] / w + 1) / 2) * width;
      out[1] = ((1 - p[5] * spot[1] / w) / 2) * height;
    },
    follow(now, dt, danger = 0, waiting = false) {
      const { rider } = now;
      const speed = speedOf(rider);
      const line = Math.atan(slope.drift(rider.s + speed * 0.45));
      const goal = clamp(line * 0.75 + rider.heading * 0.28 + (rider.air ? Math.atan2(rider.vx, rider.vs) * 0.2 : 0), -0.9, 0.9);
      heading += clamp((goal - heading) * 4, -1.5, 1.5) * dt;
      x = near(x, rider.x, 11, dt);
      s = rider.s;
      const ground = slope.ground(rider.x, rider.s);
      // In a jump, the eye stays lower than the skier: the sky opens. In a very high one, not so low that the skier leaves the picture.
      y = near(y, Math.max(ground + (rider.y - ground) * 0.62, rider.y - 1.9), rider.air ? 9 : 16, dt);
      const down = (slope.soil(slope.centre(s - 3), s - 3) - slope.soil(slope.centre(s + 15), s + 15)) / 18;
      dip = near(dip, Math.atan(down) * 0.86, 3.2, dt);
      back = near(back, BACK + clamp((speed - 16) * 0.07, -0.6, 1.1) + (rider.air ? 0.9 : 0) + (rider.fall > 0 ? 1.4 : 0) + danger * 4.5 - (waiting ? 1.9 : 0), 3.5, dt);
      up = near(up, UP - rider.tuck * 0.35 + (rider.air ? 0.5 : 0) + (rider.fall > 0 ? 1.2 : 0) + danger * 1.9 - (waiting ? 0.75 : 0), 3.5, dt);
      lean = near(lean, rider.air ? 0 : rider.edge * clamp(speed / 20, 0, 1) * 5.5 * DEGREES, 5, dt);
      field = near(field, CALM_FIELD + (FAST_FIELD - CALM_FIELD) * clamp((speed - 13) / 16, 0, 1), 2.5, dt);
      // At the finish, it walks around the skier to see the face.
      if (now.finish !== null) around = near(around, 2.65, 0.9, dt);
      station = near(station, waiting ? 1 : 0, 3, dt);
      jolt = Math.max(0, jolt - dt * 3);
      clock += dt;
    },
    shake(amount) {
      jolt = Math.max(jolt, clamp(amount, 0, 1));
    },
    aim(wide, high, calm) {
      // The box is only a part of the canvas: its own angle comes from that of the whole.
      let tall = calm ? CALM_FIELD : field;
      const across = 2 * Math.atan((Math.tan(tall / 2) * wide) / high);
      if (across < NARROWEST) tall = Math.min(TALLEST, 2 * Math.atan((Math.tan(NARROWEST / 2) * high) / wide));
      else if (wide > high * 1.2) tall *= 0.84;
      const way = heading + around;
      const [sin, cos] = [Math.sin(way), Math.cos(way)];
      const shake = calm ? 0 : jolt * jolt * 0.2;
      const far = back * (1 + 0.1 * around);
      const flat = width > height;
      place.x = x + (flat ? 1.3 * station : 0) - sin * far + shake * Math.sin(clock * 53);
      const behind = s - cos * far;
      const floor = slope.ground(place.x, behind) + 1.3;
      const roof = slope.piece(Math.floor(s / 48)).idea === 'u' ? 0.9 : 0;
      const slant = Math.tan(dip), turn = Math.cos(around);
      place.y = Math.max(floor, y + slant * far * 0.72 * turn + up * (1 - 0.15 * around) - roof + shake * Math.sin(clock * 41));
      place.z = -behind;
      // What is looked at: over the snow, some metres in front of the skier.
      const pitch = Math.atan2(place.y - (y + 0.9 - slant * AHEAD * turn), far + AHEAD * (1 - around * 0.3)) - (high > wide ? 0.035 - 0.19 * station : 0.075 - 0.05 * station);
      orbit(own.view, place.x, place.y, place.z, -way, pitch, 0);
      const angle = calm ? 0 : lean;
      const [c, n] = [Math.cos(angle), Math.sin(angle)];
      for (let i = 0; i < 16; i += 4) {
        const [a, b] = [own.view[i], own.view[i + 1]];
        own.view[i] = c * a - n * b;
        own.view[i + 1] = n * a + c * b;
      }
      const boxTall = 2 * Math.atan((Math.tan(tall / 2) * height) / high);
      perspective(own.projection, boxTall, width / height, NEAR, FAR);
    },
  };
  return eye;
}
