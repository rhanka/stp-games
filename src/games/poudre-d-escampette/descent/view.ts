import { orbit, perspective } from '../../../gl3d/matrix';
import type { EyeView, Renderer3D, SceneLook } from '../../../gl3d/types';
import type { AlpineLater } from '../later';
import { clamp, near } from '../maths';
import { SKIES } from '../sky';
import { COMBE_COURSE } from './course';
import { createLand, type StripDecorator } from './land';
import { drawSacha, type RiderPose } from './rider';
import { PANORAMA_ASSETS, SACHA, type RiderSpec } from './riders';
import { speedOf, type Craft, type Ride } from './rules';
import type { Course } from './track';

const DEG = Math.PI / 180;
const morning = SKIES.morning;
const dayLook: SceneLook = {
  whole: true,
  mood: {
    ...morning.mood, exposure: 0.91, vignette: 0.11,
    key: { direction: [0.76, 0.40, -0.48], color: [1.38, 1.22, 1.06], soft: 0.12 },
    sky: [0.49, 0.59, 0.76], bounce: [0.28, 0.35, 0.50],
    rim: { direction: [-0.51, 0.31, 0.80], color: [0.26, 0.31, 0.39] },
    haze: { ...morning.mood.haze!, start: 37, density: 0.0042, most: 0.73 },
  },
};

export interface NightScene {
  readonly look: SceneLook;
  draw(r3: Renderer3D, eyeX: number, y: number, eyeS: number): void;
}

export interface ViewExtras {
  readonly decorate?: StripDecorator;
  readonly night?: () => NightScene;
  sideView?(r: Readonly<Ride>): number;
  pose?(r: Readonly<Ride>, pose: RiderPose): void;
}

