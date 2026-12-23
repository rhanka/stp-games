/**
 * The camera: behind the car, above the street, turned towards what comes next. It turns at a limited speed, leans in a slide and opens
 * in a golden kick. It reads the race and never writes in it.
 */
import { approach } from '../../gl3d/camera';
import { multiply, orbit, perspective } from '../../gl3d/matrix';
import type { Camera, EyeView } from '../../gl3d/types';
import { clamp } from './maths';
import { BOOSTS, type Car } from './state';
import { type Place, placeAt } from './street';

const DEGREES = Math.PI / 180;
/** Metres behind the car and above the road, then the point that it looks at: metres ahead and above the road. */
export const EYE = { back: 9.8, up: 4.6, ahead: 12, aim: 0.6 };
/** Vertical angle of view: always, and in a golden kick. */
export const FIELD = { calm: 61 * DEGREES, kick: 67 * DEGREES };
/** Share of the place across the street that the eye takes from the car: the rest is seen, as the car goes to a side. */
const FOLLOW = 0.55;
/** Seconds ahead at which the street is read, and the share of the nose of the car in the look. */
const READ = 0.3;
const NOSE = 0.25;
/** Radians per second at most, and how fast it answers, per second. */
export const TURN = 1.6;
const ANSWER = 5;
const EASE = 9;
const LEAN = 3 * DEGREES;
/** Metres that the car wins on the eye for each m/s over its cruising speed. */
const SURGE = 0.11;
const CRUISE = 24;
const NEAR = 0.5;
const FAR = 3000;

export interface Eye {
  /** What it follows on the road. */
  s: number;
  d: number;
  /** Heading of the look, positive to the right as for the street, and its speed. */
  heading: number;
  turning: number;
  /** Radians under the horizon. */
  dip: number;
  /** Height of the car over the road, softened. */
  rise: number;
  back: number;
  lean: number;
  field: number;
  /** A knock of the hay, from 1 to 0. */
  shake: number;
  clock: number;
}

const place: Place = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };

function dipAt(s: number): number {
  const high = placeAt(place, s - EYE.back).y + EYE.up;
  return Math.atan2(high - (placeAt(place, s + EYE.ahead).y + EYE.aim), EYE.back + EYE.ahead);
}

export function createEye(car: Car): Eye {
  return {
    s: car.s, d: car.d * FOLLOW, heading: placeAt(place, car.s).heading, turning: 0, dip: dipAt(car.s), rise: 0,
    back: EYE.back, lean: 0, field: FIELD.calm, shake: 0, clock: 0,
  };
}

/** Once per step. */
export function followCar(eye: Eye, car: Car, dt: number): void {
  eye.s = car.s;
  eye.d = approach(eye.d, car.d * FOLLOW, 10, dt);
  const goal = placeAt(place, car.s + car.vs * READ).heading + car.nose * NOSE;
  const wanted = clamp((goal - eye.heading) * ANSWER, -TURN, TURN);
  eye.turning = approach(eye.turning, wanted, EASE, dt);
  eye.heading += eye.turning * dt;
  eye.dip = approach(eye.dip, dipAt(car.s), 5, dt);
  eye.rise = approach(eye.rise, car.y * 0.45, 12, dt);
  eye.back = approach(eye.back, EYE.back + clamp((car.vs - CRUISE) * SURGE, -0.4, 1.1), 5, dt);
  eye.lean = approach(eye.lean, car.slide * LEAN, 7, dt);
  // Only a golden kick lasts longer than this.
  const kick = clamp((car.boost - 0.3) / (BOOSTS.gold.time - 1), 0, 1) * (car.flame > 0 ? 1 : 0);
  const field = FIELD.calm + (FIELD.kick - FIELD.calm) * kick;
  eye.field = approach(eye.field, field, field > eye.field ? 14 : 4, dt);
  eye.shake = Math.max(0, eye.shake - dt * 3.5);
  eye.clock += dt;
}

/** The camera of the engine, moved in place. */
export interface EyeCamera extends Camera {
  /** With `calm`, for reduced motion: no lean, no opening, no shake. */
  look(eye: Eye, calm: boolean): void;
}

export function createEyeCamera(view: { width: number; height: number }): EyeCamera {
  const own = { projection: new Float32Array(16), view: new Float32Array(16), area: { x: 0, y: 0, ...view } } satisfies EyeView;
  const straight = new Float64Array(16);
  const lean = new Float64Array(16);
  lean[10] = lean[15] = 1;
  return {
    views: [own],
    look(eye, calm) {
      const { heading, dip } = eye;
      const back = calm ? EYE.back : eye.back;
      const shake = calm ? 0 : eye.shake * eye.shake * 0.22;
      const { x, z } = placeAt(place, eye.s, eye.d);
      const { y } = placeAt(place, eye.s - EYE.back);
      const [right, away] = [Math.cos(heading), Math.sin(heading)];
      const jolt = shake * Math.sin(eye.clock * 61);
      orbit(
        straight, x - away * back + right * jolt, y + EYE.up + eye.rise + shake * Math.sin(eye.clock * 47), z + right * back + away * jolt,
        -heading, dip, 0,
      );
      const angle = calm ? 0 : eye.lean;
      lean[0] = lean[5] = Math.cos(angle);
      lean[1] = Math.sin(angle);
      lean[4] = -lean[1];
      multiply(own.view, lean, straight);
      perspective(own.projection, calm ? FIELD.calm : eye.field, view.width / view.height, NEAR, FAR);
    },
  };
}
