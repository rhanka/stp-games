/** The playground with its volumes: a court between the houses, lanterns over it, and friends of lacquer who jump over a rope. */
import type { Color, Theme } from '../../gl/types';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import { createTableCamera, type TableCamera } from '../../gl3d/toys/table';
import { drawToy } from '../../gl3d/toys/toy';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { COATS, type Friend, FRIEND_NAMES, FRIENDS, TONES } from './art';
import type { Places } from './layout';
import { enteringOf, HOLDER, isGlad, isMoment, isSignal, jumpersOf, jumpOf, ROPE_POINTS, ropeOf, type Shown, shownTurn, sizeOf, standOf } from './scene';

const PITCH = 13;
const SLOPE = Math.tan((PITCH * Math.PI) / 180);
/** The horizon is in the upper half of the box, whatever its shape: the eye is nearer when all is larger. */
export function cameraFor({ width, height, unit, x, ground }: Places): TableCamera {
  const distance = (0.52 * ground) / SLOPE / unit;
  return createTableCamera({ width, height }, { pitch: PITCH, fov: (2 * Math.atan(height / 2 / (distance * unit)) * 180) / Math.PI, x, y: ground, unit });
}

const FAR = -7;
/** Metres that the wire of the lanterns goes up at each of them, times the square of how far it is from the middle. */
const SAG = 0.018;
const DUSK: Mood = { ...EVENING, pool: undefined, key: { ...EVENING.key, color: [1.05, 0.86, 0.84] }, sky: [0.34, 0.36, 0.52], backdrop: { top: [0.02, 0.022, 0.075], middle: [0.1, 0.075, 0.2], bottom: [0.3, 0.16, 0.2], horizon: 0.42 } };
const AFTERNOON: Mood = { ...DAY, backdrop: { top: [0.2, 0.44, 0.68], middle: [0.55, 0.72, 0.8], bottom: [0.95, 0.72, 0.45], horizon: 0.42 } };
const lookOf = ({ dark }: Theme): SceneLook => ({
  mood: dark ? DUSK : AFTERNOON,
  light: [-0.5, 1, 0.62],
  whole: true,
  stage: { min: [-4.5, -0.1, -4], max: [4.5, 3, 2.4] },
  lamps: dark ? [{ at: [-1.5, 2.6, 0.9], color: [2.6, 1.5, 0.7], reach: 2.2 }, { at: [1.5, 2.6, 0.9], color: [2.4, 1.6, 0.8], reach: 2.2 }] : [],
});

function drawHouse(r3: Renderer3D, x: number, wide: number, tall: number, wall: Color, roof: Color, dark: boolean): void {
  r3.material('matte');
  r3.box(x, tall / 2, FAR, wide, tall, 1.6, wall, 0.02);
  r3.push();
  r3.translate(x, tall, FAR);
  r3.scale(1, 0.8, 1);
  r3.rotateZ(Math.PI / 4);
  r3.box(0, 0, 0, wide * 0.76, wide * 0.76, 1.56, roof, 0.04);
  r3.pop();
  r3.material('ceramic');
  for (let i = 0; i < 4; i++) r3.box(x + (i % 2 ? 0.24 : -0.24) * wide, tall * (i < 2 ? 0.72 : 0.36), FAR + 0.82, wide * 0.24, tall * 0.2, 0.05, dark ? TONES.window : TONES.wall3, 0.02);
}
function drawTree(r3: Renderer3D, x: number, z: number, size: number): void {
  r3.shadow(x, 0.01, z, size * 1.3, size);
  r3.material('wood');
  r3.cylinder(x, size * 0.4, z, size * 0.09, size * 0.8, TONES.trunk);
  r3.material('felt');
  r3.sphere(x, size * 1.1, z, size * 0.46, TONES.leaves);
  r3.sphere(x - size * 0.3, size * 0.86, z + 0.1, size * 0.32, TONES.leaves2);
  r3.sphere(x + size * 0.32, size * 0.9, z + 0.06, size * 0.34, TONES.leaves);
}
function drawPlace(r3: Renderer3D): void {
  const { dark } = r3.theme;
  r3.material('felt');
  r3.box(0, -0.12, -2, 60, 0.2, 26, TONES.grass, 0);
  for (let i = -5; i <= 5; i++) {
    const kind = (((i * 2) % 3) + 3) % 3;
    drawHouse(r3, i * 1.75, 1.5, 1.5 + (((i % 2) + 2) % 2) * 0.5, kind === 0 ? TONES.wall : kind === 1 ? TONES.wall2 : TONES.wall3, kind === 1 ? TONES.roof2 : TONES.roof, dark);
  }
  r3.material('enamel');
  for (let i = -24; i <= 24; i++) r3.box(i * 0.36, 0.26, -4.6, 0.2, 0.62, 0.06, TONES.fence, 0.03);
  r3.box(0, 0.36, -4.64, 17.5, 0.08, 0.05, TONES.fence, 0.02);
  drawTree(r3, -3.5, -3.4, 1.7);
  drawTree(r3, 3.7, -3.7, 1.9);
  drawTree(r3, -6.4, -3.2, 1.8);
  drawTree(r3, 6.6, -3, 1.6);
  r3.material('stone');
  r3.box(0, -0.015, 0.1, 5.3, 0.05, 2, TONES.courtEdge, 0.02);
  r3.box(0, -0.005, 0.1, 5.1, 0.05, 1.8, TONES.court, 0.02);
  // Lanterns on a wire that hangs between the trees.
  for (let i = -6; i <= 6; i++) {
    const [x, y] = [i * 0.62, 2.62 + i * i * SAG];
    r3.material('matte');
    const next = (2 * i + 1) * SAG;
    r3.push();
    r3.translate(x + 0.31, y + 0.12 + next / 2, -1.9);
    r3.rotateZ(Math.atan2(next, 0.62));
    r3.box(0, 0, 0, Math.hypot(0.62, next) + 0.01, 0.02, 0.02, TONES.wire, 0);
    r3.pop();
    r3.material(dark ? 'matte' : 'enamel');
    r3.sphere(x, y, -1.9, 0.12, TONES.lamps[((i % 4) + 4) % 4]);
  }
}