export function createView(craft: Craft, course: Course = COMBE_COURSE, extras?: ViewExtras, rider: RiderSpec = SACHA) {
  const area = { x: 0, y: 0, width: 1, height: 1 };
  const projection = new Float32Array(16), view = new Float32Array(16);
  const eye: EyeView = { projection, view, area };
  const camera = { views: [eye] };
  const land = createLand(course, extras?.decorate);
  const dark = extras?.night?.();
  const look = dark?.look ?? dayLook;
  const startX = course.centre(0);
  let sacha: ReturnType<AlpineLater['createSacha']> | undefined;
  let panorama: ReturnType<AlpineLater['createPanorama']> | undefined;
  let effects: ReturnType<AlpineLater['createEffects']> | undefined;
  let tracks: ReturnType<AlpineLater['createTracks']> | undefined;
  let assetsStarted = false;
  let disposed = false;
  let x = startX, rise = 0, yaw = 0, roll = 0, sideView = 0;
  let floor = course.ground(startX - .48, -2.63), dip = .21, fov = 60;
  return {
    attach(later: AlpineLater) {
      if (disposed || sacha) return;
      land.setDecorate(later.drawFarProps);
      sacha = later.createSacha(craft, course, rider, drawSacha);
      panorama = later.createPanorama(PANORAMA_ASSETS);
      effects = later.createEffects(course);
      tracks = later.createTracks(course);
      if (assetsStarted) { sacha.start(); panorama.start(); }
    },
    startAssets() {
      assetsStarted = true;
      sacha?.start();
      panorama?.start();
    },
    reset(s = 0) { land.prime(s); },
    dispose() { disposed = true; panorama?.dispose(); sacha?.dispose(); },
    step(r: Readonly<Ride>, calm: boolean) {
      effects?.step(r, calm);
      tracks?.step(r);
    },
    draw(r3: Renderer3D, r: Readonly<Ride>, dt: number) {
      const calm = r3.reducedMotion;
      const { width, height } = r3;
      const aspect = width / height;
      const speed = speedOf(r);
      const zoom = clamp((speed - 11.11) / 19.45, 0, 1);
      const board = r.craft === 'board';
      const airHeight = Math.max(0, r.y - course.ground(r.x, r.s));
      const tricking = r.air && (Math.abs(r.spinAngle) > 0.25 || Math.abs(r.flipAngle) > 0.25 || r.grab !== null);
      const back = (calm ? 3.12 : 2.63 + zoom * 0.58 + clamp(airHeight * 0.22, 0, 1.0)) + (board ? .34 : 0);
      const eyeS = r.s - back;
      x = calm ? r.x : clamp(near(x, r.x, 9, dt), r.x - 0.62, r.x + 0.62);
      const down = (course.ground(x, r.s - 4) - course.ground(x, r.s + 25)) / 29;
      sideView = near(sideView, calm ? 0 : tricking ? 0.85 : extras?.sideView?.(r) ?? 0, 5.5, dt);
      const eyeX = x + (calm ? -0.37 : -0.48 - 0.35 * r.edge - sideView);
      const floorAt = course.ground(eyeX, eyeS);
      floor = clamp(near(floor, floorAt, calm ? 9 : 15, dt), floorAt, floorAt + 0.44);
      rise = near(rise, airHeight * 0.56, 8, dt);
      dip = near(dip, Math.atan(down) - 0.032 + zoom * .048, 4.6, dt);
      yaw = near(yaw, clamp((course.centre(r.s + 24) - r.x) * 0.016 + r.direction * 0.12, -0.32, 0.32), 5, dt);
      roll = calm ? 0 : near(roll, r.edge * zoom * 5.1, 5, dt);
      fov = calm ? 69 : near(fov, 60 + zoom * 20, 3.7, dt);
      const surface = calm || r.air ? 'groomed' : course.snow(r.x, r.s);
      const chatter = (surface === 'crust' ? .035 : surface === 'ice' ? .016 : 0) * zoom * Math.sin(r.s * 5.8);
      const y = floor + (calm ? 1.20 : 1.24 - zoom * 0.42) + rise + chatter;
      area.width = width;
      area.height = height;
      perspective(projection, fov * DEG * (aspect > 1 ? 0.78 : 1), aspect, 0.17, 2200);
      const bearing = Math.atan2(r.x + (board && !r.air ? r.edge * .43 * Math.cos(r.heading) : 0) - eyeX, back);
      const side = Math.atan(Math.tan(fov * DEG / 2) * Math.min(1, aspect));
      orbit(view, eyeX, y, -eyeS, -clamp(yaw, bearing - side * 0.24, bearing + side * 0.29), dip + chatter * .16, 0);
      const [c, n] = [Math.cos(roll * DEG), Math.sin(roll * DEG)];
      for (let i = 0; i < 16; i += 4) {
        const [a, b] = [view[i], view[i + 1]];
        view[i] = c * a - n * b;
        view[i + 1] = n * a + c * b;
      }

      land.prepare(r.s, r3.level === 'low' || r3.level === 'plain');
      r3.begin(camera, look);
      land.draw(r3, r.s);
      if (dark) dark.draw(r3, eyeX, y, eyeS);
      else panorama?.draw(r3, eyeX, y, eyeS);

      const dx = .55 * Math.sin(r.heading), ds = .55 * Math.cos(r.heading);
      const pose: RiderPose = {
        craft: r.craft, position: [r.x, r.y + 0.010, -r.s], heading: r.heading,
        pitch: r.air ? -Math.atan2(r.vy, r.speed) : Math.atan2(course.ground(r.x - dx, r.s - ds) - course.ground(r.x + dx, r.s + ds), 1.1),
        edge: r.edge, crouch: r.crouch, air: r.air, landing: r.landing / 0.28, fall: r.fall / 0.85,
        spinAngle: r.spinAngle, flipAngle: r.flipAngle, grab: r.grab,
        grabAmount: r.grab ? clamp(r.grabHold * 6, 0, 1) : 0, switchStance: r.switchStance,
      };
      extras?.pose?.(r, pose);
      if (sacha) sacha.draw(r3, pose, dt, speed);
      else drawSacha(r3, pose);
      tracks?.draw(r3, r, eyeS, pose);
      effects?.draw(r3, r, eyeS, y, eyeX);
    },
  };
}
