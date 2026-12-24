/** The stall in the street: the scales of brass on the counter, the fruits on their shelf, an awning and the houses behind. */
import type { Theme } from '../../gl/types';
import { eyeRay } from '../../gl3d/picking';
import { createTableCamera, type TableCamera } from '../../gl3d/toys/table';
import { createRoomOf } from '../../gl3d/toys/paints';
import { drawToy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Layout } from './layout';
import { eachThing, panAt, panX, type Shown, tiltOf } from './view';

const UNIT = 100;
const PITCH = 11;
/** How near to the player each thing is, in metres. */
const [SCALES, FRUIT, FRONT] = [-0.55, -0.1, 0.35];
const look = ({ dark }: Theme): SceneLook => ({ mood: dark ? NIGHT : DAYLIGHT, whole: true, stage: { min: [-7, -4, -5], max: [7, 4, 2] } });
const HOUSES = [['cream', 1.5, 3.4], ['pink', 1.3, 2.8], ['pine', 1.7, 3.8], ['teal', 1.3, 3.1], ['yellow', 1.5, 3.5], ['cream', 1.4, 2.7], ['orange', 1.6, 3.3]] as const;

export interface View3D { draw(r3: Renderer3D): void }

export function createView3D(shown: Shown): View3D {
  const roomOf = createRoomOf();
  let camera: TableCamera;
  let layout: Layout | null = null;
  let theme: Theme | null = null;
  let scene: SceneLook;
  const from: MutableVec3 = [0, 0, 0];
  const along: MutableVec3 = [0, 0, 0];
  const at: MutableVec3 = [0, 0, 0];
  /** The place drawn at `x`, `y` on the upright plane at this depth. */
  const place = (x: number, y: number, z: number): MutableVec3 => {
    eyeRay(camera.views[0], x, y, from, along);
    const t = (z - from[2]) / along[2];
    at[0] = from[0] + along[0] * t;
    at[1] = from[1] + along[1] * t;
    at[2] = z;
    return at;
  };

  /** A plank from side to side whose upper front edge is drawn at `y`. */
  const shelf = (r3: Renderer3D, y: number, z: number, high: number, deep: number, color: Parameters<Renderer3D['box']>[6]) => {
    const [, top] = place(shown.layout.beam.x, y, z);
    r3.box(0, top - high / 2, z - deep / 2, 14, high, deep, color, 0.03);
  };

  return {
    draw(r3) {
      const { paints } = roomOf(r3.theme);
      if (shown.layout.shape !== layout?.shape) {
        const { shape } = shown.layout;
        camera = createTableCamera(shape, { pitch: PITCH, fov: 22, x: shape.width / 2, y: shape.height / 2, unit: UNIT });
      }
      layout = shown.layout;
      if (r3.theme !== theme) scene = look((theme = r3.theme));
      const still = r3.reducedMotion;
      const { beam, foot, halfPan, targets, shape } = layout;
      r3.begin(camera, scene);

      // The street: houses, then the awning over the stall.
      const [, ground] = place(beam.x, foot + 20, -4);
      r3.material('ceramic');
      for (let i = 0; i < HOUSES.length; i++) {
        const [paint, wide, high] = HOUSES[i];
        const x = (i - 3) * 1.75;
        r3.box(x, ground + high / 2 - 0.6, -4, wide, high, 1, paints[paint].face, 0.04);
        r3.box(x, ground + high - 0.55, -3.9, wide + 0.16, 0.16, 1.1, paints.red.shade, 0.04);
        for (let k = 0; k < 2; k++) r3.box(x + (k - 0.5) * wide * 0.5, ground + high * 0.55, -3.48, 0.26, 0.42, 0.05, paints.blue.shade, 0.02);
      }
      const [, roof] = place(beam.x, shape.wide ? -2 : -14, -0.9);
      r3.material('felt');
      for (let i = -11; i <= 11; i++) r3.box(i * 0.5, roof + 0.3, -1.1, 0.49, 0.42, 0.8, i % 2 ? paints.red.face : paints.cream.face, 0.05);

      // The counter of the scales, the shelf of the fruits and that of the weights, each one nearer.
      r3.material('varnish');
      shelf(r3, foot, -0.1, 0.3, 1.5, paints.walnut.face);
      // The board under it, light behind the fruits.
      shelf(r3, foot + 26, -0.24, 5, 0.2, paints.wood.face);
      shelf(r3, layout.shelf - 3, FRUIT + 0.35, 5, 0.9, paints.pine.face);
      if (!shape.wide) shelf(r3, targets.get('w0')!.y + 56, FRONT + 0.4, 4, 0.85, paints.wood.face);

      // The scales.
      const tilt = tiltOf(shown, still);
      const [cx, cy] = place(beam.x, beam.y, SCALES);
      const low = place(beam.x, foot - 8, SCALES)[1];
      r3.material('brass');
      r3.cylinder(cx, (cy + low) / 2, SCALES - 0.12, 0.05, cy - low, paints.brass.face);
      const reach = beam.half / UNIT;
      const angle = Math.asin(Math.max(-0.5, Math.min(0.5, (layout.sway * tilt * 0.55) / beam.half)));
      r3.push();
      r3.translate(cx, cy, SCALES - 0.05);
      r3.rotateZ(angle);
      r3.box(0, 0, 0, 2 * reach, 0.09, 0.09, paints.brass.face, 0.04);
      for (let side = -1; side <= 1; side += 2) r3.sphere(side * reach, 0, 0, 0.085, paints.red.face);
      r3.pop();
      for (const side of ['left', 'right'] as const) {
        const sign = side === 'left' ? -1 : 1;
        const [x, y] = place(panX(layout, side), panAt(shown, side, still), SCALES);
        const endX = cx + sign * reach * Math.cos(angle);
        const endY = cy + sign * reach * Math.sin(angle);
        const wide = halfPan / UNIT;
        // An oval, so that it stays over the counter.
        r3.push();
        r3.translate(x, y, SCALES);
        r3.scale(1, 1, 0.45);
        r3.cylinder(0, -0.03, 0, wide, 0.06, paints.brass.face);
        r3.material('ceramic');
        r3.cylinder(0, 0.004, 0, wide * 0.92, 0.02, paints.cream.face);
        r3.pop();
        r3.material('brass');
        for (let k = -1; k <= 1; k += 2) {
          const toX = x + k * wide * 0.94;
          const long = Math.hypot(toX - endX, endY - y);
          r3.push();
          r3.translate((toX + endX) / 2, (endY + y) / 2, SCALES);
          r3.rotateZ(Math.atan2(toX - endX, endY - y));
          r3.cylinder(0, 0, 0, 0.012, long, paints.brass.shade);
          r3.pop();
        }
      }
      r3.material('varnish');
      r3.box(cx, low + 0.05, SCALES - 0.12, 0.9, 0.12, 0.5, paints.walnut.shade, 0.04);

      const row = targets.get('w0')!.y;
      eachThing(shown, still, (toy, x, y, size, value, held) => {
        if (!toy) return;
        const depth = held ? 0.9 : y < foot + 4 ? SCALES : value > 0 && y > row ? FRONT : FRUIT;
        const [px, py, pz] = place(x, y, depth);
        const scale = size / UNIT;
        r3.shadow(px, py + 0.008, pz, scale * 1.1, scale * 0.9);
        r3.push();
        r3.translate(px, py, pz);
        r3.scale(scale, scale, scale);
        drawToy(r3, toy, paints);
        r3.pop();
      });
    },
  };
}
