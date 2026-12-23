/** The room as a toy box open on the table: its lid is the wall, its front the tray where the things wait. */
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { drawTable, drawToyShadow, settingOf } from '../../gl3d/toys/table';
import { drawToy } from '../../gl3d/toys/toy';
import type { Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { BANDS, FLAGS, FLAP, FURNITURE, RUG, TOYS } from './art';
import { camera, ROOM, TABLE, TRAY, trayAt, VIEW } from './room';
import { pageOf } from './rules';
import type { Shown } from './scene';
import { liftOf, sizeAt, TONES } from './view';

const LIGHT = [-0.55, 1, 0.42] as const;
/** The lid stands between the light and the room: it shines enough to throw no shadow on it. */
const PAINTED = 0.52;
const WIDE = 2 * ROOM.half;
const DEEP = ROOM.front - ROOM.back;
const MIDDLE = (ROOM.front + ROOM.back) / 2;

export interface View3D { draw(r3: Renderer3D): void }

export function createView3D(shown: Shown): View3D {
  const setting = settingOf(camera, VIEW.width, TABLE, -ROOM.back + 0.4);
  const roomOf = createRoomOf(setting);
  let theme: Theme | null = null;
  let room: Room;
  let look: SceneLook;

  const drawBox = (r3: Renderer3D) => {
    const { paints } = room;
    r3.shadow(0.15, TABLE + 0.004, (TRAY.front + ROOM.back) / 2 + 0.1, WIDE + 1.1, TRAY.front - ROOM.back + 0.7);
    // The box: its bottom, its floor of planks, its low sides.
    r3.material('varnish');
    r3.box(0, (TABLE - 0.02) / 2, MIDDLE, WIDE + 0.3, -TABLE - 0.02, DEEP, paints.walnut.face, 0.05);
    for (let i = 0; i < 6; i++) {
      r3.material('varnish', i);
      r3.box((i - 2.5) * (WIDE / 6), -0.03, MIDDLE, WIDE / 6 - 0.02, 0.06, DEEP - 0.06, i % 2 ? TONES.floor : TONES.plank, 0.012);
    }
    for (let side = -1; side <= 1; side += 2) r3.box(side * (ROOM.half + 0.08), 0.02, MIDDLE, 0.14, 0.34, DEEP, paints.walnut.face, 0.05);
    r3.material('brass');
    for (let side = -1; side <= 1; side += 2) r3.box(side * 2.4, -0.1, ROOM.front + 0.05, 0.5, 0.1, 0.12, paints.brass.face, 0.03);
    // Its front, laid down: the tray.
    r3.material('varnish');
    r3.box(0, (TABLE + TRAY.top) / 2 + 0.02, FLAP.z, WIDE + 0.3, TRAY.top - TABLE + 0.04, FLAP.deep, paints.walnut.face, 0.06);
    r3.material('felt');
    r3.box(0, TRAY.top, FLAP.z, WIDE - 0.05, 0.1, FLAP.deep - 0.26, TONES.felt, 0.03);
    const { length } = shown.bodies;
    for (let i = 0; i < length; i++) {
      const [x, , z] = trayAt(i, length);
      r3.cylinder(x, TRAY.top + 0.045, z, 0.56, 0.02, TONES.nest);
    }
    // Its lid, standing: the wall.
    r3.push();
    r3.glow(PAINTED);
    r3.material('varnish');
    r3.box(0, ROOM.wall / 2, ROOM.back - 0.12, WIDE + 0.3, ROOM.wall + 0.16, 0.12, paints.wood.face, 0.05);
    r3.material('matte');
    r3.box(0, ROOM.wall / 2, ROOM.back - 0.05, WIDE, ROOM.wall - 0.06, 0.08, TONES.wall);
    for (let i = 0; i < 6; i++) r3.box(-3.02 + i * 1.2, ROOM.wall / 2, ROOM.back - 0.045, 0.6, ROOM.wall - 0.06, 0.08, TONES.stripe);
    r3.box(0, 0.12, ROOM.back + 0.02, WIDE, 0.24, 0.06, paints.cream.face, 0.02);
    r3.material('cloth');
    for (let i = 0; i < FLAGS.length; i++) {
      const { x, y, paint } = FLAGS[i];
      r3.push();
      r3.translate(x, y - 0.2, ROOM.back + 0.03);
      r3.scale(1, 1, 0.1);
      r3.rotateZ(Math.PI);
      r3.cone(0, 0, 0, 0.25, 0.4, paints[paint].face);
      r3.pop();
    }
    r3.pop();
    // The rug.
    r3.material('felt');
    r3.box(RUG.x, 0.015, RUG.z, RUG.wide, 0.04, RUG.deep, TONES.rug, 0.015);
    for (let i = 0; i < BANDS.length; i++) r3.box(RUG.x + BANDS[i][0], 0.018, RUG.z, BANDS[i][1], 0.042, RUG.deep, TONES.middle, 0.01);
  };

  const drawFurniture = (r3: Renderer3D) => {
    const { paints } = room;
    drawToyShadow(r3, -1.95, 0, -4.86, 2.7, 1.5);
    drawToyShadow(r3, 2.25, 0, -4.86, 2.0, 1.4);
    drawToyShadow(r3, -2.62, 0, 0, 1.4, 1.1);
    drawToyShadow(r3, 1.95, 0, 0, 1.2, 1.0);
    for (let i = 0; i < FURNITURE.length; i++) {
      const { matter, paint, tone, x, y, z, width, height, depth, round } = FURNITURE[i];
      r3.material(matter, i);
      r3.box(x, y, z, width, height, depth, tone ?? paints[paint].face, Math.min(round, width / 2, height / 2, depth / 2));
    }
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        room = roomOf(theme);
        // From the front as well: it goes under the bed and the table, where things are put.
        look = { ...room.look, light: LIGHT };
      }
      const { bodies, gone, state } = shown;
      const { things } = pageOf(state);
      r3.begin(camera, look);
      drawTable(r3, camera, setting);
      drawBox(r3);
      drawFurniture(r3);
      for (let i = 0; i < bodies.length; i++) {
        if (gone[i]) continue;
        const { x, y, z, toY, t } = bodies[i];
        const lift = liftOf(shown, i, r3.reducedMotion);
        if (t >= 1 && z <= TRAY.front) drawToyShadow(r3, x, toY, z, 0.62, 0.5, lift);
        r3.push();
        r3.translate(x, y + lift, z);
        const size = sizeAt(z);
        r3.scale(size, size, size);
        r3.rotateY(0.14);
        drawToy(r3, TOYS[things[i]], room.paints);
        r3.pop();
      }
    },
  };
}
