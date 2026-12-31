import { orbit, perspective } from '../../../gl3d/matrix';
import type { EyeView, Renderer3D, SceneLook } from '../../../gl3d/types';
import { buildFar } from '../far3d';
import { clamp, near } from '../maths';
import { SKIES } from '../sky';
import { centre, ground, STRIP, treesAt } from './course';
import { createEffects, drawGrain } from './effects';
import { createLand } from './land';
import { drawSacha, type DrawRider } from './rider';
import { speedOf, type Ride } from './rules';

const DEG = Math.PI / 180;
const morning = SKIES.morning;
const look: SceneLook = {
  whole: true,
  follows: true,
  mood: {
    ...morning.mood, exposure: 0.91, vignette: 0.11,
    key: { direction: [-0.82, 0.5, 0.32], color: [1.48, 1.28, 1.15], soft: 0.12 },
    haze: { ...morning.mood.haze!, start: 37, density: 0.0042, most: 0.73 },
  },
  shadow: [0.16, 0.32, 0.57, 0.46],
};
const NOTHING = () => {};
const peaks = () => buildFar('morning');

export function createView(drawRider: DrawRider = drawSacha) {
  const area = { x: 0, y: 0, width: 1, height: 1 };
  const eye: EyeView = { projection: new Float32Array(16), view: new Float32Array(16), area };
  const camera = { views: [eye] };
  const land = createLand();
  let effects = createEffects();
  let x = 0;
  let rise = 0;
  let floor = 0;
  let dip = 0.21;
  let yaw = 0;
  let roll = 0;
  let fov = 65;
  return {
    reset() {
      effects = createEffects();
      x = yaw = roll = rise = 0;
      floor = ground(0, -5);
      dip = 0.21;
      fov = 65;
      land.prepare(0, 8);
    },
    step(r: Readonly<Ride>, calm: boolean) {
      effects.step(r, calm);
    },
    draw(r3: Renderer3D, r: Readonly<Ride>, dt: number) {
      const calm = r3.reducedMotion;
      const { width, height } = r3;
      const zoom = clamp((speedOf(r) - 11.11) / 19.45, 0, 1);
      const back = calm ? 5.65 : 4.85 + zoom * 1.02;
      const eyeS = r.s - back;
      // Limit lateral lag so a hard carve remains inside a narrow phone view.
      x = calm ? r.x : clamp(near(x, r.x, 9, dt), r.x - 1.06, r.x + 1.06);
      const down = (ground(x, r.s - 4) - ground(x, r.s + 25)) / 29;
      const floorAt = ground(x, eyeS);
      floor = clamp(near(floor, floorAt, calm ? 9 : 15, dt), floorAt, floorAt + 0.44);
      rise = near(rise, Math.max(0, r.y - ground(r.x, r.s)) * 0.56, 8, dt);
      dip = near(dip, Math.atan(down) + 0.07, 4.6, dt);
      yaw = near(yaw, clamp((centre(r.s + 24) - r.x) * 0.016 + r.direction * 0.25, -0.32, 0.32), 5, dt);
      roll = calm ? 0 : near(roll, r.edge * zoom * 5.1, 5, dt);
      fov = calm ? 69 : near(fov, 65 + zoom * 15, 3.7, dt);
      const y = floor + (calm ? 1.65 : 1.57 - zoom * 0.36) + rise;
      area.width = width;
      area.height = height;
      perspective(eye.projection, fov * DEG * (width > height ? 0.78 : 1), width / height, 0.17, 2200);
      orbit(eye.view, x, y, -eyeS, -yaw, dip, 0);
      const [c, n] = [Math.cos(roll * DEG), Math.sin(roll * DEG)];
      for (let i = 0; i < 16; i += 4) {
        const [a, b] = [eye.view[i], eye.view[i + 1]];
        eye.view[i] = c * a - n * b;
        eye.view[i + 1] = n * a + c * b;
      }

      land.prepare(r.s, 1);
      r3.begin(camera, look);
      land.draw(r3, r.s);
      r3.push();
      r3.translate(0, y - 7, -eyeS);
      r3.scale(1.14, 0.79, 1);
      r3.still('descent-peaks', peaks, NOTHING);
      r3.pop();

      const strip = Math.floor(r.s / STRIP);
      for (let k = strip - 1; k <= strip + 2; k++) for (const tree of treesAt(k)) {
        if (tree.s < eyeS || tree.s > eyeS + 76) continue;
        const tx = tree.x + 1.3 * tree.size;
        const ts = tree.s + 0.65 * tree.size;
        r3.shadow(tx, ground(tx, ts) + 0.07, -ts, tree.size * 4.8, tree.size * 2.9);
      }
      const snowY = ground(r.x, r.s);
      r3.shadow(r.x + 0.26, snowY + 0.05, -r.s + 0.12, 1.15, 1.85);
      drawRider(r3, {
        craft: r.craft,
        position: [r.x, r.y + 0.055, -r.s],
        heading: r.heading,
        pitch: r.air ? -Math.atan2(r.vy, r.speed) : Math.atan2(ground(r.x, r.s - 0.55) - ground(r.x, r.s + 0.55), 1.1),
        edge: r.edge, crouch: r.crouch, air: r.air, landing: r.landing / 0.28, fall: r.fall / 0.85,
      });
      drawGrain(r3, x, r.s, eyeS);
      effects.draw(r3, eyeS);
    },
  };
}