function drawFriend(r3: Renderer3D, name: Friend, glad: boolean, x: number, y: number, z: number, turn: number, size: number): void {
  r3.shadow(x, 0.05, z, 0.94 * size, 0.74 * size);
  r3.push();
  r3.translate(x, y + 0.04, z);
  r3.scale(size, size, size);
  r3.rotateY(turn);
  drawToy(r3, FRIENDS[name][glad ? 1 : 0], COATS);
  r3.pop();
}
function drawRope(r3: Renderer3D, points: Float32Array): void {
  r3.material('satin');
  for (let i = 0; i < ROPE_POINTS; i++) {
    const [a, b] = [i * 3, i * 3 + 3];
    const [dx, dy, dz] = [points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2]];
    r3.push();
    r3.translate(points[a] + dx / 2, points[a + 1] + dy / 2 + 0.03, points[a + 2] + dz / 2);
    r3.rotateY(Math.atan2(-dz, dx));
    r3.rotateZ(Math.atan2(dy, Math.hypot(dx, dz)) - Math.PI / 2);
    r3.cylinder(0, 0, 0, 0.035, Math.hypot(dx, dy, dz) + 0.012, i % 2 ? TONES.rope : TONES.handle);
    r3.pop();
  }
}

export interface View3D { draw(r3: Renderer3D): void }
export function createView3D(shown: Shown): View3D {
  let theme: Theme | null = null;
  let look: SceneLook;
  let { places } = shown;
  let camera = cameraFor(places);
  return {
    draw(r3) {
      if (r3.theme !== theme) look = lookOf((theme = r3.theme));
      if (places !== shown.places) camera = cameraFor((places = shown.places));
      const { state } = shown;
      const still = r3.reducedMotion;
      r3.begin(camera, look);
      drawPlace(r3);
      const lit = isMoment(state);
      r3.material(lit ? 'satin' : 'felt');
      r3.box(0, 0.025, 0.06, 3.1, 0.05, 1.05, lit ? TONES.matRim : TONES.matEdge, 0.02);
      const edge = lit ? 0.16 : 0.07;
      r3.box(0, 0.035, 0.06, 3.1 - edge, 0.05, 1.05 - edge, lit ? TONES.matLit : TONES.mat, 0.02);
      const signal = isSignal(shown);
      for (let side = 0; side < 2; side++) drawFriend(r3, FRIEND_NAMES[side], signal, (side * 2 - 1) * HOLDER, 0, 0, (0.5 - side) * 0.7, sizeOf(1));
      drawRope(r3, ropeOf(shownTurn(state, still)));
      const count = jumpersOf(state);
      const [glad, jump] = [isGlad(shown), jumpOf(shown, still)];
      for (let i = 0; i < count; i++) {
        const { x, z } = standOf(i, count);
        const come = i === count - 1 && count > 1 ? enteringOf(shown, still) : 1;
        drawFriend(r3, FRIEND_NAMES[i + 2], glad, x + (1 - come) * 2.6, come < 1 ? Math.abs(Math.sin(come * 9)) * 0.2 : jump, z, x * -0.08, sizeOf(count));
      }
    },
  };
}
