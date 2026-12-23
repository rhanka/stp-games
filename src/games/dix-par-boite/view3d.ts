/** The stall as a toy shop on a table: marbles of glass in trays of lacquer, orange boxes of ten, and animals of turned wood. */
import { mix } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { pickGround } from '../../gl3d/picking';
import { createRoomOf, type Room } from '../../gl3d/toys/paints';
import { createTableCamera, drawTable, drawToyShadow, type Laid, layOn, settingOf } from '../../gl3d/toys/table';
import { drawToy } from '../../gl3d/toys/toy';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import { LOOKING_UP } from './art';
import {
  BOX_HEIGHT, BOX_WIDTH, COUNTER, GIVEN_BOXES, GIVEN_CELL, GIVEN_PLACES, GIVEN_SCALE, PILE, PILE_PLACES, type Place, TRAY_CELL, TRAY_PLACES, TRAY_RECT, VIEW,
} from './layout';
import { BOX } from './rules';
import { now, placeOf, placeTaken, type Slot } from './scene';
import { customerPose, marblePaint, MARBLES, type Shown } from './view';

const PITCH = 54;
const SLANT = 1 / Math.sin((PITCH * Math.PI) / 180);
/** Heights of the surfaces, in metres. */
const DESK = 0.42;
const TRAY_TOP = 0.2;
const MAT = 0.08;
const BOX_WALL = 0.3;
/** The things of the room begin this far behind the stall: the customers and their bubble stay in front of bare wood. */
const BACK = 5;

interface Tones { room: Room; hole: Color; nest: Color; notch: Color }

export interface View3D { draw(r3: Renderer3D): void }

