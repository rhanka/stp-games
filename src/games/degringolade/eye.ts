/** The camera: low and near, behind the machine, turned towards what comes. It opens and goes down in a boost. It never writes in the race. */
import { approach } from '../../gl3d/camera';
import { multiply, orbit, perspective } from '../../gl3d/matrix';
import type { Camera, EyeView } from '../../gl3d/types';
import { clamp } from './maths';
import type { Kart, RaceEvent } from './state';
import { type Place, placeAt, roadAt, type Track, wrap } from './track';
import type { Sight } from '../../cities/city';

const DEGREES = Math.PI / 180;
/** Metres behind and above, then the point that it looks at. On a tall screen the eye stands further, since it sees less at the sides. */
export const EYE = { wide: { back: 5.7, up: 2.75 }, tall: { back: 6.5, up: 3.15 }, ahead: 11, aim: 0.75 };
/** Vertical angles of view, and what a boost adds. */
export const FIELD = { wide: 62 * DEGREES, tall: 72 * DEGREES, boost: 15 * DEGREES };
const [NEAR, FAR] = [0.35, 2600];
/** Half of a machine, in metres, and the share of the screen where all of it stays: a tall one is narrow, and a long slide would take it out. */
const KEPT = { half: 1.35, share: 0.88 };

export interface Eye {
  s: number;
  d: number;
  /** Where the machine is across the road and over it: the eye comes after it. */
  own: number;
  high: number;
  heading: number;
  dip: number;
  rise: number;
  /** From 0 to 1: how far it is in a boost. */
  rush: number;
  lag: number;
  lean: number;
  shake: number;
  clock: number;
  fresh: boolean;
}

const place: Place = { x: 0, y: 0, z: 0, wayX: 0, wayZ: -1 };
/** Heading of the road, positive to the right of -z. */
function headingAt(track: Track, s: number): number {
  placeAt(place, track, s);
  return Math.atan2(place.wayX, -place.wayZ);
}
const turned = (angle: number) => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

export const createEye = (): Eye => ({ s: 0, d: 0, own: 0, high: 0, heading: 0, dip: 0, rise: 0, rush: 0, lag: 0, lean: 0, shake: 0, clock: 0, fresh: true });

export function followKart(eye: Eye, track: Track, kart: Kart, events: readonly RaceEvent[], seat: number, dt: number): void {
  const { back, up } = EYE.tall;
  const flown = kart.air && kart.vs > 60;
  const heading = headingAt(track, kart.s + clamp(kart.vs * 0.22, 2, 13)) + kart.slide * (0.1 + 0.1 * kart.deep) + Math.atan2(kart.vd, Math.max(10, kart.vs)) * 0.45;
  const dip = Math.atan2(roadAt(track, kart.s - back) + up - roadAt(track, kart.s + EYE.ahead) - EYE.aim, back + EYE.ahead);
  if (eye.fresh) {
    [eye.d, eye.heading, eye.dip] = [kart.d, heading, dip];
    eye.fresh = false;
  }
  eye.s = kart.s;
  eye.own = kart.d;
  eye.high = kart.y;
  eye.d = approach(eye.d, kart.d * 0.86, 9, dt);
  eye.heading += turned(heading - eye.heading) * (1 - Math.exp(-7.5 * dt));
  eye.dip = approach(eye.dip, clamp(kart.wet > 0 ? dip + (track.fork?.deep ? 0.6 : 0.26) : dip, -0.5, 0.75), flown ? 4 : 6, dt);
  // Who falls in the water is looked at from the pier.
  eye.rise = approach(eye.rise, kart.wet > 0 ? 1.4 : kart.y * 0.62, kart.wet > 0 ? 6 : 14, dt);
  const rush = kart.boost > 0 ? clamp((kart.power - 1) * 2.9, 0, 1) : flown ? 0.8 : 0;
  eye.rush = approach(eye.rush, rush, rush > eye.rush ? 9 : 2.6, dt);
  eye.lag = approach(eye.lag, kart.boost > 0 ? 1 : 0, kart.boost > 0 ? 7 : 2.5, dt);
  const { swings } = track.circuit;
  const share = wrap(track, kart.s) / track.length;
  const swing = swings && share > swings[0] && share < swings[1] ? 0.024 * Math.sin(eye.clock * 2.2) : 0;
  eye.lean = approach(eye.lean, kart.slide * 0.055 + clamp(kart.curve * 0.6, -0.03, 0.03) + swing, 6, dt);
  eye.shake = Math.max(0, eye.shake - dt * 3);
  for (const { type, kart: who, amount = 0 } of events) {
    if (who !== seat) continue;
    if (type === 'hit') eye.shake = 1;
    else if (type === 'land' || type === 'wall') eye.shake = Math.max(eye.shake, Math.min(0.8, amount / 14));
  }
  eye.clock += dt;
}

