import { orbit, perspective } from '../../../gl3d/matrix';
import type { EyeView, Renderer3D, SceneLook } from '../../../gl3d/types';
import { clamp, near } from '../maths';
import { SKIES } from '../sky';
import { centre, ground, snow } from './course';
import { createEffects } from './effects';
import { createLand } from './land';
import { createPanorama } from './panorama';
import { createSacha } from './sacha';
import type { RiderPose } from './rider';
import { createTracks } from './tracks';
import { speedOf, type Ride } from './rules';

const DEG = Math.PI / 180;
const morning = SKIES.morning;
const look: SceneLook = {
  whole: true,
  mood: {
    ...morning.mood, exposure: 0.91, vignette: 0.11,
    key: { direction: [0.76, 0.40, -0.48], color: [1.38, 1.22, 1.06], soft: 0.12 },
    sky: [0.49, 0.59, 0.76], bounce: [0.28, 0.35, 0.50],
    rim: { direction: [-0.51, 0.31, 0.80], color: [0.26, 0.31, 0.39] },
    haze: { ...morning.mood.haze!, start: 37, density: 0.0042, most: 0.73 },
  },
};

export function createView() {
  const sacha = createSacha();
  const panorama = createPanorama();
  const area = { x: 0, y: 0, width: 1, height: 1 };
  const eye: EyeView = { projection: new Float32Array(16), view: new Float32Array(16), area };
  const camera = { views: [eye] };
  const land = createLand();
  let effects = createEffects();
  let tracks = createTracks();
  let x = 0;
  let rise = 0;
  let floor = 0;
  let dip = 0.21;
  let yaw = 0;
  let roll = 0;
  let fov = 60;
  return {
    startAssets() {
      sacha.start();
      panorama.start();
    },
    reset() {
      effects = createEffects();
      tracks = createTracks();
      sacha.reset();
      x = yaw = roll = rise = 0;
      floor = ground(-.48, -2.63);
      dip = 0.21;
      fov = 60;
      land.prime(0);
    },
    dispose() { panorama.dispose(); sacha.dispose(); },
    step(r: Readonly<Ride>, calm: boolean) {
      effects.step(r, calm);
      tracks.step(r);
    },
    draw(r3: Renderer3D, r: Readonly<Ride>, dt: number) {
      const calm = r3.reducedMotion;
      const { width, height } = r3;
      const zoom = clamp((speedOf(r) - 11.11) / 19.45, 0, 1);
      const board = r.craft === 'board';
      const back = (calm ? 3.12 : 2.63 + zoom * 0.58) + (board ? .34 : 0);
      const eyeS = r.s - back;
      // Limit lateral lag so a hard carve remains inside a narrow phone view.
      x = calm ? r.x : clamp(near(x, r.x, 9, dt), r.x - 0.62, r.x + 0.62);
      const down = (ground(x, r.s - 4) - ground(x, r.s + 25)) / 29;
      const eyeX = x + (calm ? -0.37 : -0.48 - 0.35 * r.edge);
      const floorAt = ground(eyeX, eyeS);
      floor = clamp(near(floor, floorAt, calm ? 9 : 15, dt), floorAt, floorAt + 0.44);
      rise = near(rise, Math.max(0, r.y - ground(r.x, r.s)) * 0.56, 8, dt);
      dip = near(dip, Math.atan(down) - 0.032 + zoom * .048, 4.6, dt);
      yaw = near(yaw, clamp((centre(r.s + 24) - r.x) * 0.016 + r.direction * 0.12, -0.32, 0.32), 5, dt);
      roll = calm ? 0 : near(roll, r.edge * zoom * 5.1, 5, dt);
      fov = calm ? 69 : near(fov, 60 + zoom * 20, 3.7, dt);
      const surface = calm || r.air ? 'groomed' : snow(r.x, r.s);
      const shake = surface === 'crust' ? .035 : surface === 'ice' ? .016 : 0;
      const chatter = shake * zoom * Math.sin(r.s * 5.8);
      const y = floor + (calm ? 1.20 : 1.24 - zoom * 0.42) + rise + chatter;
      area.width = width;
      area.height = height;
      perspective(eye.projection, fov * DEG * (width > height ? 0.78 : 1), width / height, 0.17, 2200);
      const lean = board && !r.air ? r.edge * .43 * Math.cos(r.heading) : 0;
      const bearing = Math.atan2(r.x + lean - eyeX, back);
      const side = Math.atan(Math.tan(fov * DEG / 2) * Math.min(1, width / height));
      const aim = clamp(yaw, bearing - side * 0.24, bearing + side * 0.29);
      orbit(eye.view, eyeX, y, -eyeS, -aim, dip + chatter * .16, 0);
      const [c, n] = [Math.cos(roll * DEG), Math.sin(roll * DEG)];
      for (let i = 0; i < 16; i += 4) {
        const [a, b] = [eye.view[i], eye.view[i + 1]];
        eye.view[i] = c * a - n * b;
        eye.view[i + 1] = n * a + c * b;
      }

      land.prepare(r.s, r3.level === 'low' || r3.level === 'plain');
      r3.begin(camera, look);
      land.draw(r3, r.s);
      panorama.draw(r3, eyeX, y, eyeS);

      const dx = .55 * Math.sin(r.heading);
      const ds = .55 * Math.cos(r.heading);
      const slope = Math.atan2(ground(r.x - dx, r.s - ds) - ground(r.x + dx, r.s + ds), 1.1);
      const pose: RiderPose = {
        craft: r.craft,
        position: [r.x, r.y + 0.010, -r.s],
        heading: r.heading,
        pitch: r.air ? -Math.atan2(r.vy, r.speed) : slope,
        edge: r.edge, crouch: r.crouch, air: r.air, landing: r.landing / 0.28, fall: r.fall / 0.85,
      };
      sacha.draw(r3, pose, dt, speedOf(r));
      tracks.draw(r3, r, eyeS, pose);
      effects.draw(r3, r, eyeS, y, eyeX);
    },
  };
}