export function createView3D(shown: Shown): View3D {
  const camera = createTableCamera(VIEW, { pitch: PITCH, fov: 19, x: VIEW.width / 2, y: 290, unit: 46 });
  const setting = { ...settingOf(camera, VIEW.width, 0, BACK), lampOnly: true };
  const roomOf = createRoomOf(setting);
  let theme: Theme | null = null;
  let tones: Tones;
  const desk = layOn(camera, { ...COUNTER, x: 0, width: VIEW.width }, DESK);
  const tray = layOn(camera, TRAY_RECT, TRAY_TOP);
  const mat = layOn(camera, { x: PILE.x - 3, y: PILE.y, width: PILE.width + 4, height: PILE.height }, MAT);
  const frame = (places: readonly Place[], cellX: number, cellY: number, first: number, height: number) =>
    layOn(camera, { x: places[first].x - cellX / 2 - 1, y: places[first].y - cellY / 2, width: cellX * 5 + 2, height: cellY * 2 }, height);
  const trayFrames = [0, BOX].map((first) => frame(TRAY_PLACES, TRAY_CELL, 32, first, TRAY_TOP));
  const givenFrames = [0, BOX].map((first) => frame(GIVEN_PLACES, GIVEN_CELL, 21, first, DESK));
  const holes = (places: readonly Place[], cell: number, height: number): Laid[] =>
    places.map(({ x, y }) => layOn(camera, { x: x - cell / 2, y: y - cell / 2, width: cell, height: cell }, height));
  const trayHoles = holes(TRAY_PLACES, 24, TRAY_TOP);
  const givenHoles = holes(GIVEN_PLACES, 17, DESK);
  /** Where boxes go: ten at most, in the pile and on the counter. */
  const nests = (places: readonly Place[], scale: number, height: number): Laid[] =>
    places.map(({ x, y }) => layOn(camera, { x: x - (BOX_WIDTH * scale) / 2, y: y - (BOX_HEIGHT * scale) / 2, width: BOX_WIDTH * scale, height: BOX_HEIGHT * scale }, height));
  const pileNests = nests(PILE_PLACES, 0.88, MAT);
  const givenNests = nests(GIVEN_BOXES, GIVEN_SCALE * 0.94, DESK);
  const shelf = layOn(camera, { x: 9, y: 119, width: 146, height: 92 }, DESK);
  const foot = layOn(camera, { x: 0, y: 100, width: 60, height: 6 }, 0);

  const at: MutableVec3 = [0, 0, 0];
  const beside: MutableVec3 = [0, 0, 0];
  /** Metres for one logical unit at the last place asked for, from left to right. */
  let unit = 1;
  const ground = (x: number, y: number, height: number) => {
    // Things come and go beyond the edges, where nothing can be picked.
    const near = Math.max(0, Math.min(VIEW.width - 10, x));
    pickGround(camera, near, y, at, height);
    pickGround(camera, near + 10, y, beside, height);
    unit = (beside[0] - at[0]) / 10;
    at[0] += (x - near) * unit;
  };

  const marble = (r3: Renderer3D, i: number, x: number, y: number, height: number, radius: number, lift: number, shine: boolean) => {
    ground(x, y, height);
    const size = radius * unit;
    const up = height + size * 0.8 + lift;
    r3.material('ceramic');
    r3.sphere(at[0], up, at[2], size, tones.room.paints[marblePaint(i)].face);
    if (shine) drawToyShadow(r3, at[0], height, at[2], size * 1.7, size * 1.7, lift);
  };

  const box = (r3: Renderer3D, x: number, y: number, height: number, scale: number, lift: number, first: number) => {
    ground(x, y, height);
    const { paints } = tones.room;
    const cx = at[0];
    const cz = at[2];
    const width = BOX_WIDTH * unit * scale;
    const depth = BOX_HEIGHT * unit * SLANT * scale;
    const wall = BOX_WALL * scale;
    const base = height + lift;
    drawToyShadow(r3, cx, height, cz, width, depth, lift);
    r3.material('enamel');
    r3.box(cx, base + wall * 0.32, cz, width - 0.04, wall * 0.64, depth - 0.04, paints.walnut.face);
    for (let side = -1; side <= 1; side += 2) {
      r3.box(cx + side * (width / 2 - 0.03 * scale), base + wall / 2, cz, 0.07 * scale, wall, depth, paints.orange.face, 0.03 * scale);
      r3.box(cx, base + wall / 2, cz + side * (depth / 2 - 0.03 * scale), width, wall, 0.07 * scale, paints.orange.face, 0.03 * scale);
    }
    // A brass clasp, on the side of the player.
    r3.material('brass');
    r3.box(cx, base + wall * 0.62, cz + depth / 2 + 0.01, width * 0.3, wall * 0.36, 0.05 * scale, paints.brass.face);
    const radius = 5.9 * unit * scale;
    r3.material('ceramic');
    for (let i = first; i < BOX; i++) {
      r3.sphere(cx + MARBLES[i].x * unit * scale, base + wall * 0.64 + radius * 0.75, cz + MARBLES[i].y * unit * SLANT * scale, radius, paints[marblePaint(i)].face);
    }
  };

  const drawStall = (r3: Renderer3D) => {
    const { room: { paints }, hole, nest, notch } = tones;
    // The counter, with its front board and its line of brass.
    r3.material('varnish');
    r3.box(desk.x, DESK / 2, desk.z, desk.width + 2, DESK, desk.depth, paints.pine.face, 0.06);
    r3.material('brass');
    r3.box(desk.x, DESK - 0.05, desk.z + desk.depth / 2 + 0.015, desk.width + 2, 0.07, 0.05, paints.brass.face);
    r3.material('varnish');
    r3.shadow(desk.x, 0.004, desk.z + desk.depth / 2 + 0.2, desk.width + 2, 0.8);
    r3.box(shelf.x, DESK + 0.012, shelf.z, shelf.width, 0.03, shelf.depth, paints.wood.face, 0.012);
    // The tray, and the mat of the pile.
    drawToyShadow(r3, tray.x, 0, tray.z, tray.width, tray.depth, 0);
    r3.box(tray.x, TRAY_TOP / 2 + 0.04, tray.z, tray.width, TRAY_TOP + 0.02, tray.depth, paints.wood.face, 0.09);
    drawToyShadow(r3, mat.x, 0, mat.z, mat.width, mat.depth, 0);
    r3.box(mat.x, MAT / 2, mat.z, mat.width, MAT, mat.depth, paints.walnut.face, 0.035);
    r3.material('felt');
    r3.box(mat.x, MAT / 2 + 0.008, mat.z, mat.width - 0.14, MAT, mat.depth - 0.16, paints.leaf.face, 0.03);
    for (let i = 0; i < pileNests.length; i++) {
      const big = pileNests[i];
      const small = givenNests[i];
      r3.material('felt');
      r3.box(big.x, MAT + 0.008, big.z, big.width, 0.02, big.depth, nest, 0.008);
      r3.material('satin');
      r3.box(small.x, DESK + 0.024, small.z, small.width, 0.02, small.depth, notch, 0.008);
    }
    r3.material('enamel');
    for (let i = 0; i < 2; i++) {
      const big = trayFrames[i];
      const small = givenFrames[i];
      r3.box(big.x, TRAY_TOP + 0.02, big.z, big.width, 0.1, big.depth - 0.03, paints.teal.face, 0.045);
      r3.box(small.x, DESK + 0.02, small.z, small.width, 0.08, small.depth - 0.02, paints.teal.face, 0.035);
    }
    for (let i = 0; i < trayHoles.length; i++) {
      r3.cylinder(trayHoles[i].x, TRAY_TOP + 0.065, trayHoles[i].z, trayHoles[i].width / 2, 0.02, hole);
      r3.cylinder(givenHoles[i].x, DESK + 0.055, givenHoles[i].z, givenHoles[i].width / 2, 0.02, hole);
    }
  };

  const drawCustomer = (r3: Renderer3D, still: boolean) => {
    const { x, lift, lean, wide, tall } = customerPose(shown, still);
    ground(x, 103, 0);
    drawToyShadow(r3, at[0], 0, foot.z - 0.25, 1.1, 0.9, lift);
    r3.push();
    r3.translate(at[0], lift, foot.z - 0.25);
    r3.rotateZ(-lean);
    r3.rotateY(0.2);
    r3.scale(0.96 * wide, 0.96 * tall, 0.96 * wide);
    drawToy(r3, LOOKING_UP[shown.customer], tones.room.paints);
    r3.pop();
  };

  const slotBox = (r3: Renderer3D, slot: Slot, to: Place, height: number, scale: number, still: boolean, first = 0) => {
    const { x, y, lift, scale: size } = placeOf(slot, to, still);
    box(r3, x, y, height, scale * size, lift, first);
  };
  const slotMarble = (r3: Renderer3D, slot: Slot, to: Place, i: number, height: number, radius: number, still: boolean) => {
    const { x, y, lift } = placeOf(slot, to, still);
    marble(r3, i, x, y, height, radius, lift, true);
  };

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        const room = roomOf(theme);
        const { paints, ink } = room;
        tones = {
          room, hole: mix(paints.teal.face, ink, 0.34), nest: mix(paints.leaf.face, ink, 0.13),
          notch: mix(paints.wood.face, ink, 0.28),
        };
      }
      const still = r3.reducedMotion;
      const { state: { stock, counter }, scene } = shown;
      r3.begin(camera, tones.room.look);
      drawTable(r3, camera, setting);
      drawStall(r3);
      drawCustomer(r3, still);
      const { packed } = scene;
      for (let i = 0; i < stock.boxes; i++) slotBox(r3, scene.pile[i], PILE_PLACES[i], MAT, 1, still, i === packed && !still ? BOX : 0);
      for (let i = 0; i < counter.boxes; i++) slotBox(r3, scene.boxes[i], GIVEN_BOXES[i], DESK, GIVEN_SCALE, still);
      for (let i = 0; i < stock.loose; i++) slotMarble(r3, scene.tray[i], TRAY_PLACES[i], i, TRAY_TOP + 0.06, 12.4, still);
      for (let i = 0; i < counter.loose; i++) slotMarble(r3, scene.given[i], GIVEN_PLACES[i], i, DESK + 0.05, 9, still);
      if (still) return;
      if (packed >= 0) {
        for (let i = 0; i < BOX; i++) {
          const slot = scene.packing[i];
          const { x, y, lift } = placeOf(slot, PILE_PLACES[packed], false);
          marble(r3, i, x + MARBLES[i].x * slot.t, y + MARBLES[i].y * slot.t, MAT + 0.15, 12.4 - 6.5 * slot.t, lift, false);
        }
      }
      if (scene.takenTime < 1) {
        for (let i = 0; i < scene.taken.boxes; i++) {
          placeTaken(scene.takenTime, GIVEN_BOXES[i]);
          box(r3, now.x, now.y, DESK, now.scale * GIVEN_SCALE, now.lift, 0);
        }
        for (let i = 0; i < scene.taken.loose; i++) {
          placeTaken(scene.takenTime, GIVEN_PLACES[i]);
          marble(r3, i, now.x, now.y, DESK, 9 * now.scale, now.lift, false);
        }
      }
    },
  };
}