export interface EyeCamera extends Camera {
  readonly sight: Sight;
  /** The box of the game has another shape. */
  fit(size: { width: number; height: number }): void;
  /** How far down the horizon is on a level road, from 0 to 1. */
  horizon(aspect: number): number;
  /** `aspect` is that of what the screen shows, `calm` is for reduced motion: no opening, no lean, no shake. `around`, in radians, goes to the front of the machine, near and low, or `far` times further. */
  look(eye: Eye, track: Track, aspect: number, calm: boolean, around?: number, far?: number): void;
}

export function createEyeCamera(size: { width: number; height: number }): EyeCamera {
  let view = size;
  const own = { projection: new Float32Array(16), view: new Float32Array(16), area: { x: 0, y: 0, width: view.width, height: view.height } } satisfies EyeView;
  const straight = new Float64Array(16);
  const streetView: [number, number, number] = [0, 0, 0];
  const lean = new Float64Array(16);
  lean[10] = lean[15] = 1;
  const sight = { x: 0, z: 0, lookX: 0, lookZ: -1, wide: 1 };
  /** How far the lens is to the side, and when it was last looked through. */
  let [aside, looked] = [0, 0];
  const tallness = (aspect: number) => clamp((1.3 - aspect) / 0.7, 0, 1);
  return {
    views: [own],
    sight,
    fit(next) {
      view = next;
      own.area.width = next.width;
      own.area.height = next.height;
    },
    horizon(aspect) {
      const tall = tallness(aspect);
      const [near, high] = [EYE.wide.back + (EYE.tall.back - EYE.wide.back) * tall, EYE.wide.up + (EYE.tall.up - EYE.wide.up) * tall];
      const field = FIELD.wide + (FIELD.tall - FIELD.wide) * tall;
      return 0.5 - (high - EYE.aim) / (near + EYE.ahead) / Math.tan(field / 2) / 2 - 0.15 * tall;
    },
    look(eye, track, aspect, calm, around = 0, far = 1) {
      const tall = tallness(aspect);
      const mix = (wide: number, high: number) => wide + (high - wide) * tall;
      const rush = calm ? 0 : eye.rush;
      const front = (1 - Math.cos(around)) / 2;
      const dip = eye.dip + (0.09 - (far - 1) * mix(0.09, 0.2) - eye.dip) * front;
      const back = (mix(EYE.wide.back, EYE.tall.back) + (calm ? 0 : eye.lag * 0.35) - rush * 0.9) * (1 - front) + mix(3.7, 4.6 + (far - 1) * 0.9) * far * front;
      const up = (mix(EYE.wide.up, EYE.tall.up) - rush * 0.75) * (1 - front) + (0.35 + 0.9 * far) * front;
      const shake = calm ? 0 : eye.shake * eye.shake * 0.3 + rush * 0.022;
      placeAt(place, track, eye.s, eye.d);
      let heading = eye.heading + around;
      const jolt = shake * Math.sin(eye.clock * 61);
      let x = place.x - Math.sin(heading) * back + Math.cos(heading) * jolt;
      let z = place.z + Math.cos(heading) * back + Math.sin(heading) * jolt;
      if (track.circuit.streets) [x, z, heading] = track.circuit.streets.camera(streetView, track, eye.s, eye.d + jolt, eye.own, back, around);
      const y = Math.max(roadAt(track, eye.s - back * Math.cos(around)), place.y - back * 0.75) + up + eye.rise + shake * Math.sin(eye.clock * 47);
      orbit(straight, x, y, z, -heading, dip - rush * 0.035, 0);
      const angle = calm ? 0 : eye.lean;
      lean[0] = lean[5] = Math.cos(angle);
      lean[1] = Math.sin(angle);
      lean[4] = -lean[1];
      multiply(own.view, lean, straight);
      const field = mix(FIELD.wide, FIELD.tall) + rush * FIELD.boost;
      // The field is that of what is shown: the box of the game is a part of it, or it is a part of the box.
      perspective(own.projection, field, view.width / view.height, NEAR, FAR);
      // A tall screen has a third more above the box of the game: all goes up a little, or half of it would be sky.
      own.projection[9] = -0.3 * tall;
      sight.x = x;
      sight.z = z;
      sight.lookX = Math.sin(heading);
      sight.lookZ = -Math.cos(heading);
      // On a tall screen the lens goes to the side when the machine comes to the edge. At once when one asked for less motion.
      let goal = 0;
      if (tall > 0) {
        placeAt(place, track, eye.s, eye.own);
        const seen = (row: number) => own.view[row] * place.x + own.view[row + 4] * (place.y + eye.high) + own.view[row + 8] * place.z + own.view[row + 12];
        const scale = own.projection[0] / -seen(2);
        const most = Math.max(0, KEPT.share - scale * KEPT.half);
        goal = (scale * seen(0) - clamp(scale * seen(0), -most, most)) * (1 - front);
      }
      if (eye.clock < looked) aside = 0; // another eye: that of the podium
      aside = calm ? goal : approach(aside, goal, 20, Math.max(0, eye.clock - looked));
      looked = eye.clock;
      own.projection[8] = aside;
      sight.wide = Math.tan(field / 2) * Math.max(aspect, view.width / view.height) * (1.1 + Math.abs(aside));
    },
  };
}
